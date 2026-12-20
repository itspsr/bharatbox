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
