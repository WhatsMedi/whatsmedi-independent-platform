import type { FlowTemplate, FlowTemplateNode } from './templates';
import { WHATSMEDI_FORM_CATALOG, type WhatsMediFormDefinition } from './whatsmedi-form-catalog';
type Locale = 'en' | 'hi';
type Choice = { label: string; value: string };
const n = (node_key: string, node_type: FlowTemplateNode['node_type'], config: FlowTemplateNode['config']): FlowTemplateNode => ({node_key,node_type,config});
/** Compiles choices into separate paths so summaries use actual selections,
 * rather than relying on unsupported set-variable nodes or model inference. */
export function buildWhatsMediFormTemplate(form: WhatsMediFormDefinition): FlowTemplate {
 const nodes: FlowTemplateNode[] = [n('start','start',{next_node_key:form.audience==='provider'?'en_consent':'language'}),n('end','end',{})];
 if(form.audience==='seeker') nodes.push(n('language','send_buttons',{text:'WhatsMedi — Choose your language. / अपनी भाषा चुनें।',buttons:[{reply_id:`${form.id}_en`,title:'English',next_node_key:'en_consent'},{reply_id:`${form.id}_hi`,title:'हिंदी',next_node_key:'hi_consent'}]}));
 for(const locale of (form.audience==='provider'?['en']:['en','hi']) as Locale[]) {
  const hi=locale==='hi', title=hi?form.hindiTitle:form.title;
  nodes.push(n(`${locale}_consent`,'send_buttons',{text:hi?`${title}\nक्या आप इस अनुरोध को सहेजने और इस पर जवाब पाने के लिए सहमत हैं? यहाँ मेडिकल विवरण, पर्चे, रिपोर्ट, पहचान पत्र या भुगतान जानकारी न भेजें। निजी जानकारी के लिए सुरक्षित पहचान-पुष्टि वाला चरण होगा।`:`${title}\nMay WhatsMedi save this request and reply about it? Do not send medical details, prescriptions, reports, identity documents or payment information here. Private information requires a secure authenticated step.`,buttons:[{reply_id:`${locale}_agree`,title:hi?'सहमत':'I agree',next_node_key:`${locale}_q`},{reply_id:`${locale}_decline`,title:hi?'असहमत':'Not now',next_node_key:'end'}]}));
  const pharmacy=form.category==='Pharmacy';
  const questions: {prompt:string; choices:Choice[]}[] = [
   {prompt:form.audience==='provider'?'Which location is this for?':hi?'यह अनुरोध किसके लिए है?':'Who is this request for?', choices:form.audience==='provider'?[{label:'My main location',value:'main_location'},{label:'Another location',value:'other_location'}]:[{label:hi?'मेरे लिए':'Myself',value:'self'},{label:hi?'परिवार के लिए':'Family member',value:'family'}]},
   {prompt:pharmacy?(hi?'दवा कैसे प्राप्त करना चाहते हैं?':'How would you prefer to receive medicines?'):(hi?'आपकी पसंद क्या है?':'What would you prefer?'),choices:pharmacy?[{label:hi?'फार्मेसी से लें':'Collection',value:'collection'},{label:hi?'डिलीवरी पूछें':'Ask about delivery',value:'delivery_enquiry'}]:[{label:hi?'उपलब्ध विकल्प देखें':'View options',value:'options'},{label:hi?'सहायता लें':'Get assistance',value:'assistance'}]},
   {prompt:hi?'कब के लिए अनुरोध है? यह आपातकालीन सेवा नहीं है।':'When is this request for? This is not an emergency service.',choices:[{label:hi?'आज':'Today',value:'today'},{label:hi?'कल':'Tomorrow',value:'tomorrow'},{label:hi?'समय लचीला है':'Flexible',value:'flexible'}]},
  ];
  function addStep(key:string,index:number,answers:{prompt:string;label:string;value:string}[]) {
   if(index===questions.length) {
    const summary=answers.map(a=>`${a.prompt}\n${a.label}`).join('\n');
    nodes.push(n(key,'send_buttons',{text:`${title}\n${summary}\n${hi?'कृपया पुष्टि करें। इससे बुकिंग, ऑर्डर, भुगतान या सेवा सक्रिय नहीं होती।':'Please confirm. This prepares a request; it does not confirm a booking, order, payment or activation.'}`,buttons:[{reply_id:`${key}_yes`,title:hi?'पुष्टि करें':'Confirm request',next_node_key:`${key}_done`},{reply_id:`${key}_edit`,title:hi?'बदलें':'Change answers',next_node_key:`${locale}_q`},{reply_id:`${key}_cancel`,title:hi?'रद्द करें':'Cancel',next_node_key:'end'}]}));
    nodes.push(n(`${key}_done`,'send_message',{text:hi?'आपकी चुनी हुई जानकारी जाँच के लिए तैयार है। अगले चरण में पहचान, अनुमति और उपलब्ध सेवा की जाँच होगी। अभी कोई सेवा पक्की नहीं हुई है।':'Your selections are ready for review. The next step checks identity, consent and available service. No service has been confirmed.',next_node_key:`${key}_handoff`}));
    nodes.push(n(`${key}_handoff`,'handoff',{note:`WhatsMedi form=${form.id}; locale=${locale}; intake_consent=explicit; confirmed_choices=${JSON.stringify(answers.map(a=>a.value))}. ${form.handoff} Preserve this language. For pharmacy: secure prescription handoff when required, pharmacist review, availability and quote approval before any fulfilment. Never trust URL verified=true, entered phone numbers or form answers as identity.`}));
    return;
   }
   const q=questions[index];
   nodes.push(n(key,'send_buttons',{text:q.prompt,buttons:q.choices.map((choice,i)=>({reply_id:`${key}_${i}`,title:choice.label,next_node_key:`${key}_${i}`}))}));
   q.choices.forEach((choice,i)=>addStep(`${key}_${i}`,index+1,[...answers,{prompt:q.prompt,...choice}]));
  }
  addStep(`${locale}_q`,0,[]);
 }
 return {slug:`whatsmedi_form_${form.id}`,name:`WhatsMedi — ${form.title}`,description:`${form.category}. ${form.audience==='provider'?'English provider intake':'English or Hindi seeker intake'}. Tap-based choices and review; governed handoff required.`,icon:'MessageSquare',trigger_type:'keyword',trigger_config:{keywords:[`form ${form.id.replaceAll('_',' ')}`],match_type:'exact',case_sensitive:false},entry_node_id:'start',nodes};
}
export const buildWhatsMediFormTemplates = () => WHATSMEDI_FORM_CATALOG.map(buildWhatsMediFormTemplate);
