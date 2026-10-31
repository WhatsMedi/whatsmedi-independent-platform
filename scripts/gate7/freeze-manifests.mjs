import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const git=args=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
const paths=[...new Set(git(['ls-files','--cached','--others','--exclude-standard']).split('\n'))].sort();
for(const file of paths){
 if(/(^|\/)(node_modules|\.next|\.env(?:\.local|\.production)?$)|(?:^|\/)[^/]*(?:\.bak|\.tmp\.ps1|backup-before|abandoned)/i.test(file))throw new Error('Excluded artifact file encountered');
}
const sha256=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const entry=file=>({path:file,sha256:sha256(fs.readFileSync(file)),gitBlob:git(['hash-object','--path',file,file])});
const source=paths.filter(file=>!file.startsWith('docs/')&&!file.startsWith('supabase/migrations/')).map(entry);
const migrations=paths.filter(file=>file.startsWith('supabase/migrations/')&&file.endsWith('.sql')).map(entry);
if(migrations.length!==60)throw new Error('Canonical migration count changed');
const sourceHash=sha256(JSON.stringify(source)),migrationHash=sha256(JSON.stringify(migrations));
const dir='docs/gates/gate-7/';
fs.writeFileSync(dir+'candidate-source-manifest-20261006.json',JSON.stringify({algorithm:'SHA256 over sorted JSON path/raw SHA256/Git normalized blob entries',aggregateSha256:sourceHash,files:source},null,2)+'\n');
fs.writeFileSync(dir+'candidate-migration-manifest-20261006.json',JSON.stringify({algorithm:'SHA256 over sorted JSON path/raw SHA256/Git normalized blob entries',aggregateSha256:migrationHash,files:migrations},null,2)+'\n');
const tests=JSON.parse(fs.readFileSync(dir+'candidate-final-tests-20261006.json','utf8'));
const integration=JSON.parse(fs.readFileSync(dir+'gate7-real-local-proof-20261006.json','utf8'));
if(!tests.success||tests.numFailedTests!==0||integration.verdict!=='PASS')throw new Error('Certification not passed; cannot freeze');
const identity={releaseTag:'gate7-rc-20261006',branch:'codex/gate7-rc-20261006',baseCommit:git(['rev-parse','HEAD']),sourceManifest:sourceHash,migrationManifest:migrationHash,migrations:migrations.length,testFiles:tests.testResults.length,testsPassed:tests.numPassedTests,testsFailed:tests.numFailedTests,testsSkipped:tests.numPendingTests,integrationCheckGroups:integration.checks.length,typecheck:'PASS; exit 0',build:'PASS; exit 0; 68 static pages',rehearsal:'PASS; three known units; rolled back local transaction',excludedPriorTest:'Gate 4-only webhook command case; feature branch excluded per release allowlist',toolingFailure:'First rehearsal attempt failed because PowerShell treated harmless PostgreSQL NOTICE as terminating; client_min_messages=warning fixed handling; second attempt PASS',productionWrites:0,deployments:0,readyForProduction:false,remainingBlockers:['Verified securely retained recoverable production backup','Approved production schema/history reconciliation and exact immutable-artifact rollout/parity/smoke'],gate7:'OPEN',gate8:'NOT_STARTED'};
fs.writeFileSync(dir+'candidate-certification-20261006.json',JSON.stringify(identity,null,2)+'\n');
console.log(JSON.stringify({sourceManifest:sourceHash,migrationManifest:migrationHash,sourceFiles:source.length,migrations:migrations.length,testFiles:identity.testFiles,passed:identity.testsPassed,skipped:identity.testsSkipped,integrationCheckGroups:identity.integrationCheckGroups}));
