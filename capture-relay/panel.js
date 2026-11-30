(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const domains={julio:'https://bot.achoulevoubot.uk',renata:'https://usuario2.achoulevoubot.uk'};
 const currentProfile=()=>window.__achouOffersProfile||$('achou-profile-select')?.value||new URLSearchParams(location.search).get('perfil')||'julio';
 const token=p=>{try{return localStorage.getItem('achou_ofertas_access:'+p)||sessionStorage.getItem('achou_ofertas_access:'+p)||'';}catch{return '';}};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function api(p,route,body){
   const auth=token(p);if(!auth)throw Error('Conecte primeiro a fila do perfil.');
   const res=await fetch(domains[p]+'/capture-relay'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+auth,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',signal:AbortSignal.timeout(12000)});
   let j;try{j=await res.json();}catch{throw Error('Captura remota ainda indisponível. Use Microlink ou preencha os campos.');}
   if(!res.ok||!j.ok||j.profile!==p)throw Error(j.error||'Captura remota indisponível.');
   return j;
 }
 function start(){
  const anchor=$('btn-puxar');if(!anchor||$('capture-relay-box'))return;
  const box=document.createElement('details');box.id='capture-relay-box';box.style.cssText='margin-top:10px;border:1px solid #4d647b;border-radius:10px;padding:10px';
  const heading=document.createElement('summary');heading.textContent='Captura pelo notebook (opcional)';
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Confira a conexão antes de solicitar.';
  const mk=(name,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn-main soft';b.textContent=name;b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){status.textContent=e.message||'Falha na captura.';}finally{b.disabled=false;}};return b;};
  const pair=mk('Parear notebook',async()=>{const p=currentProfile();if(!domains[p])throw Error('Perfil inválido.');const j=await api(p,'/pair',{});const input=document.createElement('input');input.readOnly=true;input.value=j.code;input.setAttribute('aria-label','Código temporário de pareamento');const area=document.createElement('div');const copy=mk('Copiar código',async()=>{await navigator.clipboard.writeText(j.code);status.textContent='Cole o código no popup da extensão do notebook.';});area.append(input,copy);box.querySelector('[data-pair]')?.remove();area.dataset.pair='true';box.append(area);setTimeout(()=>area.remove(),600000);status.textContent='Código de uso único, válido por 10 minutos.';});
  const refresh=mk('Verificar notebook',async()=>{const j=await api(currentProfile(),'/status');status.textContent=j.online?'Notebook conectado.':'Notebook offline ou ainda não pareado.';});
  const capture=mk('Consultar pelo notebook',async()=>{
    const p=currentProfile(),link=$('input-link').value.trim();if(!domains[p])throw Error('Perfil inválido.');
    const u=new URL(link);if(u.protocol!=='https:'||u.username||u.password||u.port||!['meli.la','mercadolivre.com.br','www.mercadolivre.com.br','produto.mercadolivre.com.br'].includes(u.hostname))throw Error('Informe o link de uma oferta do Mercado Livre.');
    const j=await api(p,'/jobs',{link});status.textContent='Pedido enviado ao notebook.';
    for(let i=0;i<36;i++){await wait(4000);if(currentProfile()!==p)throw Error('Perfil alterado.');const r=await api(p,'/jobs/'+encodeURIComponent(j.id));if(r.status==='failed')throw Error(r.error||'O notebook não conseguiu consultar a página.');if(r.status==='done'){
      if($('input-link').value.trim()!==link)throw Error('O link foi alterado. Faça uma nova consulta.');
      const result=r.result;if(!result||result.link!==u.href)throw Error('Resultado não corresponde ao link enviado.');
      const review=document.createElement('div');review.style.cssText='border:1px solid #14a581;padding:10px;border-radius:8px;margin-top:8px';const info=document.createElement('p');info.textContent=result.title+' — '+result.price;
      const apply=mk('Confirmar e preencher',async()=>{if(currentProfile()!==p||$('input-link').value.trim()!==link)throw Error('Perfil ou link alterado.');$('select-loja').value='Mercado Livre';$('display-produto').value=result.title;$('display-de').value=result.old||'';$('display-por').value=result.price;$('display-cupom').value='';for(const id of ['display-produto','display-de','display-por','display-cupom'])$(id).dispatchEvent(new Event('change',{bubbles:true}));review.remove();status.textContent='Oferta preenchida. Confira o preço e o link antes de divulgar.';});
      const discard=mk('Descartar',async()=>review.remove());review.append(info,apply,discard);box.querySelector('[data-result]')?.remove();review.dataset.result='true';box.append(review);status.textContent='Confira os dados recebidos. Nenhuma oferta foi enviada.';return;
    }}
    throw Error('O pedido expirou. Tente Microlink ou preenchimento manual.');
  });
  const revoke=mk('Desparear notebook',async()=>{if(!window.confirm('Desativar o acesso remoto do notebook neste perfil?'))return;await api(currentProfile(),'/revoke',{});box.querySelector('[data-pair]')?.remove();status.textContent='Notebook despareado.';});
  box.append(heading,status,refresh,capture,pair,revoke);anchor.insertAdjacentElement('afterend',box);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
