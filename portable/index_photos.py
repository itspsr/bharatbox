"""Opt-in local OCR for trusted portable images. Does not send or delete files."""
import argparse
import tempfile
import datetime
from pathlib import Path
import re
import sqlite3
import subprocess


def renewal(text):
    match = re.search(r"(?:valid until|valid till|expiry|renewal|समाप्ति)\s*[:\-]?\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})", text, re.I)
    if match:
        day, month, year = map(int, match.groups())
        try:
            return datetime.date(year, month, day).isoformat()
        except ValueError:
            pass
    return None


def index(data, languages):
    with sqlite3.connect((data / "photos.sqlite").as_uri()+"?mode=rw",uri=True) as db:
        for digest,name in db.execute("SELECT hash,name FROM photos").fetchall():
            if name.lower().endswith(".mp4") or not re.fullmatch("[a-f0-9]{64}",digest):
                continue
            image=data/digest
            if image.is_symlink() or image.stat().st_size>20000000:
                continue
            with tempfile.TemporaryDirectory() as tmp:
                try:
                    from PIL import Image
                    if __package__:
                        from .preprocess import prepare
                    else:
                        from preprocess import prepare
                    with Image.open(image) as original:
                        if original.width*original.height>24000000:
                            continue
                        image=Path(tmp)/'normalized.png'
                        prepare(original).save(image)
                except ImportError:
                    pass
                except (OSError,ValueError,Image.DecompressionBombError):
                    continue
                result=subprocess.run(["tesseract",str(image),"stdout","-l",languages,"--psm","6"],capture_output=True,timeout=60)
            if result.returncode:
                print("Skipped unreadable image",digest[:8])
                continue
            text=result.stdout.decode()[:50000]
            db.execute("DELETE FROM search WHERE hash=?",(digest,))
            db.execute("INSERT INTO search VALUES(?,?)",(name+" "+text,digest))
            date=renewal(text)
            if date:
                print("Check the original before creating a reminder",name,date)
            db.commit()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("data",type=Path)
    parser.add_argument("--languages",choices=["eng","hin+eng","eng+hin"],default="eng+hin")
    opts=parser.parse_args()
    index(opts.data.resolve(),opts.languages)
