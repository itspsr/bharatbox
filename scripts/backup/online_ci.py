"""Disposable Compose CI only: restore an online logical dump into a new server."""
from argparse import Namespace
import json
import os
from pathlib import Path
import secrets
import socket
import hashlib
import subprocess as sp
import tempfile
import time
from urllib.request import urlopen, Request
from scripts.backup import online, online_restore
from scripts import host_operations
from uuid import uuid4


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
        project='bb-recovery-'+uuid4().hex[:12]
        target_env=dict(os.environ)
        with socket.socket() as listener:
            listener.bind(('127.0.0.1',0))
            port=listener.getsockname()[1]
        target_env['BB_RECOVERY_PORT']=str(port)
        target_compose=['docker','compose','--env-file','/dev/null','-p',project,'-f','compose.yaml','-f','deploy/compose.online-recovery.yaml']
        def api(base,route,method='GET',body=None,cookie=None,status=200):
            headers={'Origin':base}
            if cookie: headers['Cookie']=cookie
            data=None
            if body is not None:
                if isinstance(body,bytes):
                    data=body;headers['Content-Type']='application/octet-stream'
                else:
                    data=json.dumps(body).encode();headers['Content-Type']='application/json'
            with urlopen(Request(base+'/api/'+route,data=data,headers=headers,method=method),timeout=60) as response:
                if response.status!=status: raise ValueError('Unexpected fixture response')
                return response.headers,response.read()
        try:
            base='http://localhost:8080'
            credentials={'email':uuid4().hex+'@example.test','password':secrets.token_urlsafe(24)}
            headers,_=api(base,'auth/signup','POST',credentials,status=201)
            cookie=headers['Set-Cookie'].split(';')[0]
            # Include an object spanning a multipart part boundary.
            content=b'BharatBox recovery fixture\n'*(350_000)
            _,data=api(base,'drive/uploads','POST',{'name':'recovery-fixture.txt','bytes':len(content)},cookie,201)
            upload=json.loads(data)['id']
            for i,offset in enumerate(range(0,len(content),8*1024*1024),1):
                api(base,f'drive/uploads/{upload}/parts/{i}','PUT',content[offset:offset+8*1024*1024],cookie,204)
            _,data=api(base,f'drive/uploads/{upload}/complete','POST',cookie=cookie)
            file_id=json.loads(data)['id']
            key_file=path/'source-auth.key'
            # Copy directly into a local mode-0600 file; no stdout or log disclosure.
            with os.fdopen(os.open(key_file,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'wb') as key:
                sp.run(['docker','compose','exec','-T','api','cat','/run/bharatbox/auth/key'],
                       stdout=key,stderr=sp.DEVNULL,check=True)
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
            args=Namespace(state_dir=path,backup_report=path/'backup.json',mount=None,
                recovery_dir=path,update_key=None,update_dir=None,alert_state=None,alert_keyring=False)
            # The HTTP suite already verifies admin-only enqueue. Seed isolated
            # jobs directly here to exercise the actual host bridge, Restic
            # repository, provider, persisted result and recovery.
            def operation(action,snapshot=None,objects=None):
                job=str(uuid4())
                allowed={'backup','check','snapshots','recover'}
                if action not in allowed:
                    raise ValueError('Unexpected fixture operation')
                payload=json.dumps(objects) if objects else None
                # All values are generated by this disposable test; use psql
                # variables rather than interpolating them into SQL.
                sql="INSERT INTO host_operations(id,action,snapshot,object_ids) VALUES (:'id',:'action',NULLIF(:'snapshot',''),NULLIF(:'objects','')::jsonb);"
                docker('compose','exec','-T','db','psql','-XqAt','-v','ON_ERROR_STOP=1',
                    '-v','id='+job,'-v','action='+action,'-v','snapshot='+(snapshot or ''),
                    '-v','objects='+(payload or ''),'-U','bharatbox','-d','bharatbox',input=sql.encode())
                if host_operations.cycle(args)!='success':
                    raise ValueError('Host operation failed')
                status=docker('compose','exec','-T','db','psql','-XqAt','-U','bharatbox','-d','bharatbox',
                    '-v','id='+job,input=b"SELECT json_build_object('status',status,'result',result) FROM host_operations WHERE id=:'id';")
                row=json.loads(status)
                if row['status']!='success':
                    raise ValueError('Host operation receipt missing')
                return job,row['result']
            operation('backup')
            operation('check')
            _,snapshots=operation('snapshots')
            receipt=snapshots[0]['id']
            job,_=operation('recover',receipt)
            dest=path/('recovery-'+job)
            first=json.loads((dest/'catalog.jsonl').read_text().splitlines()[0])[0]
            selected,_=operation('recover',receipt,[first])
            selected_file=path/('recovery-'+selected)/first
            if online.digest(selected_file)!=online.digest(dest/'objects'/first):
                raise ValueError('Selected restore digest mismatch')
            print('Host backup, check, snapshot listing, full and selected MinIO recovery passed')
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
            # Full application import from the same verified Restic export.
            restored=online_restore.restore(project,port,dest,key_file)
            if restored!=len(catalog):
                raise ValueError('Full recovery object count mismatch')
            recovery='http://localhost:'+str(port)
            new_headers,_=api(recovery,'auth/login','POST',credentials)
            new_cookie=new_headers['Set-Cookie'].split(';')[0]
            _,downloaded=api(recovery,'drive/files/'+file_id,cookie=new_cookie)
            if hashlib.sha256(downloaded).digest()!=hashlib.sha256(content).digest():
                raise ValueError('Recovered application download differs')
            _,original=api(base,'drive/files/'+file_id,cookie=cookie)
            if original!=content:
                raise ValueError('Original workspace changed')
            print('Fresh Compose recovery: account login, multipart download, all object digests and original workspace verified.')
        finally:
            sp.run(target_compose+['down','-v','--remove-orphans'],env=target_env,stdout=sp.DEVNULL,stderr=sp.DEVNULL)
            for container in containers:
                sp.run(['docker','rm','-f',container],stdout=sp.DEVNULL,stderr=sp.DEVNULL)


if __name__=='__main__':
    main()
