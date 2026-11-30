import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const hosts=new Set(['www.amazon.com.br','amazon.com.br','amzn.to','a.co','link.amazon','www.mercadolivre.com.br','mercadolivre.com.br','produto.mercadolivre.com.br','meli.la']);
export function allowed(raw){try{const u=new URL(raw);return typeof raw==='string'&&raw.length<=4000&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.has(u.hostname)?u:null;}catch{return null;}}
function identity(raw){const u=allowed(raw);if(!u)return null;const p=u.pathname;if(/amazon\.com\.br$/.test(u.hostname)){const m=p.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i);return m&&'amazon:'+m[1].toUpperCase();}if(/mercadolivre\.com\.br$/.test(u.hostname)){const wid=u.searchParams.get('wid');if(/^MLB-?\d+$/.test(wid||''))return 'ml-item:'+wid.replace('-','');const c=p.match(/\/p\/(MLB\d+)(?:\/|$)/i);if(c)return 'ml-catalog:'+c[1].toUpperCase();const i=p.match(/\/(MLB-\d+)(?:[-_/]|$)/i);return i&&'ml-item:'+i[1].replace('-','').toUpperCase();}return null;}
const clean=x=>typeof x==='string'?x.trim().slice(0,1000):'';
function amount(x){if(typeof x==='number')return Number.isFinite(x)&&x>0&&x<1000000?x:null;if(typeof x!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(x.trim()))return null;return amount(Number(x));}
function nodes(x){if(Array.isArray(x))return x.flatMap(nodes);if(!x||typeof x!=='object')return [];return [x,...(Array.isArray(x['@graph'])?x['@graph'].flatMap(nodes):[])];}
export function extract(data,input){
 const meta=data?.metadata||{},final=meta.url||meta.sourceURL,identityFinal=identity(final),identityInput=identity(input);
 const dest=allowed(final),src=allowed(input);const social=src?.hostname==='meli.la'&&dest&&['www.mercadolivre.com.br','mercadolivre.com.br'].includes(dest.hostname)&&/^\/social\/[^/]+\/?$/.test(dest.pathname);
 if((!identityFinal&&!social)||!dest||(identityInput&&identityInput!==identityFinal))throw Error('Página não identifica o produto solicitado.');
 if(Number(meta.statusCode)!==200||meta.error||/captcha|access denied|verifica[cç][aã]o de seguran[cç]a|seguran[cç]a — mercado livre/i.test(clean(meta.title)))throw Error('Página indisponível ou protegida.');
 const html=data.rawHtml;if(typeof html!=='string'||html.length>8000000)throw Error('HTML ausente ou demasiado grande.');
 const candidates=[];
 if(!social)for(const m of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
  let parsed;try{parsed=JSON.parse(m[1]);}catch{continue;}
  for(const n of nodes(parsed)){if(!(n['@type']==='Product'||Array.isArray(n['@type'])&&n['@type'].includes('Product')))continue;
   if(n.url&&identity(n.url)!==identityFinal)continue;
   if(n.sku&&identityFinal.startsWith('amazon:')&&/^[A-Z0-9]{10}$/i.test(n.sku)&&n.sku.toUpperCase()!==identityFinal.split(':')[1])continue;
   const offers=Array.isArray(n.offers)?n.offers:[n.offers];
   if(offers.length!==1)continue;const o=offers[0];if(!o||o['@type']!=='Offer'||o.priceCurrency!=='BRL'||o.url&&identity(o.url)!==identityFinal||/OutOfStock|SoldOut|Discontinued/i.test(String(o.availability||'')))continue;
   const price=amount(o.price),title=clean(n.name);if(!price||!title)continue;
   let old=null;for(const s of Array.isArray(o.priceSpecification)?o.priceSpecification:[o.priceSpecification]){if(s?.priceCurrency==='BRL'&&/(?:ListPrice|StrikethroughPrice)$/.test(String(s.priceType||''))){const v=amount(s.price);if(v>price)old=v;}}
   candidates.push({title,price,old});
  }
 }
 if(social){
  const parsed=spawnSync('python3',[fileURLToPath(new URL('./ml-featured.py',import.meta.url))],{input:html,encoding:'utf8',timeout:4000,maxBuffer:65536});
  if(parsed.status===0){try{const v=JSON.parse(parsed.stdout);if(clean(v?.title)&&amount(v?.price))candidates.push({title:clean(v.title),price:amount(v.price),old:amount(v.old)>v.price?amount(v.old):null,note:clean(v.note),item_id:v.item_id,catalog_id:v.catalog_id,offer_url:v.offer_url,seller:clean(v.seller),price_source:'vitrine_publica',price_verified:false});}catch{}}
 }
 if(!candidates.length&&identityFinal?.startsWith('amazon:')){
  const parsed=spawnSync('python3',[fileURLToPath(new URL('./amazon-price.py',import.meta.url)),identityFinal.split(':')[1]],{input:html,encoding:'utf8',timeout:4000,maxBuffer:65536});
  if(parsed.status===0){try{const v=JSON.parse(parsed.stdout);if(clean(v?.title)&&amount(v?.price))candidates.push({title:clean(v.title),price:amount(v.price),old:amount(v.old)>v.price?amount(v.old):null});}catch{}}
 }
 const distinct=[...new Map(candidates.map(v=>[v.title+'|'+v.price+'|'+v.old,v])).values()];if(distinct.length!==1)throw Error('Preço não comprovado ou produto ambíguo.');
 const v=distinct[0],parts=n=>{const cents=Math.round(n*100);return [String(Math.floor(cents/100)),String(cents%100).padStart(2,'0')];};
 const [r,c]=parts(v.price);const [dr,dc]=v.old?parts(v.old):['',''];return {title:v.title,ml_por_r:r,ml_por_c:c,...(v.old?{ml_de_r:dr,ml_de_c:dc}:{}),price:v.price,...(v.note?{note:v.note}:{}),...(v.price_source?{price_source:v.price_source,price_verified:false,item_id:v.item_id,catalog_id:v.catalog_id,offer_url:v.offer_url,seller:v.seller}:{})};
}
export function installFirecrawl(app,{profile,root=path.join(os.homedir(),'.achou-levou','firecrawl'),fetcher=fetch,clock=Date.now,readProfileKey=()=>fs.readFileSync(path.join(os.homedir(),'.achou-levou','saved-offers',profile+'.key'),'utf8').trim()}={}){
 if(!['julio','renata'].includes(profile))throw Error('Invalid profile');
 const keyPath=path.join(root,'api.key'),usagePath=path.join(root,'usage.json');const cache=new Map();let running=false;
 const equal=(x,y)=>{const a=Buffer.from(String(x||'')),b=Buffer.from(String(y||''));return a.length>0&&a.length===b.length&&crypto.timingSafeEqual(a,b);};
 app.post('/firecrawl/produto',async(req,res)=>{
  res.set('Cache-Control','no-store');const fail=(s,error)=>res.status(s).json({ok:false,profile,error});
  if(req.headers.origin&&req.headers.origin!=='https://carvalho832-glitch.github.io')return fail(403,'Origem inválida.');
  try{if(!equal(String(req.headers.authorization||'').replace(/^Bearer /i,''),readProfileKey()))return fail(401,'Conecte a fila do perfil.');}catch{return fail(503,'Perfil indisponível.');}
  const u=allowed(req.body?.url);if(!u)return fail(400,'Link não permitido.');
  let key;try{key=fs.readFileSync(keyPath,'utf8').trim();if(!/^fc-[A-Za-z0-9_-]{10,200}$/.test(key))throw Error();}catch{return fail(503,'Firecrawl ainda não configurado.');}
  const cached=cache.get(u.href);if(cached&&clock()-cached.at<120000)return res.json({ok:true,profile,status:'success',data:cached.data,provider:'firecrawl'});
  if(running)return fail(429,'Uma consulta já está em andamento.');running=true;
  try{
   fs.mkdirSync(root,{recursive:true,mode:0o700});let usage=[];try{usage=JSON.parse(fs.readFileSync(usagePath,'utf8'));if(!Array.isArray(usage))throw Error('Invalid usage');}catch(e){if(e.code!=='ENOENT')return fail(503,'Controle de cota indisponível.');}
   const t=clock();usage=usage.filter(v=>Number.isFinite(v)&&v>t-31*86400000);
   if(usage.length>=450||usage.filter(v=>v>t-86400000).length>=15)return fail(429,'Limite preventivo de consultas atingido.');
   usage.push(t);const tmp=usagePath+'.'+crypto.randomUUID();fs.writeFileSync(tmp,JSON.stringify(usage),{mode:0o600,flag:'wx'});fs.renameSync(tmp,usagePath);
   const response=await fetcher('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({url:u.href,formats:['rawHtml'],onlyMainContent:false,timeout:18000}),signal:AbortSignal.timeout(22000),redirect:'error'});
   if(!response.ok)return fail([401,402,429].includes(response.status)?429:502,'Firecrawl indisponível ou limite atingido.');
   const result=await response.json();if(!result.success)return fail(422,'Não foi possível consultar o produto.');
   let data;try{data=extract(result.data,u.href);}catch(e){return fail(422,e.message);}
   if(cache.size>=100)cache.delete(cache.keys().next().value);cache.set(u.href,{at:clock(),data});return res.json({ok:true,profile,status:'success',data,provider:'firecrawl'});
  }catch{return fail(502,'Consulta Firecrawl indisponível.');}finally{running=false;}
 });
}
