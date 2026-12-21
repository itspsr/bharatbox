"""Match previously reviewed code lines exactly. Never print source text."""
import hashlib
import json
import sys
import re
import subprocess
from pathlib import Path

def is_public_commit(filename, item, line):
    """A recorded Git object ID must be an exact commit in this checkout's history."""
    if filename != "release-gates.json" or item["type"] != "Hex High Entropy String":
        return False
    match = re.fullmatch(r'    "revision": "([a-f0-9]{40})",', line)
    if not match:
        return False
    sha = match.group(1)
    if json.loads(Path(filename).read_text()).get("evidence", {}).get("revision") != sha:
        return False
    return subprocess.run(["git", "merge-base", "--is-ancestor", sha, "HEAD"],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0


def check(results, reviewed):
    for filename, items in results.items():
        lines = Path(filename).read_text().splitlines()
        for item in items:
            number = item["line_number"]
            digest = hashlib.sha256((filename + "\0" + lines[number-1]).encode()).hexdigest()
            if list(bytes.fromhex(digest)) not in reviewed and not is_public_commit(filename, item, lines[number-1]):
                raise SystemExit(f"Review needed in {filename} at line {number}")

if __name__ == "__main__":
    check(json.loads(Path(sys.argv[1]).read_text())["results"],
          json.loads(Path("scripts/reviewed-fixtures.json").read_text()))
