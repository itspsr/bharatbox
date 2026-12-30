"""Import a verified online export into a fresh, loopback-only Compose project."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess as sp
import tempfile
from scripts.backup import online

ROOT = Path(__file__).resolve().parents[2]


def run(args, env=None, source=None, capture=False):
    return sp.run(args, cwd=ROOT, env=env, stdin=source or sp.DEVNULL,
                  stdout=sp.PIPE if capture else sp.DEVNULL,
                  stderr=sp.DEVNULL, check=True).stdout


def validate(project, port, folder, auth_key):
    if not re.fullmatch(r'bb-recovery-[a-z0-9-]{4,40}', project) or not 1024 <= port <= 65535 or port == 8080:
        raise ValueError('Choose a separate recovery project and loopback port')
    if not folder.is_absolute() or not folder.is_dir() or folder.is_symlink():
        raise ValueError('Choose a verified export folder')
    # Docker mount syntax cannot safely represent these path characters.
    if any(c in str(folder) for c in ':,\r\n'):
        raise ValueError('Unsupported export path')
    if not auth_key.is_absolute() or not auth_key.is_file() or auth_key.is_symlink() or auth_key.stat().st_mode & 0o077:
        raise ValueError('Choose a private local recovery key file')
    key = auth_key.read_text()
    if not re.fullmatch('[0-9a-fA-F]{64}', key):
        raise ValueError('Invalid recovery key file')
    online.verify(folder)
    return key


def restore(project, port, folder, auth_key):
    key = validate(project, port, folder, auth_key)
    env = dict(os.environ)
    for name in ('COMPOSE_FILE','COMPOSE_PROJECT_NAME','COMPOSE_ENV_FILES','DB_PASSWORD','S3_PASSWORD','PUBLIC_SHARE_ORIGIN','VAPID_SUBJECT'):
        env.pop(name, None)
    env.update(AUTH_ENCRYPTION_KEY=key,BB_RECOVERY_PORT=str(port),PUBLIC_ORIGIN='http://localhost:'+str(port))
    compose = ['docker','compose','--env-file','/dev/null','-p',project,'-f','compose.yaml','-f','deploy/compose.online-recovery.yaml']
    label = 'label=com.docker.compose.project='+project
    lock_path=Path(tempfile.gettempdir())/(project+'.lock')
    with os.fdopen(os.open(lock_path,os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600),'w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        for cmd in (['ps','-aq'],['volume','ls','-q'],['network','ls','-q']):
            if run(['docker',*cmd,'--filter',label],env,capture=True).strip():
                raise ValueError('Recovery project already exists')
        run(compose+['up','--build','--wait','db','storage'],env)
        with (folder/'workspace.dump').open('rb') as source:
            run(compose+['exec','-T','db','pg_restore','--exit-on-error','--no-owner','--no-acl','-U','bharatbox','-d','bharatbox'],env,source)
        actual=run(compose+['exec','-T','db','psql','-XqAt','-U','bharatbox','-d','bharatbox','-c',
            'SELECT json_build_array(id,object_key,bytes) FROM drive_file_versions ORDER BY id'],env,capture=True)
        with (folder/'catalog.jsonl').open() as catalog:
            if list(map(json.loads,actual.splitlines()))!=list(map(json.loads,catalog)):
                raise ValueError('Restored catalog does not match export')
        run(compose+['build','api'],env)
        count=run(compose+['run','--rm','-T','--no-deps','--user','0:0','-v',str(folder)+':/recovery:ro','api',
            'node','scripts/backup/import_objects.mjs'],env,capture=True)
        if not re.fullmatch(rb'Verified restored original objects: \d+\s*',count):
            raise ValueError('Missing object verification receipt')
        # Revoke former sessions and stale queue work. Never send notifications or
        # execute pending host operations inherited from the original server.
        cleanup="""BEGIN;
        DELETE FROM sessions;
        DELETE FROM upload_sessions;
        DELETE FROM push_subscriptions;
        UPDATE host_operations SET status='failed',finished_at=now(),result=NULL WHERE status IN ('queued','running');
        UPDATE host_operation_state SET heartbeat_at=NULL,backup_capable=false,recover_capable=false,update_capable=false,alert_capable=false,scheduled_backup=false;
        UPDATE media_jobs SET status='queued',attempts=0,claim_id=NULL,lease_until=NULL,available_at=now(),progress=0 WHERE status='running';
        COMMIT;"""
        run(compose+['exec','-T','db','psql','-Xq','-v','ON_ERROR_STOP=1','-U','bharatbox','-d','bharatbox','-c',cleanup],env)
        # Start only the interactive workspace. Workers/host helper stay stopped
        # until the operator has inspected the recovered server.
        run(compose+['up','--build','--wait','api','web'],env)
        return int(count.split()[-1])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--export',type=Path,required=True)
    parser.add_argument('--project',required=True)
    parser.add_argument('--port',type=int,required=True)
    parser.add_argument('--auth-key-file',type=Path,required=True)
    parser.add_argument('--confirm-new-project',action='store_true',required=True)
    args=parser.parse_args()
    os.umask(0o077)
    try:
        count=restore(args.project,args.port,args.export,args.auth_key_file)
        print(f'Recovery workspace available at http://localhost:{args.port}; {count} originals verified.')
        return 0
    except (OSError,ValueError,sp.SubprocessError):
        print('Recovery did not complete. Original project was not changed; inspect the isolated recovery project locally.')
        return 1


if __name__=='__main__':
    raise SystemExit(main())
