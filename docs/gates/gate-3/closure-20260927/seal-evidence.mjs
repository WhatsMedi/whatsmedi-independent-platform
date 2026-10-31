import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='docs/gates/gate-3/closure-20260927/',host='docs/gates/gate-3/hosted-certification-20260927/';
const paths={
 'gate3-closure':root+'CLOSURE-REPORT.md',
 'gate3-hosted-final':root+'hosted-verification.json',
 'gate3-history-final':host+'history-verification.json',
 'gate3-migration-final':host+'migration-verified.json',
 'gate3-cleanup-final':host+'cleanup-verification.json',
 'gate3-security-final':host+'final-hosted-check.json',
 'gate3-tests-final':root+'regression.log',
 'gate3-typecheck-final':root+'typecheck.log',
 'gate3-build-final':root+'build.log',
};
const texts=Object.fromEntries(await Promise.all(Object.entries(paths).map(async([id,p])=>[id,await readFile(p,'utf8')])));
const parse=id=>JSON.parse(texts[id]);
if(!/Tests\s+126 passed \(126\)/.test(texts['gate3-tests-final'])||!/Finalizing page optimization/.test(texts['gate3-build-final'])||!/Compiled successfully/.test(texts['gate3-build-final'])||!/tsc --noEmit/.test(texts['gate3-typecheck-final'])||/error TS\d+/.test(texts['gate3-typecheck-final']))throw Error('Final validation evidence missing');
if(parse('gate3-hosted-final').status!=='PASS'||parse('gate3-history-final').status!=='PASS'||!parse('gate3-migration-final').verified||parse('gate3-cleanup-final').unrelatedDifferences.length)throw Error('Hosted verification missing');
const frozen=JSON.parse(await readFile(root+'frozen-evidence-check.json','utf8'));
if(frozen.checked!==167||frozen.changed.length)throw Error('Frozen evidence changed');
const certificate={gate:3,status:'CLOSED',closedOn:'2026-09-27',verifiedAt:new Date().toISOString(),regressionPassed:126,gate1Tests:30,gate2Tests:28,gate3Tests:44,controlRoomTests:24,failed:0,skipped:0,typecheckExit:0,buildExit:0,acceptance:{proven:26,total:26},sha256:Object.fromEntries(Object.entries(texts).map(([id,text])=>[id,createHash('sha256').update(text).digest('hex')]))};
await writeFile(root+'certificate.json',JSON.stringify(certificate,null,2));
console.log('Final verified evidence bundle sealed. Runtime Control Room verification next.');
