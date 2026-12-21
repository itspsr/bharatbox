"""Submit public URLs using the project-scoped IndexNow verification file."""
from sitemap import docs,base,pages
import json,re,sys
from urllib.request import Request,urlopen
key, = [p.stem for p in docs.glob('*.txt') if re.fullmatch('[a-f0-9]{32}', p.stem)]
location = base + key + '.txt'
urls = [url for _,url in pages()]
if sys.argv[1:]:
    if not set(sys.argv[1:]).issubset(urls):
        sys.exit('Use full HTTPS URLs from the BharatBox sitemap.')
    urls = sys.argv[1:]
if urlopen(location,timeout=20).read().decode().strip() != key:
    sys.exit('Wait for the public key file to deploy.')
data = dict(host='itspsr.github.io',key=key,keyLocation=location,urlList=urls)
request = Request('https://api.indexnow.org/indexnow', data=json.dumps(data).encode(),
                  headers={'Content-Type':'application/json; charset=utf-8'})
with urlopen(request,timeout=30) as response:
    print(response.status, len(urls), 'URLs submitted. Acceptance does not guarantee indexing.')
