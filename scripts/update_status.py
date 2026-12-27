"""Opt-in, notify-only published-version check. No credentials or user data sent."""
from datetime import datetime, timezone, timedelta
import json
import re
from pathlib import Path
import subprocess
from urllib.request import Request, urlopen
from urllib.error import URLError
from scripts.backup.schedule import write_status

URL = 'https://api.github.com/repos/itspsr/bharatbox/releases?per_page=20'
SEMVER = re.compile(r'^v?(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$')


def version(value):
    if not isinstance(value, str) or len(value)>100:
        return None
    match = SEMVER.fullmatch(value)
    if not match:
        return None
    fields = tuple(int(n) for n in match.groups()[:3])
    pre = match[4]
    parts = []
    for part in pre.split('.') if pre else []:
        if part.isdigit():
            if len(part)>1 and part.startswith('0'):
                return None
            parts.append((0, int(part)))
        else:
            parts.append((1, part))
    return (*fields, int(pre is None), tuple(parts))


def installed():
    return subprocess.check_output(
        ['docker','compose','exec','-T','api','node','-p','require("./package.json").version'],
        stderr=subprocess.DEVNULL, timeout=15).decode().strip()


def published():
    with urlopen(Request(URL, headers={'Accept':'application/vnd.github+json','User-Agent':'BharatBox-update-check'}),
                 timeout=12) as response:
        if not response.geturl().startswith('https://api.github.com/'):
            raise ValueError('Unexpected version feed')
        raw=response.read(512*1024+1)
        if len(raw)>512*1024:
            raise ValueError('Version feed too large')
        return json.loads(raw)


def due(path, now):
    try:
        row=json.loads(path.read_text())
        checked=datetime.fromisoformat(row['checkedAt'])
        if checked.tzinfo and timedelta(0)<=now-checked<timedelta(hours=24):
            return False
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        pass
    return True


def check(path: Path, channel='stable', now=None, force=False):
    now=now or datetime.now(timezone.utc)
    if channel not in ('stable','beta') or not path.is_absolute() or not path.parent.is_dir():
        raise ValueError('Invalid local update report')
    if not force and not due(path,now):
        return 'not-due'
    report={'state':'unavailable','checkedAt':now.isoformat(),'installed':None,'latest':None}
    try:
        current=installed()
        key=version(current)
        if key is None:
            raise ValueError('Unknown installed version')
        report['installed']=current.removeprefix('v')
        rows=published()
        if not isinstance(rows,list):
            raise ValueError('Invalid release feed')
        releases=[]
        for row in rows:
            if not isinstance(row,dict) or row.get('draft') is not False:
                continue
            tag=row.get('tag_name')
            parsed=version(tag)
            if parsed is None or (channel=='stable' and (row.get('prerelease') or parsed[3]==0)):
                continue
            releases.append((parsed,tag.removeprefix('v')))
        if not releases:
            raise ValueError('No matching published release')
        latest,tag=max(releases)
        report.update(latest=tag,state='available' if latest>key else 'current')
    except (OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError, URLError):
        pass
    write_status(path,report)
    return report['state']
