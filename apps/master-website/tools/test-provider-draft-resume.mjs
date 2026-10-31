import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const runtime = readFileSync(new URL('../src/wm-runtime-config.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../src/partner/onboarding.html', import.meta.url), 'utf8');

// Execute the real runtime against a small DOM contract. No network, auth,
// credentials, account creation or provider activation is performed.
function openDraft({pathname='/partner/onboarding', saved='{}', blocked=false, category='DOCTOR'}={}) {
 const listeners=new Map();
 const providerName={value:'',addEventListener(){}};
 const label={textContent:''};
 const draft={querySelector:()=>label};
 const heading={textContent:''};
 const categoryElement={value:category,addEventListener(){}};
 const form={addEventListener(){}};
 const review={row:null,querySelector(){return this.row;},prepend(row){this.row=row;row.remove=()=>{this.row=null;};}};
 const ids={'providerCategory':categoryElement,'form':form,'wm-provider-name-draft':draft,'wm-provider-name':providerName,'review':review};
 const document={readyState:'complete',title:'',getElementById:id=>ids[id]??null,querySelector:selector=>selector==='#verificationHeading'?heading:null,querySelectorAll:()=>[],createElement:()=>({dataset:{},firstElementChild:{},lastElementChild:{}})};
 const window={document,location:{pathname,origin:'https://public.example'},localStorage:{getItem(){if(blocked)throw new Error('blocked');return saved;}},queueMicrotask:fn=>fn(),addEventListener:(name,fn)=>listeners.set(name,fn)};
 vm.runInNewContext(runtime,{window,URL});
 return {providerName,heading,review,categoryElement,render:()=>listeners.get('whatsmedi:provider-draft-rendered')?.()};
}
for(const pathname of ['/partner/onboarding','/partner/onboarding.html','/partner/onboarding/']){
 const draft=openDraft({pathname,saved:JSON.stringify({providerName:'Example practice'})});
 assert.equal(draft.providerName.value,'Example practice');
 draft.heading.textContent='Legacy pharmacy heading';
 draft.render();
 assert.equal(draft.heading.textContent,'Provider preview details');
 assert.equal(draft.review.row.lastElementChild.textContent,'Example practice');
 draft.categoryElement.value='PHARMACY';draft.render();
 assert.equal(draft.review.row,null);
 assert.equal(draft.providerName.disabled,true);
}
for(const saved of ['broken json','null','{"providerName":42}','{"providerName":{"unsafe":true}}']){
 const draft=openDraft({saved});assert.equal(draft.providerName.value,'');
}
assert.equal(openDraft({blocked:true}).providerName.value,'');
assert.equal(openDraft({pathname:'/other',saved:'{"providerName":"wrong page"}'}).providerName.value,'');
const unsafeText='<img src=x onerror=alert(1)>';
const draft=openDraft({saved:JSON.stringify({providerName:unsafeText})});draft.render();
assert.equal(draft.review.row.lastElementChild.textContent,unsafeText);
assert.equal(draft.review.row.lastElementChild.innerHTML,undefined);

// Run the actual step-restoration code for blocked and malformed storage.
const stepCode=html.slice(html.indexOf('let s=1;'),html.indexOf('const f=document'));
assert.ok(stepCode.length>0);
for(const [stored,expected] of [['3',3],['NaN',1],['2.5',1],['0',1],['6',1],['Infinity',1]]){
 const context={localStorage:{getItem:()=>stored}};
 vm.runInNewContext(stepCode+'globalThis.actualStep=s;',context);
 assert.equal(context.actualStep,expected);
}
const blockedContext={localStorage:{getItem(){throw new Error('blocked');}}};
vm.runInNewContext(stepCode+'globalThis.actualStep=s;',blockedContext);
assert.equal(blockedContext.actualStep,1);
console.log('provider-draft-resume: PASS — resume, rendered labels, stale review removal, literal text, URL variants and blocked/corrupt storage.');
