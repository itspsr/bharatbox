"""Opt-in host-side health notification dispatcher. No web-supplied destinations."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
from desktop import alerts

EVENTS=frozenset(('space','disk','backup','queue','database','available','unavailable'))
ENV={
    'Telegram':('BB_ALERT_TELEGRAM_TOKEN','BB_ALERT_TELEGRAM_CHAT'),
    'Email':('BB_ALERT_SMTP_HOST','BB_ALERT_SMTP_USER','BB_ALERT_SMTP_PASSWORD','BB_ALERT_SMTP_RECIPIENT'),
    'Webhook':('BB_ALERT_HTTPS_WEBHOOK',),
}
HEALTH="""
const {Pool}=require('pg');
const {healthReport}=require('./dist/health-report.js');
const db=new Pool({connectionString:process.env.DATABASE_URL});
healthReport(db).then(report=>console.log(JSON.stringify(report.alerts)))
.catch(()=>{process.exitCode=1}).finally(()=>db.end())
"""


def providers(use_keyring=False):
    result={}
    for channel,keys in ENV.items():
        fields=[os.environ.get(key,'') for key in keys]
        if any(fields):
            if not all(fields):
                raise ValueError('Incomplete notification settings')
            result[channel]=fields
        elif use_keyring:
            value=alerts.store().get_password(alerts.SERVICE,channel)
            if value:
                fields=json.loads(value)
                if not isinstance(fields,list) or len(fields)!=len(keys) or not all(isinstance(v,str) and v for v in fields):
                    raise ValueError('Invalid protected notification settings')
                result[channel]=fields
    return result


def health():
    try:
        raw=subprocess.check_output(['docker','compose','exec','-T','api','bharatbox-api','node','-e',HEALTH],
                                    stderr=subprocess.DEVNULL,timeout=30)
        codes=json.loads(raw)
        if not isinstance(codes,list) or any(not isinstance(code,str) or code not in EVENTS for code in codes):
            raise ValueError('Unknown health signal')
        return set(codes)
    except (OSError,ValueError,subprocess.SubprocessError):
        return {'unavailable'}


def save(path,state):
    fd,temp=tempfile.mkstemp(dir=path.parent,prefix='.health-alert-')
    try:
        with os.fdopen(fd,'w') as out:
            json.dump(state,out)
            out.flush()
            os.fsync(out.fileno())
        os.replace(temp,path)
    finally:
        Path(temp).unlink(missing_ok=True)


def dispatch(path,channels,read=health,send=alerts.send,now=None,test=False):
    if not channels:
        return 0,0
    now=time.time() if now is None else now
    with os.fdopen(os.open(path.parent/'.health-alerts.lock',os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600),'w') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            return 0,0
        try:
            previous=json.loads(path.read_text())
            if not isinstance(previous,dict):
                previous={}
        except (OSError,ValueError):
            previous={}
        events={'test'} if test else read()&EVENTS
        state={}
        success=failed=0
        for channel,fields in channels.items():
            for event in sorted(events):
                key=channel+':'+event
                record=previous.get(key,{})
                if not isinstance(record,dict):
                    record={}
                next_attempt=record.get('next',0)
                if not test and isinstance(next_attempt,(int,float)) and now<next_attempt<=now+21600:
                    state[key]=record
                    continue
                try:
                    send(channel,fields,event)
                    success+=1
                    state[key]={'next':now+21600,'failures':0}
                except Exception:
                    # Do not print provider errors, credentials or destination URLs.
                    failed+=1
                    count=record.get('failures',0)
                    count=min(4,max(0,count)+1) if isinstance(count,int) else 1
                    state[key]={'next':now+min(3600,300*2**(count-1)),'failures':count}
        # Persist only active conditions. Recovery resets the cooldown.
        if not test:
            save(path,state)
        return success,failed


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--state',type=Path,required=True)
    parser.add_argument('--keyring',action='store_true')
    parser.add_argument('--test',action='store_true')
    args=parser.parse_args()
    os.umask(0o077)
    try:
        channels=providers(args.keyring)
        if not channels:
            print('Health alerts not configured')
            return 0
        success,failed=dispatch(args.state,channels,test=args.test)
        print(f'Health alerts: {success} sent, {failed} failed')
        return int(failed>0)
    except Exception:
        print('Health alerts unavailable. Check local configuration.')
        return 1


if __name__=='__main__':
    raise SystemExit(main())
