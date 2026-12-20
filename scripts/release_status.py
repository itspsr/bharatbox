from pathlib import Path
import sys

def update(text,stable):
    label='Stable' if stable else 'Release Candidate'
    tag='v3.0.0' if stable else 'v3.0.0-rc1'
    return (text.replace('3.0 development preview',label).replace('Release Candidate',label)
            .replace('/releases/tag/v2.3.0','/releases/tag/'+tag)
            .replace('/releases/tag/v3.0.0-rc1','/releases/tag/'+tag)
            .replace('/releases/download/v3.0.0-rc1/','/releases/download/'+tag+'/'))

if __name__=='__main__':
    if sys.argv[1:]!=['stable']:sys.exit(1)
    for f in [*Path('docs').rglob('*.html'),*Path('.').glob('README*.md')]:
        text=f.read_text()
        if 'Release Candidate' in text:f.write_text(update(text,True))
