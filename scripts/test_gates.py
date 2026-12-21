import json,unittest
from pathlib import Path
from scripts.gates import check,HUMAN

class Gates(unittest.TestCase):
    def setUp(self):
        self.data=json.loads(Path('release-gates.json').read_text())
        self.data['automated']=dict.fromkeys(self.data['automated'],True)
        self.data['human']=dict.fromkeys(HUMAN,False)

    def test_candidate_never_authorizes_promotion(self):
        self.assertFalse(check(self.data))
        self.assertEqual(check(self.data,True),HUMAN)

    def test_deleted_and_string_gates_block(self):
        self.data['human']['pi']='true'
        with self.assertRaises(ValueError):check(self.data,True)
        del self.data['human']['pi']
        with self.assertRaises(ValueError):check(self.data,True)

    def test_missing_evidence_blocks_candidate(self):
        for name in self.data['automated']:
            data={**self.data,'automated':dict(self.data['automated'],**{name:False})}
            self.assertIn(name,check(data))

    def test_promotion_surfaces(self):
        from scripts.release_status import update
        for lang in ('','hi','hinglish'):
            for page in (Path('docs',lang,'index.html'),Path('README'+('.'+lang if lang else '')+'.md')):
                rc=update(page.read_text(),False)
                final=update(rc,True)
                self.assertIn('Release Candidate',rc)
                if page.suffix=='.html':
                    self.assertNotIn('SHA256SUMS',rc)
                    self.assertIn('/releases/tag/v3.0.0-rc1',rc)
                else:
                    self.assertIn('/download/v3.0.0-rc1/SHA256SUMS',rc)
                self.assertIn('Stable',final)
                if page.suffix=='.html':
                    self.assertNotIn('SHA256SUMS',final)
                    self.assertIn('/releases/tag/v3.0.0',final)
                else:
                    self.assertIn('/download/v3.0.0/SHA256SUMS',final)
                self.assertNotIn('v3.0.0-rc1',final)
                self.assertEqual(final,update(final,True))

    def test_draft_inventory(self):
        from scripts.download_draft import inventory
        draft=dict(tag_name='test',draft=True,assets=[dict(id=42,name='test.apk')])
        self.assertEqual(inventory([draft],'test',{'test.apk'}),[('test.apk',42)])
        for invalid in ([],[draft,draft],[dict(draft,draft=False)],[dict(draft,assets=[])],[dict(draft,assets=draft['assets']*2)]):
            with self.assertRaises(ValueError):
                inventory(invalid,'test',{'test.apk'})

    def test_evidence_is_bound_to_revision_and_latest_run(self):
        from scripts.gate_evidence import generate
        sha='a'*40
        def run(i,name,**changes):
            return dict(dict(id=i,name=name,head_sha=sha,event='pull_request',status='completed',conclusion='success'),**changes)
        runs=[run(1,'CI'),run(2,'Flutter'),run(3,'Website checks')]
        record=generate(self.data,sha,runs)
        self.assertTrue(record['automated']['ci'])
        self.assertFalse(record['automated']['languages'])
        self.assertEqual(record['human'],self.data['human'])
        self.assertFalse(any(generate(self.data,'b'*40,runs)['automated'].values()))
        for change in ({'status':'in_progress'},{'conclusion':'failure'}):
            self.assertFalse(generate(self.data,sha,runs+[run(4,'CI',**change)])['automated']['ci'])

    def test_scanner_requires_real_git_revision(self):
        import subprocess
        from unittest.mock import patch
        from scripts.check_findings import is_public_commit
        sha=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
        finding={'type':'Hex High Entropy String'}
        def matches(value,extra=''):
            line=f'    "revision": "{value}",'+extra
            with patch.object(Path,'read_text',return_value=json.dumps({'evidence':{'revision':value}})):
                return is_public_commit('release-gates.json',finding,line)
        self.assertTrue(matches(sha))
        self.assertFalse(matches('0'*40))
        self.assertFalse(matches(sha,' extra'))
