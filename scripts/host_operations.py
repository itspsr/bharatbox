"""Poll the administrator's allowlisted jobs from an explicitly configured Linux host."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from scripts.backup import online, schedule
from scripts import health_alerts,update_status,database_integrity

CLI=['docker','compose','exec','-T','api','bharatbox-api','node','dist/host-operations-cli.js']
ID=re.compile(r'[0-9a-f-]{36}')
SNAPSHOT=re.compile(r'[0-9a-f]{64}')


def cli(*args,result=None):
    raw=subprocess.check_output([*CLI,*args],input=json.dumps(result).encode(),
                                stderr=subprocess.DEVNULL,timeout=30)
    return json.loads(raw)


def directory(path):
    return bool(path and path.is_absolute() and path.is_dir() and not path.is_symlink())


def capabilities(args):
    backup=False
    if args.backup_report and directory(args.backup_report.parent):
        try:
            schedule.validate_destination(args.mount)
            backup=True
        except (OSError,ValueError):
            pass
    recover=backup and directory(args.recovery_dir)
    update=bool(args.update_key and args.update_key.is_absolute() and args.update_key.is_file()
                and not args.update_key.is_symlink() and directory(args.update_dir))
    alerts=False
    if args.alert_state and directory(args.alert_state.parent):
        try:
            alerts=bool(health_alerts.providers(args.alert_keyring))
        except Exception:
            pass
    return backup,recover,update,alerts


def snapshots():
    rows=json.loads(online.restic('snapshots','--tag','bb-workspace-v1','--json'))
    return [{'id':row['id'],'time':row['time']} for row in sorted(rows,key=lambda x:x['time'],reverse=True)[:30]
            if SNAPSHOT.fullmatch(row['id'])]


def execute(args,job,flags):
    identifier=job.get('id','')
    if not ID.fullmatch(identifier):
        raise ValueError('Invalid operation')
    action=job.get('action')
    backup,recover,update,alerts=flags
    if action=='test-alerts' and alerts:
        channels=health_alerts.providers(args.alert_keyring)
        sent,failed=health_alerts.dispatch(args.alert_state,channels,test=True)
        return ('success' if sent and not failed else 'failed'),None
    if action=='backup' and backup:
        if schedule.run(args.backup_report,args.mount,force=True)!='success':
            raise ValueError('Backup did not succeed')
        return 'success',None
    if action in ('check','snapshots','recover') and backup:
        # Share the regular scheduler lock so manual operations cannot race it.
        with os.fdopen(os.open(args.backup_report.parent/'.workspace-backup.lock',os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600),'w') as lock:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            schedule.validate_destination(args.mount)
            if action=='check':
                online.restic('check','--read-data')
                return 'success',None
            if action=='snapshots':
                return 'success',snapshots()
            if recover and SNAPSHOT.fullmatch(job.get('snapshot') or ''):
                destination=args.recovery_dir/('recovery-'+identifier)
                if job.get('objects'):
                    online.recover_selected(job['snapshot'],destination,job['objects'])
                else:
                    online.recover(job['snapshot'],destination)
                return 'success',None
    if action=='update' and update:
        # The operator prepares the trusted candidate checkout and backup paths
        # locally. No web request can select a command, key, or host path.
        archive=args.update_dir/('pre-update-'+identifier+'.gpg')
        with tempfile.TemporaryFile() as output:
            completed=subprocess.run(['./scripts/safe-update.sh','--snapshot-rollback',str(archive),str(args.update_key)],
                                     stdout=subprocess.DEVNULL,stderr=output,check=False)
            if completed.returncode==0:
                return 'success',None
            output.seek(max(0,output.tell()-16384))
            if b'Snapshot rollback healthy in recovery project:' in output.read():
                return 'rolled_back',None
        return 'failed',None
    raise ValueError('Host capability unavailable')


def reconcile_update_receipt(state_dir):
    # A snapshot rollback leaves the completed operation in a private local
    # receipt and restores the pre-update database into another project.
    # Finish that same running job when the operator selects the recovered
    # Compose project. Never execute an update twice.
    receipt=state_dir/'host-operation.json'
    try:
        if receipt.is_symlink() or receipt.stat().st_size>4096:
            return
        row=json.loads(receipt.read_text())
        if row.get('action')=='update' and row.get('state') in ('success','failed','rolled_back') and ID.fullmatch(row.get('id','')):
            cli('finish',row['id'],row['state'])
    except (OSError,ValueError,TypeError,subprocess.SubprocessError):
        pass


def cycle(args):
    flags=capabilities(args)
    if not directory(args.state_dir):
        raise ValueError('Choose a private existing state directory')
    with os.fdopen(os.open(args.state_dir/'.host-operations.lock',os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600),'w') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return 'busy'
        reconcile_update_receipt(args.state_dir)
        try:
            state=cli('claim',*(str(int(flag)) for flag in flags))
        except (OSError,ValueError,subprocess.SubprocessError):
            if flags[3]:
                health_alerts.dispatch(args.alert_state,health_alerts.providers(args.alert_keyring),read=lambda: {'unavailable'})
            return 'failed'
        job=state.get('job')
        if job:
            try:
                status,result=execute(args,job,flags)
            except Exception:
                status,result='failed',None
            # Preserve sanitized receipt outside the app's database. A rollback
            # may restore the DB into a different Compose project.
            schedule.write_status(args.state_dir/'host-operation.json',{'id':job['id'],'action':job['action'],'state':status})
            try:
                cli('finish',job['id'],status,result=result)
            except (OSError,ValueError,subprocess.SubprocessError):
                return 'receipt-local'
            return status
        update_report=getattr(args,'update_report',None)
        if update_report:
            try:
                update_status.check(update_report,getattr(args,'update_channel','stable'))
            except (OSError,ValueError):
                pass
        integrity_report=getattr(args,'integrity_report',None)
        if integrity_report:
            try:
                database_integrity.scheduled_check(integrity_report)
            except (OSError,ValueError):
                pass
        if flags[3]:
            health_alerts.dispatch(args.alert_state,health_alerts.providers(args.alert_keyring))
        if flags[0] and state.get('scheduled') and not state.get('active'):
            return schedule.run(args.backup_report,args.mount)
        return 'idle'


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--state-dir',type=Path,required=True)
    parser.add_argument('--backup-report',type=Path)
    parser.add_argument('--mount',type=Path)
    parser.add_argument('--recovery-dir',type=Path)
    parser.add_argument('--update-dir',type=Path)
    parser.add_argument('--update-key',type=Path)
    parser.add_argument('--update-report',type=Path,help='Opt-in daily published release check (notify only)')
    parser.add_argument('--update-channel',choices=['stable','beta'],default='stable')
    parser.add_argument('--integrity-report',type=Path,help='Opt-in weekly database integrity check')
    parser.add_argument('--alert-state',type=Path)
    parser.add_argument('--alert-keyring',action='store_true')
    args=parser.parse_args()
    os.umask(0o077)
    try:
        status=cycle(args)
        print('Host operation: '+status)
        return int(status=='failed')
    except Exception:
        print('Host operations unavailable; check local setup.')
        return 1


if __name__=='__main__':
    raise SystemExit(main())
