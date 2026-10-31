(function(){
  var DIRECTORY_ORIGIN='http://localhost:3111',SELECTED_KEY='wm_selected_pharmacy_v1';
  function localReview(){return location.hostname==='127.0.0.1'&&location.port==='3010';}
  function el(tag,className,text){var node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
  function save(pharmacy){try{sessionStorage.setItem(SELECTED_KEY,JSON.stringify({id:pharmacy.id,name:pharmacy.name,partnerId:pharmacy.partnerId,slug:pharmacy.slug}));}catch(e){}}
  var form=document.getElementById('mpSearch'),input=document.getElementById('mpPlace'),status=document.getElementById('mpLocationStatus'),results=document.getElementById('mpResults'),state=document.getElementById('mpResultState');
  function showState(title,message){if(!state)return;state.replaceChildren(el('h3','',title),el('p','mp-sub',message));}
  function render(pharmacies){
    if(!results)return;
    if(!pharmacies.length){showState('No verified Pharmacy Partners found.','No placeholder partners are shown. Try a pharmacy name or locality term.');return;}
    if(state)state.remove();
    Array.prototype.slice.call(results.querySelectorAll('[data-directory-card]')).forEach(function(node){node.remove();});
    pharmacies.forEach(function(pharmacy){
      var card=el('article','ph-card');card.dataset.directoryCard='1';
      var top=el('div','ph-top'),copy=el('div','');copy.append(el('h3','',pharmacy.name),el('small','',pharmacy.partnerId?'WhatsMedi Pharmacy Partner™ · '+pharmacy.partnerId:'WhatsMedi Pharmacy Partner™'));top.append(copy,el('span','badge',pharmacy.verified?'VERIFIED':'DIRECTORY'));
      var meta=el('div','ph-meta');['Published Pharmacy Partner','Accepting protected requests'].forEach(function(value){meta.append(el('span','',value));});if(pharmacy.hours)meta.append(el('span','',pharmacy.hours));
      var note=el('p','mp-sub',(pharmacy.address?pharmacy.address+'. ':'')+'Stock, price, serviceability and ETA remain subject to the Pharmacy Partner’s authorised review.');note.style.fontSize='13px';
      var actions=el('div','ph-actions'),select=el('button','btn green','Select Pharmacy');select.type='button';select.addEventListener('click',function(){save(pharmacy);select.textContent='Selected';select.disabled=true;if(status)status.textContent=pharmacy.name+' is selected for a future protected request. Authentication, binding and consent still happen before a request is sent.';});
      var browse=el('a','btn light','View in Find Pharmacy');browse.href='/find-pharmacy?q='+encodeURIComponent(pharmacy.slug||pharmacy.name);actions.append(select,browse);card.append(top,meta,note,actions);results.append(card);
    });
  }
  async function load(query){
    if(!localReview()){showState('Directory unavailable in this environment.','The live directory connection is enabled only for the approved isolated local review until a production integration is separately approved.');return;}
    showState('Loading verified Pharmacy Partners…','Reading the authorised public Pharmacy directory.');
    try{
      var response=await fetch(DIRECTORY_ORIGIN+'/api/pharmacy?directory=1'+(query?'&search='+encodeURIComponent(query):''),{credentials:'omit',headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Directory response '+response.status);
      var body=await response.json();if(!body||!Array.isArray(body.data))throw new Error('Directory data unavailable');
      render(body.data);if(status)status.textContent=body.data.length+' verified Pharmacy Partner'+(body.data.length===1?'':'s')+' loaded from the authorised directory.';
    }catch(error){showState('We could not load the Pharmacy directory.','No pharmacy results are being shown. Please try again or use WhatsApp Support.');if(status)status.textContent='Directory connection unavailable. No results were substituted.';}
  }
  if(form)form.addEventListener('submit',function(e){e.preventDefault();var query=(input.value||'').trim();load(query);if(status)status.textContent='Searching the authorised Pharmacy directory…';});
  var loc=document.getElementById('mpUseLocation');if(loc)loc.addEventListener('click',function(){if(status)status.textContent='Location is not sent to the directory at this stage. Enter a locality term to search published partners.';});
  load('');
})();
