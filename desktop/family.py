"""Desktop helpers. Use only explicitly selected, previously enrolled volumes."""
from pathlib import Path
import json
import re
import subprocess
import time
from urllib.request import build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.error import HTTPError

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def private_server():
    client=build_opener(ProxyHandler({}),NoRedirect())
    base='http://127.0.0.1:8080/api/'
    with client.open(base+'health',timeout=4) as response:
        if response.status!=200:
            return False
    try:
        client.open(base+'drive/items',timeout=4).close()
    except HTTPError as err:
        return err.code==401
    return False

def ts(*args):
    return subprocess.run(['tailscale',*args],check=True,timeout=12,capture_output=True,text=True).stdout

def remote(action):
    info=json.loads(ts('status','--json'))
    domain=info['Self']['DNSName'].rstrip('.')
    if info['BackendState']!='Running' or not re.fullmatch(r'[a-z0-9.-]+\.ts\.net',domain):
        raise ValueError('Pehle dono devices par Tailscale login karo.')
    config=json.loads(ts('serve','status','--json') or '{}') or {}
    web=config.get('Web') or {}
    route=web.get(domain+':443',{}).get('Handlers',{}).get('/',{})
    active=route.get('Proxy','').rstrip('/')=='http://127.0.0.1:8080'
    if any((config.get('AllowFunnel') or {}).values()):
        raise ValueError('Public sharing on hai. Pehle use band karo.')
    if action=='status':
        return 'https://'+domain if active else 'Private sharing off'
    if action=='on':
        if web or config.get('TCP') or config.get('Services'):
            raise ValueError('Existing sharing ko change nahi kiya.')
        if not private_server():
            raise ValueError('Login check failed. Sharing off hai.')
        ts('serve','--bg','http://127.0.0.1:8080')
    elif action=='off':
        if not active or len(web)!=1 or len(web[domain+':443']['Handlers'])!=1:
            raise ValueError('BharatBox ka alag route nahi mila.')
        ts('serve','--https=443','off')
    return remote('status')

def backup(source,drive,expected,restore_to=None):
    from scripts.mirror import mirror,repository,restore
    data,disk=Path(source),Path(drive)
    if restore_to:
        cmd=repository(data,disk,expected)
        records=json.loads(subprocess.check_output(cmd+['snapshots','--tag','portable','--json'],stderr=subprocess.DEVNULL))
        if not records:
            raise ValueError('Snapshot nahi mila')
        snapshot=max(records,key=lambda row:row['time'])['id']
        restore(data,disk,expected,Path(restore_to)/'BharatBox-restored',snapshot)
        return 'Restore ho gaya · sample file kholo'
    mirror(data,disk,expected)
    return 'Last backup · '+time.strftime('%d %b %Y %H:%M')

def alarm(free,total,health,temp):
    if str(health).lower() in ('failed','failing','unhealthy','warning') or (isinstance(temp,(int,float)) and temp>=55):
        return 'Hard drive mein problem lag rahi hai, backup abhi lo. '
    if free<max(2**30,total//20):
        return 'Jagah bahut kam hai. '
    return ''

def mounted(drive):
    return bool(drive) and Path(drive).is_mount() and (Path(drive)/'.bharatbox-drive.json').is_file()

def safe_backup(*args):
    try:
        return backup(*args)
    except (OSError,ValueError,KeyError,subprocess.SubprocessError) as exc:
        raise ValueError('Drive, backup password aur folder check karo. Original files wahi hain.') from exc
