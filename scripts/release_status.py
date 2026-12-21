"""Change only the current product surfaces. Preserve historical download tables."""
from pathlib import Path
import re,sys,json
BASE='https://github.com/itspsr/bharatbox/releases'

def update(text,stable):
    label='Stable' if stable else 'Release Candidate'
    tag='v3.0.0' if stable else 'v3.0.0-rc1'
    text=re.sub(r'v3\.0\.0-beta\.1 · (?:Development Preview|परीक्षण संस्करण)', 'v3.0.0 · '+label,text)
    text=text.replace('BharatBox v3.0.0-beta.1<span','BharatBox v3.0.0 · '+label+'<span')
    text=text.replace('/releases/tag/v3.0.0-beta.1','/releases/tag/'+tag)
    text=text.replace('/download/v3.0.0-beta.1/SHA256SUMS','/download/'+tag+'/SHA256SUMS')
    if '**v3.0.0 · '+label+'**' in text:
        start=text.index('**v3.0.0 · '+label+'**')
        end=text.index('<div id="setup">',start)
        text=text[:start]+f'[{tag} · {label}]({BASE}/tag/{tag}) · [SHA256SUMS]({BASE}/download/{tag}/SHA256SUMS)\n\n'+text[end:]
    for placeholder in ('v3.0 Release Candidate in progress','v3.0 का परीक्षण जारी है','v3.0 ki testing jaari hai','3.0 development preview'):
        text=text.replace(placeholder,'v3.0.0 · '+label)
    text=text.replace('Release Candidate',label)
    text=re.sub(r'(<section [^>]*id="downloads"[^>]*>.*?</h2><p>).*?(</p>)',r'\g<1>'+tag+' · '+label+r'\2',text)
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

    stable=sys.argv[1]=='stable'
    config={'channel':'stable' if stable else 'rc','tag':'v3.0.0' if stable else 'v3.0.0-rc1'}
    Path('docs/site/release-config.json').write_text(json.dumps(config,indent=2)+'\n')
