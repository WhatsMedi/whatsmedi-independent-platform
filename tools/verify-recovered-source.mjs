import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, basename } from 'node:path';
const root = resolve('docs/consolidation/recovered-source');
const objectRoot = resolve(root, 'objects');
const files = readdirSync(root).filter(x => /^(platform-main-\d{2}|platform-clinic-\d{2}|platform-assurance-whie|specialized-batch-01|legacy-control-01|wacrm-main-\d{2})\.json$/.test(x)).sort();
for (const name of [...Array.from({length:9},(_,i)=>'platform-main-'+String(i+1).padStart(2,'0')+'.json'),...Array.from({length:5},(_,i)=>'platform-clinic-'+String(i+1).padStart(2,'0')+'.json'),'platform-assurance-whie.json','specialized-batch-01.json','legacy-control-01.json',...Array.from({length:9},(_,i)=>'wacrm-main-'+String(i+1).padStart(2,'0')+'.json')]) assert(files.includes(name), 'Missing manifest: '+name);
const counts = { main:0, clinic:0, assurance:0, vercel:0, legacy:0, wacrm:0, held:0 };
const checked = new Set();
const seen = new Set();
for (const file of files) {
  const m = JSON.parse(readFileSync(resolve(root,file),'utf8'));
  const kind = file.startsWith('platform-main-') ? 'main' : file.startsWith('platform-clinic-') ? 'clinic' : file.startsWith('platform-assurance-') ? 'assurance' : file.startsWith('legacy-control-') ? 'legacy' : file.startsWith('wacrm-main-') ? 'wacrm' : 'vercel';
  const rows = kind === 'vercel' ? m.recovered : m.records;
  assert(Array.isArray(rows), 'Missing records: '+file);
  for (const row of rows) {
    if (row.status && row.status !== 'RECOVERED') { assert(!row.archivePath); counts.held++; continue; }
    const hash = row.blob ?? row.gitBlob;
    const archive = row.archivePath ?? row.path;
    assert(/^[a-f0-9]{40}$/.test(hash), 'Invalid original hash');
    assert(/^docs\/consolidation\/recovered-source\/objects\/(git-)?[a-f0-9]{40}\.source$/.test(archive), 'Unexpected archive path');
    const p = resolve(objectRoot,basename(archive));
    assert(lstatSync(p).isFile() && !lstatSync(p).isSymbolicLink(), 'Not a regular source object');
    const bytes=readFileSync(p);
    const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    assert.equal(actual,hash,'Git blob mismatch: '+archive);
    const key=kind+'|'+(row.ref??m.ref??row.id??'')+'|'+row.path;
    assert(!seen.has(key),'Duplicate manifest record: '+key); seen.add(key);
    counts[kind]++; checked.add(p);
  }
}
assert(counts.main>=117 && counts.clinic>=57 && counts.assurance>=6 && counts.vercel>=6 && counts.legacy>=4 && counts.wacrm>=89, 'Recovery coverage regressed');
console.log(JSON.stringify({result:'PASS', manifests:files.length, recordCounts:counts, verifiedUniqueArchivePaths:checked.size}));

// Full WACRM main path census: retained baseline blobs or verified inert archive objects.
const wacrm=JSON.parse(readFileSync(resolve(root,'wacrm-main-inventory.json'),'utf8'));
assert.equal(wacrm.records.length,511); assert.equal(new Set(wacrm.records.map(r=>r.path)).size,511);
assert.equal(wacrm.records.filter(r=>r.status==='ALREADY_IDENTICAL').length,420);
assert.equal(wacrm.records.filter(r=>r.status==='RECOVERED').length,89);
assert.equal(wacrm.records.filter(r=>r.status==='SENSITIVE_REVIEW').length,2);
for(const r of wacrm.records.filter(r=>r.status==='RECOVERED')) {const p=resolve(objectRoot,basename(r.archivePath)); const bytes=readFileSync(p);assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),r.blob);}
