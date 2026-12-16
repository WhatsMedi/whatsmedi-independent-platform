import {readFileSync} from 'node:fs';
import {test} from 'node:test';import assert from 'node:assert/strict';import {parseCSV,importStock,importCatalogueStock,importBatchCatalogueStock} from './stock-import.mjs';
test('quoted CSV and BOM',()=>assert.deepEqual(parseCSV('\ufeffItem,Qty\r\n"Example, A",2'),[['Item','Qty'],['Example, A','2']]));
test('retail draft and zero stock',()=>{const r=importStock('Item,Qty\nA,0','RETAIL');assert.equal(r.status,'DRAFT_REVIEW_REQUIRED');assert.equal(r.rows[0].availability,'out of stock');});
test('hospital validates PTR/PTC',()=>{const r=importStock('Brand,Generic,Manufacturer,Qty,PTR,PTC\nA,B,C,1,20,30','HOSPITAL_ATTACHED');assert.equal(r.status,'DRAFT_REVIEW_REQUIRED');assert.equal(r.rows[0].ptc,30);});
test('missing hospital columns',()=>assert.throws(()=>importStock('Item,Qty\nA,2','HOSPITAL_ATTACHED')));
test('negative stock rejected',()=>assert.equal(importStock('Item,Qty\nA,-1','RETAIL').status,'REJECTED'));
test('ambiguous map rejected',()=>assert.throws(()=>importStock('Item,Brand,Qty\nA,B,1','RETAIL')));
test('contradictory status rejected',()=>assert.equal(importStock('Item,Qty,Availability\nA,1,out of stock','RETAIL').status,'REJECTED'));
test('bad quotes rejected',()=>assert.throws(()=>parseCSV('A,B\n"bad')));
test('manual mapping',()=>assert.equal(importStock('Custom,Qty\nA,1','RETAIL',{brand:'Custom'}).status,'DRAFT_REVIEW_REQUIRED'));
test('invalid mapping rejected',()=>assert.throws(()=>importStock('Item,Qty\nA,1','RETAIL',{unexpected:'Qty'})));
test('partially invalid batch returns no importable rows',()=>{const r=importStock('Item,Qty\nA,1\nB,-1','RETAIL');assert.equal(r.status,'REJECTED');assert.deepEqual(r.rows,[]);});
test('all results deny publication',()=>assert.equal(importStock('Item,Qty\nA,1','RETAIL').publicationAuthorized,false));
test('oversized batch rejected',()=>assert.throws(()=>importStock('Item,Qty\n'+'A,1\n'.repeat(10001),'RETAIL')));
test('unsafe numeric magnitude rejected',()=>assert.equal(importStock('Item,Qty\nA,9007199254740992','RETAIL').status,'REJECTED'));

const catalogueHeader='Brand,Generic,Manufacturer,Strength,Dosage Form,Pack Size,Qty,MRP';
test('catalogue review retains explicit source identity and prices without publication',()=>{
  const r=importCatalogueStock(catalogueHeader+'\nDEMO A,DEMO G,DEMO M,10 mg,Tablet,10 tablets,2,30','RETAIL');
  assert.equal(r.status,'DRAFT_REVIEW_REQUIRED');
  assert.deepEqual(r.rows,[{brand:'DEMO A',generic:'DEMO G',manufacturer:'DEMO M',strength:'10 mg',dosageForm:'Tablet',packSize:'10 tablets',quantity:2,mrp:30,availability:'in stock'}]);
  assert.equal(r.publicationAuthorized,false);
});
test('catalogue requires all six identity fields and rejects unknown columns',()=>{
  assert.throws(()=>importCatalogueStock('Brand,Generic,Manufacturer,Qty\nA,G,M,2','RETAIL'),/Missing column: strength/);
  assert.throws(()=>importCatalogueStock(catalogueHeader+',Patient Name\nA,G,M,10 mg,Tablet,10 tablets,2,30,PRIVATE','RETAIL'),/Unmapped catalogue column/);
  assert.equal(importCatalogueStock(catalogueHeader+'\nA,G,M,,Tablet,10 tablets,2,30','RETAIL').status,'REJECTED');
});
test('catalogue separates distinct strengths, forms and packs and rejects duplicate normalized identity',()=>{
  const first='A,G,M,10 mg,Tablet,10 tablets,2,30';
  const r=importCatalogueStock(catalogueHeader+'\n'+first+'\nA,G,M,20 mg,Tablet,10 tablets,0,40\nA,G,M,10 mg,Capsule,10 capsules,1,35\nA,G,M,10 mg,Tablet,20 tablets,1,50','RETAIL');
  assert.equal(r.rows.length,4);
  const duplicate=importCatalogueStock(catalogueHeader+'\n'+first+'\nＡ,G,M,10 mg,tablet,10  tablets,0,30','RETAIL');
  assert.equal(duplicate.status,'REJECTED');
  assert.deepEqual(duplicate.rows,[]);
  assert.match(duplicate.errors[0].message,/Duplicate catalogue identity/);
});
test('catalogue supports reviewed custom mapping and requires hospital purchase and selling prices',()=>{
  const header=catalogueHeader.replace('Pack Size','Supplier Pack');
  assert.equal(importCatalogueStock(header+'\nA,G,M,10 mg,Tablet,10 tablets,2,30','RETAIL',{packSize:'Supplier Pack'}).status,'DRAFT_REVIEW_REQUIRED');
  assert.throws(()=>importCatalogueStock(catalogueHeader+'\nA,G,M,10 mg,Tablet,10 tablets,2,30','HOSPITAL_ATTACHED'),/Missing column: ptr/);
  const hospital=importCatalogueStock(catalogueHeader+',PTR,PTC\nA,G,M,10 mg,Tablet,10 tablets,2,30,20,25','HOSPITAL_ATTACHED');
  assert.equal(hospital.rows[0].ptr,20);
  assert.equal(hospital.rows[0].ptc,25);
  assert.equal(hospital.publicationAuthorized,false);
});

const batchHeader=catalogueHeader+',Batch Number,Expiry Date,GTIN';
const batchRow='A,G,M,10 mg,Tablet,10 tablets,2,30';
test('batch review keeps distinct batches and string GTINs without publication',()=>{
  const r=importBatchCatalogueStock(batchHeader+'\n'+batchRow+',B1,2027-01-01,012345678905\n'+batchRow+',B2,2027-02-01,00012345678905','RETAIL','2026-12-16');
  assert.equal(r.status,'DRAFT_REVIEW_REQUIRED');
  assert.equal(r.rows.length,2);
  assert.equal(r.rows[0].gtin,'012345678905');
  assert.equal(r.rows[1].batchNumber,'B2');
  assert.equal(r.publicationAuthorized,false);
});
test('batch review rejects impossible dates and expired available stock',()=>{
  assert.throws(()=>importBatchCatalogueStock(batchHeader+'\n'+batchRow+',B1,2027-01-01,','RETAIL','2026-02-30'),/Invalid observation date/);
  for(const expiry of ['2026-12-16','2026-12-15','2027-02-30','12/2027']){
    const r=importBatchCatalogueStock(batchHeader+'\n'+batchRow+',B1,'+expiry+',','RETAIL','2026-12-16');
    assert.equal(r.status,'REJECTED');
    assert.deepEqual(r.rows,[]);
  }
  const zero=importBatchCatalogueStock(batchHeader+'\nA,G,M,10 mg,Tablet,10 tablets,0,30,B1,2026-12-15,','RETAIL','2026-12-16');
  assert.equal(zero.rows[0].availability,'out of stock');
});
test('batch review rejects duplicate batch even with different expiry or quantity',()=>{
  const r=importBatchCatalogueStock(batchHeader+'\n'+batchRow+',B1,2027-01-01,\nA,G,M,10 mg,Tablet,10 tablets,0,30,b1,2027-02-01,','RETAIL','2026-12-16');
  assert.equal(r.status,'REJECTED');
  assert.match(r.errors[0].message,/Duplicate batch identity/);
});
test('batch review rejects invalid and conflicting GTINs without coercing identifiers',()=>{
  for(const gtin of ['012345678906','12345','00000000','1.23457E+11']){
    const r=importBatchCatalogueStock(batchHeader+'\n'+batchRow+',B1,2027-01-01,'+gtin,'RETAIL','2026-12-16');
    assert.equal(r.status,'REJECTED');
    assert.match(r.errors[0].message,/Invalid GTIN/);
  }
  const r=importBatchCatalogueStock(batchHeader+'\n'+batchRow+',B1,2027-01-01,012345678905\nA,G,M,20 mg,Tablet,10 tablets,2,30,B2,2027-01-01,012345678905','RETAIL','2026-12-16');
  assert.equal(r.status,'REJECTED');
  assert.match(r.errors[0].message,/GTIN maps to conflicting products/);
});

test('rejects formula-like or hidden-control text without accepting partial stock',()=>{
  for(const value of ['=1+1','＋1','@SUM(1)','-1','\u202eDemo','\tDemo','\u200b=1']){
    const r=importStock('Item,Qty\nSafe,1\n"'+value+'",1','RETAIL');
    assert.equal(r.status,'REJECTED');
    assert.deepEqual(r.rows,[]);
    assert.equal(r.publicationAuthorized,false);
  }
  assert.equal(importStock('Item,Qty\nVitamin C + Zinc,1','RETAIL').status,'DRAFT_REVIEW_REQUIRED');
});
test('enforces the CSV limit in UTF-8 bytes rather than UTF-16 code units',()=>{
  assert.throws(()=>parseCSV('क'.repeat(3_333_334)),/CSV missing or too large/);
});
test('public static stock module is an exact mirror of the canonical validator',()=>{
  assert.equal(readFileSync(new URL('./stock-import.mjs',import.meta.url),'utf8'),
    readFileSync(new URL('../../../apps/master-website/src/wpn-stock-import.mjs',import.meta.url),'utf8'));
});
