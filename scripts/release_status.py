"""Change only the current product surfaces. Preserve historical download tables."""
from pathlib import Path
import re,sys
BASE='https://github.com/itspsr/bharatbox/releases'

def update(text,stable):
    label='Stable' if stable else 'Release Candidate'
    tag='v3.0.0' if stable else 'v3.0.0-rc1'
    text=text.replace('3.0 development preview', 'v3.0.0 · '+label).replace('Release Candidate',label)
    text=text.replace('BharatBox v2.3.0 · Beta','BharatBox v3.0.0 · '+label)
    text=re.sub(r'href="\.\.?/download.html#builds"',f'href="{BASE}/tag/{tag}"',text)
    text=text.replace('/releases/tag/v3.0.0-rc1','/releases/tag/'+tag)
    text=re.sub(r'/releases/download/(v2\.3\.0|v3\.0\.0-rc1)/SHA256SUMS',f'/releases/download/{tag}/SHA256SUMS',text)
    if '**v2.3.0 · Beta**' in text:
        a=text.index('**v2.3.0 · Beta**')
        b=text.index('<div id="setup">',a)
        text=text[:a]+f'[{tag} · {label} · Android, iOS, Windows, macOS, Linux, Pi, Docker]({BASE}/tag/{tag}) · [SHA256SUMS]({BASE}/download/{tag}/SHA256SUMS)\n\n'+text[b:]
    return text.replace('v3.0.0-rc1 · Release Candidate','v3.0.0 · '+label).replace('v3.0.0-rc1 · Stable','v3.0.0 · Stable')

if __name__=='__main__':
    if sys.argv[1:] not in (['stable'],['candidate']):sys.exit(1)
    for f in [Path('docs',lang,'index.html') for lang in ('','hi','hinglish')]+[Path(n) for n in ('README.md','README.hi.md','README.hinglish.md')]:
        f.write_text(update(f.read_text(),sys.argv[1]=='stable'))
