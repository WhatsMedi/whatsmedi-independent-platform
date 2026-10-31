
document.querySelectorAll('[data-add-row]').forEach(btn=>btn.addEventListener('click',()=>{const row=btn.closest('.ui-card')?.querySelector('.medicine-row');if(row){const clone=row.cloneNode(true);clone.querySelectorAll('input').forEach(i=>i.value='');row.parentNode.insertBefore(clone,btn)}}));
if(!window.__wmEnhanceLoader){window.__wmEnhanceLoader=true;const s=document.createElement('script');s.src='/site-enhance.js';s.async=false;document.body.appendChild(s)}
