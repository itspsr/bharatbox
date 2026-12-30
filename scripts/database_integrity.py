"""Opt-in database integrity check. Only a fixed status and date leave the host."""
import argparse
from datetime import datetime, timezone, timedelta
import json
import os
from pathlib import Path
import subprocess
from scripts.backup.schedule import write_status

DB = ['docker', 'compose', 'exec', '-T', 'db']
TIMEOUT = 3600


def check(report: Path):
    # The operator enables the PostgreSQL extension separately. Do not silently
    # install extensions or report success when the check is unavailable.
    status = 'unavailable'
    try:
        extension = subprocess.run(DB + ['psql', '-U', 'bharatbox', '-d', 'bharatbox', '-Atqc',
            "SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname='amcheck')"],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=30, check=True)
        if extension.stdout.strip() == b't':
            result = subprocess.run(DB + ['pg_amcheck', '-U', 'bharatbox', '-d', 'bharatbox', '--jobs=1'],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=TIMEOUT, check=False)
            status = 'passed' if result.returncode == 0 else 'failed'
    except (OSError, subprocess.SubprocessError):
        pass
    write_status(report, {'status': status, 'checkedAt': datetime.now(timezone.utc).isoformat()})
    return status


def scheduled_check(report: Path, now=None):
    now = now or datetime.now(timezone.utc)
    if not report.is_absolute() or not report.parent.is_dir():
        raise ValueError('Choose an existing private report directory')
    try:
        previous = datetime.fromisoformat(json.loads(report.read_text())['checkedAt'])
        if previous.tzinfo and timedelta(0) <= now - previous < timedelta(days=7):
            return 'not-due'
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        pass
    return check(report)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--report', type=Path, required=True)
    args = parser.parse_args()
    os.umask(0o077)
    if not args.report.is_absolute() or not args.report.parent.is_dir():
        parser.error('Choose an existing private report directory')
    try:
        status = check(args.report)
        print('Database integrity: ' + status)
        return int(status != 'passed')
    except OSError:
        print('Database integrity report unavailable')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
