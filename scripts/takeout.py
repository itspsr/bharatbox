"""Prepare Google Photos Takeout ZIPs for manual later import, never into a live library.

Original archives are opened read-only. The private staging folder contains
content-addressed objects, a restartable SQLite journal and a JSON manifest.
This command does not create BharatBox accounts, albums, or live photo rows.
"""
import argparse
from collections import defaultdict
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sqlite3
import stat
import tempfile
import zipfile

MEDIA={'.jpg','.jpeg','.png','.webp','.gif','.heic','.heif','.tif','.tiff','.bmp','.dng','.raw','.arw','.cr2','.nef','.mp4','.mov','.m4v','.avi','.mkv','.webm','.3gp','.mts'}
BLOCK=1024*1024


def member_path(info):
    name=info.orig_filename
    path=PurePosixPath(name)
    mode=stat.S_IFMT(info.external_attr>>16)
    if (not name or name.startswith('/') or '\\' in name or '\0' in name or ':' in name or
            any(p in ('','..','.') for p in name.rstrip('/').split('/')) or
            mode not in (0,stat.S_IFREG,stat.S_IFDIR)):
        raise ValueError('Unsafe or unsupported archive entry')
    return path


def captured_at(metadata):
    for key in ('photoTakenTime','creationTime'):
        try:
            timestamp=int(metadata[key]['timestamp'])
            return datetime.fromtimestamp(timestamp,timezone.utc).isoformat()
        except (KeyError,TypeError,ValueError,OverflowError,OSError):
            pass
    return None


def archive_hash(path):
    if not path.is_file() or path.is_symlink():
        raise ValueError('Choose a regular ZIP file')
    with path.open('rb') as src:
        return hashlib.file_digest(src,'sha256').hexdigest()


def folder_setup(destination):
    if destination.is_symlink():
        raise ValueError('Choose a separate staging folder')
    destination=destination.resolve()
    for ancestor in (destination,*destination.parents):
        if ancestor.name=='bharatbox_data' or any((ancestor/name).exists() for name in ('photos.sqlite','volume.id','.minio.sys')):
            raise ValueError('Do not stage inside a live library')
    destination.mkdir(mode=0o700,parents=True,exist_ok=True)
    database=destination/'takeout.sqlite'
    if database.is_symlink() or (not database.exists() and any(destination.iterdir())):
        raise ValueError('Use a new empty folder or a previous Takeout stage')
    if database.exists() and not database.is_file():
        raise ValueError('Invalid staging database')
    existed=database.exists()
    db=sqlite3.connect(database,timeout=30)
    try:
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('PRAGMA synchronous=FULL')
        if db.execute('PRAGMA integrity_check').fetchone()!=('ok',):
            raise ValueError('Staging journal damaged')
        if existed and db.execute('PRAGMA application_id').fetchone()[0]!=0x4242544f:
            raise ValueError('Not a Takeout staging journal')
        tables={row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if tables and tables!={'entries'}:
            raise ValueError('Not a Takeout staging journal')
        db.execute('''CREATE TABLE IF NOT EXISTS entries(
            archive TEXT NOT NULL, position INTEGER NOT NULL, archive_name TEXT NOT NULL,
            source TEXT NOT NULL, hash TEXT, size INTEGER, captured_at TEXT, zip_date TEXT,
            album TEXT, status TEXT NOT NULL, error TEXT, PRIMARY KEY(archive,position))''')
        db.execute('PRAGMA application_id=1111643215') # BBTO
        db.commit()
        objects=destination/'objects'
        if objects.is_symlink():
            raise ValueError('Invalid object folder')
        objects.mkdir(mode=0o700,exist_ok=True)
        if not objects.is_dir():
            raise ValueError('Invalid object folder')
        return destination,objects,db
    except BaseException:
        db.close()
        raise


def verify_object(path,size,digest):
    if path.is_symlink() or not path.is_file() or path.stat().st_size!=size:
        return False
    with path.open('rb') as existing:
        return hashlib.file_digest(existing,'sha256').hexdigest()==digest


def read_sidecars(zips):
    """Match explicit paths first, then a unique title in the same archive folder."""
    exact=defaultdict(list)
    titles=defaultdict(list)
    errors={}
    for archive_id,_,z in zips:
        for pos,info in enumerate(z.infolist()):
            try:
                path=member_path(info)
                if info.is_dir() or path.suffix.lower()!='.json':
                    continue
                if info.file_size>BLOCK:
                    raise ValueError('Metadata sidecar too large')
                with z.open(info) as handle:
                    data=json.loads(handle.read(BLOCK+1))
                if not isinstance(data,dict) or not isinstance(data.get('title'),str):
                    continue # Album settings and unrelated JSON are not media sidecars.
                if 'photoTakenTime' not in data and 'creationTime' not in data:
                    continue
                title=data['title']
                if PurePosixPath(title).name!=title or '\\' in title:
                    raise ValueError('Unsafe sidecar title')
                literal=re.sub(r'(?:\.supplemental-metadata)?\.json$','',path.name,flags=re.I)
                exact[(str(path.parent/literal),archive_id)].append(data)
                titles[(str(path.parent/title),archive_id)].append(data)
            except (ValueError,OSError,RuntimeError,zipfile.BadZipFile) as error:
                errors[(archive_id,pos)]=str(error)
    cross_exact=defaultdict(list)
    cross_titles=defaultdict(list)
    for (path,_),items in exact.items():cross_exact[path].extend(items)
    for (path,_),items in titles.items():cross_titles[path].extend(items)
    def metadata(path,archive_id):
        key=str(path)
        # Prefer one unambiguous match in the same archive; allow cross-ZIP
        # sidecars only when their metadata agrees, never guess ambiguous titles.
        for candidates in (exact.get((key,archive_id),[]),titles.get((key,archive_id),[]),
                           cross_exact.get(key,[]),cross_titles.get(key,[])):
            if candidates:
                canonical={json.dumps(d,sort_keys=True) for d in candidates}
                if len(canonical)==1:
                    return candidates[0],None
                return {},'Ambiguous metadata; capture date not inferred'
        return {},'No matching metadata sidecar'
    return metadata,errors


def save_object(z,info,objects):
    if info.file_size>shutil.disk_usage(objects).free-16*BLOCK:
        raise OSError('Insufficient free space for staging this entry')
    fd,name=tempfile.mkstemp(prefix='.takeout-',suffix='.part',dir=objects)
    part=Path(name)
    sha=hashlib.sha256()
    count=0
    try:
        with os.fdopen(fd,'wb') as sink,z.open(info) as source:
            for chunk in iter(lambda:source.read(BLOCK),b''):
                count+=len(chunk)
                if count>info.file_size:
                    raise ValueError('Archive entry size mismatch')
                sha.update(chunk)
                sink.write(chunk)
            sink.flush()
            os.fsync(sink.fileno())
        if count!=info.file_size:
            raise ValueError('Archive entry size mismatch')
        digest=sha.hexdigest()
        target=objects/digest
        if target.exists() or target.is_symlink():
            if not verify_object(target,count,digest):
                raise ValueError('Existing staged object damaged; use a new stage')
        elif os.name=='nt':
            os.rename(part,target)
        else:
            # Never overwrite a previously staged object. A filesystem lacking
            # hard-link support should use another staging folder.
            os.link(part,target)
            flags=os.O_RDONLY|getattr(os,'O_DIRECTORY',0)
            directory=os.open(objects,flags)
            try:os.fsync(directory)
            finally:os.close(directory)
        return digest,count
    finally:
        part.unlink(missing_ok=True)


def stage(archives,destination):
    from contextlib import ExitStack
    destination=Path(destination)
    archive_paths=[Path(a).absolute() for a in archives]
    if any(a.resolve().is_relative_to(destination.resolve()) for a in archive_paths):
        raise ValueError('Keep source archives outside the staging folder')
    destination,objects,db=folder_setup(destination)
    try:
        with ExitStack() as stack:
            zips=[]
            archive_errors=[]
            for path in archive_paths:
                try:
                    identity=archive_hash(path)
                    zips.append((identity,path,stack.enter_context(zipfile.ZipFile(path,'r'))))
                except (OSError,ValueError,zipfile.BadZipFile) as error:
                    archive_errors.append({'archive':path.name,'error':str(error)})
            metadata,sidecar_errors=read_sidecars(zips)
            for identity,archive,z in zips:
                for pos,info in enumerate(z.infolist()):
                    if info.is_dir():
                        try:member_path(info)
                        except ValueError:pass
                        else:continue
                    db.execute('BEGIN IMMEDIATE')
                    try:
                        row=db.execute('SELECT hash,size,status FROM entries WHERE archive=? AND position=?',(identity,pos)).fetchone()
                        if row and row[2]=='staged' and re.fullmatch('[0-9a-f]{64}',row[0] or '') and verify_object(objects/row[0],row[1],row[0]):
                            # Bytes already staged on an earlier run; metadata may
                            # now be available in an additional archive.
                            path=member_path(info)
                            data,warning=metadata(path,identity)
                            db.execute('UPDATE entries SET captured_at=?,error=? WHERE archive=? AND position=?',(captured_at(data),warning,identity,pos))
                            db.commit()
                            continue
                        values=[identity,pos,archive.name,info.orig_filename,None,None,None,None,None,'skipped',None]
                        try:
                            path=member_path(info)
                            if (identity,pos) in sidecar_errors:
                                raise ValueError(sidecar_errors[(identity,pos)])
                            if path.suffix.lower() in MEDIA:
                                data,warning=metadata(path,identity)
                                digest,size=save_object(z,info,objects)
                                values[4:]=[digest,size,captured_at(data),datetime(*info.date_time).isoformat(),str(path.parent),'staged',warning]
                        except (OSError,ValueError,RuntimeError,zipfile.BadZipFile) as error:
                            values[9:]=['error',str(error)]
                        db.execute('INSERT OR REPLACE INTO entries VALUES(?,?,?,?,?,?,?,?,?,?,?)',values)
                        db.commit()
                    except BaseException:
                        db.rollback()
                        raise
            db.row_factory=sqlite3.Row
            rows=[dict(row) for row in db.execute('SELECT * FROM entries ORDER BY archive,position')]
            report={'mode':'staged only; no live library changes','entries':rows,'archive_errors':archive_errors}
            # Atomic report replacement, not the authoritative resume journal.
            with tempfile.NamedTemporaryFile('w',prefix='.report-',dir=destination,delete=False,encoding='utf8') as handle:
                pending=Path(handle.name)
                try:
                    json.dump(report,handle,ensure_ascii=False,indent=2)
                    handle.flush();os.fsync(handle.fileno())
                except BaseException:
                    pending.unlink(missing_ok=True)
                    raise
            try:os.replace(pending,destination/'manifest.json')
            finally:pending.unlink(missing_ok=True)
            return report
    finally:
        db.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage',required=True,type=Path)
    parser.add_argument('archives',nargs='+',type=Path)
    args=parser.parse_args()
    report=stage(args.archives,args.stage)
    staged=sum(row['status']=='staged' for row in report['entries'])
    errors=sum(row['status']=='error' for row in report['entries'])+len(report['archive_errors'])
    print(f'{staged} staged entries, {errors} errors; review manifest.json before any later import.')
    return int(errors>0)

if __name__=='__main__':
    raise SystemExit(main())
