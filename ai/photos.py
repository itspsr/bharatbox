"""Optional local inference. No models are downloaded or retained by this script."""
import argparse
import json
import getpass
import math
import time
from pathlib import Path
import os
from urllib.parse import urlsplit
from uuid import UUID


def group(groups, vector, photo, threshold=0.45):
    norm = math.hypot(*vector)
    if not norm:
        return
    unit = [x / norm for x in vector]
    score, index = max(((sum(a*b for a, b in zip(unit, ref, strict=True)), i)
                        for i, (ref, _) in enumerate(groups)), default=(-1, -1))
    if score >= threshold:
        groups[index][1].add(photo)
    else:
        groups.append((unit, {photo}))


def export_people(path, groups):
    matches = [sorted({photo for photo, _ in members}) for _, members in groups]
    with open(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as output:
        json.dump({'groups': [ids for ids in matches if len(ids) > 1]}, output)


def export_search(path, query, results, limit=100):
    """Export a private, bounded list of IDs in actual model rank order."""
    if not isinstance(query, str) or not query.strip() or len(query.strip()) > 200:
        raise ValueError("Search query must contain 1–200 characters")
    ids = []
    seen = set()
    for _, (photo_id, _) in sorted((r for r in results if math.isfinite(r[0])), key=lambda r: (-r[0], r[1][0])):
        if photo_id in seen:
            continue
        ids.append(str(UUID(photo_id)))
        seen.add(photo_id)
        if len(ids) >= limit:
            break
    with open(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as output:
        json.dump({'query': query.strip(), 'ids': ids}, output, ensure_ascii=False)


def watch_batches(fetch, delay, sleep=time.sleep):
    previous = None
    while True:
        batch = fetch()
        signature = sorted((item['id'], item['name']) for item in batch)
        if signature != previous:
            yield batch
            previous = signature
        if not delay:
            return
        sleep(delay)


def album_scope(entries, album):
    if album is None:
        return [entry for entry in entries if not entry.get('archived')]
    return [entry for entry in entries if str(album) in (entry.get('albums') or [])]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', default='http://localhost:8080')
    parser.add_argument('--email', required=True)
    parser.add_argument('--clip', help='Local CLIP model and processor directory')
    parser.add_argument('--query')
    parser.add_argument('--results', help='Export up to 100 ranked photo IDs to a new private JSON file for the web app')
    parser.add_argument('--faces', nargs=2, metavar=('YUNET', 'SFACE'))
    parser.add_argument('--people', help='Create a private JSON file for the Photos > People view')
    parser.add_argument('--watch', type=int, default=0, metavar='SECONDS',
                        help='Refresh local face groups on library changes (minimum 60 seconds)')
    parser.add_argument('--album', type=UUID, help='Process previews only for this owned album')
    parser.add_argument('--family-consent', action='store_true',
                        help='Confirm household consent for the selected album')
    parser.add_argument('--index',help='Private directory for an opt-in local OCR or CLIP index')
    parser.add_argument('--model-version',help='Unique version label for the local CLIP weights')
    parser.add_argument('--ocr',choices=['eng','hin','eng+hin'])
    parser.add_argument('--reindex',action='store_true')
    parser.add_argument('--erase-index',action='store_true')
    parser.add_argument('--low-power',action='store_true')
    opts = parser.parse_args()
    if opts.index:
        if not opts.family_consent or opts.faces or opts.people or opts.album:
            parser.error('Indexing needs --family-consent on your own library without face processing')
        if opts.erase_index:
            if any((opts.clip,opts.ocr,opts.reindex,opts.query,opts.results,opts.watch)):
                parser.error('Use --erase-index separately')
        elif not (opts.clip or opts.ocr) or bool(opts.clip)!=bool(opts.model_version):
            parser.error('Supply --ocr and/or both --clip and --model-version')
        if bool(opts.query)!=bool(opts.results) or (opts.watch and (opts.watch<60 or opts.query)):
            parser.error('Pair --query with --results. Use --watch separately with at least 60 seconds')
    elif any((opts.ocr,opts.reindex,opts.erase_index,opts.low_power,opts.model_version)):
        parser.error('Supply --index')
    if opts.album and not opts.family_consent:
        parser.error('Confirm consent with --family-consent before processing an album')
    if not opts.index and opts.watch and (opts.watch < 60 or not opts.people or opts.query):
        parser.error('--watch requires --people, --faces, at least 60 seconds and no text query')
    if opts.results and not opts.query:
        parser.error('--results requires --query')
    if opts.query and (not opts.query.strip() or len(opts.query.strip()) > 200):
        parser.error('Query must contain 1–200 characters')
    if opts.people and not opts.faces:
        parser.error('--people requires --faces')
    url = urlsplit(opts.origin)
    if (not url.hostname or url.username or url.path or url.query or url.fragment or
            (url.scheme != 'https' and opts.origin != 'http://localhost:8080')):
        parser.error('Use an HTTPS origin without a trailing slash or the local default')
    if not opts.index and (bool(opts.query) != bool(opts.clip) or not (opts.query or opts.faces)):
        parser.error('Supply both --query and --clip, or --faces with two local models')
    os.environ['HF_HUB_OFFLINE'] = '1'
    import requests
    if not opts.index:
        import numpy as np
        import cv2
    if opts.query and not opts.index:
        import torch
        from transformers import CLIPModel, CLIPProcessor
        processor = CLIPProcessor.from_pretrained(opts.clip, local_files_only=True)
        model = CLIPModel.from_pretrained(opts.clip, local_files_only=True).eval()
    if opts.faces:
        detector = cv2.FaceDetectorYN.create(opts.faces[0], '', (320, 320))
        recognizer = cv2.FaceRecognizerSF.create(opts.faces[1], '')
    with requests.Session() as session:
        def call(method, path, **kw):
            response = session.request(method, opts.origin+'/api/'+path,
                                       headers={'Origin': opts.origin}, timeout=45,
                                       allow_redirects=False, **kw)
            response.raise_for_status()
            if response.is_redirect:
                raise ValueError('Unexpected redirect')
            return response
        credentials = dict(email=opts.email, password=getpass.getpass(),
                           code=getpass.getpass('TOTP if enabled: '))
        call('POST', 'auth/login', json=credentials)
        del credentials
        results, groups = [], []
        try:
            if opts.index:
                from local_index import run
                return run(opts,call)
            for batch in watch_batches(lambda: album_scope(call('GET', 'photos').json(), opts.album), opts.watch):
                groups.clear()
                for entry in batch:
                    photo = str(UUID(entry['id']))
                    raw = call('GET', 'photos/'+photo+'/image').content
                    image = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
                    if image is None:
                        continue
                    label = (photo, entry['name'])
                    if opts.query:
                        batch = processor(text=[opts.query], images=cv2.cvtColor(image, cv2.COLOR_BGR2RGB),
                                          return_tensors='pt', padding=True, truncation=True)
                        with torch.inference_mode():
                            results.append((model(**batch).logits_per_image.item(), label))
                    if opts.faces:
                        detector.setInputSize((image.shape[1], image.shape[0]))
                        faces = detector.detect(image)[1]
                        if faces is not None:
                            for face in faces:
                                crop = recognizer.alignCrop(image, face)
                                group(groups, recognizer.feature(crop).flatten().tolist(), label)
                if opts.watch:
                    target = Path(opts.people)
                    snapshot = target.with_name(target.stem + '-' + str(time.time_ns()) + '.json')
                    export_people(snapshot, groups)
                    print('Private face groups saved to', snapshot, flush=True)
        finally:
            call('DELETE', 'auth/session')
    if opts.people:
        export_people(opts.people, groups)
    if opts.results:
        export_search(opts.results, opts.query, results)
    for score, label in sorted(results, reverse=True)[:20]:
        print(round(score, 2), label)
    for index, (_, members) in enumerate(groups, 1):
        if len(members) > 1:
            print('Possible match', index, sorted(members))


if __name__ == '__main__':
    main()
