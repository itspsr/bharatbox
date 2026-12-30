import tempfile
import unittest
from uuid import uuid4
from local_index import database,private_path,rank,sync,unit


class IndexTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=tmp.name
        self.owner=str(uuid4())
        self.path=private_path(self.root,'http://localhost:8080',self.owner)
        self.db=database(self.path)
        self.addCleanup(self.db.close)
        self.entries=[dict(id=str(uuid4()),version=str(uuid4()),media='photo',archived=False) for _ in range(2)]

    def fetch(self,cursor):
        start=0 if cursor is None else 1
        return dict(items=self.entries[start:start+1],next=None if start else 'next')

    def test_partial_commit_retry_and_prune(self):
        first,second=self.entries
        def fail(uid,version):
            if uid==second['id']:
                raise InterruptedError()
            return 'Car insurance',[3,4]
        with self.assertRaises(InterruptedError):
            sync(self.db,self.fetch,fail,'a')
        self.db.close()
        self.db=database(self.path)
        self.addCleanup(self.db.close)
        def infer(uid,version):
            return 'Goa trip 2025',[1,0]
        self.assertEqual(sync(self.db,self.fetch,infer,'a'),(2,1))
        self.assertEqual(rank(self.db,'गाड़ी का बीमा')[0][1][0],first['id'])
        self.assertEqual(rank(self.db,'gaadi ka insurence')[0][1][0],first['id'])
        self.assertEqual(rank(self.db,'', [1,0])[0][1][0],second['id'])
        self.assertFalse(rank(self.db,'unrelated'))
        self.assertEqual(sync(self.db,self.fetch,infer,'a'),(2,0))
        self.assertEqual(sync(self.db,self.fetch,infer,'b'),(2,2))
        first['archived']=True
        second['version']=str(uuid4())
        self.assertEqual(sync(self.db,self.fetch,infer,'b'),(1,1))
        self.assertEqual(len(rank(self.db,'गोवा')),1)
        self.entries.clear()
        sync(self.db,self.fetch,infer,'b')
        self.assertFalse(rank(self.db,'गोवा'))

    def test_scope_and_invalid_vectors(self):
        self.assertNotEqual(self.path,private_path(self.root,'http://localhost:8080',uuid4()))
        self.assertNotEqual(self.path,private_path(self.root,'https://example.org',self.owner))
        for value in [0,float('nan'),float('inf')]:
            with self.assertRaises(ValueError):
                unit([value])
