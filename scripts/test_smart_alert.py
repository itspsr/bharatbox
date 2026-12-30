import json,os,subprocess,tempfile,unittest
from pathlib import Path

class Smart(unittest.TestCase):
    def test_mocked_smart_output_and_temperature_boundary(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); bin=root/'smartctl'; report=root/'report.json'
            env=dict(os.environ,PATH=tmp+':'+os.environ['PATH'])
            for temp,passed,code in [(54,True,0),(55,True,2),(30,False,2)]:
                payload={'smart_status':{'passed':passed},'temperature':{'current':temp},'serial_number':'synthetic-private'}
                bin.write_text('#!/bin/sh\nprintf "%s" '+repr(json.dumps(payload))+'\nexit 1\n');bin.chmod(0o700)
                run=subprocess.run(['sh','scripts/smart-alert.sh','/dev/test',str(report)],env=env,capture_output=True,text=True)
                self.assertEqual(run.returncode,code,run.stderr)
                self.assertEqual(json.loads(report.read_text()),{'status':'passed' if passed else 'failed','temperatureC':temp})
                self.assertEqual(report.stat().st_mode&0o777,0o600)
                self.assertNotIn('synthetic-private',run.stdout+run.stderr)

    def test_invalid_readings_replace_previous_success(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); tool=root/'smartctl'; report=root/'report.json'
            env=dict(os.environ,PATH=tmp+':'+os.environ['PATH'])
            for payload in [None, [], {'smart_status':None,'temperature':[]}, {'smart_status':{'passed':False},'temperature':None}]:
                with self.subTest(payload=payload):
                    report.write_text('{"status":"passed","temperatureC":30}')
                    tool.write_text('#!/bin/sh\nprintf "%s" '+repr(json.dumps(payload))+'\n')
                    tool.chmod(0o700)
                    run=subprocess.run(['sh','scripts/smart-alert.sh','/dev/test',str(report)],env=env,capture_output=True,text=True)
                    self.assertEqual(run.returncode,2,run.stderr)
                    expected='failed' if payload and payload.get('smart_status') else 'unavailable'
                    self.assertEqual(json.loads(report.read_text()),{'status':expected,'temperatureC':None})
