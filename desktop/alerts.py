"""Optional companion alerts. Send only fixed event text to a user-selected destination."""
import json
import re
import smtplib
import ssl
import threading
import time
from email.message import EmailMessage
from http.client import HTTPSConnection
from urllib.parse import urlsplit

EVENTS = {
    'test': 'Test message mil gaya.',
    'backup': 'Backup ruk gaya. Drive check karo.',
    'disk': 'Hard drive mein problem lag rahi hai. Backup abhi lo.',
    'space': 'Jagah kam hai. Drive check karo.',
    'update': 'Update aur backup ho gaye.',
    'rollback': 'Update ruk gaya. Pichhla version wapas aa gaya.',
    'queue': 'Media processing is overdue. Check your server.',
    'database': 'Database check reported a problem. Check your recovery copy.',
    'available': 'An update is available. Verify your backup before updating.',
    'unavailable': 'The server health report could not be reached. Check your server.',
}
FIELDS = {'Webhook': ('HTTPS URL',), 'Telegram': ('Bot token', 'Chat ID'),
          'Email': ('SMTP host', 'Email', 'App password', 'Recipient')}
SERVICE = 'BharatBox desktop alerts'
recent = {}
lock = threading.Lock()


def store():
    import keyring
    vault = keyring.get_keyring()
    if type(vault).__module__ not in ('keyring.backends.Windows', 'keyring.backends.macOS',
                                     'keyring.backends.SecretService', 'keyring.backends.kwallet'):
        raise RuntimeError('OS credential storage unavailable')
    return vault


def send(channel, fields, event):
    text = 'BharatBox · ' + EVENTS[event]
    if channel == 'Email':
        host, user, password, recipient = fields
        if not re.fullmatch(r'[a-zA-Z0-9.-]+', host) or any(
                not re.fullmatch(r'[^@\s,;<>]+@[^@\s,;<>]+', v) for v in (user, recipient)):
            raise ValueError()
        mail = EmailMessage()
        mail['Subject'],mail['From'],mail['To'] = 'BharatBox', user, recipient
        mail.set_content(text)
        with smtplib.SMTP_SSL(host, 465, timeout=10, context=ssl.create_default_context()) as client:
            client.login(user, password)
            client.send_message(mail)
        return
    if channel == 'Telegram':
        token, chat = fields
        if not re.fullmatch(r'\d+:[\w-]+', token) or not re.fullmatch(r'-?\d+', chat):
            raise ValueError()
        endpoint = 'https://api.telegram.org/bot'+token+'/sendMessage'
        data = {'chat_id': chat, 'text': text}
    elif channel == 'Webhook':
        endpoint, = fields
        data = {'text': text, 'event': event}
    else:
        raise ValueError()
    url = urlsplit(endpoint)
    if url.scheme!='https' or not url.hostname or url.username is not None or url.fragment:
        raise ValueError()
    connection = HTTPSConnection(url.hostname, url.port or 443, timeout=10)
    try:
        connection.request('POST', (url.path or '/')+('?' + url.query if url.query else ''),
                           json.dumps(data).encode(), {'Content-Type':'application/json'})
        if not 200 <= connection.getresponse().status < 300:
            raise ValueError()
    finally:
        connection.close()


def configure(channel, fields):
    try:
        vault = store()
        if fields is None:
            if vault.get_password(SERVICE,channel):
                vault.delete_password(SERVICE,channel)
            return 'Alerts band ho gaye.'
        send(channel, fields, 'test')
        vault.set_password(SERVICE,channel,json.dumps(fields))
        return 'Test bheja. Alerts chalu hain.'
    except Exception:
        return 'Settings ya computer ka protected password store check karo.'


def notify(event):
    if event not in EVENTS:
        return
    with lock:
        now = time.monotonic()
        if now-recent.get(event,-3600)<900:
            return
        recent[event]=now
    def deliver():
        for channel in FIELDS:
            try:
                raw=store().get_password(SERVICE,channel)
                if raw:
                    send(channel,json.loads(raw),event)
            except Exception:
                continue
    threading.Thread(target=deliver,daemon=True).start()


def settings(parent,worker,notice):
    import tkinter as tk
    from tkinter import ttk, messagebox
    box=tk.Toplevel(parent)
    box.title('Alerts · Beta')
    ttk.Label(box,text='Sirf status bheja jayega. File ka naam nahi. Email ke liye SSL port 465.').pack(padx=16,pady=10)
    tabs=ttk.Notebook(box)
    tabs.pack(fill='both',expand=True)
    def tab(channel,labels):
        frame=ttk.Frame(tabs,padding=12)
        tabs.add(frame,text=channel)
        entries=[]
        for label in labels:
            ttk.Label(frame,text=label).pack(anchor='w')
            field=ttk.Entry(frame,width=50,show='•' if label in ('Bot token','HTTPS URL','App password') else '')
            field.pack()
            entries.append(field)
        def apply(enable):
            values=[f.get() for f in entries] if enable else None
            if enable and (not all(values) or not messagebox.askyesno(channel,'Test bhejein aur alerts chalu karein?',parent=box)):
                return
            for field in entries:
                field.delete(0,'end')
            worker(lambda:configure(channel,values),notice.set)
        ttk.Button(frame,text='Test bhejo aur save karo',command=lambda:apply(True)).pack(pady=8)
        ttk.Button(frame,text='Alerts band karo',command=lambda:apply(False)).pack()
    for name,labels in FIELDS.items():
        tab(name,labels)
