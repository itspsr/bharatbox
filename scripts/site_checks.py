"""Check the Pages subdirectory, localized metadata and relative destinations."""
import json,re,subprocess
from pathlib import Path
from urllib.parse import urlsplit,unquote
from bs4 import BeautifulSoup

root=Path('docs').resolve()
base='https://bharatbox.cloud/'
pages={p:BeautifulSoup(p.read_text(),'html.parser') for p in root.rglob('*.html') if not re.fullmatch('google[0-9a-f]+[.]html', p.name)}
languages={'':'en','hi/':'hi','hinglish/':'hi-Latn'}
count=0
for page,soup in pages.items():
    assert len(soup.select('h1'))==1 and soup.html.get('lang'),page
    for el in soup.select('script[type="application/ld+json"]'):
        json.loads(el.string)
    for el in soup.select('[href],[src],video[poster]'):
        link=urlsplit(el.get('href') or el.get('src') or el.get('poster') or '')
        if link.scheme or link.netloc:continue
        p=(root / unquote(link.path.lstrip("/").removeprefix("bharatbox/"))).resolve() if link.path.startswith("/") else (page.parent/unquote(link.path)).resolve() if link.path else page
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
from sitemap import pages as published_pages
from xml.etree import ElementTree as ET
assert {node.text for node in ET.parse(root / "sitemap.xml").findall(".//{*}loc")} == {url for _, url in published_pages()}

# Test the static links as well as the API-powered download cards.
config=json.loads((root/'site/release-config.json').read_text())
if config['channel']=='beta':
    from beta_packages import TAG as candidate, package_names
    # Public download links must remain on the actual published beta until
    # the next candidate is released. Validate all links against that inventory.
    TAG = config['tag']
    assert re.fullmatch(r"v\d+\.\d+\.\d+-beta\.\d+", TAG)
    assert tuple(map(int,re.findall(r"\d+",TAG))) <= tuple(map(int,re.findall(r"\d+",candidate)))
    NAMES = package_names(TAG)
    prefix=f'https://github.com/itspsr/bharatbox/releases/download/{TAG}/'
    for page in [root/'download.html',*Path('.').glob('README*.md')]:
        files=set(re.findall(re.escape(prefix)+r'([\w.-]+)',page.read_text()))
        expected=NAMES if page.suffix=='.html' else NAMES|{'SHA256SUMS'}
        assert files==expected,(page,files^expected)
        assert '/download/v2.3.0/BharatBox-v2.3.0-pi-arm64-untested.img.xz' in page.read_text()
    for lang in languages:
        doc=pages[root/lang/'index.html']
        assert TAG in doc.select_one('.status').get_text()
        assert doc.select_one('#downloads a.btn')['href'].endswith('download.html#builds')
        assert [d['id'] for d in doc.select('details.device')]==['install-'+k for k in ('mac','android','windows','linux','ios','usb','hdd','pi')]
        for device in doc.select('details.device'):
            assert len(device.select('li')) == 3 and device.select_one('a[href]')
for page,soup in pages.items():
    assert not re.search(r'sha-?256|checksum|ssh[ -]key',str(soup),re.I),page

# Verify public absolute links as well as the older document-relative references.
inventory = {url: file for file,url in published_pages()}
for selector, attribute, low, high in [('title',None,50,60),('meta[name=description]','content',140,160)]:
    seen = set()
    for url, file in inventory.items():
        els = pages[file].select(selector)
        assert len(els)==1, (file,selector)
        value = els[0].get(attribute) if attribute else els[0].get_text()
        assert low <= len(value) <= high and value not in seen,(file,value,len(value))
        seen.add(value)
for url,file in inventory.items():
    soup = pages[file]
    assert soup.select_one('link[rel=canonical]')['href']==url
    assert soup.select_one('script[type="application/ld+json"]')
    for el in soup.select('a[href],link[hreflang],img[src],script[src],meta[property="og:image"],meta[name="twitter:image"]'):
        dest = el.get('href') or el.get('src') or el.get('content') or ''
        if not dest.startswith(base):
            continue
        link = urlsplit(dest)
        path = (root / unquote(link.path.lstrip('/').removeprefix('bharatbox/'))).resolve()
        if path.is_dir():path /= 'index.html'
        assert path.is_relative_to(root) and path.is_file(), (url,dest)
        if link.fragment and path in pages:
            assert pages[path].find(id=link.fragment),(url,dest)
        if el.name=='link' and path in pages and path!=file:
            assert pages[path].find('link',href=url,hreflang=soup.html['lang']),(url,dest)
    for img in soup.select('img'):
        assert all(img.has_attr(a) for a in ['width','height','alt']),file
    for block in soup.select('script[type="application/ld+json"]'):
        data = json.loads(block.string)
        assert data['@context']=='https://schema.org', file
        for node in data.get('@graph',[data]):
            assert node['@type']
            if node['@type']=='FAQPage':
                for item in node['mainEntity']:
                    assert item['name'] in soup.get_text(' ',strip=True),file
                    assert item['acceptedAnswer']['text'] in soup.get_text(' ',strip=True),file
            if node['@type']=='HowTo':
                assert node['step'] and all(x['text'] for x in node['step']),file
print(len(inventory),'canonical pages checked')
