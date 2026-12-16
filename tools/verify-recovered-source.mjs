import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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

// Provenance separation: pinned upstream baseline and extracted in-house deltas.
const separationRoot=resolve('docs/consolidation/source-separation');
const separationRead=(p)=>JSON.parse(readFileSync(resolve(separationRoot,p),'utf8'));
function verifySeparated(r){
  assert(r.archivePath.startsWith('docs/consolidation/source-separation/'));
  const p=resolve(r.archivePath);assert(p.startsWith(separationRoot+'/'));
  assert(lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink());
  const bytes=readFileSync(p);assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),r.blob,'Separated source mismatch: '+r.path);
}
const original=separationRead('wacrm-original/manifest.json');
assert.equal(original.ref,'80c3f9a1aecdaf21b98311f230fdaaaec7d85f7d');assert.equal(original.records.length,503);assert.equal(original.records.filter(r=>r.status==='PRESERVED').length,502);
for(const r of original.records.filter(r=>r.status==='PRESERVED'))verifySeparated(r);
const mainDelta=separationRead('whatsmedi-development/main-manifest.json').branches[0].delta;
assert.equal(mainDelta.length,14);for(const r of mainDelta)verifySeparated(r);
const recovery=separationRead('whatsmedi-development/unique-recovery-queue.json');
assert.equal(recovery.branchesCompared,38);assert.equal(new Set(recovery.records.map(r=>r.blob)).size,recovery.records.length);
for(const r of recovery.records.filter(r=>r.disposition==='RECOVERED'))verifySeparated(r);
console.log('PROVENANCE SEPARATION PASS: original baseline, main delta and recovered historical objects verified');


// Verify the physical upstream folder and latest legacy-main snapshot mapping.
// This is source preservation, not functional parity or hosted acceptance.
const preservedTree = execFileSync('git', ['rev-parse', 'HEAD:original-wacrm'], { encoding: 'utf8' }).trim();
assert.equal(preservedTree, 'bc4150ba35265f016750a676d0ee26a3e8b633d2', 'Original WACRM tree changed');
const legacyMain = JSON.parse(readFileSync(resolve('docs/execution/consolidation-20261216/legacy-main-content-parity.json'), 'utf8'));
const expectedLegacy = new Map([
  ['WhatsMedi/whatsmedi', { ref: 'c6d383cc1edbbbe9ce753c9fe6760aaca84d571d', count: 14 }],
  ['WhatsMedi/whatsmedi-platform', { ref: 'a745db7d029b6c3f4ba15fbc8734b48214934a12', count: 118 }],
]);
assert.equal(legacyMain.records.length, 132);
const legacySeen = new Set();
for (const row of legacyMain.records) {
  const expected = expectedLegacy.get(row.repository);
  assert(expected && row.ref === expected.ref, 'Unexpected legacy repository or ref');
  const key = row.repository + '|' + row.path;
  assert(!legacySeen.has(key), 'Duplicate legacy path: ' + key);
  legacySeen.add(key);
  assert(/^[0-9a-f]{40}$/.test(row.blob), 'Invalid legacy blob');
  assert(typeof row.canonicalPath === 'string' && !row.canonicalPath.startsWith('/') && !row.canonicalPath.split('/').includes('..'));
  const actual = execFileSync('git', ['rev-parse', 'HEAD:' + row.canonicalPath], { encoding: 'utf8' }).trim();
  assert.equal(actual, row.blob, 'Legacy content mismatch: ' + key);
}
for (const [repository, expected] of expectedLegacy) {
  assert.equal(legacyMain.records.filter(r => r.repository === repository).length, expected.count);
}
console.log('CANONICAL ARCHIVE PASS: original WACRM tree and 132 legacy-main blobs verified');
