"""Copy new files both ways between a dedicated folder and Pocket's Shared/Desktop."""
import argparse
import getpass
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import time
from urllib.parse import quote, urlsplit
from contextlib import contextmanager


@contextmanager
def connect(link, route, source=None, name=None):
    url = urlsplit(link)
    if (url.scheme != 'http' or not url.port or url.username or url.query or url.fragment
            or not re.fullmatch(r'/[\w-]{32}', url.path)
            or not any(ipaddress.ip_address(url.hostname) in ipaddress.ip_network(net)
                       for net in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'))):
        raise ValueError('Use the private Wi-Fi file access link from Pocket')
    conn = http.client.HTTPConnection(url.hostname, url.port, timeout=120)
    try:
        headers = {} if source is None else {
            'X-Pocket-Name': quote('Desktop/' + name, safe=''),
            'Content-Length': str(os.fstat(source.fileno()).st_size)}
        conn.request('GET' if source is None else 'POST', url.path + route, source, headers)
        with conn.getresponse() as response:
            if response.status == 202:
                raise IOError('Saved on primary but second copy failed. Check the receiving phone.')
            if response.status not in (200, 201):
                raise IOError(f'Pocket returned {response.status}. Check storage and session.')
            yield response
    finally:
        conn.close()


def valid(name):
    parts = name.split('/')
    return len(parts) <= 23 and all(
        p and p.strip() == p and not p.startswith('.') and not p.endswith('.')
        and len(p.encode()) <= 180 and not re.search(r'[\\:*?"<>|\x00-\x1f]', p)
        and not re.match(r'^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)', p, re.I)
        for p in parts)


def sync(root, request, apply=False):
    root = root.resolve(strict=True)
    with request('/list') as result:
        items = json.load(result)['files']
    prefix = 'Shared/Desktop/'
    remote = {}
    for item in items:
        if not item['name'].startswith(prefix):
            continue
        name = item['name'][len(prefix):]
        if not valid(name) or not re.fullmatch('[a-f0-9]{64}', item['id']):
            raise ValueError('Unsupported remote path')
        remote[name] = item
    local = {}
    for path in root.rglob('*'):
        name = path.relative_to(root).as_posix()
        if valid(name) and path.is_file() and path.resolve() == path:
            local[name] = path
    for name in sorted(local.keys() | remote.keys()):
        if name in local and name in remote:
            if local[name].stat().st_size != remote[name]['size']:
                print('Conflict, kept both originals:', name)
            continue
        if name in local:
            if not 0 < local[name].stat().st_size <= 536870912:
                print('Skipped size:', name)
                continue
            print('Upload', name)
            if apply:
                with local[name].open('rb') as stream, request('/upload', stream, name):
                    pass
            continue
        target = root / name
        size = remote[name]['size']
        if target.resolve() != target or target.exists() or not 0 < size <= 536870912:
            print('Skipped', name)
            continue
        print('Download', name)
        if not apply:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        with request('/item/' + remote[name]['id']) as response:
            with tempfile.NamedTemporaryFile(dir=target.parent, prefix='.pocket-', delete=False) as out:
                stage = Path(out.name)
                try:
                    if int(response.getheader('Content-Length', -1)) != size:
                        raise IOError('Unexpected size')
                    shutil.copyfileobj(response, out)
                    if out.tell() != size:
                        raise IOError('Incomplete download')
                    out.close()
                    os.link(stage, target)
                finally:
                    out.close()
                    stage.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--apply', action='store_true', help='Copy files. Default only lists changes.')
    parser.add_argument('--watch', action='store_true', help='Repeat every minute until Ctrl+C or disconnect.')
    args = parser.parse_args()
    if not args.folder.is_dir():
        parser.error('Choose a dedicated existing directory')
    link = getpass.getpass('Pocket browser link (trusted Wi-Fi only, plain HTTP): ').strip()
    while True:
        sync(args.folder, lambda *a: connect(link, *a), args.apply)
        if not args.watch:
            break
        time.sleep(60)
