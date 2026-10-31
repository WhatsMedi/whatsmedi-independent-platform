(function(){
  var DIRECTORY_ORIGIN='http://localhost:3111';
  var SELECTED_KEY='wm_selected_pharmacy_v1';
  function evt(name,action,label){try{if(window.va)window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}}
  function qs(name){return new URLSearchParams(location.search).get(name)||'';}
  function localReview(){return location.hostname==='127.0.0.1'&&location.port==='3010';}
  function el(tag,className,text){var node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
  function selected(){try{return JSON.parse(sessionStorage.getItem(SELECTED_KEY)||'null');}catch(e){return null;}}
  function saveSelected(pharmacy){try{sessionStorage.setItem(SELECTED_KEY,JSON.stringify({id:pharmacy.id,name:pharmacy.name,partnerId:pharmacy.partnerId,slug:pharmacy.slug}));}catch(e){}}
  var input=document.getElementById('fpPlace'),form=document.getElementById('fpSearch'),status=document.getElementById('fpStatus');
  var resultState=document.getElementById('resultState'),contextTitle=document.getElementById('contextTitle'),contextSub=document.getElementById('contextSub');
  var req=document.getElementById('requestContext'),reqTitle=document.getElementById('requestContextTitle'),resultsPanel=document.getElementById('resultsPanel');
  var source=qs('source'),q=qs('q'),mode=qs('mode'),locationMode=qs('location');
  function setContext(label){
    if(contextTitle)contextTitle.textContent=label?'Verified Pharmacy Partners matching '+label:'Verified Pharmacy Partners';
    if(contextSub)contextSub.textContent='Names, partner identity and published details come from the authorised directory. Serviceability is confirmed during the protected request journey.';
    if(resultState)resultState.dataset.searched='1';
  }
  function state(title,message){
    if(!resultState)return;
    resultState.replaceChildren(el('div','empty-icon','⌖'),el('h3','',title),el('p','',message));
  }
  function render(pharmacies){
    if(!resultsPanel)return;
    if(!pharmacies.length){state('No verified Pharmacy Partners found.','Try a pharmacy name or locality term. WhatsMedi does not create placeholder results.');return;}
    if(resultState)resultState.remove();
    Array.prototype.slice.call(resultsPanel.querySelectorAll('[data-directory-card]')).forEach(function(node){node.remove();});
    pharmacies.forEach(function(pharmacy){
      var card=el('article','result-card');card.dataset.directoryCard='1';card.style.display='block';
      var top=el('div','result-top'),copy=el('div','');copy.append(el('h3','',pharmacy.name),el('small','',pharmacy.partnerId?'WhatsMedi Pharmacy Partner™ · '+pharmacy.partnerId:'WhatsMedi Pharmacy Partner™'));
      top.append(copy,el('span','badge',pharmacy.verified?'VERIFIED':'DIRECTORY'));
      var meta=el('div','result-meta');['Accepting protected requests','Published directory listing'].forEach(function(item){meta.append(el('span','',item));});
      if(pharmacy.hours)meta.append(el('span','',pharmacy.hours));
      var note=el('p','result-note',(pharmacy.address?pharmacy.address+'. ':'')+'Stock, price, exact serviceability and ETA are confirmed by the pharmacy after an authorised request.');
      var actions=el('div','result-actions'),choose=el('button','btn green','Select Pharmacy');choose.type='button';
      choose.addEventListener('click',function(){saveSelected(pharmacy);choose.textContent='Selected';choose.disabled=true;if(status)status.textContent=pharmacy.name+' is selected for your next request. Sign-in, authorised Pharmacy binding and prescription-processing consent are still required before any request or upload.';evt('find_pharmacy_select','authorised_directory',pharmacy.slug||pharmacy.id);});
      var details=el('a','btn light','View on directory');details.href='/find-pharmacy?q='+encodeURIComponent(pharmacy.slug||pharmacy.name);
      actions.append(choose,details);card.append(top,meta,note,actions);resultsPanel.append(card);
    });
    var prior=selected();
    if(prior&&status)status.textContent=prior.name+' is selected for a future protected request.';
  }
  async function load(query){
    if(!localReview()){state('Directory unavailable in this environment.','The live directory connection is enabled only for the approved isolated local review until a production integration is separately approved.');return;}
    state('Loading verified Pharmacy Partners…','Reading the authorised public Pharmacy directory.');
    if(status)status.textContent='Loading verified Pharmacy Partner data…';
    try{
      var response=await fetch(DIRECTORY_ORIGIN+'/api/pharmacy?directory=1'+(query?'&search='+encodeURIComponent(query):''),{method:'GET',credentials:'omit',headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Directory response '+response.status);
      var body=await response.json();
      if(!body||!Array.isArray(body.data))throw new Error('Directory data unavailable');
      render(body.data);if(status)status.textContent=body.data.length+' verified Pharmacy Partner'+(body.data.length===1?'':'s')+' loaded from the authorised directory.';evt('find_pharmacy_directory','loaded',String(body.data.length));
    }catch(error){state('We could not load the Pharmacy directory.','No pharmacy results are being shown. Please try again or use WhatsApp Support.');if(status)status.textContent='Directory connection unavailable. No results were substituted.';evt('find_pharmacy_directory','error','unavailable');}
  }
  if(q&&input){input.value=q;setContext(q);}else if(locationMode==='browser'){setContext('your selected location');}
  if(source==='pharmacy'||source==='marketplace'||mode==='smart-match'){if(req)req.classList.add('active');if(reqTitle)reqTitle.textContent=mode==='smart-match'?'Smart Match™ is ready to use this location':'Choose a pharmacy without starting over';}
  if(form)form.addEventListener('submit',function(e){e.preventDefault();var value=(input.value||'').trim();if(!value){if(status)status.textContent='Enter a pharmacy name or locality term.';return;}setContext(value);history.replaceState(null,'','/find-pharmacy?q='+encodeURIComponent(value));load(value);evt('find_pharmacy_search','directory_query',value);});
  var loc=document.getElementById('fpUseLocation');if(loc)loc.addEventListener('click',function(){if(status)status.textContent='Location is not sent to the directory at this stage. Enter a locality term to search published partners.';});
  document.querySelectorAll('.filter').forEach(function(btn){btn.addEventListener('click',function(){btn.classList.toggle('active');evt('find_pharmacy_filter',btn.dataset.filter,btn.classList.contains('active')?'on':'off');});});
  var listBtn=document.getElementById('listView'),mapBtn=document.getElementById('mapView'),map=document.getElementById('mapPanel');function setView(v){var m=v==='map';if(resultsPanel)resultsPanel.hidden=m;if(map)map.hidden=!m;if(listBtn)listBtn.classList.toggle('active',!m);if(mapBtn)mapBtn.classList.toggle('active',m);}if(listBtn)listBtn.addEventListener('click',function(){setView('list')});if(mapBtn)mapBtn.addEventListener('click',function(){setView('map')});
  load(q||'');
})();
