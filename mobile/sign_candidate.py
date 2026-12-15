"""Build a local release candidate using the maintainer's existing Android keystore."""
import argparse
import getpass
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


def verify(report, expected):
    digests = re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})$', report, re.M)
    if len(digests) != 1 or digests[0].lower() != expected.lower():
        raise ValueError("Unexpected release signing certificate")
    if "CN=Android Debug" in report:
        raise ValueError("Cannot use the Android debug certificate")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keystore', type=Path)
    parser.add_argument('alias')
    parser.add_argument('certificate_sha256', help='Expected public certificate fingerprint')
    opts = parser.parse_args()
    fingerprint = opts.certificate_sha256.replace(':', '')
    if not re.fullmatch('[a-fA-F0-9]{64}', fingerprint):
        parser.error('Provide a 64-digit SHA-256 fingerprint')
    root = Path(__file__).resolve().parent
    key = opts.keystore.resolve(strict=True)
    if key.is_relative_to(root.parent):
        parser.error('Keep the keystore outside the repository')
    signer = shutil.which('apksigner')
    flutter = shutil.which('flutter')
    if not signer or not flutter:
        parser.error('Add Android Build Tools and Flutter to PATH')
    target = root / 'build' / 'candidate'
    if target.exists():
        parser.error('Archive the previous build/candidate directory first')
    os.chdir(root)
    subprocess.run([sys.executable, 'prepare.py'], check=True)
    for command in [['pub','get'], ['analyze'], ['test']]:
        subprocess.run([flutter, *command], check=True)
    config = root / 'android/app/build.gradle.kts'
    original = config.read_bytes()
    signing = """
android {
    signingConfigs.create("bharatboxRelease") {
        storeFile = file(System.getenv("BB_STORE"))
        storePassword = System.getenv("BB_STORE_PASSWORD")
        keyAlias = System.getenv("BB_ALIAS")
        keyPassword = System.getenv("BB_KEY_PASSWORD")
    }
    buildTypes.getByName("release").signingConfig = signingConfigs.getByName("bharatboxRelease")
}
"""
    password = getpass.getpass('Keystore password: ')
    env = dict(os.environ, BB_STORE=str(key), BB_ALIAS=opts.alias, BB_STORE_PASSWORD=password,
               BB_KEY_PASSWORD=getpass.getpass('Key password (blank if same): ') or password)
    apk = root / 'build/app/outputs/flutter-apk/app-release.apk'
    apk.unlink(missing_ok=True)
    try:
        config.write_bytes(original + signing.encode())
        subprocess.run([flutter, 'build', 'apk', '--release'], check=True, env=env)
    finally:
        config.write_bytes(original)
    report = subprocess.check_output([signer,'verify','--verbose','--print-certs',str(apk)], text=True)
    verify(report, fingerprint)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        folder = Path(tmp)
        output = folder / 'BharatBox-candidate.apk'
        shutil.copyfile(apk, output)
        with output.open('rb') as stream:
            checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
        (folder / 'SHA256SUMS').write_text(checksum+'  '+output.name+'\n')
        (folder / 'certificate.txt').write_text(report)
        folder.rename(target)
    print('Verified local candidate:', target)


if __name__ == '__main__':
    main()
