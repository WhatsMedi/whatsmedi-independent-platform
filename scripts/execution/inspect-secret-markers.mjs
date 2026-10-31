import fs from 'node:fs';
import cp from 'node:child_process';
const files=cp.execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
const marker=/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk-ant-api\d+-|gh[pousr]_|github_pat_|sb_secret_)[A-Za-z0-9_-]{16,}|SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"]eyJ[A-Za-z0-9._-]{30,}['"]/;
const findings=[];
for(const p of files){if(/\.(png|jpg|jpeg|gif|ico|pdf|zip|woff2?)$/i.test(p))continue;const s=fs.readFileSync(p,'utf8');if(marker.test(s))findings.push({path:p,hasPemBody:/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\r\n]+[A-Za-z0-9+/=]{32,}/.test(s)});}
fs.writeFileSync('docs/execution/tracked-credential-marker-review.json',JSON.stringify({scope:'Exact inherited Gate 6 patterns; filename metadata only, values withheld',findings},null,2)+'\n');console.log(JSON.stringify(findings));
