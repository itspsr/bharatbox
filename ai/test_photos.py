import unittest
from photos import group


class MatchTests(unittest.TestCase):
    def test_family_album_is_opt_in_and_scoped(self):
        from photos import album_scope
        from uuid import uuid4
        album = uuid4()
        photos = [{'albums': [str(album)]}, {'albums': [str(uuid4())]}, {}]
        self.assertEqual(album_scope(photos, album), photos[:1])
        self.assertEqual(album_scope(photos[1:], album), [])
        self.assertEqual(album_scope(photos, None), photos)
        archived = {'albums': [str(album)], 'archived': True}
        self.assertEqual(album_scope([archived], None), [])
        self.assertEqual(album_scope([archived], album), [archived])

    def test_watch_skips_unchanged_and_handles_removal(self):
        from photos import watch_batches
        photo = {'id': '1', 'name': 'a.jpg'}
        queue = iter([[photo], [photo], []])
        batches = watch_batches(lambda: next(queue), 60, lambda _: None)
        self.assertEqual(next(batches), [photo])
        self.assertEqual(next(batches), [])
        self.assertEqual(list(watch_batches(lambda: [], 0)), [[]])

    def test_similarity_and_duplicate(self):
        groups = []
        for v, name in [([1, 0], 'a'), ([5, 0], 'a'), ([3, 1], 'b'), ([0, 1], 'c'), ([0, 0], 'd')]:
            group(groups, v, name)
        self.assertEqual([members for _, members in groups], [{'a', 'b'}, {'c'}])

    def test_private_export(self):
        import json
        import tempfile
        from pathlib import Path
        from photos import export_people
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'people.json'
            export_people(path, [([1], {('b','private'), ('a','secret')}), ([2], {('c','other')})])
            self.assertEqual(json.loads(path.read_text()), {'groups': [['a', 'b']]})
            with self.assertRaises(FileExistsError):
                export_people(path, [])

    def test_private_search_export(self):
        import json
        import os
        import tempfile
        from pathlib import Path
        from uuid import uuid4
        from photos import export_search
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'matches.json'
            a, b, c, d = [str(uuid4()) for _ in range(4)]
            export_search(path, 'समुद्र', [(0.2, (a, 'a.jpg')), (0.9, (b, 'b.jpg')),
                                         (0.6, (c, 'c.jpg')), (0.5, (b, 'b.jpg')),
                                         (float('nan'), (d, 'secret.jpg'))], limit=3)
            self.assertEqual(json.loads(path.read_text()), {'query': 'समुद्र', 'ids': [b, c, a]})
            if os.name == 'posix':
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(FileExistsError):
                export_search(path, 'beach', [])
