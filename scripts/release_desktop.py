"""Package and health-check the portable photo server on the native build host."""
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tempfile
import time
from urllib.request import urlopen
import zipfile

system=platform.system()
tag=os.environ["TAG"]
exe=Path("dist/Start BharatBox"+(".exe" if system=="Windows" else "")).resolve()
with tempfile.TemporaryDirectory() as temp:
    subprocess.run([exe],env=dict(os.environ,BB_DATA=temp,BB_TEST="1",BB_SMOKE="1"),check=True,timeout=40)
    child=subprocess.Popen([exe],env=dict(os.environ,BB_DATA=temp,BB_TEST="1"))
    try:
        for attempt in range(30):
            if child.poll() is not None:
                raise RuntimeError("Server exited")
            try:
                with urlopen("http://127.0.0.1:8754/health",timeout=2) as response:
                    assert response.read()==b'{"ok":true}'
                break
            except OSError:
                time.sleep(1)
        else:
            raise RuntimeError("Server did not start")
    finally:
        if child.poll() is None:
            child.terminate()
        child.wait()
out=Path("artifacts")
out.mkdir(exist_ok=True)
prefix=out/("BharatBox-"+tag)
with tempfile.TemporaryDirectory() as staging:
    if system=="Darwin":
        folder=Path(staging)/"dmg"
        folder.mkdir()
        shutil.copy2(exe,folder/exe.name)
        (folder/"Read me.txt").write_text("Copy Start BharatBox to a writable local folder before opening. Family Cloud preview • Keep a second copy of your files.")
        subprocess.run(["hdiutil","create","-ov","-srcfolder",folder,"-volname","BharatBox","-format","UDZO",str(prefix)+"-universal.dmg"],check=True)
    else:
        suffix="windows" if system=="Windows" else "linux-x64"
        with zipfile.ZipFile(f"{prefix}-{suffix}-portable.zip","w",zipfile.ZIP_DEFLATED) as archive:
            archive.write(exe,exe.name)
        if system=="Windows":
            shutil.copy2(exe,f"{prefix}-portable.exe")
        else:
            root=Path(staging)/"deb"
            (root/"DEBIAN").mkdir(parents=True)
            (root/"usr/lib/bharatbox").mkdir(parents=True)
            (root/"usr/bin").mkdir(parents=True)
            (root/"DEBIAN/control").write_text(f"Package: bharatbox-portable\nVersion: {tag[1:]}\nArchitecture: amd64\nMaintainer: BharatBox <bharatbox@users.noreply.github.com>\nDescription: Portable Family Cloud preview\n")
            shutil.copy2(exe,root/"usr/lib/bharatbox/photos")
            launcher=root/"usr/bin/bharatbox"
            launcher.write_text('#!/bin/sh\nexport BB_DATA="$HOME/bharatbox_data"\nexec /usr/lib/bharatbox/photos\n')
            launcher.chmod(0o755)
            subprocess.run(["dpkg-deb","--root-owner-group","-Zgzip","--build",root,f"{prefix}-amd64.deb"],check=True)
