(() => {
 'use strict';
 if(window.parent===window)return;
 const channel=new URLSearchParams(location.hash.slice(1)).get('achou-side');
 const origin=location.ancestorOrigins?.[0];
 if(!/^[a-f0-9]{32}$/.test(channel||'')||!/^chrome-extension:\/\/[a-p]{32}$/.test(origin||''))return;
 const field=document.getElementById('input-link'),btn=document.getElementById('btn-colar-link');if(!field||!btn)return;
 let pending=false,timer;
 function valid(raw){try{const u=new URL(raw);return raw.length<=4000&&['https:','http:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}}
 function reset(){pending=false;clearTimeout(timer);btn.disabled=false;btn.textContent='📋 Colar link';}
 function fallback(msg){reset();field.focus();field.select();if(msg){if(typeof window.appAlert==='function')window.appAlert(msg);else window.alert(msg);}}
 window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.origin!==origin||e.data?.channel!==channel||!pending)return;
  if(e.data.type==='achou:paste-permission'){reset();return;}
  if(e.data.type==='achou:paste-error'){fallback(String(e.data.message||'Cole diretamente com Ctrl+V.').slice(0,200));return;}
  if(e.data.type!=='achou:paste-link'||typeof e.data.link!=='string'||!valid(e.data.link))return;
  reset();field.value=e.data.link;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));field.focus();btn.textContent='✓ Colado';setTimeout(()=>{if(!pending)btn.textContent='📋 Colar link';},1000);
 });
 btn.addEventListener('click',e=>{if(!e.isTrusted||pending)return;e.preventDefault();e.stopImmediatePropagation();pending=true;btn.disabled=true;btn.textContent='Colando…';window.parent.postMessage({type:'achou:paste-request',channel},origin);timer=setTimeout(()=>fallback('Não foi possível ler. Cole diretamente no campo com Ctrl+V.'),5000);},true);
})();
