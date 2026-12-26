import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
from scripts.backup.retention import maintain

class Retention(unittest.TestCase):
    def test_preview_and_explicit_apply_never_prune(self):
        commands=[]
        def restic(args,stderr):
            commands.append(args)
            return json.dumps([{'remove':[{'id':'synthetic'}]}]).encode() if 'forget' in args else b''
        with patch('scripts.backup.retention.repository',return_value=['restic']),patch('scripts.backup.retention.subprocess.check_output',restic):
            self.assertEqual(maintain('library','drive','id'),{'snapshotsSelected':1,'applied':False})
            self.assertEqual(len(commands),2)
            self.assertIn('--dry-run',commands[-1]);self.assertNotIn('--prune',commands[-1])
            commands.clear()
            self.assertEqual(maintain('library','drive','id',True),{'snapshotsSelected':1,'applied':True})
            self.assertEqual(len(commands),4)
            self.assertNotIn('--dry-run',commands[2]);self.assertNotIn('--prune',commands[2])

    def test_failure_refuses_retention(self):
        with patch('scripts.backup.retention.repository',side_effect=ValueError('wrong drive')),patch('scripts.backup.retention.subprocess.check_output') as run:
            with self.assertRaises(ValueError): maintain('library','drive','id',True)
            run.assert_not_called()
        with patch('scripts.backup.retention.repository',return_value=['restic']),patch('scripts.backup.retention.subprocess.check_output',side_effect=subprocess.CalledProcessError(1,['restic'])) as run:
            with self.assertRaises(subprocess.CalledProcessError): maintain('library','drive','id',True)
            self.assertEqual(run.call_count,1)

    def test_real_restic_disposable_repository(self):
        # Only a synthetic temporary repository; the guard remains mocked
        # because a physical second mount cannot be created on all runners.
        with tempfile.TemporaryDirectory() as temp:
            base=Path(temp);repo=base/'repository';password=base/'password';sample=base/'sample'
            password.write_text(os.urandom(32).hex());password.chmod(0o600);sample.write_text('synthetic retention fixture')
            cmd=['restic','-r',str(repo),'--password-file',str(password)]
            subprocess.run(cmd+['init'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            for day in (1,2,3):
                subprocess.run(cmd+['backup',str(sample),'--time',f'2025-01-0{day} 12:00:00'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            before=json.loads(subprocess.check_output(cmd+['snapshots','--json'],stderr=subprocess.DEVNULL))
            with patch('scripts.backup.retention.repository',return_value=cmd):
                result=maintain(base/'data',base/'drive','fixture')
            after=json.loads(subprocess.check_output(cmd+['snapshots','--json'],stderr=subprocess.DEVNULL))
            self.assertEqual(before,after);self.assertFalse(result['applied'])

