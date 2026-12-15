"""Run only against the disposable local Compose stack in CI."""
import json
import tempfile
from pathlib import Path
from uuid import uuid4
from sync import client, sync

call = client('http://localhost:8080')
account = dict(email=str(uuid4())+'@example.test', password=str(uuid4()))
with call('auth/signup', 'POST', account):
    pass
with call('auth/session', 'DELETE'):
    pass
with call('auth/login', 'POST', account):
    pass
try:
    payload = b'BharatBox desktop sync'
    with call('drive/uploads', 'POST', dict(name='test.txt', bytes=len(payload))) as response:
        path = 'drive/uploads/'+json.load(response)['id']
    with call(path+'/parts/1', 'PUT', payload):
        pass
    with call(path+'/complete', 'POST'):
        pass
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        assert sync(call, None, folder) == 1
        assert next(folder.iterdir()).read_bytes() == payload
        assert sync(call, None, folder) == 0
finally:
    with call('auth/session', 'DELETE'):
        pass
