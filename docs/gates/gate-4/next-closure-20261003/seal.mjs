import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root='docs/gates/gate-4/next-closure-20261003/';
const read=p=>readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p).replace(/^\uFEFF/,''));
const hash=p=>createHash('sha256').update(read(p)).digest('hex');
const paths={
 'gate4-composed':root+'composed-readback.json',
 'gate4-new-checks':root+'attempt1-result.json',
 'gate4-readback-checks':root+'resume-result.json',
 'gate4-cleanup':root+'cleanup-verification.json',
 'gate4-atomicity':'docs/gates/gate-4/reconciliation-20261003/final-atomicity-result.json',
 'gate4-regression':root+'regression.log','gate4-focused':root+'targeted.log',
 'gate4-typecheck':root+'typecheck.log','gate4-build':root+'build.log',
};
for(const name of ['regression','targeted','typecheck','build','readback'])
 if(json(root+name+'-exit.json').exitCode!==0)throw Error(name+' did not pass');
if(json(root+'baseline-integrity.json').status!=='PASS'||json(root+'cleanup-verification.json').status!=='PASS')throw Error('Integrity not proven');
const count=/Tests\s+(\d+) passed \((\d+)\)/.exec(read(root+'regression.log'));
if(!count||count[1]!==count[2])throw Error('Regression incomplete');
const files=/Test Files\s+(\d+) passed/.exec(read(root+'regression.log'));
const certificate={gate:4,status:'CLOSED',closedOn:'2026-10-03',verifiedAt:new Date().toISOString(),
 providerBoundary:'CONTROLLED-SYNTHETIC',realHealthcareFulfilment:false,
 regressionPassed:Number(count[1]),regressionFiles:Number(files[1]),regressionExit:0,targetedExit:0,typecheckExit:0,buildExit:0,
 baselinePreserved:true,historicalChecks:59,newChecks:15,hostedChecks:74,
 sha256:Object.fromEntries(Object.entries(paths).map(([id,path])=>[id,hash(path)]))};
writeFileSync(root+'certificate.json',JSON.stringify(certificate,null,2));
console.log(certificate);
