import io
import json
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
import pocket_sync


class PocketTest(unittest.TestCase):
    def test_new_files_and_conflicts(self):
        sent = {}
        items = [{'name': 'Shared/Desktop/' + name, 'id': 'a'*64, 'size': 3}
                 for name in ('Pics/a.jpg', 'keep.txt')]

        @contextmanager
        def request(route, source=None, name=None):
            if route == '/list':
                yield io.StringIO(json.dumps({'files': items}))
            elif route == '/upload':
                sent[name] = source.read()
                yield None
            else:
                data = io.BytesIO(b'abc')
                data.getheader = lambda *args: 3
                yield data

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'keep.txt').write_bytes(b'original')
            (root / 'new.txt').write_bytes(b'new')
            pocket_sync.sync(root, request)
            self.assertFalse(sent)
            self.assertFalse((root / 'Pics').exists())
            pocket_sync.sync(root, request, True)
            self.assertEqual(sent, {'new.txt': b'new'})
            self.assertEqual((root / 'Pics/a.jpg').read_bytes(), b'abc')
            self.assertEqual((root / 'keep.txt').read_bytes(), b'original')

    def test_names(self):
        for path in ('../x', '/x', 'aux.txt', 'd:/file', '.private/x', 'a//b'):
            self.assertFalse(pocket_sync.valid(path))
        self.assertTrue(pocket_sync.valid('Trip/घर.jpg'))
