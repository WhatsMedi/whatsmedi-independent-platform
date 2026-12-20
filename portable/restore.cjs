// Node 20+, no packages required. No original paths are executed or recreated.
const fs=require('node:fs'), crypto=require('node:crypto'), z=require('node:zlib'), path=require('node:path')
const meta=JSON.parse(fs.readFileSync(path.join(__dirname,'archive.json'),'utf8'))
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const [keyfile,output]=process.argv.slice(2)
if(!keyfile||!output)throw Error('Usage: node restore.cjs KEY_FILE --verify | NEW_FOLDER')
const text=fs.readFileSync(keyfile,'utf8').trim()
if(!/^[a-f0-9]{64}$/.test(text)||hash(text)!==meta.fingerprint)throw Error('Wrong recovery key')
const key=Buffer.from(text,'hex'), verify=output==='--verify'
let seen=new Set(), expected, total=0
function part(i){
 const b=fs.readFileSync(path.join(__dirname,'part-'+String(i).padStart(3,'0')+'.bin'))
 if(hash(b)!==meta.parts[i])throw Error('Part mismatch '+i)
 const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
 d.setAAD(Buffer.from('wm-v1/'+i));d.setAuthTag(b.subarray(12,28))
 return Buffer.concat([d.update(b.subarray(28)),d.final()])
}
if(!verify)fs.mkdirSync(output,{mode:0o700})
for(let i=0;i<meta.parts.length;i++){
 const b=part(i)
 let p=0
 while(p<b.length){
  const id=b.subarray(p,p+40).toString('ascii'),n=b.readUInt32BE(p+40);p+=44
  if(n<=0||p+n>b.length||seen.has(id))throw Error('Bad frame')
  const data=z.inflateSync(b.subarray(p,p+n),{maxOutputLength:128*1024*1024});p+=n
  let name
  if(i===0&&seen.size===0){
   if(id!=='0'.repeat(40))throw Error('Missing index')
   expected=JSON.parse(data).verified;name='index.json'
  }else{
   if(!/^[0-9a-f]{40}$/.test(id)||hash(data)!==expected[id]||crypto.createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex')!==id)throw Error('Invalid object')
   total+=data.length;name=id
  }
  seen.add(id)
  if(!verify)fs.writeFileSync(path.join(output,name),data,{flag:'wx',mode:0o600})
 }
}
if(!expected||Object.keys(expected).length!==6131||seen.size!==6132||total!==meta.bytes)throw Error('Incomplete')
console.log('Verified all 6131 objects and encrypted source index.',total,'bytes')

