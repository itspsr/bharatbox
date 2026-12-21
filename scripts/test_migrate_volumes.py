import os,tempfile,unittest,json
from pathlib import Path
from scripts.migrate_volumes import migrate,VERSIONS

class Upgrade(unittest.TestCase):
    def fixture(self,version,fault):
        with tempfile.TemporaryDirectory() as temp:
            archive=Path(temp)/'copy'
            key=Path(temp)/'fixture'
            key.write_text(os.urandom(32).hex())
            state={'old':{'db':{'version':version,'owner':'sample'},'objects':['photo','vault']}}
            events=[]
            def run(cmd,project):
                if cmd[0]=='bash':
                    if cmd[2]=='backup':archive.write_text(json.dumps(state[project]))
                    else:state[project]=json.loads(archive.read_text())
                elif cmd[0]=='docker' and cmd[1]=='compose':
                    op=cmd[4]
                    if op=='ps':
                        if project not in state:return ''
                        if project=='new' and fault=='missing':return 'db'
                        return 'db\nstorage\nredis\napi\nworker\nweb'
                    events.append((project,op))
                    if op=='up' and fault=='boot':raise RuntimeError()
                return ''
            args=('old','new',version,archive,key)
            self.assertEqual(migrate(*args,True,run),'ready for cold copy')
            self.assertFalse(events)
            if fault:
                with self.assertRaises(RuntimeError if fault=='boot' else ValueError):migrate(*args,False,run)
                self.assertEqual(events[-2:],[('new','stop'),('old','start')])
            else:
                self.assertEqual(migrate(*args,False,run),'upgraded')
                self.assertEqual(migrate(*args,False,run),'already upgraded')
                archive.write_bytes(b'damaged')
                with self.assertRaisesRegex(ValueError,'archive has changed'):migrate(*args,False,run)
            self.assertEqual(state['old'],state['new'])
    def test_copy(self):
        for v in VERSIONS:
            with self.subTest(version=v):self.fixture(v,False)
    def test_rollback(self):
        for v in VERSIONS:
            with self.subTest(version=v):self.fixture(v,'boot')

    def test_incomplete_start_rolls_back(self):
        self.fixture('2.3','missing')

    def test_invalid_recovery_file_never_stops_source(self):
        with tempfile.TemporaryDirectory() as temp:
            key=Path(temp)/'invalid'
            key.touch()
            with self.assertRaisesRegex(ValueError,'Invalid recovery'):
                migrate('old','new','2.0',Path(temp)/'copy',key,False,lambda *_:self.fail())
