"""Exercise the actual Tk dialogs on an isolated display with synthetic media."""
from pathlib import Path
import os,hashlib,json,tempfile,subprocess,sqlite3,sys,secrets,time
from unittest.mock import patch
if os.environ.get('GITHUB_ACTIONS')!='true':raise SystemExit('Use an isolated CI display')
out=Path(os.environ['RUNNER_TEMP'])/'walkthrough'
out.mkdir()
sys.path.insert(0,str(Path('desktop').resolve()))
script=Path('desktop/server.py')
ns={'__name__':'__main__','__file__':str(script.resolve())}
exec(compile(script.read_text().split('\nwindow.protocol(')[0],str(script),'exec'),ns)
root=ns['window']
root.withdraw()
ns['poll']()
ns['wizard']()
root.update()
box=next(c for c in root.winfo_children() if isinstance(c,ns['tk'].Toplevel))
box.geometry('+5+5')
box.lift()
frame=box.winfo_children()[0]
def wait(s):
 end=time.monotonic()+s
 while time.monotonic()<end:root.update();time.sleep(.02)
def button(parent,name):
 return next(c for c in parent.winfo_children() if 'text' in c.keys() and c['text']==name)
def press(parent,name):
 b=button(parent,name);b.focus_force();b.state(['pressed']);wait(.25);b.state(['!pressed']);b.invoke();wait(.45)
 for _ in range(400):
  if not ns['busy']:return
  wait(.1)
 raise TimeoutError()
def record(widget,title):
 wait(.35)
 wh=f'{widget.winfo_width()//2*2}x{widget.winfo_height()//2*2}'
 inp=os.environ['DISPLAY']+'+'+str(widget.winfo_rootx())+','+str(widget.winfo_rooty())
 p=subprocess.Popen(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-f','x11grab','-draw_mouse','0','-framerate','30','-video_size',wh,'-i',inp,'-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out/(title+'.mp4'))])
 wait(1.2)
 return p
def stop(p):
 wait(.8)
 if p.poll() is not None:raise RuntimeError('Recording failed')
 p.send_signal(2);p.wait()
with tempfile.TemporaryDirectory() as folder,tempfile.TemporaryDirectory(dir='/dev/shm') as secondary:
 work=Path(folder);data=work/'Sample photos';data.mkdir()
 drive=Path(secondary)/'Backup Drive';drive.mkdir()
 dest=work/'Recovery';dest.mkdir()
 secret=work/'settings';secret.write_text(secrets.token_hex(32))
 os.environ.update(RESTIC_PASSWORD_FILE=str(secret),RESTIC_CACHE_DIR=str(work/'cache'),GOMAXPROCS='2')
 repo=drive/'bharatbox-backup'
 def run(*args):return subprocess.check_output(['restic','-r',str(repo),*args],stderr=subprocess.DEVNULL)
 run('init')
 ident=json.loads(run('cat','config'))['id']
 (drive/'.bharatbox-drive.json').write_text(json.dumps({'repository':ident}))
 db=sqlite3.connect(data/'photos.sqlite')
 db.execute('CREATE TABLE photos(hash TEXT PRIMARY KEY,name TEXT,size INTEGER)')
 for i in range(3):
  buf=('Test file '+str(i)).encode()
  key=hashlib.sha256(buf).hexdigest()
  (data/key).write_bytes(buf)
  db.execute('INSERT INTO photos VALUES(?,?,?)',(key,'sample-'+str(i)+'.txt',len(buf)))
 db.commit();db.close()
 with patch.object(Path,'is_mount',lambda p:p==drive), patch.object(ns['filedialog'],'askdirectory',side_effect=[str(data),str(drive),str(dest)]), patch.object(ns['messagebox'],'askyesno',return_value=True):
  rec=record(box,'drive-setup')
  press(frame,'Data folder');press(frame,'Backup Drive')
  stop(rec)
  next(c for c in frame.winfo_children() if c.winfo_class()=='TEntry').insert(0,ident)
  press(frame,'Backup aur verify')
  assert len(json.loads(run('snapshots','--json')))==1
  press(frame,'Date aur files chuno')
  panel=next(c for c in box.winfo_children() if isinstance(c,ns['tk'].Toplevel))
  box.geometry('+5+550')
  panel.deiconify()
  panel.geometry('+580+5')
  panel.lift()
  wait(.3)
  assert panel.winfo_rooty()+panel.winfo_height()<box.winfo_rooty()
  rec=record(panel,'select-restore')
  press(panel,'Preview aur verify')
  choices=next(c for c in panel.winfo_children() if c.winfo_class()=='Listbox')
  assert choices.size()==3
  choices.selection_set(0)
  wait(.7)
  next(c for c in panel.winfo_children() if c.winfo_class()=='TCheckbutton').invoke()
  wait(.7)
  press(panel,'Chuni hui files restore karo')
  stop(rec)
  assert (dest/'sample-0.txt').read_bytes()==b'Test file 0'
  print('Desktop wizard backup, preview, selected export and byte match passed')
root.destroy()
