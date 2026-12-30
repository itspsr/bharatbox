"""Run only from the full-server synthetic integration suite."""
import base64
import json
from pathlib import Path
import sys
import tempfile
import zipfile
from scripts.takeout import stage
from scripts.takeout_import import Server, ingest


def exercise(config):
    server = Server(config['base'])
    server.cookie = config['cookie']
    try:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            archives = [root/'one.zip', root/'two.zip']
            for index, path in enumerate(archives):
                with zipfile.ZipFile(path,'w') as archive:
                    name = f'Family {index}/sample.jpg'
                    archive.writestr(name,base64.b64decode(config['content']))
                    archive.writestr(name+'.json',json.dumps(dict(
                        title='sample.jpg',photoTakenTime=dict(timestamp='1704067200'))))
            stage(archives,root/'stage')
            for _ in range(2):
                if ingest(server,root/'stage'):
                    raise RuntimeError('Takeout smoke import failed')
    finally:
        server.conn.close()


if __name__ == '__main__':
    exercise(json.load(sys.stdin))
