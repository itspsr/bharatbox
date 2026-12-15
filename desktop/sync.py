"""One-way desktop snapshot sync for a single BharatBox Drive folder."""
import argparse
import getpass
import hashlib
import http.cookiejar
import json
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPCookieProcessor, HTTPRedirectHandler, Request
from uuid import UUID


class DirectOnly(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def client(origin):
    url = urlsplit(origin)
    if (not url.hostname or url.username is not None or url.path or url.query or url.fragment
            or (url.scheme != 'https' and origin != 'http://localhost:8080')):
        raise ValueError('Use your trusted HTTPS origin or http://localhost:8080')
    opener = build_opener(DirectOnly(), HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(path, method='GET', body=None):
        binary = isinstance(body, bytes)
        payload = body if binary or body is None else json.dumps(body).encode()
        req = Request(origin+'/api/'+path, data=payload, method=method,
                      headers={'Origin': origin, 'Content-Type': 'application/octet-stream' if binary else 'application/json'})
        return opener.open(req, timeout=60)
    return call


def sync(call, folder, destination):
    destination.mkdir(mode=0o700, parents=True, exist_ok=True)
    listing = 'drive/items' + ('?parent='+str(UUID(folder)) if folder else '')
    with call(listing) as response:
        items = json.load(response)
    saved = 0
    for item in items:
        if item['kind'] != 'file':
            continue
        versions = 'drive/files/'+str(UUID(item['id']))+'/versions'
        with call(versions) as response:
            current = next((v for v in json.load(response) if v['current']), None)
        if not current:
            raise ValueError('No current version for '+item['id'])
        version = str(UUID(current['id']))
        name = re.sub(r'[^\w .()-]', '_', item['name']).strip(' .')
        stem = Path(name).stem[:40] or 'file'
        suffix = Path(name).suffix[:12].rstrip(' .')
        output = destination / ('BB-'+stem+'-'+version+suffix)
        if output.is_symlink() or output.exists():
            if output.is_symlink() or not output.is_file() or output.stat().st_size != int(current['bytes']):
                print('Local conflict preserved:', output.name)
            continue
        with tempfile.NamedTemporaryFile(dir=destination, delete=False) as tmp:
            stage = Path(tmp.name)
        try:
            digest = hashlib.sha256()
            with call(versions+'/'+version) as source, stage.open('wb') as stream:
                while chunk := source.read(512*1024):
                    stream.write(chunk)
                    digest.update(chunk)
            if stage.stat().st_size != int(current['bytes']):
                raise ValueError('Incomplete download')
            os.link(stage, output)
            print('Saved', output.name, digest.hexdigest())
            saved += 1
        finally:
            stage.unlink(missing_ok=True)
    return saved


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origin')
    parser.add_argument('destination', type=Path)
    parser.add_argument('--folder', help='Drive folder UUID, default is Drive root')
    parser.add_argument('--interval', type=int, default=0)
    args = parser.parse_args()
    if args.interval and args.interval < 60:
        parser.error('Use at least 60 seconds')
    call = client(args.origin)
    login = dict(email=input('Account email: '), password=getpass.getpass(),
                 code=getpass.getpass('TOTP if enabled: '))
    with call('auth/login', 'POST', login):
        del login
    try:
        while True:
            print('New versions:', sync(call, args.folder, args.destination))
            if not args.interval:
                break
            time.sleep(args.interval)
    finally:
        with call('auth/session', 'DELETE'):
            pass


if __name__ == '__main__':
    main()
