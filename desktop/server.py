"""Run with python desktop/server.py from the extracted repository."""
from pathlib import Path
import queue
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import ttk, messagebox, simpledialog, filedialog
import webbrowser
from host import Host, drives, status, eject, ROOT

window = tk.Tk()
window.title('BharatBox · Desktop Server')
window.geometry('810x570')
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


def worker(action, done):
    global busy
    if busy:
        return
    busy = True
    notice.set('Working… See the terminal for details.')

    def run():
        try:
            events.put((done, action(), None))
        except Exception as exc:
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
        worker(host.backup, notice.set)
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


actions([('Detect drives', refresh), ('Start server', start), ('Stop server', stop), ('Eject primary', remove)])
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
