"""Run with python desktop/server.py from the extracted repository."""
from pathlib import Path
import queue
import alerts
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import ttk, messagebox, simpledialog, filedialog
import webbrowser
from host import Host, drives, status, eject, ROOT

sys.path.insert(0,str(ROOT))
window = tk.Tk()
window.title('BharatBox · Desktop Server')
window.geometry('870x670')
panel = ttk.Frame(window, padding=24)
panel.pack(fill='both', expand=True)
ttk.Label(panel, text='BharatBox   /   Storage Hub', font=('Helvetica', 21, 'bold')).pack(anchor='w')
ttk.Label(panel, text='Dedicated external volumes · Docker Desktop · Local access').pack(anchor='w', pady=8)
primary, second, quota = tk.StringVar(), tk.StringVar(), tk.StringVar(value='1')
daily = tk.BooleanVar()
report = tk.StringVar()
notice = tk.StringVar(value='Choose a mounted drive. Use a new, empty BharatBox folder.')
host = None
busy = False
events = queue.Queue()


def row():
    line = ttk.Frame(panel)
    line.pack(fill='x', pady=5)
    return line


def combo(label, variable):
    line = row()
    ttk.Label(line, text=label, width=27).pack(side='left')
    widget = ttk.Combobox(line, state='readonly', textvariable=variable)
    widget.pack(side='left', fill='x', expand=True)
    return widget


main = combo('File storage', primary)
copy = combo('Backup drive (optional)', second)
line = row()
ttk.Label(line, text='GiB per new family account', width=27).pack(side='left')
limit = ttk.Entry(line, textvariable=quota, width=9)
limit.pack(side='left')
ttk.Checkbutton(line, text='Backup every 24h while open', variable=daily).pack(side='right')
ttk.Label(panel, textvariable=report, wraplength=660).pack(anchor='w', pady=12)


def worker(action, done, failure=None):
    global busy
    if busy:
        return
    busy = True
    notice.set('Working… See the terminal for details.')

    def run():
        try:
            events.put((done, action(), None))
        except Exception as exc:
            if failure:
                alerts.notify(failure)
            events.put((done, None, str(exc)))

    threading.Thread(target=run).start()


def poll():
    global busy
    try:
        done, result, error = events.get_nowait()
        busy = False
        if error:
            notice.set('Check the terminal. ' + error)
        else:
            done(result)
    except queue.Empty:
        pass
    window.after(200, poll)


def refresh():
    if busy:
        return
    def check():
        return {str(d): status(d) for d in drives()}

    def show(items):
        for value in items.values():
            if 'Hard drive mein problem' in value:
                alerts.notify('disk')
            if 'Jagah bahut kam' in value:
                alerts.notify('space')
        main['values'] = list(items)
        copy['values'] = [''] + list(items)
        report.set('\n'.join(f'{k}   {v}' for k, v in items.items()) or 'No external drive detected.')
        notice.set('Drive status refreshed. Unknown means the device did not report a value.')
    worker(check, show)


def start():
    global host
    if busy or host or not primary.get():
        return
    if not messagebox.askokcancel('Start server', 'Create a dedicated BharatBox folder on selected drives? Existing servers are separate. Keep drives connected until stopped.'):
        return
    try:
        host = Host(Path(primary.get()), int(quota.get()), Path(second.get()) if second.get() else None)
    except Exception as exc:
        notice.set(str(exc))
        return
    for control in (main, copy, limit):
        control.configure(state='disabled')
    def ready(_):
        notice.set('Server ready. Keep the computer awake and Docker running.')
        webbrowser.open('http://localhost:8080')
    worker(host.start, ready)


def stop():
    if not host or busy:
        return
    def stopped(_):
        global host
        host = None
        main.configure(state='readonly')
        copy.configure(state='readonly')
        limit.configure(state='normal')
        notice.set('Server stopped. Close other files before ejecting.')
    worker(host.stop, stopped)


def backup():
    if host and host.second and not busy:
        worker(host.backup, notice.set, 'backup')
    elif not busy:
        notice.set('Start with two different volumes and install GnuPG.')


def periodic():
    if daily.get() and host and host.second:
        if busy:
            window.after(60000, periodic)
            return
        backup()
    window.after(86400000, periodic)


def remove():
    if busy or host:
        notice.set('Stop the server first.')
        return
    if primary.get() and messagebox.askyesno('Eject drive', 'Eject ' + primary.get() + '? Close other files and stop all servers first.'):
        drive = Path(primary.get())
        worker(lambda: eject(drive), lambda _: notice.set('Eject request completed. Confirm in the operating system.'))


def family():
    if busy or not host:
        notice.set('Start the server first.')
        return
    email = simpledialog.askstring('Family administrator', 'Email of your existing owner account')
    if not email or not messagebox.askyesno('Grant administrator access?', f'{email} will be able to manage all account quotas. Continue?'):
        return
    worker(lambda: host.compose('exec', '-T', 'api', 'bharatbox-api', 'node', 'dist/admin-cli.js', 'grant', email),
           lambda _: notice.set('Sign in again and open Storage quotas to review usage and set family limits.'))


def search():
    model = filedialog.askdirectory(title='Local CLIP directory')
    if not model:
        return
    email = simpledialog.askstring('Photo search', 'Account email')
    query = simpledialog.askstring('Photo search', 'Describe a photo')
    if email and query:
        notice.set('Use the terminal for login and results.')
        worker(lambda: subprocess.run([sys.executable, str(ROOT / 'ai/photos.py'), '--email', email, '--query', query, '--clip', model], check=True),
               lambda _: notice.set('Results printed in terminal.'))


def actions(buttons):
    line = row()
    for title, fn in buttons:
        ttk.Button(line, text=title, command=fn).pack(side='left', padx=3)


def upgrade():
    from update_portable import update
    if busy or not messagebox.askyesno('Update · Beta','Portable band karo. Sirf official release ki executable file use karo. Backup ke liye extra space chahiye. Kya app band hai?'):
        return
    old=filedialog.askopenfilename(title='Installed Start BharatBox')
    new=filedialog.askopenfilename(title='Nayi official executable')
    checksum=simpledialog.askstring('SHA-256','Trusted release se nayi executable ka SHA-256 daalo')
    if old and new and checksum:
        worker(lambda:update(Path(old),Path(new),checksum.strip().lower()),lambda _:notice.set('Update aur backup ho gaye. Sample file check karo.'))


def wizard():
    import family
    import time
    box=tk.Toplevel(window)
    box.title('Backup Drive · Portable Beta')
    frame=ttk.Frame(box,padding=20)
    frame.pack(fill='both',expand=True)
    ttk.Label(frame,text='1 · Portable data folder aur pehle se set ki hui backup drive chuno.').pack(anchor='w')
    source=tk.StringVar()
    target=tk.StringVar(value=second.get())
    expected=tk.StringVar()
    for label,var in [('Data folder',source),('Backup Drive',target)]:
        ttk.Button(frame,text=label,command=lambda v=var:v.set(filedialog.askdirectory())).pack(anchor='w')
        ttk.Label(frame,textvariable=var).pack(anchor='w')
    ttk.Label(frame,text='2 · Setup ke waqt save ki hui repository ID daalo').pack(anchor='w')
    ttk.Entry(frame,width=65,textvariable=expected).pack()
    auto=tk.BooleanVar()
    health=tk.StringVar(value='Last backup · is session mein nahi hua')
    state={'seen':False,'next':0}
    def run(restore=False):
        if busy or not source.get() or not target.get() or not expected.get():
            health.set('Pehle folders aur ID check karo.')
            return
        path=filedialog.askdirectory(title='Naya restore folder kahan banayein?') if restore else None
        if restore and not path:
            return
        args=source.get(),target.get(),expected.get().strip(),path
        health.set('Restore chal raha hai…' if restore else 'Backup aur check chal raha hai…')
        def finish(message):
            health.set(message)
            notice.set(message)
        def task():
            try:
                return family.safe_backup(*args)
            except ValueError as err:
                if not restore:
                    alerts.notify('backup')
                return str(err)
        worker(task,finish)
    def tick():
        if not busy:
            attached=family.mounted(target.get()) and auto.get()
            if attached and (not state['seen'] or time.monotonic()>=state['next']):
                state['next']=time.monotonic()+86400
                run()
            state['seen']=attached
        box.after(5000,tick)
    ttk.Checkbutton(frame,text='Window khuli ho to drive lagne par aur har 24h backup',variable=auto).pack()
    ttk.Button(frame,text='Backup aur verify',command=run).pack()
    ttk.Button(frame,text='Latest copy restore karo',command=lambda:run(True)).pack()
    def browse():
        config=(source.get(),target.get(),expected.get().strip())
        if not all(config):
            health.set('Folders aur ID chuno')
            return
        def show(records):
            if not records:
                health.set('Koi copy nahi mili')
                return
            panel=tk.Toplevel(box)
            panel.title('Kaunsi copy wapas laayein?')
            dates=ttk.Combobox(panel,state='readonly',values=[r[0] for r in records],width=48)
            dates.pack()
            dates.current(0)
            ttk.Label(panel,text='Naam se dhoondo · khaali chhodo toh sab dikhenge').pack()
            query=ttk.Entry(panel,width=48)
            query.pack()
            choices=tk.Listbox(panel,selectmode='extended',width=62,exportselection=False)
            choices.pack()
            policy=ttk.Combobox(panel,state='readonly',values=['Skip','Keep both','Overwrite'])
            policy.pack()
            policy.current(0)
            resume=tk.BooleanVar(value=False)
            ttk.Checkbutton(panel,text='Resume exports in this private folder. Partial files are readable.',variable=resume).pack()
            def preview():
                snapshot=records[dates.current()][1]
                term=query.get()
                choices.delete(0,'end')
                save.config(state='disabled')
                health.set('Backup file list check ho rahi hai…')
                def loaded(rows):
                    for _,name,size in rows:
                        choices.insert('end',f'{name} · {size:,} bytes')
                    health.set(f'{len(rows)} files · chuno aur restore karo')
                    def export():
                        if snapshot!=records[dates.current()][1] or term!=query.get():
                            return health.set('Preview dobara kholo')
                        keys={rows[i][0] for i in choices.curselection()}
                        if not keys:
                            return
                        dest=filedialog.askdirectory(title='Alag folder chuno')
                        mode=('skip','both','overwrite')[policy.current()]
                        if not dest or not messagebox.askyesno('Restore',f'{len(keys)} files · {policy.get()} · {dest}?'):
                            return
                        health.set('Files check aur restore ho rahi hain…')
                        retry=resume.get()
                        worker(lambda:family.selection(*config,snapshot,term,dest,mode,keys,retry),health.set)
                    save.config(command=export,state='normal')
                worker(lambda:family.selection(*config,snapshot,term),loaded)
            ttk.Button(panel,text='Preview files',command=preview).pack()
            save=ttk.Button(panel,text='Chuni hui files restore karo',state='disabled')
            save.pack()
        worker(lambda:family.snapshots(*config),show)
    ttk.Button(frame,text='Date aur files chuno',command=browse).pack()
    ttk.Label(frame,textvariable=health,wraplength=470).pack()
    tick()


def remote(action):
    from family import remote as connect
    if busy:
        return
    if action=='on' and not messagebox.askyesno('Private sharing','Tailscale wale devices server tak pahunch sakte hain. Sirf apni family ko access do. Kya local login set hai aur sharing shuru karni hai?'):
        return
    def task():
        try:
            return connect(action)
        except Exception:
            return 'Tailscale, private network aur server login check karo. Status dobara dekho.'
    notice.set('Connection check…')
    worker(task,notice.set)


actions([('Update',upgrade),('Backup Drive',wizard),('Tailscale status',lambda:remote('status')),('Sharing on',lambda:remote('on')),('Sharing off',lambda:remote('off'))])

actions([('Alerts',lambda:alerts.settings(window,worker,notice)),('Detect drives', refresh), ('Start server', start), ('Stop server', stop), ('Eject primary', remove)])
actions([('Family admin', family), ('Backup now', backup), ('Open workspace', lambda: webbrowser.open('http://localhost:8080')),
         ('AI photo search', search), ('TV slideshow', lambda: webbrowser.open((ROOT/'docs/tv.html').as_uri()))])
ttk.Label(panel, text='Backups pause the server. Save your recovery key separately. For live encryption use an already encrypted drive.', wraplength=650).pack(anchor='w', pady=12)
ttk.Label(panel, textvariable=notice, wraplength=650, foreground='#14775c').pack(anchor='w')


def close():
    if busy:
        return
    if not host or messagebox.askokcancel('Leave server running?', 'Scheduled backups will stop. Docker services stay running.'):
        window.destroy()


window.protocol('WM_DELETE_WINDOW', close)
poll()
periodic()
refresh()
window.mainloop()
