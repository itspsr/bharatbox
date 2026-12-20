from pathlib import Path
import hashlib,re,sys

def verify(folder):
    records={}
    for line in (folder/'SHA256SUMS').read_text().splitlines():
        match=re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9][A-Za-z0-9._-]*)',line)
        if not match or match[2] in records:
            raise ValueError('Invalid manifest')
        records[match[2]]=match[1]
    if set(records)!={f.name for f in folder.iterdir()}-{'SHA256SUMS'}:
        raise ValueError('Manifest mismatch')
    for suffix in ('.apk','.aab','.exe','windows-portable.zip','linux-x64-portable.zip','.deb','.AppImage','.dmg','.ipa','.img.xz','sbom.json','container.digest'):
        if not any(k.endswith(suffix) for k in records):
            raise ValueError('Missing '+suffix)
    for name,digest in records.items():
        if re.search('debug|unsigned|unnotarized',name,re.I):
            raise ValueError('Replace the candidate before promotion')
        path=folder/name
        if path.is_symlink() or not path.is_file():
            raise ValueError('Unexpected file')
        with path.open('rb') as handle:
            if hashlib.file_digest(handle,'sha256').hexdigest()!=digest:
                raise ValueError('Checksum mismatch')

if __name__=='__main__':
    verify(Path(sys.argv[1]))
