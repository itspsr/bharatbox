#!/bin/sh
set -eu
umask 077
[ "$#" = 4 ] || { echo 'Usage: portable-nightly.sh LIBRARY MOUNTED_BACKUP_DRIVE REPOSITORY_ID STATUS_JSON' >&2; exit 2; }
cd "$(dirname "$0")/../.."
# The existing mirror performs a consistent SQLite copy, drive identity checks,
# immutable object backup and a full Restic data check.
python3 scripts/mirror.py "$1" "$2" "$3"
python3 - "$4" <<'PY'
import os,json,sys,tempfile
from datetime import datetime,timezone
from pathlib import Path
out=Path(sys.argv[1])
fd,name=tempfile.mkstemp(dir=out.parent,prefix='.bb-backup-')
try:
    with os.fdopen(fd,'w') as handle:
        json.dump({'lastSuccess':datetime.now(timezone.utc).isoformat()},handle);handle.flush();os.fsync(handle.fileno())
    os.replace(name,out)
finally: Path(name).unlink(missing_ok=True)
PY
