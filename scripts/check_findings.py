"""Match previously reviewed code lines exactly. Never print source text."""
import hashlib
import json
import sys
from pathlib import Path

def check(results, reviewed):
    for filename, items in results.items():
        lines = Path(filename).read_text().splitlines()
        for item in items:
            number = item["line_number"]
            digest = hashlib.sha256((filename + "\0" + lines[number-1]).encode()).hexdigest()
            if list(bytes.fromhex(digest)) not in reviewed:
                raise SystemExit(f"Review needed in {filename} at line {number}")

if __name__ == "__main__":
    check(json.loads(Path(sys.argv[1]).read_text())["results"],
          json.loads(Path("scripts/reviewed-fixtures.json").read_text()))
