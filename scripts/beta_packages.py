"""Strict inventory of the opt-in development beta. No candidate or promotion logic."""
import hashlib
from pathlib import Path
import sys

TAG = "v3.1.0-beta.1"
SUFFIXES = [
    "-debug.apk", "-debug.aab", "-unsigned.xcarchive.zip",
    "-portable.exe", "-windows-portable.zip", "-universal-unnotarized.dmg",
    "-amd64.deb", "-linux-x64-portable.zip", "-x86_64.AppImage",
]
def package_names(tag):
    """Expected filenames for a specific published or candidate beta."""
    return {"BharatBox-" + tag + suffix for suffix in SUFFIXES} | {"sbom.json"}


NAMES = package_names(TAG)


def inventory(folder, write=False):
    files = {item.name for item in folder.iterdir()}
    manifest = folder / "SHA256SUMS"
    if files != (NAMES if write else NAMES | {manifest.name}):
        raise ValueError("Unexpected beta inventory")
    lines = []
    for name in sorted(NAMES):
        path = folder / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size == 0:
            raise ValueError("Expected regular, nonempty files")
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        lines.append(f"{digest}  {name}\n")
    data = "".join(lines).encode()
    if write:
        with manifest.open("xb") as dest:
            dest.write(data)
    elif manifest.is_symlink() or manifest.read_bytes() != data:
        raise ValueError("Beta checksum mismatch")


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("create", "verify"):
        raise SystemExit("Expected create or verify and a package directory")
    inventory(Path(sys.argv[2]), sys.argv[1] == "create")
