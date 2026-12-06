(() => {
    const btnPuxar = document.getElementById('btn-puxar');
    const loader = document.getElementById('loader-global');
    const inputLink = document.getElementById('input-link');
    const displayProduto = document.getElementById('display-produto');
    const displayDe = document.getElementById('display-de');
    const displayPor = document.getElementById('display-por');
    const progressTrack = document.getElementById('loader-progress-track');
    const progressBar = document.getElementById('loader-progress-bar');
    const progressText = document.getElementById('loader-progress-text');
    const progressPhase = document.getElementById('loader-progress-phase');
    const loaderTitle = document.getElementById('loader-title');
    const loaderSubtitle = document.getElementById('loader-subtitle');

    if (!btnPuxar || !progressBar) return;

    let timer = null;
    let progresso = 0;

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function setProgress(valor, fase, titulo, subtitulo) {
        progresso = Math.max(0, Math.min(100, Math.round(valor)));
        progressBar.style.width = `${progresso}%`;
        progressText.innerText = `${progresso}%`;
        progressTrack?.setAttribute('aria-valuenow', String(progresso));

        if (fase) progressPhase.innerText = fase;
        if (titulo) loaderTitle.innerText = titulo;
        if (subtitulo) loaderSubtitle.innerText = subtitulo;
    }

    function iniciarLoader() {
        clearInterval(timer);
        progresso = 0;
        loader.style.display = 'flex';
        setProgress(3, 'iniciando', 'Preparando busca...', 'validando o link informado');

        timer = setInterval(() => {
            if (progresso < 82) {
                const salto = progresso < 35 ? 4 : progresso < 62 ? 2 : 1;
                setProgress(progresso + salto, 'recebendo dados', 'Baixando informações...', 'aguardando resposta da central de ofertas');
            }
        }, 420);
    }

    function fecharLoader() {
        clearInterval(timer);
        timer = null;
        setTimeout(() => {
            loader.style.display = 'none';
        }, 360);
    }

    const lookupCache = new Map();
    let quotaUntil = 0;
    function quotaError() {
        const error = new Error('Limite de consultas do Microlink atingido (HTTP 429). Aguarde a liberação do serviço ou preencha os dados manualmente.');
        error.code = 'MICROLINK_QUOTA';
        return error;
    }
    async function fetchComProgresso(url) {
        const cached = lookupCache.get(url);
        if (cached && Date.now() - cached.at < 120000) return cached.data;
        if (Date.now() < quotaUntil) throw quotaError();
        setProgress(22, 'conectando', 'Conectando...', 'abrindo canal com a API');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        try {
            const resposta = await fetch(url, { signal: controller.signal });
            if (resposta.status === 429) {
                const retry = resposta.headers?.get('retry-after');
                const delay = retry && /^\d+$/.test(retry) ? Number(retry) * 1000 : retry ? Date.parse(retry) - Date.now() : 60000;
                quotaUntil = Date.now() + (Number.isFinite(delay) ? Math.max(60000, delay) : 60000);
                throw quotaError();
            }
            if (!resposta.ok) throw new Error(`Consulta indisponível (HTTP ${resposta.status})`);
            const json = await resposta.json();
            if (json.status !== 'success' || !json.data?.title) throw new Error('Produto não localizado pela consulta');
            setProgress(86, 'processando', 'Processando dados...', 'separando nome, preço e desconto');
            if (json.data.ml_por_r || json.data.amz_por_r || json.data.price) {
                if (lookupCache.size >= 30) lookupCache.delete(lookupCache.keys().next().value);
                lookupCache.set(url, { at: Date.now(), data: json });
            }
            return json;
        } finally {
            clearTimeout(timeout);
        }
    }

    let firecrawlFailure='';
    async function consultarFirecrawl(url) {
        let alvo; try { alvo = new URL(url); } catch { return null; }
        if (alvo.protocol !== 'https:' || alvo.username || alvo.password || alvo.port || !['amazon.com.br','www.amazon.com.br','amzn.to','a.co','link.amazon','mercadolivre.com.br','www.mercadolivre.com.br','produto.mercadolivre.com.br','meli.la'].includes(alvo.hostname)) return null;
        const selected = window.__achouOffersProfile || document.getElementById('achou-profile-select')?.value || new URLSearchParams(location.search).get('perfil') || localStorage.getItem('achou_levou_bot_profile') || 'julio';
        if (!['julio','renata'].includes(selected)) return null;
        let token; try { token=localStorage.getItem('achou_ofertas_access:'+selected)||sessionStorage.getItem('achou_ofertas_access:'+selected); } catch { return null; }
        if (!token) {firecrawlFailure='Firecrawl: conecte a fila do perfil para consultar.';return null;}
        const base = selected==='renata'?'https://usuario2.achoulevoubot.uk':'https://bot.achoulevoubot.uk';
        setProgress(20,'consultando','Consultando Firecrawl...','identificando o produto e o preço');
        try {
            const r=await fetch(base+'/firecrawl/produto',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({url}),signal:AbortSignal.timeout(25000),cache:'no-store',credentials:'omit',redirect:'error'});
            if (!r.ok) {
                const detail=await r.json().catch(()=>null);
                firecrawlFailure='Firecrawl (HTTP '+r.status+'): '+(typeof detail?.error==='string'?detail.error.slice(0,180):'consulta indisponível.');
                return null;
            }
            const j=await r.json();
            if(j.profile!==selected||j.provider!=='firecrawl'||j.status!=='success'||!j.data?.title||!Number.isFinite(j.data.price)||j.data.price<=0) return null;
            return j;
        } catch { firecrawlFailure='Firecrawl: falha de comunicação.';return null; }
    }

    // Não confundir o preço da vitrine com uma cotação confirmada do vendedor.
    const priceCheck = document.createElement('div');
    priceCheck.id='achou-price-verification';
    priceCheck.setAttribute('role','status');
    priceCheck.style.cssText='display:none;padding:12px;margin:10px 0;border:1px solid #ae813d;border-radius:10px;font-size:13px;line-height:1.45;color:inherit;';
    displayPor.closest('.form-group')?.append(priceCheck);
    if(!priceCheck.isConnected) displayPor.parentElement.parentElement.insertAdjacentElement('afterend',priceCheck);
    let pendingPriceCheck=null;
    function clearPriceCheck(){pendingPriceCheck=null;priceCheck.replaceChildren();priceCheck.style.display='none';}
    function showPriceCheck(data,affiliateLink){
        clearPriceCheck();
        if(!data)return;
        const current=displayPor.value;
        const heading=document.createElement('strong');heading.textContent='Confira o preço do anúncio';
        const info=document.createElement('p');info.style.margin='6px 0';
        info.textContent='Vitrine pública: '+current+(data.item_id?' | Anúncio '+data.item_id:'')+(data.seller?' | '+data.seller:'')+'. O valor na conta ou no vendedor pode variar. Confira antes de divulgar.';
        const link=document.createElement('a');link.textContent='Abrir anúncio identificado';link.target='_blank';link.rel='noopener noreferrer';
        try{const u=new URL(data.offer_url||affiliateLink);if(u.protocol==='https:'&&['meli.la','www.mercadolivre.com.br','mercadolivre.com.br','produto.mercadolivre.com.br'].includes(u.hostname))link.href=u.href;}catch{}
        if(!link.href){link.textContent='Confira no Mercado Livre.';}
        link.style.cssText='display:inline-block;margin:4px 12px 4px 0;text-decoration:underline;color:inherit';
        const confirm=document.createElement('button');confirm.type='button';confirm.textContent='Confirmar preço conferido';
        confirm.style.cssText='padding:8px;margin:4px 0;border:1px solid currentColor;border-radius:7px;background:transparent;color:inherit;cursor:pointer';
        pendingPriceCheck={link:inputLink.value.trim(),price:null};
        confirm.onclick=()=>{if(!displayPor.value.trim()||!/[1-9]/.test(displayPor.value))return;pendingPriceCheck.price=displayPor.value;info.textContent='Preço conferido manualmente: '+displayPor.value+'.';confirm.textContent='Preço confirmado';};
        priceCheck.append(heading,info,link,confirm);priceCheck.style.display='block';
    }
    inputLink.addEventListener('input',clearPriceCheck);
    displayPor.addEventListener('input',()=>{if(pendingPriceCheck){pendingPriceCheck.price=null;const btn=priceCheck.querySelector('button');if(btn)btn.textContent='Confirmar preço conferido';}});
    document.addEventListener('click',e=>{
        if(!pendingPriceCheck||!e.target.closest('#btn-gerar,#btn-salvar,#btn-gerar-ia')||pendingPriceCheck.link!==inputLink.value.trim())return;
        if(pendingPriceCheck.price===displayPor.value)return;
        e.preventDefault();e.stopImmediatePropagation();
        alert('Confira o preço no anúncio do Mercado Livre. Corrija o campo Por se necessário e clique em Confirmar preço conferido.');
        priceCheck.scrollIntoView({block:'center'});
    },true);

    btnPuxar.onclick = async () => {
        const conteudo = inputLink.value.trim();
        // Shopee e Magalu possuem seus próprios fluxos de consulta.
        if (/shopee|shp\.ee|collshp\.com|magazineluiza|magalu\.com\.br|magazinevoce/i.test(conteudo) || document.getElementById('input-shopee-id')?.value.trim()) return;
        if (!conteudo) return alert('Cole o link!');
        if (btnPuxar.disabled) return;
        btnPuxar.disabled = true;

        firecrawlFailure='';
        clearPriceCheck();
        iniciarLoader();
        displayDe.value = 'R$ 0,00';
        displayPor.value = 'R$ 0,00';
        displayProduto.value = 'Buscando...';

        try {
            const urlMatch = conteudo.match(/https?:\/\/[^\s]+/);
            if (!urlMatch) {
                displayProduto.value = '';
                setProgress(100, 'erro', 'Link inválido', 'não encontrei um link válido');
                await sleep(500);
                return alert('Não encontrei um link válido.');
            }

            setProgress(14, 'validando', 'Validando link...', 'preparando captura da oferta');
            const urlAlvo = urlMatch[0];

            const parsed = new URL(urlAlvo);
            if (['onelink.shein.com','br.shein.com'].includes(parsed.hostname)) {
                displayPor.value = '';
                displayDe.value = '';
                const selected = window.__achouOffersProfile || document.getElementById('achou-profile-select')?.value || new URLSearchParams(location.search).get('perfil') || localStorage.getItem('achou_levou_bot_profile') || 'julio';
                if (!['julio','1','usuario1','user1'].includes(selected.toLowerCase())) {
                    throw new Error('Neste perfil, preencha a oferta SHEIN manualmente.');
                }
                const token = localStorage.getItem('achou_ofertas_access:julio') || sessionStorage.getItem('achou_ofertas_access:julio');
                if (!token) throw new Error('Conecte a fila do Júlio antes de puxar um produto SHEIN.');
                setProgress(20, 'consultando', 'Buscando na SHEIN...', 'identificando o anúncio');
                const response = await fetch('https://busca-julio.achoulevoubot.uk/shopee/produto?loja=shein', {
                    method: 'POST', headers: {Authorization:'Bearer '+token, 'Content-Type':'application/json'},
                    body: JSON.stringify({url:urlAlvo}), signal:AbortSignal.timeout(29000), credentials:'omit', cache:'no-store', redirect:'error'
                });
                if (inputLink.value.trim()!==conteudo) return;
                const result = await response.json();
                if (inputLink.value.trim()!==conteudo) return;
                if (!response.ok || !result.ok || !result.title) throw new Error(result.error || 'Não consegui confirmar o nome do produto.');
                displayProduto.value = result.title;
                setProgress(100, 'concluído', 'Produto encontrado', 'confira a variação e digite o preço');
                await sleep(500);
                if (inputLink.value.trim()===conteudo) alert('Confirme a opção (por exemplo, 1 par ou kit) na SHEIN e informe o preço no campo Por. O link de afiliado foi mantido.');
                return;
            }
            const query = `https://api.microlink.io?url=${encodeURIComponent(urlAlvo)}&data.amz_por_r.selector=.a-price-whole&data.amz_por_c.selector=.a-price-fraction&data.amz_de.selector=.basisPrice .a-offscreen,.a-text-strike&data.ml_de_r.selector=.andes-money-amount--previous .andes-money-amount__fraction&data.ml_de_c.selector=.andes-money-amount--previous .andes-money-amount__cents&data.ml_por_r.selector=.andes-money-amount--cents-superscript .andes-money-amount__fraction,.ui-pdp-price--size-large .andes-money-amount__fraction&data.ml_por_c.selector=.andes-money-amount--cents-superscript .andes-money-amount__cents,.ui-pdp-price--size-large .andes-money-amount__cents&prerender=true`;

            const primary=await consultarFirecrawl(urlAlvo);
            if (inputLink.value.trim()!==conteudo)return;
            if(!primary)setProgress(24,'reserva','Consultando Microlink...','Firecrawl não retornou dados');
            const json=primary||await fetchComProgresso(query);
            if (inputLink.value.trim() !== conteudo) {
                if (displayProduto.value === 'Buscando...') displayProduto.value = '';
                return;
            }

            if (json.data) {
                setProgress(90, 'lendo dados', 'Lendo produto...', 'extraindo nome e valores');

                displayProduto.value = (json.data.title || '')
                    .replace(/Amazon\.com\.br\s?:?\s?/gi, '')
                    .replace(/\|\s?Mercado\s?Livre/gi, '')
                    .replace(/- Mercado Livre/gi, '')
                    .replace(/\|\s?Shopee Brasil/gi, '')
                    .replace(/\s*[-–|]\s*R\$\s*[\d.,]+\s*$/i, '')
                    .trim() || 'Produto encontrado';

                let vPor = 'R$ 0,00';
                let vDe = 'R$ 0,00';

                if (json.data.amz_por_r) {
                    const rNum = parseInt(json.data.amz_por_r.toString().replace(/\D/g, ''));
                    const c = json.data.amz_por_c ? json.data.amz_por_c.toString().replace(/\D/g, '') : '00';
                    vPor = 'R$ ' + rNum.toLocaleString('pt-BR') + ',' + c;

                    if (json.data.amz_de) {
                        const pDeStr = json.data.amz_de.toString();
                        const pDeNum = parseFloat(pDeStr.match(/[\d,.]+/)?.[0].replace(/\./g, '').replace(',', '.') || 0);
                        vDe = 'R$ ' + pDeNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
                    }
                } else if (json.data.ml_por_r || json.data.ml_de_r) {
                    if (json.data.ml_por_r) {
                        const rNum = parseInt(json.data.ml_por_r.toString().replace(/\D/g, ''));
                        const c = json.data.ml_por_c ? json.data.ml_por_c.toString().replace(/\D/g, '') : '00';
                        vPor = 'R$ ' + rNum.toLocaleString('pt-BR') + ',' + c;
                    }
                    if (json.data.ml_de_r) {
                        const rNum = parseInt(json.data.ml_de_r.toString().replace(/\D/g, ''));
                        const c = json.data.ml_de_c ? json.data.ml_de_c.toString().replace(/\D/g, '') : '00';
                        vDe = 'R$ ' + rNum.toLocaleString('pt-BR') + ',' + c;
                    }
                }

                if (vPor === 'R$ 0,00' && json.data.price) {
                    vPor = 'R$ ' + Number(json.data.price).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
                }

                displayPor.value = vPor;
                displayDe.value = vDe === 'R$ 0,00' ? '' : vDe;
                const observation=document.getElementById('display-cupom');
                if(json.provider==='firecrawl'&&json.data.note&&observation&&!observation.value.trim()) observation.value=json.data.note;
                if(json.data.price_source==='vitrine_publica')showPriceCheck(json.data,urlAlvo);
                setProgress(100, 'concluído', 'Oferta encontrada!', json.provider==='firecrawl'?'dados capturados pelo Firecrawl':'dados capturados pelo Microlink');
                await sleep(450);
            } else {
                setProgress(100, 'sem dados', 'Busca concluída', 'preencha os campos manualmente se precisar');
                await sleep(600);
            }
        } catch (erro) {
            if (displayProduto.value === 'Buscando...') displayProduto.value = '';
            console.log('Erro no processamento:', erro);
            setProgress(100, 'erro', 'Falha na captura', 'preencha produto e preço manualmente');
            await sleep(600);
            if (displayDe.value === 'R$ 0,00') displayDe.value = '';
            if (displayPor.value === 'R$ 0,00') displayPor.value = '';
            if (/^https:\/\/(?:onelink|br)\.shein\.com\//i.test(conteudo)) { if(inputLink.value.trim()===conteudo) alert(String(erro.message || 'Falha na busca SHEIN.')); return; }
            alert((firecrawlFailure?firecrawlFailure+'\n\n':'')+(erro.code === 'MICROLINK_QUOTA' ? erro.message : 'Não consegui puxar tudo automático. Você pode preencher produto e preço manualmente.'));
        } finally {
            btnPuxar.disabled = false;
            fecharLoader();
        }
    };
    window.__achouLevouProgressLookupReady = true;
})();
