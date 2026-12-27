"""Exercise the real shell controller in a disposable directory, with no Docker access."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class SafeUpdate(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.repo = self.home / 'repo'
        scripts = self.repo / 'scripts'
        scripts.mkdir(parents=True)
        shutil.copy(ROOT / 'scripts/safe-update.sh', scripts)
        shutil.copy(ROOT / 'install.sh', self.repo)
        shutil.copy(ROOT / 'scripts/install_env.py', scripts)
        self.volume = self.home / 'untouched'
        self.volume.write_bytes(os.urandom(8192))
        self.before = hashlib.sha256(self.volume.read_bytes()).digest()
        self.key = self.home / 'key'
        self.key.write_text(os.urandom(32).hex())
        self.archive = self.home / 'cold snapshot'
        self.log = self.home / 'events'
        self.log.touch()
        (scripts / 'snapshot.sh').write_text('''set -eu
test "$1" = backup
test ! -e "$2"
echo backup >> "$HOME/events"
if [ "$CASE" = backup ]; then exit 9; fi
cp "$HOME/untouched" "$2"
''')
        self.command('docker', '''echo "$*" >> "$HOME/events"
case "$*" in
  'compose config'*|*'config --format json') echo '{"name":"fixture"}' ;;
  'volume ls'*) exit 7 ;;
  *'ps -q '*) echo existing ;;
  'inspect '*) echo sha256:cache ;;
  'compose up --build --wait') test "$CASE" != build ;;
  *'--no-build'*) cp "$5" "$HOME/cache"; test "$CASE" != rollback ;;
esac
''')
        self.command('gpg', 'exit 1')
        self.command('curl', '''echo health >> "$HOME/events"
call=$(grep -c '^health$' "$HOME/events")
case "$CASE:$call" in
  unhealthy:1|broken:2|rollback:2|dead:2|dead:3) echo 503 ;;
  redirect:2) echo 302 ;;
  *) echo 200 ;;
esac
''')

    def command(self, name, body):
        path = self.home / name
        path.write_text('#!/bin/sh\nset -eu\n'+body+'\n')
        path.chmod(0o700)

    def invoke(self, case, *args):
        result = subprocess.run(args, cwd=self.repo, capture_output=True, text=True,
                                env={'HOME':str(self.home),'CASE':case,'TMPDIR':str(self.home),
                                     'PATH':str(self.home)+':/usr/bin:/bin'})
        self.assertEqual(hashlib.sha256(self.volume.read_bytes()).digest(), self.before)
        events = self.log.read_text()
        self.assertNotRegex(events, r'\b(down|rm|prune|restore)\b')
        self.assertNotIn(self.key.read_text(),result.stdout+result.stderr+events)
        return result, events

    def update(self, case):
        return self.invoke(case,'sh','scripts/safe-update.sh','--compatible-rollback',
                           str(self.archive),str(self.key))

    def test_healthy_commit(self):
        result,events=self.update('good')
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('compose stop\nbackup\ncompose up --build --wait\nhealth',events)
        self.assertNotIn('--no-build',events)
        self.assertEqual(hashlib.sha256(self.archive.read_bytes()).digest(),self.before)

    def test_broken_candidate_health(self):
        self.assert_cached('broken')

    def test_redirect_is_not_health(self):
        self.assert_cached('redirect')

    def test_failed_build(self):
        self.assert_cached('build')

    def assert_cached(self,case):
        result,events=self.update(case)
        self.assertEqual(result.returncode,1)
        self.assertIn('Cached compatible images restored',result.stderr)
        self.assertIn('--no-build --pull never --wait',events)
        self.assertTrue(events.endswith('health\n'))
        cache=(self.home/'cache').read_text()
        tags=[line.split()[-1] for line in events.splitlines() if line.startswith('image tag sha256:cache')]
        self.assertEqual(len(set(tags)),7)
        for tag in tags:
            self.assertIn('image: '+tag,cache)
        self.assertEqual(hashlib.sha256(self.archive.read_bytes()).digest(),self.before)

    def test_cached_health_failure_stops_writers(self):
        result,events=self.update('dead')
        self.assertEqual(result.returncode,1)
        self.assertIn('Rollback health failed',result.stderr)
        self.assertTrue(events.endswith('health\ncompose stop\n'))

    def test_backup_failure_restarts_original_only(self):
        result,events=self.update('backup')
        self.assertEqual(result.returncode,1)
        self.assertTrue(events.endswith('backup\ncompose start\n'))
        self.assertNotIn(' up ',events)

    def test_preexisting_failure_does_not_stop_services(self):
        result,events=self.update('unhealthy')
        self.assertEqual(result.returncode,1)
        self.assertEqual(events,'health\n')

    def test_nonstandard_layout_refused(self):
        (self.repo/'.env').write_text('BB_DATA_PATH=/external\n')
        result,events=self.update('good')
        self.assertEqual(result.returncode,2)
        self.assertEqual(events,'')

    def test_archive_never_overwritten(self):
        self.archive.symlink_to(self.volume)
        result,events=self.update('good')
        self.assertEqual(result.returncode,2)
        self.assertEqual(events,'')

    def test_installer_volume_query_failure_keeps_configuration_absent(self):
        result,events=self.invoke('inventory','sh','install.sh','--yes')
        self.assertNotEqual(result.returncode,0)
        self.assertIn('volume ls',events)
        self.assertFalse((self.repo/'.env').exists())
        self.assertNotIn(' up ',events)

    def test_installer_dry_run_and_invalid_options(self):
        for args,code in [(('--dry-run',),0),(('--db-path','/tmp','--yes'),2),
                          (('--mode','caddy','--domain','invalid/host','--yes'),2)]:
            result,events=self.invoke('dry','sh','install.sh',*args)
            self.assertEqual(result.returncode,code)
            self.assertEqual(events,'')
            self.assertFalse((self.repo/'.env').exists())
