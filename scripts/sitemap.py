"""Regenerate the project Pages sitemap with per-file commit dates."""
from datetime import datetime, timezone
from pathlib import Path
from subprocess import check_output
from xml.etree import ElementTree as ET
import re
root = Path(__file__).resolve().parents[1]
docs = root / 'docs'
base = 'https://itspsr.github.io/bharatbox/'

def pages():
    for f in sorted(docs.rglob('*.html')):
        if f.name == '404.html' or re.fullmatch('google[0-9a-f]+[.]html', f.name):
            continue
        yield f, base + f.relative_to(docs).as_posix().removesuffix('index.html')

if __name__ == '__main__':
    tree = ET.Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
    for f, url in pages():
        day = check_output(['git', 'log', '-1', '--format=%cs', '--', str(f)], cwd=root, text=True).strip()
        if not day or check_output(['git','status','--porcelain','--',str(f)], cwd=root):
            day = datetime.now(timezone.utc).date().isoformat()
        item = ET.SubElement(tree, 'url')
        ET.SubElement(item, 'loc').text = url
        ET.SubElement(item, 'lastmod').text = day
    ET.indent(tree)
    ET.ElementTree(tree).write(docs / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
