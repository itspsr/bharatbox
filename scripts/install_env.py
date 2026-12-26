"""Create a private local configuration once; never print or replace credentials."""
import os
from pathlib import Path
import secrets
import sys
import stat
from urllib.parse import urlsplit

def storage_paths(db_path, data_path):
    if not db_path and not data_path:
        return {}
    if not db_path or not data_path:
        raise ValueError('Choose both storage directories')
    result={}
    for name, raw in (('BB_DB_PATH',db_path),('BB_DATA_PATH',data_path)):
        if any(c in raw for c in '\r\n\0$#\'"\\'):
            raise ValueError('Choose a simple absolute directory path')
        p=Path(raw)
        if not p.is_absolute() or p.is_symlink() or not p.is_dir():
            raise ValueError('Choose an existing absolute directory')
        resolved=p.resolve()
        if resolved == Path(resolved.anchor) or resolved.is_relative_to(Path.cwd().resolve()):
            raise ValueError('Choose an external data directory')
        result[name]=str(resolved)
    db,data=map(Path,result.values())
    if db.is_relative_to(data) or data.is_relative_to(db):
        raise ValueError('Choose distinct, non-nested storage directories')
    return result

def configure(path, origin, mode, domain, existing, db_path='', data_path=''):
    mounts=storage_paths(db_path,data_path)
    current=Path(path)
    parsed=urlsplit(origin)
    if mode not in ('local','caddy','tailscale') or parsed.scheme not in ('http','https') or not parsed.hostname or parsed.path or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError('Invalid setup URL')
    if any(c in origin+domain for c in '\r\n\0 \t$#\"\''):
        raise ValueError('Invalid setup URL')
    flags=os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)
    if current.exists() or current.is_symlink():
        if current.is_symlink() or not current.is_file():
            raise ValueError('Choose a regular .env file')
        fd=os.open(current,flags)
        try:
            info=os.fstat(fd)
            if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1:
                raise ValueError('Choose a private .env file')
            os.fchmod(fd,0o600)
            with os.fdopen(os.dup(fd),'r',encoding='utf-8') as handle:
                content=handle.read()
            values=[line.split('=',1)[1].strip().strip('"\'') for line in content.splitlines() if line.startswith('PUBLIC_ORIGIN=')]
            if values != [origin]:
                raise ValueError('Existing .env has a different or missing PUBLIC_ORIGIN. Review it locally before rerunning.')
            for key in ('BB_DB_PATH','BB_DATA_PATH'):
                actual=[line.split('=',1)[1].strip().strip('"\'') for line in content.splitlines() if line.startswith(key+'=')]
                if actual != ([mounts[key]] if key in mounts else []):
                    raise ValueError('Existing storage configuration differs; use the original locations.')
        finally: os.close(fd)
        return False
    if mounts and (existing or any(any(Path(folder).iterdir()) for folder in mounts.values())):
        raise ValueError('Separate storage is only for a fresh project and empty directories.')
    fields={'PUBLIC_ORIGIN':origin,'BHARATBOX_RESTART':'unless-stopped'}
    fields.update({key:"'"+value+"'" for key,value in mounts.items()})
    if mode=='caddy': fields['BB_DOMAIN']=domain
    for name in ('DB_PASSWORD','S3_PASSWORD','AUTH_ENCRYPTION_KEY'):
        fields[name]='' if existing else secrets.token_hex(32)
    fd=os.open(current,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as handle:
        handle.write(''.join(f'{key}={value}\n' for key,value in fields.items()))
        handle.flush(); os.fsync(handle.fileno())
    return True

if __name__=='__main__':
    try:
        configure('.env',sys.argv[1],sys.argv[2],sys.argv[3],sys.argv[4]=='1',*(sys.argv[5:7]))
    except (OSError,ValueError):
        sys.exit('Could not create or reuse the private configuration. Review the install guide; no credentials were printed.')
