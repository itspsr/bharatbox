import hashlib
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch
import zipfile
from scripts.takeout import stage, save_object

class TakeoutTest(unittest.TestCase):
    def test_multi_archive_dedup_sidecar_dates_and_path_safety(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            a,b=root/'a.zip',root/'b.zip'
            path='Takeout/Google Photos/Goa/Beach.jpg'
            with zipfile.ZipFile(a,'w') as z:
                z.writestr(path,b'synthetic photo')
                z.writestr('../../escape.jpg',b'never extract')
                link=zipfile.ZipInfo('link.jpg')
                link.create_system=3
                link.external_attr=(stat.S_IFLNK|0o777)<<16
                z.writestr(link,'../../bad')
            with zipfile.ZipFile(b,'w') as z:
                z.writestr(path+'.supplemental-metadata.json',json.dumps({'title':'Beach.jpg','photoTakenTime':{'timestamp':'1735689600'}}))
                z.writestr('Takeout/Google Photos/Family/copy.jpg',b'synthetic photo')
                z.writestr('Takeout/Google Photos/Family/movie.mp4',b'synthetic video')
            a_before,b_before=a.read_bytes(),b.read_bytes()
            destination=root/'stage'
            report=stage([a,b],destination)
            entries=[row for row in report['entries'] if row['status']=='staged']
            self.assertEqual(len(entries),3)
            beach=next(row for row in entries if row['source']==path)
            self.assertEqual(beach['captured_at'],'2025-01-01T00:00:00+00:00')
            self.assertEqual(beach['album'],'Takeout/Google Photos/Goa')
            self.assertEqual(len(list((destination/'objects').iterdir())),2)
            for row in entries:
                self.assertEqual(hashlib.sha256((destination/'objects'/row['hash']).read_bytes()).hexdigest(),row['hash'])
            self.assertEqual(sum(row['status']=='error' for row in report['entries']),2)
            self.assertFalse((root/'escape.jpg').exists())
            self.assertEqual(a.read_bytes(),a_before)
            self.assertEqual(b.read_bytes(),b_before)
            self.assertEqual(report,json.loads((destination/'manifest.json').read_text()))
            with patch('scripts.takeout.save_object',side_effect=AssertionError('must not recopy')):
                resumed=stage([a,b],destination)
                self.assertEqual(resumed,report)

    def test_interruption_and_corrupt_existing_object_not_overwritten(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            src=root/'a.zip'
            with zipfile.ZipFile(src,'w') as z:
                z.writestr('first.jpg',b'first')
                z.writestr('second.jpg',b'second')
            dest=root/'stage'
            attempts=[]
            def interrupted(*args):
                attempts.append(args[1].filename)
                if len(attempts)==2:
                    raise KeyboardInterrupt()
                return save_object(*args)
            with patch('scripts.takeout.save_object',interrupted):
                with self.assertRaises(KeyboardInterrupt):stage([src],dest)
            attempts.clear()
            def capture(*args):
                attempts.append(args[1].filename)
                return save_object(*args)
            with patch('scripts.takeout.save_object',capture):
                report=stage([src],dest)
            self.assertEqual(attempts,['second.jpg'])
            entries=report['entries']
            self.assertEqual([r['status'] for r in entries],['staged','staged'])
            object_path=dest/'objects'/entries[0]['hash']
            object_path.write_bytes(b'bad')
            report=stage([src],dest)
            self.assertEqual(report['entries'][0]['status'],'error')
            self.assertEqual(object_path.read_bytes(),b'bad')

    def test_refuses_existing_live_library_and_reports_bad_zip(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            bad=root/'broken.zip';bad.write_bytes(b'no zip')
            live=root/'live';live.mkdir();(live/'photos.sqlite').touch()
            with self.assertRaisesRegex(ValueError,'live library'):
                stage([bad],live/'new')
            self.assertFalse((live/'new').exists())
            report=stage([bad],root/'stage')
            self.assertEqual(len(report['archive_errors']),1)
            self.assertEqual(report['entries'],[])

    def test_import_recovers_after_lost_part_and_completion_receipts(self):
        from scripts.takeout_import import ingest, PART
        from uuid import uuid4
        from contextlib import redirect_stdout
        import io
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            content=b'A'*(PART+17)
            digest=hashlib.sha256(content).hexdigest()
            archives=[root/'one.zip', root/'two.zip']
            for index,path in enumerate(archives):
                with zipfile.ZipFile(path,'w') as z:
                    z.writestr(f'Album{index}/shot.jpg',content)
                    z.writestr(f'Album{index}/shot.jpg.json',json.dumps(dict(
                        title='shot.jpg', photoTakenTime=dict(timestamp='1704067200'))))
            original=[hashlib.file_digest(io.BytesIO(p.read_bytes()),'sha256').hexdigest() for p in archives]
            folder=root/'stage'
            stage(archives+[archives[0]],folder)
            upload=dict(id=str(uuid4()),partBytes=PART,parts=[])
            parts={}
            albums=set()
            starts=[]
            receipts=[]
            def api(path,body=None,method='POST',backup=False):
                if path=='photos/takeout':
                    self.assertEqual(body['digest'],digest)
                    self.assertEqual(body['capturedAt'],'2024-01-01T00:00:00.000Z')
                    if not receipts:
                        return {'needsUpload':True}
                    albums.add(body['album'])
                    return {'id':receipts[0]}
                if path=='drive/uploads':
                    if method=='GET':
                        return [upload] if starts else []
                    starts.append(body)
                    upload.update(body)
                    return upload
                if path.endswith('/complete'):
                    self.assertTrue(backup)
                    self.assertEqual(parts[1]+parts[2],content)
                    receipts.append(str(uuid4()))
                    raise ConnectionError('Lost completion receipt')
                number=int(path.split('/')[-1])
                self.assertEqual(method,'PUT')
                self.assertNotIn(number,parts)
                parts[number]=body
                upload['parts'].append(dict(number=number,sha256=hashlib.sha256(body).hexdigest()))
                if number==1:
                    raise ConnectionError('Lost first chunk receipt')
            with redirect_stdout(io.StringIO()):
                self.assertEqual([ingest(api,folder) for _ in range(4)],[1,1,0,0])
                self.assertEqual(len(starts),1)
                self.assertEqual(len(receipts),1)
                self.assertEqual(albums,{'Album0','Album1'})
                self.assertEqual((folder/'objects'/digest).read_bytes(),content)
                self.assertEqual(original,[hashlib.sha256(p.read_bytes()).hexdigest() for p in archives])
                (folder/'objects'/digest).write_bytes(b'B'*len(content))
                self.assertEqual(ingest(api,folder),2)

    def test_untrusted_import_destinations_rejected(self):
        from scripts.takeout_import import Server
        for address in ('http://example.com','https://user@example.org','https://example.org/redirect'):
            with self.assertRaises(ValueError):
                Server(address)
