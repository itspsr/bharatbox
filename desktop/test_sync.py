import io
import json
from pathlib import Path
import tempfile
import unittest
from uuid import uuid4
from sync import sync, client


class SnapshotTest(unittest.TestCase):
    def test_sync(self):
        item = str(uuid4())
        version = str(uuid4())
        data = b'hello'

        def call(path):
            if path == 'drive/items':
                return io.BytesIO(json.dumps([dict(id=item, name='trip.jpg', kind='file')]).encode())
            if path.endswith('/versions'):
                return io.BytesIO(json.dumps([dict(id=version, current=True, bytes='5')]).encode())
            self.assertEqual(path, 'drive/files/'+item+'/versions/'+version)
            return io.BytesIO(data)

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            self.assertEqual(sync(call,None,folder),1)
            original = next(folder.iterdir())
            self.assertEqual(original.read_bytes(),data)
            original.write_bytes(b'local')
            self.assertEqual(sync(call,None,folder),0)
            version = str(uuid4())
            data = b'shortened'
            with self.assertRaises(ValueError):
                sync(call,None,folder)
            self.assertEqual(list(folder.iterdir()),[original])
            data = b'world'
            self.assertEqual(sync(call,None,folder),1)
            self.assertEqual(original.read_bytes(),b'local')

    def test_origin(self):
        with self.assertRaises(ValueError):
            client('http://example.org')
