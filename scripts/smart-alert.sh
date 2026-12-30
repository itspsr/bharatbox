#!/bin/sh
# Write an allowlisted health summary; do not expose raw SMART/serial data.
set -eu
umask 077
[ "$#" = 2 ] || { echo 'Usage: scripts/smart-alert.sh /dev/device /private/report.json' >&2; exit 2; }
case "$1" in /dev/*) ;; *) echo 'Choose a device under /dev.' >&2; exit 2;; esac
command -v smartctl >/dev/null || { echo 'smartctl is unavailable.' >&2; exit 2; }
temp=$(mktemp)
trap 'rm -f "$temp"' EXIT HUP INT TERM
smartctl -H -A -j "$1" >"$temp" 2>/dev/null || :
python3 - "$temp" "$2" <<'PY'
import json,os,sys,tempfile
from pathlib import Path
try: data=json.loads(Path(sys.argv[1]).read_text())
except (OSError,ValueError): data={}
passed=data.get('smart_status',{}).get('passed')
reading=data.get('temperature',{}).get('current')
status='passed' if passed is True else 'failed' if passed is False else 'unavailable'
if not isinstance(reading,(int,float)) or isinstance(reading,bool) or not 0<=reading<=150: reading=None
out=Path(sys.argv[2])
fd,name=tempfile.mkstemp(dir=out.parent,prefix='.bb-health-')
try:
    with os.fdopen(fd,'w') as handle:
        json.dump({'status':status,'temperatureC':reading},handle);handle.flush();os.fsync(handle.fileno())
    os.replace(name,out)
finally:
    Path(name).unlink(missing_ok=True)
if status!='passed' or reading is not None and reading>=55:
    print('SMART warning: check the selected drive and backup.')
    sys.exit(2)
print('SMART check recorded.')
PY
