"""Preview independent backup retention; apply only with an explicit flag."""
import argparse
import json
from pathlib import Path
import subprocess

from scripts.mirror import repository

POLICY=['forget','--keep-daily','7','--keep-weekly','4','--keep-monthly','12','--json']

def maintain(data,drive,expected,apply=False):
    cmd=repository(Path(data),Path(drive),expected)
    def checked(*args):
        return subprocess.check_output(cmd+list(args),stderr=subprocess.DEVNULL)
    # Guard against removing recoverable copies when the repository is unhealthy.
    checked('check','--read-data')
    plan=json.loads(checked(*POLICY,'--dry-run'))
    if not isinstance(plan,list) or any(not isinstance(group,dict) for group in plan):
        raise ValueError('Unexpected backup retention plan')
    removed=sum(len(group.get('remove') or []) for group in plan)
    if apply and removed:
        checked(*POLICY)
        checked('check','--read-data')
    # Counts only; never print snapshot paths or recovery material.
    return {'snapshotsSelected':removed,'applied':bool(apply and removed)}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('data')
    parser.add_argument('drive')
    parser.add_argument('repository_id')
    parser.add_argument('--apply',action='store_true',help='Apply the reviewed retention policy; never prune')
    args=parser.parse_args()
    try:
        print(json.dumps(maintain(args.data,args.drive,args.repository_id,args.apply)))
    except (OSError,KeyError,ValueError,subprocess.CalledProcessError):
        raise SystemExit('Backup retention cancelled. Verify the selected drive and repository locally.')
