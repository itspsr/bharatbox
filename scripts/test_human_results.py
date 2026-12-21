import json,subprocess,tempfile,unittest
from pathlib import Path
from scripts.human_results import parse,apply
from scripts.gates import HUMAN
TAG='v3.0.0-rc1'
EMPTY='# Human test results · '+TAG+'\n'+''.join(f'| {g} | | | | | pending | | |\n' for g in HUMAN)
PASS=EMPTY.replace('| | | | | pending | | |','| QA | 2025-01-01 | Lab | Restore | pass | https://example.org/test | |',1)

class Human(unittest.TestCase):
    def test_exact_evidence(self):
        self.assertEqual(sum(parse(PASS,TAG).values()),1)
        self.assertFalse(any(parse(PASS.replace(' pass ',' fail '),TAG).values()))
    def test_bad_records(self):
        for bad in [PASS.replace('https://example.org/test',''),PASS.replace('2025-01-01','invalid'),PASS.replace(TAG,'old'),PASS+PASS,PASS.replace(HUMAN[0],'bogus'),PASS.splitlines()[0]]:
            with self.assertRaises(ValueError):parse(bad,TAG)
    def test_only_committed(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            def git(*args):subprocess.run(['git','-c','user.name=Test','-c','user.email=test@example.org',*args],cwd=root,check=True,stdout=subprocess.DEVNULL)
            git('init','-q')
            doc=root/'human-test-results.md'
            doc.write_text(EMPTY)
            gates=root/'release-gates.json'
            original=json.loads(Path('release-gates.json').read_text())
            gates.write_text(json.dumps(original))
            git('add','.');git('commit','-qm','fixture')
            doc.write_text(PASS)
            with self.assertRaises(ValueError):apply(root,True)
            git('commit','-qam','test fixture')
            with self.assertRaises(ValueError):apply(root)
            self.assertEqual(apply(root,True),1)
            self.assertEqual(json.loads(gates.read_text())['automated'],original['automated'])
