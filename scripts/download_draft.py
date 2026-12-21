"""Compare the draft inventory before downloading by immutable asset ID."""
from pathlib import Path
import json,os,subprocess,sys

def inventory(releases,tag,expected):
    draft,=[r for r in releases if r['draft'] and r['tag_name']==tag]
    assets=draft['assets']
    if len(assets)!=len(expected) or {a['name'] for a in assets}!=expected:
        raise ValueError('Draft inventory mismatch')
    return [(a['name'],int(a['id'])) for a in assets]

if __name__=='__main__':
    tag,source,target=sys.argv[1:]
    api=['gh','api']
    base='repos/'+os.environ['GITHUB_REPOSITORY']+'/releases'
    pages=json.loads(subprocess.check_output(api+[base,'--paginate','--slurp']))
    for name,identifier in inventory([r for page in pages for r in page],tag,{f.name for f in Path(source).iterdir()}):
        with (Path(target)/name).open('xb') as out:
            subprocess.run(api+[base+'/assets/'+str(identifier),'-H','Accept: application/octet-stream'],stdout=out,check=True)
