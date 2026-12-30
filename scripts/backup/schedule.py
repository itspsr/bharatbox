"""Host-side scheduled online workspace backups. Credentials stay in the service environment."""
import argparse
from datetime import datetime, timedelta, timezone
import fcntl
import json
import os
import re
from pathlib import Path
import tempfile
from scripts.backup import online

DAY=timedelta(days=1)
WEEK=timedelta(days=7)


def stamp(value):
    return value.isoformat().replace('+00:00','Z')


def timestamp(value):
    try:
        return datetime.fromisoformat(value.replace('Z','+00:00')).astimezone(timezone.utc)
    except (AttributeError, ValueError, TypeError):
        return None


def validate_destination(mount):
    repo=os.environ.get('RESTIC_REPOSITORY','')
    credential=Path(os.environ.get('RESTIC_PASSWORD_FILE',''))
    if not credential.is_absolute() or not credential.is_file():
        raise ValueError('Configure a local recovery credential')
    if repo.startswith(('s3:','rclone:')):
        return
    if not repo.startswith('/') or not mount or not mount.is_mount():
        raise ValueError('Choose a mounted backup drive')
    location=Path(repo).resolve(strict=True)
    if not location.is_relative_to(mount.resolve(strict=True)) or not (location/'config').is_file():
        raise ValueError('Backup repository not on selected mount')


def read_status(path):
    try:
        state=json.loads(path.read_text())
        return {key:value for key,value in state.items() if key in
                ('profile','lastAttempt','lastSuccess','lastCheck','nextRun','state','retentionPolicy','lastRetention') and isinstance(value,str)}
    except (OSError,ValueError,AttributeError):
        return {}


def write_status(path,state):
    # This summary contains no locations, credentials, snapshot IDs or file names.
    fd,temp=tempfile.mkstemp(dir=path.parent,prefix='.backup-report-')
    try:
        with os.fdopen(fd,'w') as out:
            json.dump(state,out)
            out.flush()
            os.fsync(out.fileno())
        os.chmod(temp,0o644)
        os.replace(temp,path)
    finally:
        Path(temp).unlink(missing_ok=True)


def retention_policy(value):
    if not value:
        return None
    if not re.fullmatch(r'[1-9]\d{0,2},[1-9]\d{0,2},[1-9]\d{0,2}',value):
        raise ValueError('Invalid retention policy')
    policy=tuple(map(int,value.split(',')))
    if any(n>365 for n in policy):
        raise ValueError('Invalid retention policy')
    return policy


def retain(policy):
    daily,weekly,monthly=policy
    plan=json.loads(online.restic('forget','--tag','bb-workspace-v1','--group-by','host,tags',
        '--keep-last','2','--keep-daily',str(daily),'--keep-weekly',str(weekly),
        '--keep-monthly',str(monthly),'--dry-run','--json'))
    if not isinstance(plan,list) or any(not isinstance(group,dict) for group in plan):
        raise ValueError('Unexpected snapshot retention plan')
    removed=[]
    for group in plan:
        if not isinstance(group.get('remove') or [],list) or not isinstance(group.get('keep') or [],list):
            raise ValueError('Unexpected snapshot retention plan')
        # Preserve at least two copies before forgetting anything in a group.
        if group.get('remove') and len(group.get('keep') or [])<2:
            raise ValueError('Insufficient retained snapshots')
        for row in group.get('remove') or []:
            if not isinstance(row,dict) or not re.fullmatch('[0-9a-f]{64}',str(row.get('id',''))):
                raise ValueError('Invalid snapshot retention receipt')
            removed.append(row['id'])
    # Apply only exact reviewed IDs. No automatic repository prune.
    for start in range(0,len(removed),100):
        online.restic('forget',*removed[start:start+100])
    return len(removed)


def run(report,mount=None,force=False,now=None,profile="default",hour=None):
    now=now or datetime.now(timezone.utc)
    lock_path=report.parent/'.workspace-backup.lock'
    with os.fdopen(os.open(lock_path,os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600),'w') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return 'busy'
        state=read_status(report)
        if profile not in ('default','usb','s3','rclone'):
            raise ValueError('Invalid destination')
        if state.get('profile','default')!=profile:
            state={}
        state['profile']=profile
        last=timestamp(state.get('lastSuccess'))
        checked=timestamp(state.get('lastCheck'))
        if hour is not None:
            if type(hour) is not int or not 0<=hour<=23:
                raise ValueError('Invalid UTC hour')
            slot=now.astimezone(timezone.utc).replace(hour=hour,minute=0,second=0,microsecond=0)
            if slot>now:
                slot-=DAY
            backup_due=force or not last or last<slot
        else:
            backup_due=force or not last or now-last>=DAY
        retry=timestamp(state.get('nextRun'))
        if not force and state.get('state')=='failed' and retry and now<retry:
            return 'not-due'
        retention=retention_policy(os.environ.get('BB_ONLINE_RETENTION'))
        last_retention=timestamp(state.get('lastRetention'))
        configured=','.join(map(str,retention)) if retention else None
        retention_due=bool(retention and (state.get('retentionPolicy')!=configured or not last_retention or now-last_retention>=WEEK))
        check_due=not checked or now-checked>=WEEK
        if not backup_due and not check_due and not retention_due:
            due=stamp((slot if hour is not None else last)+DAY)
            if state.get('nextRun')!=due:
                state['nextRun']=due
                write_status(report,state)
            return 'not-due'
        state.update(state='running',lastAttempt=stamp(now),nextRun=stamp(now+DAY))
        write_status(report,state)
        try:
            validate_destination(mount)
            if backup_due:
                online.backup()
                state['lastSuccess']=stamp(now)
            if check_due or retention_due:
                online.restic('check','--read-data')
                state['lastCheck']=stamp(now)
            if retention_due:
                retain(retention)
                state.update(retentionPolicy=configured,lastRetention=stamp(now))
            elif not retention and 'retentionPolicy' in state:
                state.pop('retentionPolicy',None)
                state.pop('lastRetention',None)
            state['state']='success'
            state['nextRun']=stamp((slot if hour is not None else timestamp(state['lastSuccess']))+DAY)
        except Exception:
            # The provider's exception can contain sensitive paths/URLs.
            state.update(state='failed',nextRun=stamp(now+timedelta(hours=1)))
        write_status(report,state)
        return state['state']


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--report',type=Path,required=True)
    parser.add_argument('--mount',type=Path)
    parser.add_argument('--now',action='store_true')
    args=parser.parse_args()
    os.umask(0o077)
    try:
        result=run(args.report,args.mount,args.now)
    except (ValueError,OSError):
        result='failed'
    print('Workspace backup schedule: '+result)
    return 1 if result=='failed' else 0


if __name__=='__main__':
    raise SystemExit(main())
