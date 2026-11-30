(() => {
 'use strict';
 if(window.parent===window)return;
 const channel=new URLSearchParams(location.hash.slice(1)).get('achou-side');
 if(!/^[a-f0-9]{32}$/.test(channel||''))return;
 const origin=location.ancestorOrigins?.[0];
 if(!/^chrome-extension:\/\/[a-p]{32}$/.test(origin||''))return;
 function valid(raw){try{const u=new URL(raw);return raw.length<=4000&&['https:','http:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}}
 window.addEventListener('message',e=>{
  if(e.source!==window.parent||e.origin!==origin||e.data?.type!=='achou:paste-link'||e.data?.channel!==channel||typeof e.data.link!=='string'||!valid(e.data.link))return;
  const field=document.getElementById('input-link');if(!field)return;
  field.value=e.data.link;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));field.scrollIntoView({block:'center'});field.focus();
  window.parent.postMessage({type:'achou:paste-ok',channel},origin);
 });
 const btn=document.getElementById('btn-colar-link');if(btn){btn.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();if(typeof window.appAlert==='function')window.appAlert('Use o botão Colar link no topo da barra lateral do Chrome, ou cole diretamente no campo com Ctrl+V.');else window.alert('Use Colar link no topo da barra lateral.');},true);}
})();
