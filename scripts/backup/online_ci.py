"""Disposable Compose CI only: restore an online logical dump into a new server."""
import json
import os
from pathlib import Path
import secrets
import subprocess as sp
import tempfile
import time
from urllib.request import urlopen
from scripts.backup import online


def docker(*args, **kw):
    return sp.check_output(['docker',*args],stderr=sp.DEVNULL,**kw).decode().strip()


def wait(check):
    for _ in range(90):
        try:
            if check():
                return
        except (OSError,sp.CalledProcessError):
            pass
        time.sleep(1)
    raise RuntimeError('Disposable service not ready')


def main():
    if os.getenv('GITHUB_ACTIONS')!='true':
        raise RuntimeError('Run only in disposable CI')
    containers=[]
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)
        local=path/'local'
        local.write_text(secrets.token_urlsafe(32))
        os.environ.update(RESTIC_PASSWORD_FILE=str(local),MINIO_ROOT_USER='fixtureadmin',
                          MINIO_ROOT_PASSWORD=secrets.token_urlsafe(32))
        def image(service):
            return docker('inspect','--format','{{.Image}}',docker('compose','ps','-q',service))
        try:
            store=docker('run','--rm','-d','-p','127.0.0.1::9000','-e','MINIO_ROOT_USER','-e','MINIO_ROOT_PASSWORD',
                         image('storage'),'minio','server','/data')
            containers.append(store)
            endpoint='http://'+docker('port',store,'9000/tcp')
            def ready():
                with urlopen(endpoint+'/minio/health/ready',timeout=2) as response:
                    return response.status==200
            wait(ready)
            os.environ.update(AWS_ACCESS_KEY_ID=os.environ['MINIO_ROOT_USER'],
                              AWS_SECRET_ACCESS_KEY=os.environ['MINIO_ROOT_PASSWORD'],
                              RESTIC_REPOSITORY='s3:'+endpoint+'/workspace')
            online.restic('init')
            receipt=online.backup()
            online.restic('check','--read-data')
            dest=path/'recovered'
            online.recover(receipt,dest)
            os.environ['POSTGRES_PASSWORD']=secrets.token_urlsafe(32)
            target=docker('run','-d','--rm','--network','none','-e','POSTGRES_PASSWORD',image('db'))
            containers.append(target)
            wait(lambda:docker('exec',target,'pg_isready','-h','127.0.0.1','-U','postgres'))
            with (dest/'workspace.dump').open('rb') as source:
                docker('exec','-i',target,'pg_restore','--exit-on-error','--no-owner','--no-acl','-U','postgres','-d','postgres',stdin=source)
            rows=docker('exec',target,'psql','-U','postgres','-Atc',
                        'SELECT json_build_array(id,object_key,bytes) FROM drive_file_versions ORDER BY id')
            catalog=(dest/'catalog.jsonl').read_text().splitlines()
            if not catalog or list(map(json.loads,rows.splitlines()))!=list(map(json.loads,catalog)):
                raise ValueError('Version catalog mismatch')
            print('Restored database version catalog and file digests agree.',len(catalog),'objects')
        finally:
            for container in containers:
                sp.run(['docker','rm','-f',container],stdout=sp.DEVNULL,stderr=sp.DEVNULL)


if __name__=='__main__':
    main()
