"""Watch an enrolled portable volume. Never execute software supplied by the disk."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import time

MARKER='.bharatbox-drive.json'

def enroll(drive):
    if not drive.is_mount() or drive.is_symlink():
        raise ValueError('Select a mounted drive')
    marker=drive/MARKER
    value=secrets.token_hex(16)
    with marker.open('x',encoding='utf8') as stream:
        json.dump({'portable':value},stream)
        stream.flush()
        os.fsync(stream.fileno())
    return value

def matches(drive,expected):
    marker=drive/MARKER
    try:
        return (drive.is_mount() and not drive.is_symlink() and not marker.is_symlink() and
                marker.is_file() and marker.stat().st_size<512 and
                json.loads(marker.read_text())=={'portable':expected} and
                not (drive/'bharatbox_data').is_symlink())
    except (ValueError,OSError):
        return False

class Agent:
    def __init__(self,executable,drive,expected):
        self.exe=executable.resolve(strict=True)
        self.drive=drive.resolve()
        if self.exe.is_relative_to(self.drive):
            raise ValueError('Choose an installed copy outside this drive')
        self.expected=expected
        self.child=None
        self.paused=False

    def tick(self):
        if not matches(self.drive,self.expected):
            if self.child:
                self.stop()
            self.paused=False
            return 'Drive ka intezaar'
        if self.child and self.child.poll() is not None:
            self.child=None
            self.paused=True
            return 'Server band hua · drive check karo'
        if not self.child and not self.paused:
            self.child=subprocess.Popen([self.exe],stdin=subprocess.PIPE,
                env=dict(os.environ,BB_AGENT='1',BB_DATA=str(self.drive/'bharatbox_data'),BB_VOLUME_MARKER=self.expected))
        return 'Server chalu hai' if self.child else 'Server band hai'

    def stop(self):
        self.paused=True
        if self.child:
            if self.child.poll() is None:
                self.child.stdin.write(b'stop\n')
                self.child.stdin.flush()
            code=self.child.wait(timeout=45)
            # A detached drive may force the server to stop without a successful
            # checkpoint. Never eject after this, but clear the dead child so
            # reinsertion is detected and the next startup can check integrity.
            self.child=None
            if code!=0:
                raise RuntimeError('Server shutdown failed')

def event_command(platform):
    if platform.startswith('linux'):
        return ['udevadm','monitor','--udev','--subsystem-match=block']
    if platform=='darwin':
        return ['diskutil','activity']
    if platform=='win32':
        return ['powershell.exe','-NoProfile','-NonInteractive','-Command',
                "Register-WmiEvent -Class Win32_VolumeChangeEvent -SourceIdentifier BB | Out-Null; while ($true) {Wait-Event -SourceIdentifier BB | Out-Null; Remove-Event -SourceIdentifier BB; Write-Output 'change'}"]


def event_watch(signal,stop):
    import sys
    cmd=event_command(sys.platform)
    if not cmd:
        return
    try:
        with subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as child:
            try:
                for line in child.stdout:
                    if stop.is_set():
                        break
                    if line.strip():
                        signal.set()
            finally:
                if child.poll() is None:
                    child.terminate()
    except OSError:
        pass

def tray():
    import pystray
    from PIL import Image,ImageDraw
    from host import eject
    from threading import Lock, Event, Thread
    from tkinter import filedialog,messagebox,Tk
    root=Tk()
    root.withdraw()
    path=filedialog.askopenfilename(title='Computer par installed Start BharatBox chuno')
    volume=filedialog.askdirectory(title='Portable drive chuno')
    if not path or not volume:
        return
    config=Path.home()/'.bharatbox-host'/'portable.json'
    if config.exists():
        expected=json.loads(config.read_text())['portable']
    else:
        if not messagebox.askyesno('Set up','Is drive par marker banayein? Tray chalne par server khud start hoga.'):
            return
        expected=enroll(Path(volume))
        config.parent.mkdir(exist_ok=True,mode=0o700)
        with config.open('x') as f:
            json.dump({'portable':expected},f)
    agent=Agent(Path(path),Path(volume),expected)
    root.destroy()
    lock=Lock()
    wake,done=Event(),Event()
    Thread(target=event_watch,args=(wake,done),daemon=True).start()
    def action(icon,item):
        with lock:
            try:
                agent.stop()
                if item.text=='Safely eject':
                    if not matches(agent.drive,expected):
                        raise ValueError()
                    if hasattr(os,'sync'):
                        os.sync()
                    eject(agent.drive)
                elif item.text=='Quit':
                    done.set()
                    icon.stop()
                else:
                    icon.title='Ab system se eject karo'
            except Exception:
                icon.title='Drive check karo · system se eject karo'
    image=Image.new('RGB',(64,64),'#06382f')
    ImageDraw.Draw(image).rectangle((15,15,49,49),outline='#a1ffd9',width=5)
    icon=pystray.Icon('BharatBox',image,'BharatBox',menu=pystray.Menu(*[pystray.MenuItem(t,action) for t in ('Stop','Safely eject','Quit')]))
    def watch():
        icon.visible=True
        while icon.visible:
            with lock:
                try:
                    icon.title=agent.tick()
                except Exception:
                    icon.title='Drive check karo'
            wake.wait(4)
            wake.clear()
    icon.run(setup=watch)

if __name__=='__main__':
    tray()
