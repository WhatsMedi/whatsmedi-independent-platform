"""Verify the archives or recover one historical version without overwriting files."""
import hashlib
import json
from pathlib import Path
import sys
import tarfile

root = Path(__file__).resolve().parent
if len(sys.argv) not in (1, 3):
    raise SystemExit("Usage: python recover.py [BLOB_ID OUTPUT_PATH]")
selected = None
for name, digest in [["supplement.tar.xz","a31d15013ab5722f0b12771879ead5cd9baa81d50e2df9f7d7cf32d00932b9c7"],["code.tar.xz","8cfe26dc917e7e0c44796976fc35f28e916f052b5750965022bf535cc7a48abd"],["records.tar.xz","16e28ff5968869d11fd8dc697d1b2d74c50737051a24a98cd2054a81c4cf9da8"]]:
    path = root / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise SystemExit("Archive checksum failed: " + name)
    with tarfile.open(path, "r|xz") as archive:
        entries = iter(archive)
        manifest = next(entries)
        if manifest.name != "manifest.json":
            raise SystemExit("Missing manifest")
        index = json.load(archive.extractfile(manifest))
        count = len(index)
        for entry in entries:
            key = entry.name.removeprefix("objects/")
            data = archive.extractfile(entry).read()
            if hashlib.sha256(data).hexdigest() != index.pop(key)["sha256"]:
                raise SystemExit("Bad digest: " + key)
            if hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() != key:
                raise SystemExit("Bad Git ID: " + key)
            if len(sys.argv) == 3 and key == sys.argv[1]:
                selected = data
        if index:
            raise SystemExit("Incomplete archive")
        print(name, count, "verified")
if len(sys.argv) == 3:
    if selected is None:
        raise SystemExit("ID not in these archives")
    with open(sys.argv[2], "xb") as f:
        f.write(selected)
