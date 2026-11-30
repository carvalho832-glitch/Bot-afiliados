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

    async function consultarFirecrawl(url) {
        let alvo; try { alvo = new URL(url); } catch { return null; }
        if (alvo.protocol !== 'https:' || alvo.username || alvo.password || alvo.port || !['amazon.com.br','www.amazon.com.br','amzn.to','a.co','link.amazon','mercadolivre.com.br','www.mercadolivre.com.br','produto.mercadolivre.com.br','meli.la'].includes(alvo.hostname)) return null;
        const selected = window.__achouOffersProfile || document.getElementById('achou-profile-select')?.value || new URLSearchParams(location.search).get('perfil') || localStorage.getItem('achou_levou_bot_profile') || 'julio';
        if (!['julio','renata'].includes(selected)) return null;
        let token; try { token=localStorage.getItem('achou_ofertas_access:'+selected)||sessionStorage.getItem('achou_ofertas_access:'+selected); } catch { return null; }
        if (!token) return null;
        const base = selected==='renata'?'https://usuario2.achoulevoubot.uk':'https://bot.achoulevoubot.uk';
        setProgress(20,'consultando','Consultando Firecrawl...','identificando o produto e o preço');
        try {
            const r=await fetch(base+'/firecrawl/produto',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({url}),signal:AbortSignal.timeout(25000),cache:'no-store',credentials:'omit',redirect:'error'});
            if (!r.ok) return null;
            const j=await r.json();
            if(j.profile!==selected||j.provider!=='firecrawl'||j.status!=='success'||!j.data?.title||!Number.isFinite(j.data.price)||j.data.price<=0) return null;
            return j;
        } catch { return null; }
    }

    btnPuxar.onclick = async () => {
        const conteudo = inputLink.value.trim();
        // Shopee e Magalu possuem seus próprios fluxos de consulta.
        if (/shopee|shp\.ee|collshp\.com|magazineluiza|magalu\.com\.br|magazinevoce/i.test(conteudo) || document.getElementById('input-shopee-id')?.value.trim()) return;
        if (!conteudo) return alert('Cole o link!');
        if (btnPuxar.disabled) return;
        btnPuxar.disabled = true;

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
            const query = `https://api.microlink.io?url=${encodeURIComponent(urlAlvo)}&data.amz_por_r.selector=.a-price-whole&data.amz_por_c.selector=.a-price-fraction&data.amz_de.selector=.basisPrice .a-offscreen,.a-text-strike&data.ml_de_r.selector=.andes-money-amount--previous .andes-money-amount__fraction&data.ml_de_c.selector=.andes-money-amount--previous .andes-money-amount__cents&data.ml_por_r.selector=.andes-money-amount--cents-superscript .andes-money-amount__fraction,.ui-pdp-price--size-large .andes-money-amount__fraction&data.ml_por_c.selector=.andes-money-amount--cents-superscript .andes-money-amount__cents,.ui-pdp-price--size-large .andes-money-amount__cents&prerender=true`;

            const json = await consultarFirecrawl(urlAlvo) || await fetchComProgresso(query);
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
                displayDe.value = vDe;
                const observation=document.getElementById('display-cupom');
                if(json.provider==='firecrawl'&&json.data.note&&observation&&!observation.value.trim()) observation.value=json.data.note;
                setProgress(100, 'concluído', 'Oferta encontrada!', 'dados capturados com sucesso');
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
            alert(erro.code === 'MICROLINK_QUOTA' ? erro.message : 'Não consegui puxar tudo automático. Você pode preencher produto e preço manualmente.');
        } finally {
            btnPuxar.disabled = false;
            fecharLoader();
        }
    };
    window.__achouLevouProgressLookupReady = true;
})();
