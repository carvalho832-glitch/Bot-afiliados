(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  function validate(raw) {
    if (!raw || raw.v !== 1 || !['julio','renata'].includes(raw.perfil)) throw new Error('Captura inválida.');
    const link = String(raw.link || '').trim();
    const u = new URL(link);
    if (u.protocol !== 'https:' || u.username || u.password || u.port || !(u.hostname === 'meli.la' || /(^|\.)mercadolivre\.com\.br$/.test(u.hostname)) || link.length > 4000) throw new Error('Link de afiliado inválido.');
    const titulo = String(raw.titulo || '').trim();
    const money = v => /^R\$\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}$/.test(String(v||'')) && Number(String(v).replace(/[^0-9]/g,'')) > 0;
    if (!titulo || titulo.length > 1000 || !money(raw.por)) throw new Error('Nome ou preço da captura inválido.');
    const de = money(raw.de) ? raw.de : '';
    return {perfil:raw.perfil,link,titulo,por:raw.por,de};
  }
  function readCapture() {
    const prefix = '#captura=';
    if (!location.hash.startsWith(prefix)) return null;
    const encoded=location.hash.slice(prefix.length);
    history.replaceState(null,'',location.pathname+location.search);
    if(encoded.length>16000) throw new Error('Captura muito grande.');
    return validate(JSON.parse(decodeURIComponent(encoded)));
  }
  function apply(data) {
    const selected = byId('achou-profile-select')?.value;
    const expected = window.__achouOffersProfile || selected || new URLSearchParams(location.search).get('perfil');
    if(expected!==data.perfil) throw new Error('Perfil diferente. Abra a Central no perfil correto.');
    const input = byId('input-link');
    input.value = data.link;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    byId('select-loja').value='Mercado Livre';
    byId('display-produto').value=data.titulo;
    byId('display-de').value=data.de;
    byId('display-por').value=data.por;
    byId('display-cupom').value='';
    for(const id of ['display-produto','display-de','display-por','display-cupom'])byId(id).dispatchEvent(new Event('change',{bubbles:true}));
  }
  function show(){
    let data;try{data=readCapture();}catch(e){window.alert(e.message||'Não foi possível importar a captura.');return;}
    if(!data)return;
    const anchor=byId('btn-puxar');if(!anchor)return;
    const box=document.createElement('div');box.style.cssText='border:1px solid #14a581;border-radius:10px;padding:12px;margin-top:12px';
    const title=document.createElement('strong');title.textContent='Captura da extensão — '+(data.perfil==='renata'?'Renata':'Júlio');
    const detail=document.createElement('p');detail.textContent=data.titulo+' • '+(data.de?data.de+' → ':'')+data.por;
    const notice=document.createElement('small');notice.textContent='Confirme que o link de afiliado corresponde ao anúncio e revise o preço. Nenhuma mensagem será enviada automaticamente.';
    const btn=document.createElement('button');btn.type='button';btn.className='btn-main';btn.textContent='Preencher dados da oferta';
    const cancel=document.createElement('button');cancel.type='button';cancel.className='btn-secondary';cancel.textContent='Descartar captura';
    btn.onclick=()=>{try{apply(data);box.remove();}catch(e){window.alert(e.message);}};cancel.onclick=()=>box.remove();box.append(title,detail,notice,btn,cancel);anchor.insertAdjacentElement('afterend',box);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show,{once:true});else show();
})();
