"""Desktop host for a separate BharatBox Compose project per storage drive."""
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import shutil
import subprocess as sp
import sys
import time
import uuid

ROOT = Path(__file__).resolve().parents[1]
HOME = Path.home() / '.bharatbox-host'
WIN = sys.platform == 'win32'


def output(*args):
    return sp.check_output(args, stderr=sp.STDOUT, timeout=30).decode(errors='replace').strip()


def powershell(code):
    return output('powershell.exe', '-NoProfile', '-NonInteractive', '-Command', code)


def drives():
    if WIN:
        return [Path(c + ':/') for c in powershell(
            'Get-Volume | Where-Object {$_.DriveLetter -and $_.DriveType -in "Fixed","Removable"} | ForEach-Object {$_.DriveLetter}').splitlines()
            if re.fullmatch('[A-Z]', c) and c + ':' != os.getenv('SystemDrive', 'C:')]
    root = Path('/Volumes' if sys.platform == 'darwin' else '/media')
    return [d for d in root.glob('*') if not d.is_symlink() and d.is_mount()]


def letter(path):
    if not re.fullmatch('[A-Z]:', path.drive.upper()):
        raise ValueError('Choose a mounted drive letter')
    return path.drive[0].upper()


def mac_info(path):
    return plistlib.loads(sp.check_output(['diskutil', 'info', '-plist', str(path)]))


def status(path):
    from family import alarm
    usage = shutil.disk_usage(path)
    text = f'{usage.free/2**30:.1f} of {usage.total/2**30:.1f} GiB free'
    try:
        if WIN:
            drive = letter(path)
            report = powershell(f'$d=Get-Partition -DriveLetter {drive} | Get-Disk; '
                                '$p=Get-PhysicalDisk | Where-Object {$_.DeviceId -eq $d.Number}; '
                                '$t=($p | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue).Temperature; '
                                f'$b=Get-BitLockerVolume -MountPoint "{drive}:" -ErrorAction SilentlyContinue; '
                                '@{health="$($d.HealthStatus)";temp=$t;encryption="$($b.VolumeStatus)"} | ConvertTo-Json -Compress')
            info = json.loads(report)
            health, temp, encryption = info['health'], info['temp'], info['encryption']
        elif sys.platform == 'darwin':
            info = mac_info(path)
            health = info.get('SMARTStatus')
            encryption = info.get('EncryptionType') or ('Encrypted' if info.get('FileVault') else None)
            temp = None
            dev = info.get('ParentWholeDisk', '')
            if shutil.which('smartctl') and re.fullmatch('disk[0-9]+', dev):
                result = sp.run(['smartctl', '-aj', '/dev/' + dev], capture_output=True, timeout=20)
                data = json.loads(result.stdout)
                temp = data.get('temperature', {}).get('current')
                if 'passed' in data.get('smart_status', {}):
                    health = 'Passed' if data['smart_status']['passed'] else 'Failed'
        else:
            health=temp=encryption=None
            if shutil.which('smartctl') and shutil.which('findmnt'):
                source=sp.check_output(['findmnt','-n','-o','SOURCE','--target',str(path)],text=True,timeout=4).strip()
                if re.fullmatch(r'/dev/[a-zA-Z0-9_-]+',source):
                    raw=sp.run(['smartctl','-aj',source],capture_output=True,timeout=10)
                    report=json.loads(raw.stdout)
                    temp=report.get('temperature',{}).get('current')
                    if 'passed' in report.get('smart_status',{}):
                        health='Passed' if report['smart_status']['passed'] else 'Failed'
        return (alarm(usage.free,usage.total,health,temp)+text + ' | Health: ' + (health or 'unknown') +
                ' | Temp: ' + (str(temp) + ' °C' if temp else 'unknown') +
                ' | Encryption: ' + (encryption or 'unknown'))
    except (OSError, sp.SubprocessError, ValueError, KeyError):
        return alarm(usage.free,usage.total,None,None)+text + ' | Health, temperature and encryption unavailable'


def eject(path):
    if sys.platform.startswith('linux'):
        if not path.is_mount() or path.is_symlink() or path==Path('/'):
            raise ValueError('Removable drive chuno')
        device=output('findmnt','-n','-o','SOURCE','--mountpoint',str(path))
        if not re.fullmatch(r'/dev/sd[a-z]+[0-9]*',device) or output('lsblk','-ndo','TRAN','--',re.sub(r'[0-9]+$','',device))!='usb':
            raise ValueError('USB drive check karo')
        output('udisksctl','unmount','--no-user-interaction','-b',device)
        return
    if path not in drives():
        raise ValueError('Select an attached removable volume')
    if WIN:
        drive = letter(path)
        powershell(f'$d=Get-Partition -DriveLetter {drive} | Get-Disk; '
                   'if ($d.BusType -ne "USB" -or $d.IsSystem -or $d.IsBoot) {exit 1}; '
                   f'(New-Object -ComObject Shell.Application).Namespace(17).ParseName("{drive}:").InvokeVerb("Eject")')
        time.sleep(4)
        if path.exists():
            raise RuntimeError('Eject unconfirmed. Use Windows Safely Remove Hardware.')
    elif sys.platform == 'darwin' and mac_info(path).get('Internal') is False:
        output('diskutil', 'eject', str(path))
    else:
        raise ValueError('Use system eject for this drive')


def mount(root, create=False):
    if not root.is_dir():
        raise ValueError('Drive disconnected')
    folder = root / 'BharatBox'
    if folder.is_symlink():
        raise ValueError('Choose a direct storage path')
    if create:
        folder.mkdir(exist_ok=True)
    marker = folder / 'volume.id'
    if create and not marker.exists():
        if any(folder.iterdir()):
            raise ValueError('Existing BharatBox folder is not managed by this app')
        with marker.open('x') as f:
            f.write(uuid.uuid4().hex)
    identity = marker.read_text()
    if not re.fullmatch('[0-9a-f]{32}', identity):
        raise ValueError('Invalid drive label')
    return folder, identity


def encrypt(process, dest, key):
    part = dest.with_suffix('.partial')
    common = ['gpg','--no-autostart', '--batch', '--pinentry-mode', 'loopback', '--no-symkey-cache',
              '--passphrase-file', key.as_posix()]
    try:
        with part.open('xb') as sink:
            sp.run(common + ['--symmetric', '--s2k-count', '65011712', '--cipher-algo', 'AES256', '--output', '-'],
                   stdin=process.stdout, stdout=sink, check=True)
        if process.wait():
            raise RuntimeError('Snapshot incomplete')
        sp.run(common + ['--decrypt', part.as_posix()], stdout=sp.DEVNULL, check=True)
        part.rename(dest)
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        part.unlink(missing_ok=True)


class Host:
    def __init__(self, primary, quota, second=None):
        self.primary = primary
        self.second = second
        if second and primary.stat().st_dev == second.stat().st_dev:
            raise ValueError('Select a different volume for backup')
        if not 1 <= quota <= 100000:
            raise ValueError('Enter a positive quota up to 100000 GiB')
        folder, self.identity = mount(primary, True)
        self.objects = folder / 'objects'
        if self.objects.is_symlink():
            raise ValueError('Invalid object folder')
        self.objects.mkdir(exist_ok=True)
        print('Storage project:', 'bb-' + self.identity, flush=True)
        if second:
            self.backup_folder, self.backup_id = mount(second, True)
        self.project = 'bb-' + self.identity
        self.quota = quota

    def command(self, *args, archive=False):
        files = ['-f', 'compose.yaml']
        if archive:
            files += ['-f', 'scripts/snapshot.compose.yaml', '-f', 'desktop/archive.yaml']
        return ['docker', 'compose', '-p', self.project, *files, '-f', 'desktop/host.yaml', *args]

    def env(self):
        return dict(os.environ, BB_OBJECTS=self.objects.as_posix(), DEFAULT_QUOTA_GIB=str(self.quota))

    def compose(self, *args):
        sp.run(self.command(*args), cwd=ROOT, env=self.env(), check=True)

    def start(self, build=True):
        if not self.objects.is_dir() or self.objects.is_symlink() or mount(self.primary)[1] != self.identity:
            raise ValueError('Original drive missing')
        self.compose('up', '-d', '--wait', *(['--build'] if build else []))

    def stop(self):
        self.compose('stop')

    def backup(self):
        if not self.second or mount(self.second)[1] != self.backup_id:
            raise ValueError('Original backup volume is required')
        if not shutil.which('gpg'):
            raise ValueError('Install GnuPG first')
        HOME.mkdir(mode=0o700, exist_ok=True)
        key = HOME / (self.project + '.key')
        if not key.exists():
            with os.fdopen(os.open(key, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as f:
                f.write(secrets.token_hex(32) + '\n')
        if not re.fullmatch('[a-f0-9]{64}', key.read_text().strip()):
            raise ValueError('Check backup key')
        dest = self.backup_folder / f'{self.project}-{time.time_ns()}.tar.gpg'
        if mount(self.primary)[1] != self.identity:
            raise ValueError('Primary drive missing')
        self.stop()
        try:
            script = ('test -s postgres/PG_VERSION && test -d objects/.minio.sys && '
                      'test -s db/password && test -s storage/password && test -s auth/key && '
                      'test -s push/keys.json || exit 1; '
                      'exec tar --numeric-owner -cf - postgres objects redis db storage auth push')
            with sp.Popen(self.command('run', '--rm', '-T', '--no-deps', 'archive', script, archive=True),
                          env=self.env(), cwd=ROOT, stdout=sp.PIPE) as process:
                encrypt(process, dest, key)
        finally:
            self.start(False)
        return f'Verified {dest}. Save a separate copy of {key}.'
