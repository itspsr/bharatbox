import tempfile,unittest,json
from pathlib import Path
from scripts.migrate_volumes import migrate,VERSIONS

class Upgrade(unittest.TestCase):
    def fixture(self,version,fault):
        with tempfile.TemporaryDirectory() as temp:
            archive=Path(temp)/'copy'
            key=Path(temp)/'fixture'
            key.touch()
            state={'old':{'db':{'version':version,'owner':'sample'},'objects':['photo','vault']}}
            events=[]
            def run(cmd,project):
                if cmd[0]=='bash':
                    if cmd[2]=='backup':archive.write_text(json.dumps(state[project]))
                    else:state[project]=json.loads(archive.read_text())
                elif cmd[0]=='docker' and cmd[1]=='compose':
                    op=cmd[4]
                    if op=='ps':return 'id' if project in state else ''
                    events.append((project,op))
                    if op=='up' and fault:raise RuntimeError()
                return ''
            args=('old','new',version,archive,key)
            self.assertEqual(migrate(*args,True,run),'ready for cold copy')
            self.assertFalse(events)
            if fault:
                with self.assertRaises(RuntimeError):migrate(*args,False,run)
                self.assertEqual(events[-2:],[('new','stop'),('old','start')])
            else:
                self.assertEqual(migrate(*args,False,run),'upgraded')
                self.assertEqual(migrate(*args,False,run),'already upgraded')
            self.assertEqual(state['old'],state['new'])
    def test_copy(self):
        for v in VERSIONS:
            with self.subTest(version=v):self.fixture(v,False)
    def test_rollback(self):
        for v in VERSIONS:
            with self.subTest(version=v):self.fixture(v,True)
