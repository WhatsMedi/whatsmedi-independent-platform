/* WhatsMedi For Pharmacies V4 scoped commercial additions. Page-only, additive, no API calls. */
(()=>{'use strict';
const path=location.pathname.replace(/\/+$/,'')||'/';
if(path!=='/pharmacy-partners')return;
function boot(){
  if(document.getElementById('wm-v4-growth'))return;
  const main=document.querySelector('main');
  if(!main)return;
  // The existing Hero remains physically and semantically untouched.
  const host=document.createElement('div');host.id='wm-v4-growth';
  host.setAttribute('data-wm-v4-commercial','2026-10-14');
  const note=document.createElement('div');note.className='wm-v4-notice';
  note.innerHTML='<strong>Proposed commercial packaging:</strong> Free · ₹1,500 · ₹3,000 · ₹5,000 · ₹10,000 · Enterprise. Rates and entitlements are subject to approval; onboarding is an enquiry, not immediate billing.';
  host.appendChild(note);
  const sections=document.createElement('div');sections.innerHTML="<section class=\"section dark-band\" id=\"wm-v4-ai\"><div class=\"wrap\"><div class=\"split\"><div><div class=\"eyebrow light\">Pharmacy AI™ + AI Growth Team™</div><h2>AI that helps your pharmacy earn more—not just another chatbot.</h2><p class=\"lead\">Potential AI-powered assistants support enquiries, conversion, repeat requests, delivery follow-up and data-backed decisions. <strong>AI assists. Pharmacists verify. People approve regulated actions.</strong></p><a class=\"btn bright\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Request AI Growth Demo</a></div><div class=\"card\"><div class=\"eyebrow light\">Pharmacy Owner Copilot™</div><h3>Ask your pharmacy's business questions.</h3><p>“Aaj kitne medicine requests aaye?”</p><p>“Kaun se repeat customers need appropriate follow-up?”</p><p>“Which channel generated completed orders?”</p><p>“Mera next best growth action kya hai?”</p><div class=\"tag planned\">Demo content — not connected to live records</div></div></div><div class=\"agents\"><article class=\"agent\"><strong>Customer Acquisition Agent™</strong><span>Capture and qualify new enquiries · Pro / Elite</span></article><article class=\"agent\"><strong>WhatsApp Sales Agent™</strong><span>Convert enquiries to pharmacist-reviewed order requests · Pro / Elite</span></article><article class=\"agent\"><strong>Order Follow-up Agent™</strong><span>Recover unanswered requests · Plus automations / Pro AI</span></article><article class=\"agent\"><strong>Refill Agent™</strong><span>Find appropriate, consented refill opportunities · Plus automations / Pro AI</span></article><article class=\"agent\"><strong>Customer Retention Agent™</strong><span>Support approved customer reactivation · Pro / Elite</span></article><article class=\"agent\"><strong>Campaign Agent™</strong><span>Help plan permitted customer campaigns · Pro / Elite</span></article><article class=\"agent\"><strong>Local Presence Agent™</strong><span>Improve discoverability · separately agreed growth service</span></article><article class=\"agent\"><strong>Delivery Agent™</strong><span>Coordinate supported last-mile workflows · Logistics Connect / Pro</span></article><article class=\"agent\"><strong>Revenue Intelligence Agent™</strong><span>Explain attributed sales and contribution · Pro / Elite</span></article><article class=\"agent\"><strong>Pharmacy Owner Copilot™</strong><span>Recommend governed next-best business actions · Pro / Elite</span></article></div><div class=\"notice\">COMMERCIAL PROPOSAL: Growth Plus (₹3,000) includes limited follow-up/refill automation, not the full AI workforce. AI Sales, Retention, Revenue Intelligence and Owner Copilot are proposed for Growth Pro (₹5,000) and Elite (₹10,000). AI credits, permissions, human approval, live data access and per-plan allowances must be validated before launch.</div></div></section><section class=\"section mist\" data-commercial-version=\"v4-2026-10-14\" id=\"wm-v4-plans\"><div class=\"wrap\"><div class=\"section-head center\"><div class=\"eyebrow\">Commercial Strategy v4.0 · proposed pricing</div><h2>Start Simple. Grow With WhatsMedi.</h2><p class=\"lead\">Six clear partnership options. Growth Plus at ₹3,000/month is our featured growth package. All prices are proposals, not live subscriptions.</p></div><div class=\"plan-grid\"><article class=\"price\"><div class=\"eyebrow\">Marketplace Partner</div><h3>Get Discovered</h3><div class=\"amount\">Free</div><div class=\"prnote\">Marketplace · proposed</div><ul><li>Verified marketplace listing</li><li>Pharmacy identity retained</li><li>Limited customer enquiry inbox · 1 seat</li><li>Eligible marketplace-origin opportunities</li><li>Transaction fee only where agreed and lawful</li></ul><a class=\"btn ghost\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Request Access</a></article><article class=\"price\"><div class=\"eyebrow\">Growth Starter</div><h3>Get Digital</h3><div class=\"amount\">₹1,500</div><div class=\"prnote\">/month · proposed</div><ul><li>Own branded pharmacy page + shareable QR</li><li>Direct secure medicine request entry</li><li>WhatsMedi WhatsApp CRM™ · 1 seat</li><li>Customer history + lead tracking</li><li>Repeat-order link + basic Growth Value Ledger™</li></ul><a class=\"btn ghost\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Explore Starter</a></article><article class=\"price highlight\"><div class=\"poptag\">FEATURED GROWTH PLAN</div><div class=\"eyebrow\">Growth Plus</div><h3>Automate &amp; Grow</h3><div class=\"amount\">₹3,000</div><div class=\"prnote\">/month · proposed</div><ul><li>All Starter capabilities · 3 seats</li><li>Automated refill reminders</li><li>Limited customer reactivation &amp; campaigns</li><li>Third-party Logistics Connect™ where available</li><li>Standard Growth Value Ledger™</li></ul><a class=\"btn green\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Explore Growth Plus</a></article><article class=\"price\"><div class=\"eyebrow\">Growth Pro</div><h3>Grow with AI</h3><div class=\"amount\">₹5,000</div><div class=\"prnote\">/month · proposed</div><ul><li>All Plus capabilities · 5 seats</li><li>AI Sales + Refill &amp; Retention Agents</li><li>AI Revenue Intelligence + Owner Copilot</li><li>Advanced follow-up &amp; campaign workflows</li><li>Advanced Growth Value Ledger™</li></ul><a class=\"btn ghost\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Explore Growth Pro</a></article><article class=\"price\"><div class=\"eyebrow\">Growth Elite</div><h3>Managed Growth</h3><div class=\"amount\">₹10,000</div><div class=\"prnote\">/month · proposed</div><ul><li>All Pro capabilities · 10 seats</li><li>Defined local SEO management allowance</li><li>Defined managed campaign allowance</li><li>Monthly growth strategy review</li><li>Managed Growth Value Ledger™</li></ul><a class=\"btn ghost\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Explore Growth Elite</a></article><article class=\"price\"><div class=\"eyebrow\">Enterprise Growth Network</div><h3>Scale Your Network</h3><div class=\"amount\">Custom</div><div class=\"prnote\">Contract based · proposed</div><ul><li>Multi-store management and integration</li><li>Custom onboarding &amp; usage entitlements</li><li>Location-level growth reporting</li><li>Enterprise support and governance</li><li>Commercial terms agreed separately</li></ul><a class=\"btn ghost\" data-wm-v4-enquiry=\"true\" href=\"/partner/onboarding\" title=\"Existing pharmacy onboarding enquiry; proposed plans are not active subscriptions\">Request Enterprise Demo</a></article></div><p class=\"center tiny\" style=\"margin-top:19px\">Prices supersede the earlier ₹699 / ₹1,499 / ₹2,999 proposal. GST, Meta messaging charges, excess AI usage, marketplace transaction fees and optional managed services are subject to approved terms. No paid entitlements or billing are activated in this demo.</p></div></section><section aria-labelledby=\"wm-v4-featureTitle\" class=\"section\" id=\"wm-v4-features\"><div class=\"wrap\">\n<div class=\"section-head center\"><div class=\"eyebrow\">Revised plan inclusions · proposed</div><h2 id=\"wm-v4-featureTitle\">Compare everything, before you decide.</h2>\n<p class=\"lead\">WhatsMedi WhatsApp CRM™ is included in paid plans—no second mandatory CRM subscription. Read the intended limits and additions across all tiers.</p></div>\n<div aria-label=\"Scrollable pharmacy pricing feature comparison\" class=\"feature-table-viewport\" role=\"region\" tabindex=\"0\"><table class=\"feature-table\"><thead><tr><th scope=\"col\">Capability</th><th scope=\"col\">Free</th><th scope=\"col\">₹1,500<br/>Starter</th><th class=\"featured-cell\" scope=\"col\">₹3,000<br/>Plus</th><th scope=\"col\">₹5,000<br/>Pro</th><th scope=\"col\">₹10,000<br/>Elite</th></tr></thead><tbody><tr class=\"group-row\"><th colspan=\"6\">MARKETPLACE &amp; IDENTITY</th></tr><tr><th scope=\"row\">Verified marketplace listing</th><td>✓</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Branded digital pharmacy page</th><td>—</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Pharmacy QR and direct ordering link</th><td>—</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Secure medicine request entry</th><td>Marketplace</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr class=\"group-row\"><th colspan=\"6\">WHATSAPP CRM</th></tr><tr><th scope=\"row\">Enquiry inbox</th><td>Limited</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Staff seats</th><td>1</td><td>1</td><td>3</td><td>5</td><td>10</td></tr><tr><th scope=\"row\">Customer history + lead tracking</th><td>—</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Segmentation</th><td>—</td><td>Basic</td><td>Advanced</td><td>Advanced</td><td>Advanced</td></tr><tr><th scope=\"row\">Automated follow-ups</th><td>—</td><td>—</td><td>Limited</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Campaign management</th><td>—</td><td>—</td><td>Limited</td><td>✓</td><td>✓</td></tr><tr class=\"group-row\"><th colspan=\"6\">RETENTION &amp; REPORTING</th></tr><tr><th scope=\"row\">Repeat-order link</th><td>—</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Automated refill reminders</th><td>—</td><td>—</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Consent-based reactivation</th><td>—</td><td>—</td><td>Limited</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Growth Value Ledger™</th><td>Basic</td><td>Basic</td><td>Standard</td><td>Advanced</td><td>Managed</td></tr><tr class=\"group-row\"><th colspan=\"6\">DELIVERY &amp; AI</th></tr><tr><th scope=\"row\">Customer pickup</th><td>✓</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Own rider coordination</th><td>Basic</td><td>Basic</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Third-party Logistics Connect™</th><td>—</td><td>—</td><td>✓</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">AI Sales / Refill / Retention Agents</th><td>—</td><td>—</td><td>—</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">AI Revenue Intelligence + Owner Copilot</th><td>—</td><td>—</td><td>—</td><td>✓</td><td>✓</td></tr><tr><th scope=\"row\">Additional AI consumption</th><td>—</td><td>Add-on</td><td>Add-on</td><td>Add-on</td><td>Add-on</td></tr><tr class=\"group-row\"><th colspan=\"6\">MANAGED GROWTH</th></tr><tr><th scope=\"row\">Google / local SEO management</th><td>—</td><td>Add-on</td><td>Add-on</td><td>Add-on</td><td>Included allowance</td></tr><tr><th scope=\"row\">Managed growth campaigns</th><td>—</td><td>Add-on</td><td>Add-on</td><td>Add-on</td><td>Included allowance</td></tr><tr><th scope=\"row\">Monthly growth strategy review</th><td>—</td><td>—</td><td>—</td><td>Optional</td><td>✓</td></tr></tbody></table></div>\n<p class=\"tiny matrix-note\">✓ proposed entitlement · Limited = allowance to be defined · Add-on = separately agreed. All usage limits, seat counts, AI credits and operational readiness must be validated before subscriptions are sold. Enterprise is custom.</p>\n</div></section><section class=\"section mist\" id=\"wm-v4-commercial\"><div class=\"wrap\"><div class=\"section-head center\"><div class=\"eyebrow\">Transparent commercial terms</div><h2>Revenue grows when trust is clear.</h2><p class=\"lead\">No hidden CRM fee, no automatic commission on your existing customers, and no claim that courier delivery charges are WhatsMedi income.</p></div>\n<div class=\"policy-cards\">\n<article class=\"card\"><h3>Marketplace attribution</h3><p>Commission applies only to eligible, genuinely WhatsMedi-generated orders under agreed terms. <strong>5% is only a modelling assumption</strong>, not an approved commission rate.</p></article>\n<article class=\"card\"><h3>Your direct customers stay direct</h3><p>Pharmacy-owned QR orders, existing customers and direct repeat requests do not automatically incur marketplace commission.</p></article>\n<article class=\"card\"><h3>WhatsApp CRM included</h3><p>Paid SaaS packages include WhatsMedi WhatsApp CRM™. Meta/provider messaging, extra usage and optional AI must be disclosed separately.</p></article>\n<article class=\"card\"><h3>Customer-paid delivery</h3><p>Courier charges are customer-funded pass-through amounts, not platform sales. Actual courier costs and any shortfalls must be tracked.</p></article>\n</div><p class=\"tiny center\" style=\"margin-top:18px\">Essential safety, prescription review, privacy and consent controls are never premium-only. Final contracts, taxation and regulatory review are pending.</p></div></section><section class=\"section\" id=\"wm-v4-calculator\"><div class=\"wrap\"><div class=\"section-head center\"><div class=\"eyebrow\">Interactive pharmacy growth calculator</div><h2>What could WhatsMedi mean for your pharmacy?</h2><p class=\"lead\">Change the assumptions. See incremental pharmacy sales, gross margin, fees, remaining contribution and an illustrative return. These are not guaranteed results.</p></div><div class=\"calc-layout\"><div class=\"calc-form\"><div class=\"fields\"><div class=\"field\"><label for=\"wm-v4-currentSales\">Current monthly pharmacy sales (₹)</label><input id=\"wm-v4-currentSales\" min=\"0\" step=\"50000\" type=\"number\" value=\"1000000\"/></div><div class=\"field\"><label for=\"wm-v4-growthRate\">Illustrative growth assumption (%)</label><select id=\"wm-v4-growthRate\"><option value=\"5\">5%</option><option selected=\"\" value=\"10\">10%</option><option value=\"15\">15%</option><option value=\"16\">16% · worked-example assumption</option><option value=\"20\">20%</option><option value=\"30\">30%</option></select></div><div class=\"field\"><label for=\"wm-v4-grossMargin\">Incremental gross margin (%)</label><input id=\"wm-v4-grossMargin\" max=\"100\" min=\"0\" step=\"1\" type=\"number\" value=\"18\"/></div><div class=\"field\"><label for=\"wm-v4-plan\">Proposed SaaS plan (₹/month)</label><select id=\"wm-v4-plan\"><option value=\"0\">Marketplace Partner — Free</option><option value=\"1500\">Growth Starter — ₹1,500</option><option selected=\"\" value=\"3000\">Growth Plus — ₹3,000</option><option value=\"5000\">Growth Pro — ₹5,000</option><option value=\"10000\">Growth Elite — ₹10,000</option></select></div><div class=\"field\"><label for=\"wm-v4-marketShare\">Eligible WhatsMedi-originated share (%)</label><input id=\"wm-v4-marketShare\" max=\"100\" min=\"0\" step=\"5\" type=\"number\" value=\"50\"/></div><div class=\"field\"><label for=\"wm-v4-commission\">Marketplace fee (%) · 5% modelling assumption only</label><input id=\"wm-v4-commission\" max=\"100\" min=\"0\" step=\".5\" type=\"number\" value=\"5\"/></div><div class=\"field\"><label for=\"wm-v4-addons\">Additional agreed service charges (₹)</label><input id=\"wm-v4-addons\" min=\"0\" step=\"100\" type=\"number\" value=\"0\"/></div><div class=\"field\"><label for=\"wm-v4-extraCosts\">Other incremental pharmacy costs (₹)</label><input id=\"wm-v4-extraCosts\" min=\"0\" step=\"100\" type=\"number\" value=\"0\"/></div></div><div style=\"display:flex;gap:9px;flex-wrap:wrap;margin:18px 0 12px\"><button class=\"btn green mini\" id=\"wm-v4-guptaPreset\" type=\"button\">Use illustrative Gupta Pharmacy example</button><button class=\"btn ghost mini\" id=\"wm-v4-resetCalc\" type=\"button\">Reset assumptions</button></div><div class=\"notice\">Marketplace fee is applied only to the assumed marketplace-originated share, not automatically to pharmacy-owned/QR/refill orders. Calculations exclude taxes, financing, additional unsupplied expenses and transaction validation.</div></div><div aria-live=\"polite\" class=\"calc-result\"><div class=\"eyebrow light\">Illustrative pharmacy economics</div><p style=\"margin-bottom:4px\">Additional sales / month</p><div class=\"primary-number\" id=\"wm-v4-rSales\">₹1,00,000</div><div class=\"metrics\"><div class=\"metric\"><span>Incremental gross profit</span><b id=\"wm-v4-rGross\">₹18,000</b></div><div class=\"metric\"><span>Total WhatsMedi fees*</span><b id=\"wm-v4-rFees\">₹3,999</b></div><div class=\"metric\"><span>Remaining pharmacy contribution</span><b id=\"wm-v4-rNet\">₹14,001</b></div><div class=\"metric\"><span>Illustrative return on spend</span><b id=\"wm-v4-rRoi\">350%</b></div></div><p class=\"tiny\" style=\"margin-top:22px\">*Includes proposed plan, illustrative marketplace commission and specified optional charges. This represents neither net profit nor a forecast.</p></div></div><div class=\"wm-v3-scenarios\" id=\"wm-v4-approvedGrowthScenarios\">\n<div class=\"wm-v3-eyebrow\">GROWTH SCENARIOS</div>\n<h2>What could 5%, 10%, 15%, 20% or 30%<br class=\"wm-v3-desktop-break\"/> growth mean?</h2>\n<p>These percentages are illustrations only—not promised outcomes or commercial performance guarantees.</p>\n<label class=\"wm-v3-baseline\" for=\"wm-v4-wm-v3-baseline\">Your existing monthly pharmacy sales (₹)\n    <input aria-describedby=\"wm-v3-baseline-hint\" id=\"wm-v4-wm-v3-baseline\" inputmode=\"decimal\" max=\"100000000\" min=\"0\" step=\"1000\" type=\"number\" value=\"102000\"/>\n</label>\n<div aria-label=\"Illustrative monthly additional sales at five growth rates\" aria-live=\"polite\" class=\"wm-v3-grid\" id=\"wm-v4-wm-v3-cards\">\n<article class=\"wm-v3-card\"><strong>5% illustration</strong><p>Additional sales: ₹5,100 / month</p></article>\n<article class=\"wm-v3-card\"><strong>10% illustration</strong><p>Additional sales: ₹10,200 / month</p></article>\n<article class=\"wm-v3-card\"><strong>15% illustration</strong><p>Additional sales: ₹15,300 / month</p></article>\n<article class=\"wm-v3-card\"><strong>20% illustration</strong><p>Additional sales: ₹20,400 / month</p></article>\n<article class=\"wm-v3-card\"><strong>30% illustration</strong><p>Additional sales: ₹30,600 / month</p></article>\n</div>\n<p class=\"wm-v3-hint\" id=\"wm-v4-wm-v3-baseline-hint\">Change monthly sales above — all five cards update instantly. This shows additional sales only, not pharmacy profit or guaranteed growth.</p>\n</div>\n<div class=\"wm-v3-gupta\" id=\"wm-v4-gupta-reference\"><div class=\"wm-v3-eyebrow\">ILLUSTRATIVE PARTNER ECONOMICS · NOT A CLIENT TESTIMONIAL</div>\n<h2>Gupta Pharmacy — Growth Plus worked example.</h2>\n<p>Suppose 100 genuinely new marketplace orders and 60 additional pharmacy-owned repeat orders are fulfilled at ₹700 each. This hypothetical example assumes 18% incremental gross margin and the proposed Growth Plus plan at ₹3,000/month.</p>\n<div class=\"wm-v3-gupta-grid\">\n<article class=\"wm-v3-card\"><span class=\"wm-v3-number\">ADDITIONAL MONTHLY SALES</span><strong>₹1,12,000</strong><p>₹70,000 from 100 new marketplace orders + ₹42,000 from 60 distinct pharmacy-owned repeat orders.</p></article>\n<article class=\"wm-v3-card\"><span class=\"wm-v3-number\">ILLUSTRATIVE GROSS PROFIT</span><strong>₹20,160</strong><p>18% gross margin on ₹1,12,000 of genuinely incremental fulfilled pharmacy sales.</p></article>\n<article class=\"wm-v3-card\"><span class=\"wm-v3-number\">WHATSMEDI FEES</span><strong>₹6,500</strong><p>Growth Plus SaaS ₹3,000 + 5% assumed marketplace fee on ₹70,000 only (₹3,500). No fee on direct repeat orders.</p></article>\n<article class=\"wm-v3-card\"><span class=\"wm-v3-number\">PHARMACY CONTRIBUTION</span><strong>₹13,660</strong><p>Remaining incremental gross contribution after these platform fees, before other incremental operating costs and taxes.</p></article>\n</div>\n<p class=\"wm-v3-hint\"><strong>Illustration, not actual Gupta Pharmacy earnings or a growth guarantee.</strong> The example excludes courier shortfalls, labour, payment processing, acquisition costs, taxes and returns. It assumes no overlapping orders. WhatsMedi ₹6,500 is gross revenue, not company profit. Delivery fees collected from customers are pass-throughs.</p></div></div></section>";
  while(sections.firstChild)host.appendChild(sections.firstChild);
  // Add before existing Join/FAQs to preserve the original page and its final CTA.
  const hs=[...main.querySelectorAll('h2,h3')];
  const marker=hs.find(h=>/Start in minutes\.|Activate after verification|Clear answers before you join|Questions pharmacy owners ask/i.test(h.textContent||''));
  const where=marker&&marker.closest('section');
  if(where&&main.contains(where))where.before(host);
  else {
    // Safe fallback: append immediately after the last original content; never replace it.
    main.appendChild(host);
  }
  const q=id=>host.querySelector('#wm-v4-'+id);
  const ids=['currentSales','growthRate','grossMargin','plan','marketShare','commission','addons','extraCosts'];
  const initial={currentSales:1000000,growthRate:10,grossMargin:18,plan:3000,marketShare:50,commission:5,addons:0,extraCosts:0};
  const read=id=>{const x=q(id);let n=Number(x&&x.value);return Number.isFinite(n)&&n>=0?n:0;};
  const money=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  function update(){let baseline=read('currentSales'),growth=read('growthRate'),margin=read('grossMargin')/100,market=read('marketShare')/100,fee=read('commission')/100,plan=read('plan'),addons=read('addons'),extra=read('extraCosts');
    let incr=baseline*growth/100,gross=incr*margin,com=incr*market*fee,fees=plan+com+addons,net=gross-fees-extra,spend=fees+extra;
    q('rSales').textContent=money(incr);q('rGross').textContent=money(gross);q('rFees').textContent=money(fees);q('rNet').textContent=money(net);q('rRoi').textContent=spend>0?Math.round(net/spend*100)+'%':'N/A';
  }
  for(const id of ids)q(id)?.addEventListener('input',update);
  q('resetCalc')?.addEventListener('click',()=>{Object.entries(initial).forEach(([k,v])=>{q(k).value=String(v)});update()});
  q('guptaPreset')?.addEventListener('click',()=>{Object.entries({currentSales:700000,growthRate:16,grossMargin:18,plan:3000,marketShare:62.5,commission:5,addons:0,extraCosts:0}).forEach(([k,v])=>{q(k).value=String(v)});update();q('rNet').scrollIntoView({behavior:'smooth',block:'center'})});
  // User-approved exact five-card 5%/10%/15%/20%/30% sales-growth illustration.
  const slabs=[5,10,15,20,30];
  function updateScenarios(){const base=Math.max(0,Math.min(100000000,Number(q('wm-v3-baseline')?.value)||0));
    const cards=q('wm-v3-cards');if(!cards)return;
    [...cards.children].forEach((card,index)=>{const pct=slabs[index];if(pct==null)return;card.querySelector('strong').textContent=pct+'% illustration';card.querySelector('p').textContent='Additional sales: '+money(base*pct/100)+' / month';});
  }
  q('wm-v3-baseline')?.addEventListener('input',updateScenarios);
  updateScenarios();update();
  // No checkout, prescribing, pharmacy fulfilment, WhatsApp blast or plan activation is performed.
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* WM_V4_LEGACY_PRICE_CARDS_DISABLED_20261014: REMOVE OLD DUPLICATE VISUAL PRICING ONLY */
(function () {
  'use strict';
  if (window.location.pathname.replace(/\/+$/, '') !== '/pharmacy-partners') return;
  function removeOldCardsOnly() {
    const main = document.querySelector('main');
    const newPlans = document.getElementById('wm-v4-plans');
    // Leave the original page untouched if the new plan cards have not rendered.
    if (!main || !newPlans || !newPlans.textContent.includes('Growth Plus')) return;
    const hs = [...main.querySelectorAll('h2')].filter(h =>
      /^Start Simple\.\s*Pay as You Grow\.$/i.test(h.textContent.replace(/\s+/g, ' ').trim())
    );
    if (hs.length !== 1) return;
    const oldSection = hs[0].closest('section');
    if (!oldSection || oldSection.contains(newPlans) || oldSection.contains(document.getElementById('wm-v4-growth'))) return;
    // Strictly identify the old 3-card commercial section. Never delete other sections.
    const h3s = [...oldSection.querySelectorAll('h3')]
      .map(h => h.textContent.replace(/\s+/g, ' ').trim().toLowerCase());
    if (h3s.length !== 3 ||
        !h3s.includes('get digital') ||
        !h3s.includes('run & grow') ||
        !h3s.includes('connect existing systems')) return;
    if (oldSection.querySelectorAll('h2').length !== 1) return;
    if (oldSection.querySelectorAll('section').length !== 0) return;
    if (oldSection.textContent.length > 9000) return;
    oldSection.remove();
    document.documentElement.setAttribute('data-wm-v4-legacy-plans-removed', 'true');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', removeOldCardsOnly, { once: true });
  } else {
    removeOldCardsOnly();
  }
})();

/* WM_PH_TRIPLE_FIXED_NAV_20261014_V1 -- pharmacy route ONLY */
(function () {
  'use strict';
  if (window.location.pathname.replace(/\/+$/, '') !== '/pharmacy-partners') return;
  if (window.__wmPhTripleNavInstalled) return;
  var NAME = 'wm-ph-sectionbar';
  var CSS_ID = 'wm-ph-three-bars-style';
  var observer = null;
  var activated = false;

  var items = [
    {label:'Growth outcomes', slug:'outcomes', terms:[/Five outcomes before fourteen modules/i, /Five growth outcomes/i, /what WhatsMedi does for your pharmacy/i]},
    {label:'Pharmacy ownership', slug:'ownership', terms:[/Your business stays yours/i, /You keep your pharmacy/i, /The pharmacy owns the business/i]},
    {label:'Products', slug:'products', terms:[/Be Found\. Be Trusted/i, /Get discovered without disappearing/i, /WhatsMedi Local Presence/i]},
    {label:'Current capabilities', slug:'capabilities', terms:[/One place to run the digital side/i, /From walk-in dependent/i, /Pharmacy OS.*CRM/i]},
    {label:'AI Growth Team', slug:'ai', id:'wm-v4-ai'},
    {label:'Value Ledger', slug:'ledger', terms:[/Don.t just promise value/i, /Measure it/i, /Growth Value Ledger/i]},
    {label:'Plans', slug:'plans', id:'wm-v4-plans'},
    {label:'ROI Calculator', slug:'roi', id:'wm-v4-approvedGrowthScenarios'},
    {label:'Onboarding', slug:'onboarding', terms:[/Start in minutes\. Activate after verification/i, /Start in minutes/i, /Join the network/i]},
    {label:'FAQs', slug:'faqs', terms:[/Clear answers before you join/i, /Questions pharmacy owners ask/i]}
  ];
  function sectionTarget(item) {
    if (item.id) return document.getElementById(item.id);
    var heads = document.querySelectorAll('main h1, main h2, main h3, main .eyebrow, main [class*="eyebrow"]');
    for (var p=0; p<item.terms.length; p++) {
      for (var i=0; i<heads.length; i++) {
        var value = (heads[i].textContent||'').replace(/\s+/g,' ').trim();
        if (item.terms[p].test(value)) {
          var target = heads[i].closest('section') || heads[i];
          if (!target.id) target.id = 'wm-ph-anchor-' + item.slug;
          return target;
        }
      }
    }
    return null;
  }
  function addSpacer(el, id) {
    var spacer = document.createElement('div');
    spacer.id = id;
    spacer.setAttribute('aria-hidden','true');
    spacer.style.cssText = 'display:block;flex:none;margin:0;padding:0;border:0;pointer-events:none;';
    el.parentNode.insertBefore(spacer, el);
    return spacer;
  }
  function start() {
    if (activated) return true;
    var superBar = document.querySelector('.wm-master-topline');
    var mainHeader = document.getElementById('wm-master-header');
    var v4 = document.getElementById('wm-v4-growth');
    if (!superBar || !mainHeader || !v4 || !document.querySelector('main')) return false;
    if (superBar.contains(mainHeader) || mainHeader.contains(superBar)) return false;

    var bar = document.createElement('nav');
    bar.id = NAME;
    bar.setAttribute('aria-label', 'For Pharmacies page sections');
    var links = document.createElement('div');
    links.className = 'wm-ph-sectionlinks';
    items.forEach(function(item){
      var target = sectionTarget(item);
      // A missing section must not produce a broken link.
      if (!target) return;
      var a = document.createElement('a');
      a.href = '#' + target.id;
      a.textContent = item.label;
      a.addEventListener('click', function(ev){
        var freshTarget = document.getElementById(target.id);
        if (!freshTarget) return;
        ev.preventDefault();
        var root = document.documentElement;
        var navHeight = parseFloat(getComputedStyle(root).getPropertyValue('--wm-ph-stack-h')) || 170;
        var top = freshTarget.getBoundingClientRect().top + window.scrollY - navHeight - 14;
        window.scrollTo({top:Math.max(0,top),behavior:'smooth'});
        if (history.replaceState) history.replaceState(null, '', '#' + target.id);
      });
      links.appendChild(a);
    });
    if (links.children.length < 8) return false;
    bar.appendChild(links);
    mainHeader.parentNode.insertBefore(bar, mainHeader.nextSibling);

    var css = document.createElement('style');
    css.id = CSS_ID;
    css.textContent = [
      'html[data-wm-ph-three-bars="1"] .wm-master-topline {position:fixed!important;top:0!important;left:0!important;right:0!important;z-index:4200!important;}',
      'html[data-wm-ph-three-bars="1"] #wm-master-header {position:fixed!important;top:var(--wm-ph-super-h,36px)!important;left:0!important;right:0!important;z-index:4190!important;overflow:visible!important;}',
      'html[data-wm-ph-three-bars="1"] #wm-ph-sectionbar {position:fixed!important;left:0!important;right:0!important;top:calc(var(--wm-ph-super-h,36px) + var(--wm-ph-header-h,78px))!important;z-index:4180!important;}',
      '#wm-ph-sectionbar {box-sizing:border-box;display:block;width:100%;background:#f4fbf9;border-bottom:1px solid #d7e8e0;box-shadow:0 3px 10px rgba(7,38,47,.045);min-height:53px;}',
      '#wm-ph-sectionbar * {box-sizing:border-box;}',
      '#wm-ph-sectionbar .wm-ph-sectionlinks {display:flex;gap:8px;padding:10px max(20px,calc((100vw - 1210px)/2));align-items:center;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:thin;white-space:nowrap;}',
      '#wm-ph-sectionbar a {display:inline-flex;align-items:center;justify-content:center;flex:none;white-space:nowrap;text-decoration:none!important;border:1px solid #d8e6df;border-radius:999px;background:#fff;color:#264940;font-size:11px;font-weight:650;line-height:1.15;min-height:33px;padding:8px 12px;transition:background-color .15s,border-color .15s;}',
      '#wm-ph-sectionbar a:hover,#wm-ph-sectionbar a:focus-visible {background:#e8f8ef;border-color:#32b883;color:#07563e;outline-offset:2px;}',
      'html[data-wm-ph-three-bars="1"] {scroll-padding-top:calc(var(--wm-ph-stack-h,167px) + 14px);}',
      'html[data-wm-ph-three-bars="1"] :target {scroll-margin-top:calc(var(--wm-ph-stack-h,167px) + 14px);}',
      '@media(max-width:600px){#wm-ph-sectionbar .wm-ph-sectionlinks {padding:8px 14px;gap:7px}#wm-ph-sectionbar a{font-size:11px;min-height:33px;padding:7px 10px}}',
      '@media(prefers-reduced-motion:reduce){#wm-ph-sectionbar a{transition:none}}'
    ].join('\n');
    document.head.appendChild(css);

    // Spacers preserve the EXACT original layout flow while all three original
    // bars are fixed. The existing Hero is never moved or rewritten in the DOM.
    var spaces = [
      addSpacer(superBar,'wm-ph-super-spacer'),
      addSpacer(mainHeader,'wm-ph-header-spacer'),
      addSpacer(bar,'wm-ph-subheader-spacer')
    ];
    var root = document.documentElement;
    function sync() {
      var sh = Math.max(0,Math.ceil(superBar.getBoundingClientRect().height));
      var hh = Math.max(0,Math.ceil(mainHeader.getBoundingClientRect().height));
      var nh = Math.max(0,Math.ceil(bar.getBoundingClientRect().height));
      spaces[0].style.height = sh+'px';
      spaces[1].style.height = hh+'px';
      spaces[2].style.height = nh+'px';
      root.style.setProperty('--wm-ph-super-h',sh+'px');
      root.style.setProperty('--wm-ph-header-h',hh+'px');
      root.style.setProperty('--wm-ph-stack-h',(sh+hh+nh)+'px');
    }
    sync();
    root.setAttribute('data-wm-ph-three-bars','1');
    activated = true;
    window.__wmPhTripleNavInstalled = true;
    window.addEventListener('resize',sync,{passive:true});
    if ('ResizeObserver' in window) {
      var resize = new ResizeObserver(sync);
      resize.observe(superBar); resize.observe(mainHeader); resize.observe(bar);
    }
    requestAnimationFrame(sync);
    return true;
  }
  if (!start()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start,{once:true});
    observer = new MutationObserver(function(){if(start())observer.disconnect();});
    observer.observe(document.documentElement,{childList:true,subtree:true});
    window.addEventListener('load',start,{once:true});
  }
})();
