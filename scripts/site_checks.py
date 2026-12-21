"""Check the Pages subdirectory, localized metadata and relative destinations."""
import json,re,subprocess
from pathlib import Path
from urllib.parse import urlsplit,unquote
from bs4 import BeautifulSoup

root=Path('docs').resolve()
base='https://itspsr.github.io/bharatbox/'
pages={p:BeautifulSoup(p.read_text(),'html.parser') for p in root.rglob('*.html') if not p.name.startswith('google')}
languages={'':'en','hi/':'hi','hinglish/':'hi-Latn'}
count=0
for page,soup in pages.items():
    assert len(soup.select('h1'))==1 and soup.html.get('lang'),page
    for el in soup.select('script[type="application/ld+json"]'):
        json.loads(el.string)
    for el in soup.select('[href],[src],video[poster]'):
        link=urlsplit(el.get('href') or el.get('src') or el.get('poster') or '')
        if link.scheme or link.netloc:continue
        p=(page.parent/unquote(link.path)).resolve() if link.path else page
        if p.is_dir():p=p/'index.html'
        assert p.is_relative_to(root) and p.is_file(),(page,p)
        if link.fragment and p in pages:assert pages[p].find(id=link.fragment),(p,link.fragment)
        count+=1
for path,lang in languages.items():
    soup=pages[root/path/'index.html']
    assert soup.style.string.strip()==(root/'site/family.css').read_text().strip()
    assert soup.html['lang']==lang and soup.select_one('[rel=canonical]')['href']==base+path
    for suffix,code in languages.items():
        assert soup.select_one(f'head link[hreflang="{code}"]')['href']==base+suffix
for page in Path('.').glob('README*.md'):
    for href in re.findall(r'\]\(([^)]+)\)',page.read_text()):
        if href.startswith(('https:', '#')):continue
        assert Path(href.split('#')[0]).is_file(),href
        count+=1
print(count,'local destinations checked')
for file in subprocess.check_output(['git','ls-files'],text=True).splitlines():
    assert not re.search(r'(^|/)(secrets/|\.env(?!\.example$)(\.|$))|\.(jks|keystore|mobileprovision|p12|pem|pfx|key)$',file,re.I)
    assert ('site'+'map.xml') not in file.lower()
    if file.startswith('docs/') or file.startswith('README'):
        assert ('site'+'map.xml').encode() not in Path(file).read_bytes().lower()
