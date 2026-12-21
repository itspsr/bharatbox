"""Build a candidate record from GitHub Actions conclusions on a single revision."""
import json,subprocess,sys,re
from pathlib import Path
from scripts.gates import AUTO,check

# Absent workflows and incomplete runs are not evidence. A partial test suite
# must never be substituted for the corresponding acceptance workflow.
REQUIRED={
 'ci':['CI','Flutter'],
 'dependencies':['Production dependency assessment'],
 'accountParity':['Packaged account parity'],
 'migration':['Historical volume migration'],
 'vault4GiB200MiB':['Vault process budget and recovery'],
 'lighthouse':['Website checks'],
 'artifactChecksums':['Candidate artifact verification'],
 'hygiene':['Website checks','Repository hygiene'],
 'assetLicenses':['Website checks'],
 'languages':['Application locale coverage'],
}
def generate(current,sha,runs):
    check(current)
    if not re.fullmatch('[0-9a-f]{40}',sha) or set(REQUIRED)!=set(AUTO):raise ValueError('Invalid evidence revision')
    latest={}
    for r in runs:
        if r['head_sha']!=sha or r['event']!='pull_request':continue
        name=r['name']
        if name not in latest or r['id']>latest[name]['id']:latest[name]=r
    evidence={k:[latest[n]['id'] for n in names if n in latest and latest[n]['status']=='completed' and latest[n]['conclusion']=='success'] for k,names in REQUIRED.items()}
    decisions={k:len(evidence[k])==len(names) for k,names in REQUIRED.items()}
    return {**current,'automated':decisions,'evidence':{'revision':sha,'runs':evidence}}

def verify_source(sha):
    if not re.fullmatch('[0-9a-f]{40}',sha):raise ValueError('Invalid revision')
    subprocess.run(['git','merge-base','--is-ancestor',sha,'HEAD'],check=True)
    subprocess.run(['git','diff','--quiet',sha,'HEAD','--','.',':!release-gates.json',':!human-test-results.md'],check=True)

def fetch(sha):
    path='repos/itspsr/bharatbox/actions/runs?event=pull_request&head_sha='+sha+'&per_page=100'
    return json.loads(subprocess.check_output(['gh','api',path]))['workflow_runs']

if __name__=='__main__':
    path=Path('release-gates.json')
    current=json.loads(path.read_text())
    if sys.argv[1:]==['verify']:
        ref=current['evidence']['revision']
        verify_source(ref)
        if generate(current,ref,fetch(ref))!=current:sys.exit('Actions evidence no longer matches')
    elif len(sys.argv)==4 and sys.argv[1]=='record':
        ref=sys.argv[2]
        verify_source(ref)
        runs=fetch(ref) if sys.argv[3]=='github' else json.loads(Path(sys.argv[3]).read_text())
        computed=generate(current,ref,runs)
        path.write_text(json.dumps(computed,indent=2)+'\n')
    else:sys.exit('Expected verify or record REVISION github')
