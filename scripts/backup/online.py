"""Opt-in, online logical workspace export. Never imports over a running database."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import tempfile
from uuid import UUID

DB=['docker','compose','exec','-T','db']
READ="""const {readObject}=require('./dist/storage');
const {pipeline}=require('node:stream/promises');
readObject(process.argv[1]).then(x=>pipeline(x.Body,process.stdout)).catch(()=>process.exit(1));"""


def digest(path):
    if not path.is_file() or path.is_symlink():
        raise ValueError('Unexpected backup entry')
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def consistent_dump(folder):
    # The catalog and pg_dump must see precisely the same committed versions.
    args=DB+['psql','-XqAt','-v','ON_ERROR_STOP=1','-U','bharatbox','bharatbox']
    with sp.Popen(args,stdin=sp.PIPE,stdout=sp.PIPE,stderr=sp.DEVNULL,text=True) as proc:
        try:
            proc.stdin.write('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();\n')
            proc.stdin.flush()
            snapshot=proc.stdout.readline().strip()
            if not re.fullmatch('[0-9A-Fa-f]+-[0-9A-Fa-f]+-[0-9]+',snapshot):
                raise ValueError('Database snapshot unavailable')
            with (folder/'workspace.dump').open('xb') as output:
                sp.run(DB+['pg_dump','-U','bharatbox','-Fc','--snapshot='+snapshot,'bharatbox'],
                       stdout=output,stderr=sp.DEVNULL,check=True)
            proc.stdin.write('SELECT json_build_array(id,object_key,bytes) FROM drive_file_versions ORDER BY id; COMMIT;\n')
            proc.stdin.close()
            with (folder/'catalog.jsonl').open('x') as out:
                for line in proc.stdout:
                    json.loads(line)
                    out.write(line)
            if proc.wait()!=0 or not (folder/'workspace.dump').stat().st_size:
                raise ValueError('Incomplete database export')
        finally:
            if proc.poll() is None:
                proc.kill()


def fetch(key,target):
    with target.open('xb') as output:
        sp.run(['docker','compose','exec','-T','api','bharatbox-api','node','-e',READ,'--',key],
               stdout=output,stderr=sp.DEVNULL,check=True)


def stage(folder):
    consistent_dump(folder)
    (folder/'objects').mkdir()
    with (folder/'manifest.jsonl').open('x') as manifest:
        for name in ['workspace.dump','catalog.jsonl']:
            print(json.dumps([name,digest(folder/name)]),file=manifest)
        with (folder/'catalog.jsonl').open() as catalog:
            for line in catalog:
                uid,key,size=json.loads(line)
                name='objects/'+str(UUID(uid))
                target=folder/name
                fetch(key,target)
                if target.stat().st_size!=size:
                    raise ValueError('Object size mismatch')
                print(json.dumps([name,digest(target)]),file=manifest)


def verify(folder):
    if any(p.is_symlink() for p in folder.rglob('*')):
        raise ValueError('Unexpected link')
    expected={'workspace.dump','catalog.jsonl'}
    with (folder/'catalog.jsonl').open() as catalog:
        for line in catalog:
            uid,_,size=json.loads(line)
            name='objects/'+str(UUID(uid))
            if (folder/name).stat().st_size!=size:
                raise ValueError('Wrong object length')
            expected.add(name)
    with (folder/'manifest.jsonl').open() as manifest:
        for line in manifest:
            name,checksum=json.loads(line)
            if name not in expected or digest(folder/name)!=checksum:
                raise ValueError('Unverified entry')
            expected.remove(name)
    if expected:
        raise ValueError('Incomplete export')


def restic(*args,cwd=None):
    return sp.check_output(['restic',*args],cwd=cwd,stderr=sp.DEVNULL,stdin=sp.DEVNULL)


def backup():
    with tempfile.TemporaryDirectory() as tmp:
        stage(Path(tmp))
        verify(Path(tmp))
        result=restic('backup','--json','--tag','bb-workspace-v1','.',cwd=tmp)
        snapshot=json.loads(result.splitlines()[-1])['snapshot_id']
        if re.fullmatch('[0-9a-f]{8}',snapshot):
            rows=json.loads(restic('snapshots','--json',snapshot))
            if len(rows)!=1 or not rows[0]['id'].startswith(snapshot):
                raise ValueError('Ambiguous receipt')
            snapshot=rows[0]['id']
        if not re.fullmatch('[0-9a-f]{64}',snapshot):
            raise ValueError('Missing snapshot receipt')
        return snapshot


def recover(snapshot,destination):
    if not re.fullmatch('[0-9a-f]{64}',snapshot):
        raise ValueError('Choose one snapshot')
    if destination.exists() or destination.is_symlink():
        raise ValueError('Choose a fresh folder')
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        restic('restore',snapshot,'--target',tmp,'--verify')
        verify(Path(tmp))
        if destination.exists() or destination.is_symlink():
            raise FileExistsError()
        Path(tmp).rename(destination)


def recover_selected(snapshot,destination,sources):
    """Verify the complete snapshot, then export only named immutable versions."""
    ids=[str(UUID(value)) for value in sources]
    if not ids or len(ids)>100 or len(set(ids))!=len(ids):
        raise ValueError('Choose unique file version IDs')
    if destination.exists() or destination.is_symlink():
        raise ValueError('Choose a fresh folder')
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        root=Path(tmp)
        source=root/'workspace'
        recover(snapshot,source)
        selected=root/'selected'
        selected.mkdir()
        with (selected/'manifest.jsonl').open('x') as manifest:
            for uid in ids:
                original=source/'objects'/uid
                if not original.is_file():
                    raise ValueError('Snapshot does not contain the selected version')
                target=selected/uid
                shutil.copyfile(original,target)
                checksum=digest(original)
                if digest(target)!=checksum:
                    raise ValueError('Selected file checksum mismatch')
                print(json.dumps([uid,checksum]),file=manifest)
        if destination.exists() or destination.is_symlink():
            raise FileExistsError()
        selected.rename(destination)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['backup','check','recover'])
    parser.add_argument('--snapshot')
    parser.add_argument('--destination',type=Path)
    args=parser.parse_args()
    repo=os.environ.get('RESTIC_REPOSITORY','')
    if not repo.startswith(('/','s3:','rclone:')) or not Path(os.environ.get('RESTIC_PASSWORD_FILE','')).is_absolute():
        parser.error('Choose an existing repository and an absolute local password file path')
    os.umask(0o077)
    if args.action=='backup':
        print('Workspace snapshot',backup())
    elif args.action=='check':
        restic('check','--read-data')
        print('Repository check passed')
    elif args.snapshot and args.destination:
        recover(args.snapshot,args.destination)
        print('Extracted and compared the logical workspace. Live data unchanged.')
    else:
        parser.error('Choose a snapshot and a new destination')


if __name__=='__main__':
    try:
        main()
    except (OSError,ValueError,sp.SubprocessError,IndexError,KeyError):
        raise SystemExit('Workspace operation failed. Check available space and repository access.') from None
