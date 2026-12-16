"""Disposable Linux CI only. Exercise Storage Hub and decrypt its snapshot."""
import os
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import tarfile
import host

if os.environ.get('GITHUB_ACTIONS') != 'true' or sys.platform != 'linux':
    raise SystemExit('Use the desktop workflow on a fresh Linux runner')

with tempfile.TemporaryDirectory() as primary, tempfile.TemporaryDirectory(dir='/dev/shm') as second:
    host.HOME = Path(primary) / 'keys'
    server = host.Host(Path(primary), 2, Path(second))
    # On Linux the storage container runs as uid 1000.
    sp.run(['sudo', 'chown', '1000:1000', str(server.objects)], check=True)
    try:
        server.start()
        sp.run([sys.executable, 'desktop/compose_smoke.py'], check=True)
        print(server.backup())
        archive = next(server.backup_folder.glob('*.tar.gpg'))
        key = next(host.HOME.glob('*.key'))
        with sp.Popen(['gpg','--no-autostart','--batch','--pinentry-mode','loopback',
                       '--passphrase-file',str(key),'--decrypt',str(archive)], stdout=sp.PIPE) as proc:
            with tarfile.open(fileobj=proc.stdout, mode='r|') as tar:
                names = [member.name for member in tar]
            proc.stdout.read()
            assert proc.wait() == 0
        assert 'postgres/PG_VERSION' in names and 'auth/key' in names
        assert any(name.startswith('objects/') and '.minio.sys' not in name and name.endswith('xl.meta') for name in names)
        sp.run([sys.executable, 'desktop/compose_smoke.py'], check=True)
    finally:
        server.compose('down', '--volumes')
        sp.run(['sudo', 'chown', '-R', str(os.getuid()), str(server.objects)], check=True)
