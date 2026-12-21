"""Derive only human decisions from the exact tracked release record."""
from datetime import date
import json,os,re,subprocess,tempfile
from pathlib import Path
from urllib.parse import urlsplit
from scripts.gates import HUMAN,check

def parse(text,tag):
    if text.splitlines()[0]!='# Human test results · '+tag:
        raise ValueError('Wrong candidate')
    answers={}
    for line in text.splitlines():
        if not line.startswith('|'):continue
        cells=[s.strip() for s in line.strip()[1:-1].split('|')]
        if cells[0] in ('Gate','---'):continue
        if len(cells)!=8 or not line.endswith('|'):raise ValueError('Expected eight fields')
        gate,tester,when,device,steps,result,link,notes=cells
        if gate not in HUMAN or gate in answers or result not in ('pending','fail','pass'):
            raise ValueError('Unknown gate, duplicate, or invalid result')
        if result=='pass':
            url=urlsplit(link)
            if (not all((tester,device,steps)) or date.fromisoformat(when)>date.today()
                or url.scheme!='https' or not url.hostname or url.username or len(url.path)<2
                or any(c.isspace() for c in link)):
                raise ValueError('Incomplete pass evidence for '+gate)
        answers[gate]=result=='pass'
    if set(answers)!=set(HUMAN):raise ValueError('Missing human gate')
    return answers

def apply(root,write=False):
    def committed(name):
        data=subprocess.check_output(['git','show','HEAD:'+name],cwd=root)
        if (root/name).read_bytes()!=data or subprocess.run(['git','diff','--cached','--quiet','HEAD','--',name],cwd=root).returncode:
            raise ValueError('Commit '+name+' first')
        return data.decode()
    path=root/'release-gates.json'
    gates=json.loads(committed(path.name))
    check(gates)
    results=parse(committed('human-test-results.md'),gates['candidate'])
    if write:
        gates['human']=results
        with tempfile.NamedTemporaryFile('w',dir=root,delete=False) as out:
            json.dump(gates,out,indent=2)
            out.write('\n')
            out.flush()
            os.fsync(out.fileno())
        os.replace(out.name,path)
    elif gates['human']!=results:
        raise ValueError('Evidence and human flags differ')
    return sum(results.values())
