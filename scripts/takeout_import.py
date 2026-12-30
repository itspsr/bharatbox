"""Import verified staged photos using the signed-in full server's Drive API."""
import argparse
from datetime import datetime, timezone
from getpass import GetPassWarning, getpass
import warnings
import hashlib
import http.client
import json
from pathlib import Path, PurePosixPath
import re
import sqlite3
from urllib.parse import urlsplit
from uuid import UUID

PART = 8 * 1024 * 1024
PHOTO_LIMIT = 4 * PART


class Server:
    def __init__(self, origin):
        parsed = urlsplit(origin)
        local = parsed.scheme == 'http' and parsed.hostname in ('127.0.0.1', 'localhost', '::1')
        if (not parsed.hostname or parsed.username is not None or parsed.path not in ('', '/')
                or parsed.query or parsed.fragment or (not local and parsed.scheme != 'https')):
            raise ValueError('Use a trusted HTTPS origin or loopback HTTP')
        self.origin = origin.rstrip('/')
        self.conn = (http.client.HTTPConnection if local else http.client.HTTPSConnection)(
            parsed.hostname, parsed.port, timeout=120)
        self.cookie = None

    def __call__(self, path, body=None, method='POST', backup=False):
        headers = {'Origin': self.origin}
        if self.cookie:
            headers['Cookie'] = self.cookie
        if backup:
            headers['X-BharatBox-Backup'] = '1'
        if isinstance(body, bytes):
            headers['Content-Type'] = 'application/octet-stream'
        elif body is not None:
            headers['Content-Type'] = 'application/json'
            body = json.dumps(body).encode()
        self.conn.request(method, '/api/' + path, body, headers)
        res = self.conn.getresponse()
        data = res.read()
        if not 200 <= res.status < 300:
            # Never print arbitrary server responses or follow redirects with credentials.
            raise RuntimeError(f'HTTP {res.status} on {path.split("/")[0]}')
        if path == 'auth/login':
            cookie = res.getheader('Set-Cookie', '').split(';')[0]
            if not re.fullmatch(r'bharatbox_session=[A-Za-z0-9_-]{43}', cookie):
                raise RuntimeError('No active session')
            self.cookie = cookie
        return json.loads(data) if data else None


def import_one(api, objects, entry):
    key, size, source, captured, album = entry
    suffix = PurePosixPath(source).suffix.lower()
    if suffix not in ('.jpg', '.jpeg', '.png', '.gif', '.webp') or not 0 < size <= PHOTO_LIMIT:
        raise ValueError('Outside Photos format or size limits, retained in staging')
    if not re.fullmatch('[0-9a-f]{64}', key):
        raise ValueError('Invalid staged identifier')
    file = objects / key
    if file.is_symlink() or not file.is_file() or file.stat().st_size != size:
        raise ValueError('Missing or damaged staged object')
    with file.open('rb') as handle:
        parts = [handle.read(PART) for _ in range((size+PART-1)//PART)]
        if handle.read(1):
            raise ValueError('Staged photo changed during import')
    actual = hashlib.sha256()
    for part in parts:
        actual.update(part)
    if actual.hexdigest() != key:
        raise ValueError('Damaged staged photo')
    checks = [hashlib.sha256(part).hexdigest() for part in parts]
    fingerprint = hashlib.sha256(''.join(checks).encode()).hexdigest()
    metadata = dict(fingerprint=fingerprint, digest=key, album=album if album != '.' else None)
    if captured:
        instant = datetime.fromisoformat(captured)
        if instant.tzinfo is None:
            raise ValueError('Capture date lacks timezone')
        metadata['capturedAt'] = instant.astimezone(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    result = api('photos/takeout', metadata)
    if result.get('needsUpload'):
        stem = re.sub(r'[\x00-\x1f\x7f]', '_', PurePosixPath(source).stem)[:40]
        name = f'{stem} (Takeout {key[:24]}){suffix}'
        pending = next((u for u in api('drive/uploads', method='GET')
                        if u['name'] == name and not u.get('parent_id') and not u.get('fileId')
                        and int(u['bytes']) == size), None)
        upload = pending or api('drive/uploads', {'name':name, 'bytes':size})
        if upload['partBytes'] != PART:
            raise RuntimeError('Unsupported server chunk size')
        path = 'drive/uploads/' + str(UUID(upload['id']))
        done = {p['number']:p['sha256'] for p in upload.get('parts', [])}
        for n, part in enumerate(parts, 1):
            if n in done:
                if done[n] != checks[n-1]:
                    raise ValueError('Pending part mismatch, retained for review')
            else:
                api(f'{path}/parts/{n}', part, 'PUT')
        api(path+'/complete', backup=True)
        result = api('photos/takeout', metadata)
    if not result.get('id'):
        raise RuntimeError('No verified photo receipt, check the Drive item')
    return result


def ingest(api, folder):
    database = folder/'takeout.sqlite'
    objects = folder/'objects'
    if folder.is_symlink() or objects.is_symlink() or database.is_symlink():
        raise ValueError('Use the original private stage')
    db = sqlite3.connect(database.resolve().as_uri()+'?mode=ro', uri=True)
    errors = 0
    try:
        db.execute('PRAGMA trusted_schema=OFF')
        if db.execute('PRAGMA application_id').fetchone()[0] != 0x4242544f:
            raise ValueError('Unknown journal')
        rows = db.execute("""SELECT hash,size,source,captured_at,album,error,archive_name,position
            FROM entries WHERE status='staged' ORDER BY captured_at IS NULL,archive,position""")
        for i, row in enumerate(rows, 1):
            label = f'{i} {ascii(row[6])} entry {row[7]}'
            try:
                receipt = import_one(api, objects, row[:5])
                warning = 'date conflict' if receipt.get('dateConflict') else row[5] or (
                    'invalid or missing date' if not row[3] else '')
                print(label, 'verified', ascii(warning), flush=True)
            except (ValueError, RuntimeError, OSError, http.client.HTTPException) as exc:
                errors += 1
                print(label, 'failed', ascii(str(exc)), flush=True)
                if isinstance(exc, (OSError, http.client.HTTPException)) or str(exc).startswith(('HTTP 401','HTTP 403','HTTP 429')):
                    break
    finally:
        db.close()
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage', required=True, type=Path)
    parser.add_argument('--server', required=True)
    args = parser.parse_args()
    api = Server(args.server)
    try:
        email = input('Destination account email: ').strip().lower()
        with warnings.catch_warnings():
            warnings.simplefilter('error', GetPassWarning)
            password = getpass('Password: ')
            code = getpass('Authenticator code if enabled (otherwise Enter): ')
        api('auth/login', dict(email=email, password=password, **({'code':code} if code else {})))
        if api('account', method='GET')['email'] != email:
            raise RuntimeError('Destination account mismatch')
        errors = ingest(api,args.stage)
        print(f'{errors} import errors. Review the staging manifest separately.')
        return int(errors != 0)
    finally:
        try:
            if api.cookie:
                api('auth/session',method='DELETE')
        finally:
            api.conn.close()


if __name__ == '__main__':
    raise SystemExit(main())
