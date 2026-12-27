from argparse import Namespace
from pathlib import Path
import json
import tempfile
import unittest
from unittest.mock import patch
from scripts import host_operations


class HostOperations(unittest.TestCase):
    def test_allowlisted_actions_and_fixed_recovery_path(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)
            args=Namespace(backup_report=p/'backup.json',mount=None,recovery_dir=p,update_key=p/'key',update_dir=p)
            job={'id':'00000000-0000-4000-8000-000000000001','action':'recover','snapshot':'a'*64}
            with patch.object(host_operations.schedule,'validate_destination'),patch.object(host_operations.online,'recover') as recover:
                self.assertEqual(host_operations.execute(args,job,(True,True,False,False)),('success',None))
                recover.assert_called_once_with('a'*64,p/('recovery-'+job['id']))
                with self.assertRaises(ValueError):
                    host_operations.execute(args,{**job,'snapshot':'../bad'},(True,True,False,False))
                with self.assertRaises(ValueError):
                    host_operations.execute(args,{**job,'action':'run-shell'},(True,True,True,False))

    def test_job_failure_preserves_sanitized_receipt(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)
            args=Namespace(state_dir=p)
            job={'id':'00000000-0000-4000-8000-000000000001','action':'backup'}
            with patch.object(host_operations,'capabilities',return_value=(True,False,False,False)),patch.object(
                    host_operations,'cli',side_effect=[{'job':job},{}]) as cli,patch.object(
                    host_operations,'execute',side_effect=ValueError('private path')):
                self.assertEqual(host_operations.cycle(args),'failed')
                self.assertEqual(json.loads((p/'host-operation.json').read_text())['state'],'failed')
                self.assertNotIn('private',(p/'host-operation.json').read_text())
                cli.assert_called_with('finish',job['id'],'failed',result=None)

    def test_reconcile_update_receipt_does_not_execute_again(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)
            identifier='00000000-0000-4000-8000-000000000001'
            (p/'host-operation.json').write_text(json.dumps({'id':identifier,'action':'update','state':'rolled_back'}))
            with patch.object(host_operations,'capabilities',return_value=(False,False,True,False)),patch.object(
                    host_operations,'cli',side_effect=[{}, {'job':None,'active':False}]) as cli,patch.object(host_operations,'execute') as execute:
                self.assertEqual(host_operations.cycle(Namespace(state_dir=p)),'idle')
                cli.assert_any_call('finish',identifier,'rolled_back')
                execute.assert_not_called()
