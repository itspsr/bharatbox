"""Private opt-in preview index. SQLite rows are committed one image at a time."""
import difflib
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import time
import unicodedata
from uuid import UUID

WORDS = {'कार':'car','गाड़ी':'car','gaadi':'car','gadi':'car','बीमा':'insurance',
         'बीमे':'insurance','bima':'insurance','beema':'insurance','पैन':'pan',
         'पापा':'papa','गोवा':'goa','समुद्र':'beach','लाल':'red','कुत्ता':'dog',
         'यात्रा':'trip','तस्वीर':'photo','माँ':'mummy','बिल':'bill','रसीद':'receipt'}
STOP = set('ki ka ke ko in the on a of kaise dikhao photo photos दिखाओ का की के में'.split())


def tokens(text):
    text=unicodedata.normalize('NFC',text.casefold())
    clean=''.join(c if c.isalnum() or unicodedata.category(c).startswith('M') else ' ' for c in text)
    return [WORDS.get(w,w) for w in clean.split() if w not in STOP]


def lexical(query, text):
    words=set(tokens(text))
    if not query:
        return 0
    hits=sum(term in words or (len(term)>4 and bool(difflib.get_close_matches(
        term,words,n=1,cutoff=0.83))) for term in query)
    return hits/len(query) if hits*2>=len(query) else 0


def unit(vector):
    norm=math.hypot(*vector)
    if not math.isfinite(norm) or not norm:
        raise ValueError('Invalid embedding')
    return [x/norm for x in vector]


def private_path(root,origin,owner):
    root=Path(root).expanduser()
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    if root.is_symlink() or (os.name=='posix' and (root.stat().st_uid!=os.getuid() or root.stat().st_mode&0o077)):
        raise ValueError('Select a private directory accessible only to your account')
    scope=hashlib.sha256(json.dumps([origin,str(UUID(str(owner)))]).encode()).hexdigest()
    path=root/(scope+'.sqlite')
    if path.is_symlink():
        raise ValueError('Unexpected index link')
    return path


def database(path):
    if not path.exists():
        os.close(os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600))
    db=sqlite3.connect(path)
    db.execute('PRAGMA secure_delete=ON')
    db.execute('PRAGMA cache_size=-2048')
    db.execute('CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, version TEXT, config TEXT, text TEXT, vector TEXT)')
    db.execute('CREATE TEMP TABLE live(id TEXT PRIMARY KEY)')
    return db


def sync(db, fetch, infer, config, low=False):
    db.execute('DELETE FROM live')
    cursor=None
    count=changed=0
    while True:
        page=fetch(cursor)
        for entry in page['items']:
            if entry['archived'] or entry['media']!='photo':
                continue
            uid=str(UUID(entry['id']))
            version=str(UUID(entry['version']))
            db.execute('INSERT OR IGNORE INTO live VALUES(?)',(uid,))
            count+=1
            if db.execute('SELECT 1 FROM media WHERE id=? AND version=? AND config=?',
                          (uid,version,config)).fetchone():
                continue
            text,vector=infer(uid,version)
            with db:
                db.execute('INSERT OR REPLACE INTO media VALUES(?,?,?,?,?)',
                           (uid,version,config,text[:16384],json.dumps(unit(vector) if vector else [])))
            changed+=1
            if changed%25==0:
                print('Indexed',changed,flush=True)
            if low:
                time.sleep(.25)
        cursor=page['next']
        if not cursor:
            break
    with db:
        db.execute('DELETE FROM media WHERE id NOT IN (SELECT id FROM live)')
    return count,changed


def rank(db,query,vector=None):
    import heapq
    terms=tokens(query)
    embedding=unit(vector) if vector else None
    def scores():
        for uid,text,raw in db.execute('SELECT id,text,vector FROM media'):
            score=lexical(terms,text)
            if embedding:
                score+=sum(x*y for x,y in zip(embedding,json.loads(raw),strict=True))
            if score>0:
                yield score,(uid,'')
    return heapq.nlargest(100,scores())


def ocr(data,language):
    return subprocess.run(['tesseract','stdin','stdout','-l',language],input=data,
                          stdout=subprocess.PIPE,check=True,timeout=60).stdout.decode()


def run(opts,call):
    from contextlib import closing
    from photos import export_search
    path=private_path(opts.index,opts.origin,call('GET','account').json()['id'])
    if opts.erase_index:
        if path.exists():
            with closing(database(path)) as db:
                with db:
                    db.execute('DELETE FROM media')
                db.execute('VACUUM')
            path.unlink()
        return
    if opts.low_power:
        os.environ['OMP_THREAD_LIMIT']='1'
    config=json.dumps([1,opts.ocr,opts.model_version])
    if opts.clip:
        import torch
        from transformers import CLIPModel,CLIPProcessor
        if opts.low_power:
            torch.set_num_threads(1)
        processor=CLIPProcessor.from_pretrained(opts.clip,local_files_only=True)
        model=CLIPModel.from_pretrained(opts.clip,local_files_only=True,use_safetensors=True).eval()
    def infer(uid,version):
        raw=call('GET','photos/'+uid+'/image',params={'version':version}).content
        vector=[]
        if opts.clip:
            from PIL import Image
            from io import BytesIO
            with torch.inference_mode(),Image.open(BytesIO(raw)) as image:
                vector=model.get_image_features(**processor(images=image.convert('RGB'),return_tensors='pt'))[0].tolist()
        return (ocr(raw,opts.ocr) if opts.ocr else ''),vector
    def fetch(cursor):
        return call('GET','collections',params={'limit':100,**({'after':cursor} if cursor else {})}).json()
    with closing(database(path)) as db:
        if opts.reindex:
            with db:
                db.execute('DELETE FROM media')
        while True:
            print('Photos scanned, updated:',sync(db,fetch,infer,config,opts.low_power),flush=True)
            if opts.query:
                vector=None
                if opts.clip:
                    with torch.inference_mode():
                        vector=model.get_text_features(**processor(text=[' '.join(tokens(opts.query)) or opts.query],
                            return_tensors='pt',truncation=True))[0].tolist()
                results=rank(db,opts.query,vector)
                export_search(opts.results,opts.query,results)
            if not opts.watch:
                return
            time.sleep(opts.watch)
