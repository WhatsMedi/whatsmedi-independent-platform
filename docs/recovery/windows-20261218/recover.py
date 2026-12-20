"""Look up versions by original ID. No historical code is executed."""
import csv
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile

root = Path(__file__).resolve().parent
archives = {
    'code.tar.xz':'8cfe26dc917e7e0c44796976fc35f28e916f052b5750965022bf535cc7a48abd',
    'records.tar.xz':'16e28ff5968869d11fd8dc697d1b2d74c50737051a24a98cd2054a81c4cf9da8',
    'supplement.tar.xz':'a31d15013ab5722f0b12771879ead5cd9baa81d50e2df9f7d7cf32d00932b9c7',
    'historical-source.tar.xz':'270d7a52288db5d66eb06ef75b3b39d18a835f76cc67a43be211638a462db78c',
    'project-notes.tar.xz':'9d9acff2aad203efe8b865b77fcee8971e899a4b79a429c8de0d8a75caa34611',
}

def oid(data):
    return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def read_archive(name, rows, wanted=None):
    path = root / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != archives[name]:
        raise SystemExit('Archive digest mismatch '+name)
    expected = {i:r['Stored Git ID'] for i,r in rows.items() if r['Location']==name}
    result = None
    with tarfile.open(path,'r|xz') as f:
        entries = iter(f)
        first = next(entries)
        if first.name != 'manifest.json' or not first.isfile():
            raise SystemExit('Bad manifest')
        manifest = json.load(f.extractfile(first))
        count = len(manifest)
        for member in entries:
            if not member.isfile() or not member.name.startswith('objects/'):
                raise SystemExit('Unexpected archive member')
            key = member.name.split('/',1)[1]
            meta = manifest.pop(key)
            data = f.extractfile(member).read()
            if hashlib.sha256(data).hexdigest()!=meta['sha256'] or oid(data)!=key:
                raise SystemExit('Content mismatch '+key)
            for source in meta.get('source_ids',[key]):
                if expected.pop(source,None)!=key:
                    raise SystemExit('Inventory mismatch '+source)
            if wanted==key:
                result=data
        if manifest or expected:
            raise SystemExit('Incomplete archive '+name)
    print(name, count, 'verified')
    return result

def main():
    with (root/'inventory.csv').open(encoding='utf8',newline='') as f:
        rows = {row['Original Git ID']:row for row in csv.DictReader(f)}
    if len(rows)!=6131:
        raise SystemExit('Incomplete inventory')
    if len(sys.argv)==1:
        for name in archives:
            read_archive(name,rows)
        return
    if len(sys.argv)!=3:
        raise SystemExit('Use --find PATH or ORIGINAL_GIT_ID NEW_FILE')
    source,dest=sys.argv[1:]
    if source=='--find':
        for key,row in rows.items():
            path=row['Source path or snapshot']
            if dest.casefold() in path.casefold():
                print(key,row['Recovery status'],path)
        return
    if source not in rows:
        raise SystemExit('Unknown source ID')
    row=rows[source]
    key=row['Stored Git ID']
    name=row['Location']
    if name=='Offline only':
        raise SystemExit(row['Recovery status'])
    if name in archives:
        data=read_archive(name,rows,key)
    else:
        if len(key)!=40 or any(c not in '0123456789abcdef' for c in key):
            raise SystemExit('Invalid Git ID')
        data=subprocess.check_output(['git','-C',str(root),'cat-file','blob',key])
    if data is None or oid(data)!=key:
        raise SystemExit('Stored version mismatch')
    with open(dest,'xb') as f:
        f.write(data)
    print(row['Recovery status'],key,dest)

if __name__=='__main__':
    main()
