"""Desktop helpers. Use only explicitly selected, previously enrolled volumes."""
from pathlib import Path
import json
import re
import subprocess
import time
from urllib.request import build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.error import HTTPError

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def private_server():
    client=build_opener(ProxyHandler({}),NoRedirect())
    base='http://127.0.0.1:8080/api/'
    with client.open(base+'health',timeout=4) as response:
        if response.status!=200:
            return False
    try:
        client.open(base+'drive/items',timeout=4).close()
    except HTTPError as err:
        return err.code==401
    return False

def ts(*args):
    return subprocess.run(['tailscale',*args],check=True,timeout=12,capture_output=True,text=True).stdout

def remote(action):
    info=json.loads(ts('status','--json'))
    domain=info['Self']['DNSName'].rstrip('.')
    if info['BackendState']!='Running' or not re.fullmatch(r'[a-z0-9.-]+\.ts\.net',domain):
        raise ValueError('Pehle dono devices par Tailscale login karo.')
    config=json.loads(ts('serve','status','--json') or '{}') or {}
    web=config.get('Web') or {}
    route=web.get(domain+':443',{}).get('Handlers',{}).get('/',{})
    active=route.get('Proxy','').rstrip('/')=='http://127.0.0.1:8080'
    if any((config.get('AllowFunnel') or {}).values()):
        raise ValueError('Public sharing on hai. Pehle use band karo.')
    if action=='status':
        return 'https://'+domain if active else 'Private sharing off'
    if action=='on':
        if web or config.get('TCP') or config.get('Services'):
            raise ValueError('Existing sharing ko change nahi kiya.')
        if not private_server():
            raise ValueError('Login check failed. Sharing off hai.')
        ts('serve','--bg','http://127.0.0.1:8080')
    elif action=='off':
        if not active or len(web)!=1 or len(web[domain+':443']['Handlers'])!=1:
            raise ValueError('BharatBox ka alag route nahi mila.')
        ts('serve','--https=443','off')
    return remote('status')

def backup(source,drive,expected,restore_to=None):
    from scripts.mirror import mirror,repository,restore
    data,disk=Path(source),Path(drive)
    if restore_to:
        cmd=repository(data,disk,expected)
        records=json.loads(subprocess.check_output(cmd+['snapshots','--tag','portable','--json'],stderr=subprocess.DEVNULL))
        if not records:
            raise ValueError('Snapshot nahi mila')
        snapshot=max(records,key=lambda row:row['time'])['id']
        restore(data,disk,expected,Path(restore_to)/'BharatBox-restored',snapshot)
        return 'Restore ho gaya · sample file kholo'
    mirror(data,disk,expected)
    return 'Last backup · '+time.strftime('%d %b %Y %H:%M')

def alarm(free,total,health,temp):
    if str(health).lower() in ('failed','failing','unhealthy','warning') or (isinstance(temp,(int,float)) and temp>=55):
        return 'Hard drive mein problem lag rahi hai, backup abhi lo. '
    if free<max(2**30,total//20):
        return 'Jagah bahut kam hai. '
    return ''

def mounted(drive):
    return bool(drive) and Path(drive).is_mount() and (Path(drive)/'.bharatbox-drive.json').is_file()

def safe_backup(*args):
    try:
        return backup(*args)
    except (OSError,ValueError,KeyError,subprocess.SubprocessError) as exc:
        raise ValueError('Drive, backup password aur folder check karo. Original files wahi hain.') from exc


def snapshots(source, drive, expected):
    from scripts.mirror import repository
    cmd=repository(Path(source),Path(drive),expected)
    records=json.loads(subprocess.check_output(cmd+['snapshots','--tag','portable','--json'],stderr=subprocess.DEVNULL))
    return sorted([(r['time'],r['id']) for r in records],reverse=True)


def selection(source,drive,expected,snapshot,query,folder=None,policy='skip',chosen=None,resume=False):
    """Preview or export from an isolated verified restore. Never modify the live database."""
    from scripts.mirror import snapshot_index
    if policy not in ('skip','both','overwrite'):
        raise ValueError('Conflict option check karo')
    if folder:
        dest=Path(folder).resolve(strict=True)
        if not dest.is_dir():
            raise ValueError('Alag folder chuno')
        for protected in (source,drive):
            if dest.is_relative_to(Path(protected).resolve()):
                raise ValueError('Alag folder chuno')
    with snapshot_index(source,drive,expected,snapshot) as (db,open_file):
        rows=[(key,name,size) for key,name,size in db.execute('SELECT hash,name,size FROM photos ORDER BY name,hash')
              if query.casefold() in name.casefold()]
        if not folder:
            return rows
        count=0
        for key,name,size in rows:
            if key not in (chosen or set()):
                continue
            clean=re.sub(r'[^\w .()-]','_',name)[:120].strip(' .')
            if not clean or not re.fullmatch('[0-9a-f]{64}',key) or not isinstance(size,int) or size<0:
                raise ValueError('File naam check karo')
            target=dest/clean
            if target.is_symlink() or target.is_dir():
                raise ValueError('Dusra folder chuno')
            if target.exists():
                if policy=='skip':
                    continue
                if policy=='both':
                    target=dest/(target.stem+'-'+key[:12]+target.suffix)
                    if target.exists() or target.is_symlink():
                        continue
            restore_file(lambda:open_file(key),target,key,size,policy=='overwrite',resume=resume)
            count+=1
        return f'{count} files restored · SHA-256 matched'


def restore_file(source,target,digest,size,overwrite=False,*,on_chunk=None,resume=True):
    """Use the verified source as the manifest and trust no partial bytes."""
    import hashlib,os,stat,tempfile
    if not re.fullmatch('[0-9a-f]{64}',digest) or not isinstance(size,int) or size<0:
        raise ValueError('Invalid recovery entry')
    part=target.with_name('.bb-recovery-'+digest+'.part')
    flags=os.O_RDWR|getattr(os,'O_BINARY',0)|getattr(os,'O_NOFOLLOW',0)
    if resume:
        try:
            fd=os.open(part,flags|os.O_CREAT|os.O_EXCL,0o600)
        except FileExistsError:
            meta=part.lstat()
            if not stat.S_ISREG(meta.st_mode) or meta.st_nlink!=1 or getattr(meta,'st_file_attributes',0)&0x400:
                raise ValueError('Choose a private folder without links')
            fd=os.open(part,flags)
    else:
        fd,name=tempfile.mkstemp(prefix='.bb-export-',suffix='.part',dir=target.parent)
        part=Path(name)
    block=1024*1024
    try:
        with os.fdopen(fd,'r+b',buffering=0) as out:
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(fd,msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
            meta=os.fstat(fd)
            if meta.st_nlink!=1 or not os.path.samestat(meta,part.lstat()) or meta.st_size>size:
                raise ValueError('Recovery file changed')
            # A dump must finish successfully before the final name is visible.
            # Already-written data is compared to the verified input, never trusted.
            with (source() if callable(source) else source.open('rb')) as original:
                offset=0
                while True:
                    data=original.read(block)
                    if not data:break
                    if offset+len(data)>size:
                        raise ValueError('Unexpected recovery size')
                    prior=out.read(len(data))
                    if prior!=data:
                        if prior and prior!=data[:len(prior)]:
                            raise ValueError('Partial copy damaged. Choose a new recovery folder.')
                        if out.write(data[len(prior):])!=len(data)-len(prior):
                            raise OSError('Short write')
                        os.fsync(fd)
                        if on_chunk:on_chunk(offset+len(prior),len(data)-len(prior))
                    offset+=len(data)
                out.seek(0)
                if offset!=size or hashlib.file_digest(out,'sha256').hexdigest()!=digest:
                    raise ValueError('Checksum failed. Original unchanged.')
            def publish():
                if not os.path.samestat(meta,part.lstat()) or part.lstat().st_nlink!=1 or target.is_symlink():
                    raise ValueError('Recovery file changed')
                if overwrite:
                    os.replace(part,target)
                elif os.name=='nt':
                    os.rename(part,target)
                else:
                    os.link(part,target)
                    part.unlink()
            if os.name!='nt':
                publish() # keep the advisory lock until publication
        if os.name=='nt':
            publish()
    finally:
        if not resume:
            part.unlink(missing_ok=True)
