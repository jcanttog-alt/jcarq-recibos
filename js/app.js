'use strict';
/* Telas e navegação. */

(() => {
  const VERSAO_APP = '1.1';
  const SERVICO_PADRAO = 'Elaboração de Projeto Arquitetônico';
  const FORMAS = ['PIX', 'Dinheiro', 'Transferência', 'Cartão', 'Boleto', 'Cheque'];
  const EMITENTE = { nome: 'Jander Canto', registro: 'Arquiteto e Urbanista · CAU/PA A320194-5', cidade: 'Óbidos - PA', doc: '', telefone: '', email: '', endereco: '', pixTipo: '', pixChave: '', pixNome: '', assinatura: '' };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const chaveTexto = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const { reais, numero: valorBr, centavos, hoje, dataCurta, formatarDoc, docValido, limpo } = VALORES;

  const view = $('#view'), barra = $('#barra');
  let mesAberto = hoje().slice(0, 7), busca = '', trocando = false;

  /* ---------- dados ---------- */
  const emitente = async () => ({ ...EMITENTE, ...(await DB.get('config', 'emitente')) });
  const memoria = async () => (await DB.get('config', 'memoria')) || { k: 'memoria', servicos: [{ t: SERVICO_PADRAO, n: 0, q: 0 }], clientes: [] };

  /* Guarda serviços e clientes usados, para sugerir na próxima vez. */
  async function memorizar(doc) {
    const m = await memoria(), agora = Date.now();
    for (const { desc } of doc.parcelaN ? [] : doc.itens) { // o recibo de parcela repete o orçamento
      const s = m.servicos.find(x => chaveTexto(x.t) === chaveTexto(desc));
      if (s) { s.t = desc; s.n++; s.q = agora; } else m.servicos.push({ t: desc, n: 1, q: agora });
    }
    m.servicos = m.servicos.sort((a, b) => b.q - a.q).slice(0, 60);
    const antes = m.clientes.find(x => chaveTexto(x.nome) === chaveTexto(doc.cliente.nome));
    const c = { nome: doc.cliente.nome, doc: doc.cliente.doc, projeto: doc.projeto, endereco: doc.contrato?.endereco || antes?.endereco || '', q: agora };
    m.clientes = [c, ...m.clientes.filter(x => x !== antes)].slice(0, 300);
    if (doc.tipo === 'recibo') m.forma = doc.forma || m.forma;
    else {
      m.parcelas = doc.parcelas;
      if (doc.contrato) m.contrato = { ...doc.contrato, endereco: '', usar: true }; // o contrato volta marcado no próximo
    }
    await DB.put('config', m);
  }

  /* ---------- peças de tela ---------- */
  function avisar(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._id); t._id = setTimeout(() => t.hidden = true, Math.max(4000, msg.length * 70));
  }
  function confirmar(titulo, texto, ok, perigo) {
    return new Promise(res => {
      const d = $('#dialogo');
      d.innerHTML = `<h3>${esc(titulo)}</h3><p>${esc(texto)}</p>
        <div class="linha"><span class="esp"></span><button class="b" data-v="">Cancelar</button><button class="b ${perigo ? 'perigo' : 'forte'}" data-v="1">${esc(ok)}</button></div>`;
      const fim = v => { d.onclick = d.oncancel = null; if (d.open) d.close(); res(v); };
      d.onclick = e => { const b = e.target.closest('button'); if (b) fim(!!b.dataset.v); };
      d.oncancel = e => { e.preventDefault(); fim(false); };
      d.showModal();
    });
  }
  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function topo(titulo, voltar = '#/') {
    barra.className = '';
    barra.innerHTML = `<a class="volta" href="${esc(voltar)}" aria-label="Voltar">‹</a><strong>${esc(titulo)}</strong>`;
  }
  const rotulo = d => `${DOCUMENTO.titulo(d)} ${DOCUMENTO.numero(d)}`;
  const resumoServico = d => d.itens[0].desc + (d.itens.length > 1 ? ` (+${d.itens.length - 1})` : '');

  /* Situação do orçamento, contada a partir dos recibos ligados a ele. */
  function situacao(orc, docs) {
    const recibos = docs.filter(x => x.orcamentoId === orc.id);
    const n = orc.parcelas?.length || 1;
    const pagas = new Set(recibos.map(x => x.parcelaN || 1));
    const proxima = Array.from({ length: n }, (_, i) => i + 1).find(k => !pagas.has(k)) || 0;
    const falta = proxima ? Math.max(0, DOCUMENTO.total(orc) - recibos.reduce((s, x) => s + DOCUMENTO.total(x), 0)) : 0;
    return { recibos, n, proxima, falta, texto: !proxima ? 'recebido' : recibos.length ? `${pagas.size} de ${n} recebida(s)` : 'em aberto' };
  }

  /* ---------- início ---------- */
  async function telaInicio() {
    const docs = (await DB.all('docs')).sort((a, b) => b.data.localeCompare(a.data) || b.criado - a.criado);
    const conf = await DB.get('config', 'backup');
    barra.className = 'capa';
    barra.innerHTML = `<a class="acao" href="#/dados">Meus dados</a>
      <img src="img/monograma-claro.png" alt="Jander Canto, Arquiteto"><h1>JC ARQ</h1><span>RECIBOS</span>`;
    const semCopia = docs.filter(d => d.atualizado > (conf?.quando || 0)).length;
    view.innerHTML = `
      <div class="linha dupla"><a class="b forte cresce alto" href="#/novo/recibo">+ Recibo</a><a class="b cresce alto" href="#/novo/orcamento">+ Orçamento</a></div>
      ${docs.length ? `<input type="search" id="busca" placeholder="Buscar cliente, serviço ou número" value="${esc(busca)}">` : ''}
      <div id="resultado"></div>
      ${semCopia >= 5 || (semCopia && conf && Date.now() - conf.quando > 30 * 864e5) ? `<p class="aviso-ficha">${semCopia} documento(s) sem cópia de segurança. <a href="#/dados">Exportar backup</a></p>` : ''}
      <p class="nota centro">Os dados ficam somente neste aparelho.<br>JC ARQ Recibos · Versão ${VERSAO_APP}</p>`;

    const cartao = d => `<a class="item" href="#/doc/${esc(d.id)}">
      <span class="alto-item"><b>${esc(d.cliente.nome)}</b><b class="valor">${esc(reais(DOCUMENTO.total(d)))}</b></span>
      <small>${esc(resumoServico(d))}</small>
      <small>${esc(rotulo(d))} · ${esc(dataCurta(d.data))}${d.tipo === 'orcamento' ? ` · <em class="${situacao(d, docs).proxima ? 'aberto' : 'feito'}">${situacao(d, docs).texto}</em>` : ''}</small></a>`;

    function listar() {
      const el = $('#resultado'), q = chaveTexto(busca);
      if (q) {
        const achados = docs.filter(d => chaveTexto([d.cliente.nome, d.cliente.doc, d.projeto, rotulo(d), ...d.itens.map(i => i.desc)].join(' ')).includes(q));
        el.innerHTML = achados.length ? achados.map(cartao).join('') : '<p class="vazio">Nada encontrado.</p>';
        return;
      }
      const doMes = docs.filter(d => d.data.startsWith(mesAberto));
      const soma = lista => lista.reduce((s, d) => s + DOCUMENTO.total(d), 0);
      const abertos = docs.filter(d => d.tipo === 'orcamento' && situacao(d, docs).proxima);
      el.innerHTML = `<div class="mes"><button class="b" data-m="-1" aria-label="Mês anterior">‹</button><b>${esc(VALORES.mesNome(mesAberto))}</b><button class="b" data-m="1" aria-label="Próximo mês">›</button></div>
        <div class="resumo"><small>Recebido no mês</small><b>${esc(reais(soma(doMes.filter(d => d.tipo === 'recibo'))))}</b>
        ${abertos.length ? `<small>${abertos.length} orçamento(s) com valor a receber: ${esc(reais(abertos.reduce((s, d) => s + situacao(d, docs).falta, 0)))}</small>` : ''}</div>
        ${doMes.length ? doMes.map(cartao).join('') : '<p class="vazio">Nenhum documento neste mês.</p>'}`;
      $$('[data-m]', el).forEach(b => b.onclick = () => { mesAberto = VALORES.somaMes(mesAberto, +b.dataset.m); listar(); });
    }
    listar();
    if ($('#busca')) $('#busca').oninput = e => { busca = e.target.value; listar(); };
  }

  /* ---------- formulário ---------- */
  async function telaForm(tipoNovo, id, modelo) {
    const [mem, emit] = [await memoria(), await emitente()];
    const temPix = !!PIX.chave(emit.pixTipo, emit.pixChave);
    let base = null, editando = null, origem = null, recuperado = false;

    if (modelo === 'editar') editando = base = await DB.get('docs', id);
    else if (modelo === 'repetir') base = await DB.get('docs', id);
    else if (modelo === 'receber') origem = base = await DB.get('docs', id);
    if (modelo && !base) return location.replace('#/');

    const tipo = editando ? editando.tipo : modelo === 'receber' ? 'recibo' : tipoNovo || base?.tipo || 'recibo';
    // vem preenchido o serviço mais usado; um serviço eventual não toma o lugar dele
    const usual = [...mem.servicos].sort((a, b) => b.n - a.n || b.q - a.q)[0]?.t || SERVICO_PADRAO;
    const novo = () => ({
      tipo, data: hoje(), cliente: { nome: '', doc: '' }, itens: [{ desc: usual, valor: 0 }], desconto: 0, parcela: '', projeto: '',
      forma: mem.forma || 'PIX', validade: '15', obs: '', cidade: '', pix: tipo === 'orcamento' && temPix,
      parcelas: structuredClone(mem.parcelas?.length ? mem.parcelas : CONTRATO.PARCELAS),
      contrato: { ...structuredClone(CONTRATO.PADRAO), ...structuredClone(mem.contrato) },
    });
    let d = novo();
    if (editando) d = structuredClone(editando);
    else if (base) {
      const { cliente, itens, desconto, projeto, obs, cidade, parcelas, contrato } = structuredClone(base);
      Object.assign(d, { cliente, itens, desconto, projeto, obs, cidade });
      if (base.tipo === 'orcamento' && tipo === 'orcamento') {
        if (parcelas?.length) d.parcelas = parcelas;
        d.contrato = { ...d.contrato, usar: false, ...contrato };
      }
      if (origem) {
        // o recibo sai com o valor da próxima parcela, não com o total do orçamento
        const s = situacao(origem, await DB.all('docs'));
        if (!s.proxima) return location.replace('#/doc/' + origem.id);
        d.orcamentoId = origem.id;
        d.parcelaN = s.proxima;
        if (s.n > 1) {
          const valor = VALORES.dividir(DOCUMENTO.total(origem), origem.parcelas.map(p => p.p))[s.proxima - 1];
          Object.assign(d, { itens: [{ desc: itens.map(i => i.desc).join('; ').slice(0, 300), valor }], desconto: 0, parcela: `${s.proxima}/${s.n}`, obs: '' });
        }
      }
    } else {
      const r = await DB.get('config', 'rascunho');
      if (r && r.doc.tipo === tipo) { d = { ...d, ...r.doc, data: hoje() }; recuperado = !trocando; }
    }
    trocando = false;
    if (tipo === 'orcamento') { // orçamento gravado sem parcelas ou sem contrato continua editável
      if (!d.parcelas?.length) d.parcelas = [{ p: 100, q: 'na assinatura' }];
      d.contrato ||= { ...novo().contrato, usar: false };
    }
    const rascunhavel = !editando && !base;
    const emitindo = tipo === 'recibo' ? 'Emitir recibo' : 'Salvar orçamento';
    topo(editando ? 'Editar ' + rotulo(editando) : tipo === 'recibo' ? 'Novo recibo' : 'Novo orçamento', editando ? '#/doc/' + editando.id : '#/');

    view.innerHTML = `<form id="f" autocomplete="off" novalidate>
      ${recuperado ? '<p class="aviso-ficha">Recuperei o que você estava preenchendo. <button type="button" class="elo" id="limpar">Começar em branco</button></p>' : ''}
      ${rascunhavel ? `<div class="troca"><a href="#/novo/recibo" class="${tipo === 'recibo' ? 'ativa' : ''}">Recibo</a><a href="#/novo/orcamento" class="${tipo === 'orcamento' ? 'ativa' : ''}">Orçamento</a></div>` : ''}
      <label>Cliente<input name="nome" value="${esc(d.cliente.nome)}" maxlength="120" autocapitalize="words" placeholder="Nome de quem paga"></label>
      <div class="chips" id="sug-cliente"></div>
      <label>CPF ou CNPJ <i>(opcional)</i><input name="doc" value="${esc(d.cliente.doc)}" maxlength="18" autocapitalize="characters"></label>
      <p class="eco alerta" id="eco-doc"></p>
      <div id="itens"></div>
      <button type="button" class="elo" id="mais-item">+ outro serviço</button>
      <p class="eco" id="eco-total"></p>
      ${tipo === 'recibo'
        ? `<fieldset><legend>Forma de pagamento</legend><div class="opcoes">${FORMAS.map(f => `<label><input type="radio" name="forma" value="${f}" ${d.forma === f ? 'checked' : ''}><span>${f}</span></label>`).join('')}</div></fieldset>`
        : `<fieldset><legend>Pagamento em parcelas</legend><div id="parcelas"></div>
          <button type="button" class="elo" id="mais-parcela">+ parcela</button><p class="eco alerta" id="eco-parcelas"></p></fieldset>
        <details class="painel" id="contrato" ${d.contrato.usar ? 'open' : ''}><summary>Contrato</summary><div>
          <label class="opc"><input type="checkbox" name="cUsar" ${d.contrato.usar ? 'checked' : ''}>Fazer o contrato deste orçamento</label>
          <fieldset><legend>Etapas incluídas</legend>${Object.entries(CONTRATO.ETAPAS).map(([k, v]) => `<label class="opc"><input type="checkbox" name="cEtapa" value="${k}" ${d.contrato.etapas.includes(k) ? 'checked' : ''}>${v}</label>`).join('')}</fieldset>
          <div class="linha"><label class="cresce">Prazo (dias)<input name="cPrazo" inputmode="numeric" maxlength="4" value="${esc(d.contrato.prazo)}" placeholder="Ex.: 60"></label><label class="cresce">Ajustes por etapa<input name="cRodadas" inputmode="numeric" maxlength="1" value="${esc(d.contrato.rodadas)}"></label></div>
          <label>Endereço do cliente <i>(opcional)</i><input name="cEndereco" value="${esc(d.contrato.endereco)}" maxlength="200"></label>
          <label>Como o cliente assina<select name="cAssinatura">${Object.entries(CONTRATO.ASSINATURAS).map(([k, v]) => `<option value="${k}" ${d.contrato.assinatura === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <p class="nota">No papel, o que ficar em branco sai como linha para preencher à mão.</p>
          <p class="eco alerta" id="eco-assina"></p>
        </div></details>`}
      ${origem && d.parcela ? `<p class="aviso-ficha">Parcela ${esc(d.parcela)} do ${esc(rotulo(origem))}: ${esc(origem.parcelas[d.parcelaN - 1].q)}.</p>` : ''}
      <label>Data<input type="date" name="data" value="${esc(d.data)}"></label>
      <details class="painel" ${d.parcela || d.projeto || d.desconto || d.obs || d.cidade ? 'open' : ''}><summary>Mais opções</summary><div>
        <label>Projeto / obra<input name="projeto" value="${esc(d.projeto)}" maxlength="120"></label>
        ${tipo === 'recibo' ? `<label>Parcela<input name="parcela" value="${esc(d.parcela)}" maxlength="20" placeholder="Ex.: 1/3"></label>` : ''}
        <label>Desconto (R$)<input name="desconto" inputmode="numeric" data-moeda value="${d.desconto ? valorBr(d.desconto) : ''}" placeholder="0,00"></label>
        ${tipo === 'orcamento' ? `<label>Validade (dias)<input name="validade" inputmode="numeric" maxlength="3" value="${esc(d.validade)}"></label>` : ''}
        <label>Observações<textarea name="obs" rows="2" maxlength="600">${esc(d.obs)}</textarea></label>
        <label>Cidade do documento<input name="cidade" value="${esc(d.cidade)}" maxlength="60" placeholder="${esc(emit.cidade)}"></label>
      </div></details>
      <label class="opc"><input type="checkbox" name="pix" ${d.pix && temPix ? 'checked' : ''} ${temPix ? '' : 'disabled'}>Incluir QR Code Pix no PDF</label>
      ${temPix ? '' : '<p class="nota">Para usar o QR Code, cadastre a chave em <a href="#/dados">Meus dados</a>.</p>'}
      <p class="eco alerta" id="erro"></p>
      <div class="rodape-fixo"><button class="b forte largo" id="salvar">${editando ? 'Salvar alterações' : emitindo}</button></div>
    </form>`;

    const f = $('#f');
    const nome = f.elements.nome, doc = f.elements.doc;

    function desenharItens() {
      $('#itens').innerHTML = d.itens.map((it, i) => `<div class="item-form">
        <label>Serviço prestado${d.itens.length > 1 ? ' ' + (i + 1) : ''}<textarea data-desc="${i}" rows="2" maxlength="300">${esc(it.desc)}</textarea></label>
        <div class="chips" data-sug="${i}"></div>
        <label>Valor (R$)<input data-valor="${i}" data-moeda inputmode="numeric" class="dinheiro" placeholder="0,00" value="${it.valor ? valorBr(it.valor) : ''}"></label>
        ${d.itens.length > 1 ? `<button type="button" class="elo perigo" data-tirar="${i}">Remover este serviço</button>` : ''}</div>`).join('');
      d.itens.forEach((_, i) => sugerirServico(i));
    }
    function desenharParcelas() {
      $('#parcelas').innerHTML = d.parcelas.map((p, i) => `<div class="parcela">
        <input data-pct="${i}" inputmode="numeric" maxlength="3" value="${p.p || ''}" placeholder="%" aria-label="Percentual da parcela ${i + 1}">
        <input data-quando="${i}" maxlength="80" value="${esc(p.q)}" placeholder="Quando paga" aria-label="Quando paga a parcela ${i + 1}">
        ${d.parcelas.length > 1 ? `<button type="button" class="elo perigo" data-tirar-parcela="${i}" aria-label="Remover a parcela ${i + 1}">✕</button>` : '<span></span>'}
        <small data-valor-parcela="${i}"></small></div>`).join('');
    }
    const somaPct = () => d.parcelas.reduce((s, p) => s + p.p, 0);
    function conferirParcelas() {
      if (tipo !== 'orcamento') return;
      const total = DOCUMENTO.total(d), v = VALORES.dividir(total, d.parcelas.map(p => p.p));
      $$('[data-valor-parcela]').forEach((el, i) => el.textContent = total && somaPct() === 100 ? `${i + 1}ª: ${reais(v[i])}` : '');
      $('#eco-parcelas').textContent = somaPct() === 100 ? '' : `As parcelas somam ${somaPct()}%. Precisam somar 100%.`;
    }
    function sugerirServico(i) {
      const atual = chaveTexto(d.itens[i].desc);
      const conhecido = mem.servicos.some(s => chaveTexto(s.t) === atual);
      const lista = mem.servicos.filter(s => chaveTexto(s.t) !== atual && (!atual || conhecido || chaveTexto(s.t).includes(atual)))
        .sort((a, b) => b.n - a.n || b.q - a.q).slice(0, 3);
      $(`[data-sug="${i}"]`).innerHTML = lista.map(s => `<button type="button" data-servico="${i}">${esc(s.t)}</button>`).join('');
    }
    function sugerirCliente() {
      const q = chaveTexto(nome.value), exato = mem.clientes.some(c => chaveTexto(c.nome) === q);
      const lista = exato ? [] : mem.clientes.filter(c => !q || chaveTexto(c.nome).includes(q)).slice(0, 3);
      $('#sug-cliente').innerHTML = lista.map(c => `<button type="button" data-cliente="${mem.clientes.indexOf(c)}">${esc(c.nome)}</button>`).join('');
    }
    /* Assinado pela internet, o contrato não tem como receber o CPF depois. */
    function conferirAssinatura() {
      const el = $('#eco-assina');
      if (!el) return;
      const falta = d.contrato.usar && d.contrato.assinatura !== 'papel'
        ? [!d.cliente.doc && 'o CPF/CNPJ do cliente', !emit.doc && 'o seu CPF/CNPJ (em Meus dados)'].filter(Boolean) : [];
      el.textContent = falta.length ? `Falta ${falta.join(' e ')}: o contrato sairá sem essa identificação.` : '';
    }
    function totais() {
      const soma = DOCUMENTO.total(d);
      $('#eco-total').textContent = soma ? `${d.itens.length > 1 || d.desconto ? 'Total ' + reais(soma) + ': ' : ''}${VALORES.extenso(soma)}` : '';
      $('#salvar').textContent = (editando ? 'Salvar alterações' : emitindo) + (soma ? ' · ' + reais(soma) : '');
      conferirParcelas();
      conferirAssinatura();
    }
    const conferirDoc = () => { $('#eco-doc').textContent = [11, 14].includes(limpo(doc.value).length) && !docValido(doc.value) ? 'Confira o CPF/CNPJ: o dígito verificador não bate.' : ''; };

    function ler() {
      const v = n => f.elements[n]?.value ?? d[n] ?? '';
      d.cliente = { nome: nome.value.trim(), doc: doc.value.trim() };
      for (const n of ['data', 'projeto', 'parcela', 'obs', 'cidade', 'validade', 'forma']) d[n] = v(n).trim();
      if (tipo === 'orcamento') {
        const e = f.elements;
        d.contrato = {
          usar: e.cUsar.checked, etapas: $$('[name=cEtapa]:checked', f).map(x => x.value), prazo: e.cPrazo.value.replace(/\D/g, ''),
          rodadas: e.cRodadas.value.replace(/\D/g, ''), endereco: e.cEndereco.value.trim(), assinatura: e.cAssinatura.value,
        };
      }
      d.desconto = centavos(f.elements.desconto.value);
      d.pix = f.elements.pix.checked;
    }
    let espera;
    const guardar = () => {
      if (!rascunhavel) return;
      clearTimeout(espera);
      espera = setTimeout(() => DB.put('config', { k: 'rascunho', doc: d }).catch(() => { }), 400);
    };
    const mudou = () => { ler(); totais(); guardar(); $('#erro').textContent = ''; };

    // Recibo | Orçamento leva junto o que já foi digitado
    $$('.troca a', f).forEach(a => a.onclick = async e => {
      e.preventDefault();
      if (a.classList.contains('ativa')) return;
      clearTimeout(espera);
      ler();
      const outro = tipo === 'recibo' ? 'orcamento' : 'recibo';
      if (d.cliente.nome || d.cliente.doc || d.projeto || d.obs || d.itens.some(i => i.valor)) {
        await DB.put('config', { k: 'rascunho', doc: { ...d, tipo: outro, pix: outro === 'orcamento' && temPix } });
        trocando = true;
      }
      location.replace(a.getAttribute('href'));
    });
    // o "Ir" do teclado não emite documento nem gasta número
    f.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } };

    f.oninput = e => {
      const el = e.target;
      if (el.hasAttribute('data-moeda')) { const c = centavos(el.value); el.value = c ? valorBr(c) : ''; }
      if (el === doc) { doc.value = formatarDoc(doc.value); conferirDoc(); }
      if (el === nome) sugerirCliente();
      if (el.dataset.desc) { d.itens[el.dataset.desc].desc = el.value; sugerirServico(+el.dataset.desc); }
      if (el.dataset.valor) d.itens[el.dataset.valor].valor = centavos(el.value);
      if (el.dataset.pct) d.parcelas[el.dataset.pct].p = Math.min(100, Number(el.value.replace(/\D/g, '')) || 0);
      if (el.dataset.quando) d.parcelas[el.dataset.quando].q = el.value;
      mudou();
    };
    f.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.cliente) {
        const c = mem.clientes[b.dataset.cliente];
        nome.value = c.nome; doc.value = c.doc || '';
        if (!f.elements.projeto.value) f.elements.projeto.value = c.projeto || '';
        if (f.elements.cEndereco && !f.elements.cEndereco.value) f.elements.cEndereco.value = c.endereco || '';
        sugerirCliente(); conferirDoc(); mudou();
      } else if (b.dataset.servico) {
        const i = +b.dataset.servico;
        d.itens[i].desc = b.textContent;
        desenharItens(); mudou();
      } else if (b.id === 'mais-item') {
        d.itens.push({ desc: '', valor: 0 });
        desenharItens(); mudou(); $(`[data-desc="${d.itens.length - 1}"]`).focus();
      } else if (b.dataset.tirar) {
        d.itens.splice(+b.dataset.tirar, 1);
        desenharItens(); mudou();
      } else if (b.id === 'mais-parcela') {
        if (d.parcelas.length < 12) d.parcelas.push({ p: Math.max(0, 100 - somaPct()), q: '' });
        desenharParcelas(); mudou();
      } else if (b.dataset.tirarParcela) {
        d.parcelas.splice(+b.dataset.tirarParcela, 1);
        desenharParcelas(); mudou();
      } else if (b.id === 'limpar') {
        clearTimeout(espera);
        DB.del('config', 'rascunho').then(() => telaForm(tipo));
      }
    };
    f.onsubmit = async e => {
      e.preventDefault();
      ler();
      d.itens.forEach(i => i.desc = i.desc.trim());
      if (tipo === 'orcamento') d.parcelas.forEach(p => p.q = p.q.trim());
      else { d.parcelas = []; d.contrato = null; }
      const contrato = d.contrato?.usar && d.contrato;
      const falta = !d.cliente.nome ? [nome, 'Preencha o nome do cliente.']
        : d.itens.some(i => !i.desc) ? [$$('[data-desc]').find(x => !x.value.trim()), 'Descreva o serviço prestado.']
          : d.itens.some(i => !i.valor) ? [$$('[data-valor]').find(x => !centavos(x.value)), 'Informe o valor do serviço.']
            : DOCUMENTO.total(d) <= 0 ? [f.elements.desconto, 'O desconto não pode ser maior que os serviços.']
              : DOCUMENTO.total(d) > VALORES.MAXIMO ? [$('[data-valor]'), 'A soma passa do limite de um documento.']
                : !d.data ? [f.elements.data, 'Informe a data.']
                  : tipo === 'orcamento' && (somaPct() !== 100 || d.parcelas.some(p => !p.p)) ? [$('[data-pct]'), 'Os percentuais das parcelas precisam somar 100%, sem parcela zerada.']
                    : tipo === 'orcamento' && d.parcelas.some(p => !p.q) ? [$$('[data-quando]').find(x => !x.value.trim()), 'Diga quando cada parcela é paga.']
                      : contrato && !contrato.etapas.length ? [$('[name=cEtapa]'), 'Marque ao menos uma etapa do contrato.']
                        : contrato && !Number(contrato.prazo) ? [f.elements.cPrazo, 'Informe o prazo do contrato, em dias, ou desmarque o contrato.'] : null;
      if (falta) { $('#erro').textContent = falta[1]; const painel = falta[0]?.closest('details'); if (painel) painel.open = true; falta[0]?.focus(); falta[0]?.scrollIntoView({ block: 'center' }); return; }
      $('#salvar').disabled = true; // um toque, um documento
      clearTimeout(espera);
      try {
        const agora = Date.now();
        let salvo;
        if (editando) await DB.put('docs', salvo = { ...d, atualizado: agora });
        else salvo = await DB.emitir({ ...d, id: uid(), criado: agora, atualizado: agora });
        await memorizar(salvo);
        if (rascunhavel) await DB.del('config', 'rascunho');
        mesAberto = salvo.data.slice(0, 7); busca = '';
        location.replace('#/doc/' + salvo.id);
      } catch (err) {
        $('#salvar').disabled = false;
        $('#erro').textContent = 'Não foi possível salvar: ' + err.message;
      }
    };

    if (tipo === 'orcamento') desenharParcelas();
    desenharItens(); sugerirCliente(); ler(); totais(); conferirDoc();
    if (!d.cliente.nome && !editando) nome.focus();
  }

  /* ---------- documento pronto ---------- */
  async function telaDoc(id) {
    const d = await DB.get('docs', id);
    if (!d) return location.replace('#/');
    const emit = await emitente();
    const orc = d.tipo === 'orcamento' ? situacao(d, await DB.all('docs')) : null;
    const origem = d.orcamentoId ? await DB.get('docs', d.orcamentoId) : null;
    const ligados = orc ? orc.recibos.sort((a, b) => a.numero - b.numero) : origem ? [origem] : [];
    const pix = d.pix ? PIX.payload(emit, DOCUMENTO.valorPix(d)) : null;
    const comContrato = d.tipo === 'orcamento' && !!d.contrato?.usar;
    const proximoValor = orc?.proxima && orc.n > 1 ? VALORES.dividir(DOCUMENTO.total(d), d.parcelas.map(p => p.p))[orc.proxima - 1] : 0;
    topo(rotulo(d));
    view.innerHTML = `<div class="ficha">
        <p class="valor-grande">${esc(reais(DOCUMENTO.total(d)))}</p>
        <p><b>${esc(d.cliente.nome)}</b>${d.cliente.doc ? `<br><small>${esc(d.cliente.doc)}</small>` : ''}</p>
        ${d.itens.map(i => `<p>${esc(i.desc)}${d.itens.length > 1 ? ` <small>${esc(reais(i.valor))}</small>` : ''}</p>`).join('')}
        <p class="nota">${[dataCurta(d.data), d.tipo === 'recibo' ? d.forma : (d.parcelas || []).map(p => p.p + '%').join(' / '), d.parcela && 'parcela ' + d.parcela, d.projeto, d.pix && 'com QR Pix'].filter(Boolean).map(esc).join(' · ')}</p>
        ${ligados.map(x => `<p class="nota"><a href="#/doc/${esc(x.id)}">${esc(rotulo(x))}${x.parcela ? ' · parcela ' + esc(x.parcela) : ''} ›</a></p>`).join('')}
      </div>
      <p class="eco alerta" id="erro">${pix?.erro ? esc(pix.erro) : ''}</p>
      <div id="envio"><button class="b forte largo" disabled>Preparando o PDF…</button></div>
      ${comContrato ? '<div id="envio-contrato"></div>' : ''}
      ${pix?.texto ? '<button class="b largo" id="copiar">Copiar Pix copia e cola</button>' : ''}
      ${orc?.proxima ? `<a class="b largo" href="#/receber/${esc(d.id)}">${proximoValor ? `Gerar recibo da ${orc.proxima}ª parcela (${esc(reais(proximoValor))})` : 'Gerar recibo deste orçamento'}</a>` : ''}
      <div class="linha"><a class="b cresce" href="#/editar/${esc(d.id)}">Editar</a><a class="b cresce" href="#/repetir/${esc(d.id)}">Repetir</a><button class="b perigo cresce" id="excluir">Excluir</button></div>`;

    $('#excluir').onclick = async () => {
      if (!await confirmar('Excluir ' + rotulo(d) + '?', 'Não dá para desfazer. O número não será usado de novo.', 'Excluir', true)) return;
      await DB.del('docs', d.id);
      location.replace('#/');
    };
    /* Um bloco de botões por PDF. */
    function botoes(caixa, blob, nome, oque, principal) {
      const arq = new File([blob], nome, { type: 'application/pdf' });
      const pode = !!navigator.canShare?.({ files: [arq] });
      caixa.innerHTML = `${pode ? `<button class="b largo ${principal ? 'forte' : ''}" data-a="enviar">Enviar ${oque} (PDF)</button>` : ''}<button class="b largo ${principal && !pode ? 'forte' : ''}" data-a="salvar">Salvar ${oque} (PDF)</button>`;
      caixa.onclick = e => {
        const a = e.target.closest('button')?.dataset.a;
        if (a === 'enviar') navigator.share({ files: [arq], title: nome }).catch(x => x.name !== 'AbortError' && avisar('Não foi possível compartilhar. Use o botão de salvar.'));
        else if (a === 'salvar') { baixar(blob, nome); avisar('Salvo na pasta Downloads.'); }
      };
    }
    if ($('#copiar')) $('#copiar').onclick = () => navigator.clipboard.writeText(pix.texto).then(() => avisar('Pix copiado.'), () => avisar('Não consegui copiar. O código está no PDF.'));

    try {
      // o PDF fica pronto antes do toque: o compartilhamento do Android só abre direto do toque
      PDF.trocados.clear();
      const blob = await DOCUMENTO.gerar(d, emit);
      const contrato = comContrato ? await CONTRATO.gerar(d, emit) : null;
      const envio = $('#envio');
      if (!envio || location.hash !== '#/doc/' + id) return;
      window.ultimoPDF = blob; window.ultimoContrato = contrato;
      botoes(envio, blob, DOCUMENTO.arquivo(d), d.tipo === 'recibo' ? 'recibo' : 'orçamento', !contrato);
      if (contrato) botoes($('#envio-contrato'), contrato, CONTRATO.arquivo(d), 'contrato', true);
      if (PDF.trocados.size) $('#erro').textContent = `A fonte do PDF não tem ${[...PDF.trocados].join(' ')}. Troquei por um equivalente ou por "?".`;
    } catch (e) {
      $('#envio').innerHTML = '';
      $('#erro').textContent = 'Não consegui gerar o PDF: ' + e.message;
    }
  }

  /* ---------- meus dados ---------- */
  /* Recorta a margem branca da assinatura e reduz a imagem. */
  async function prepararAssinatura(arquivo) {
    const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir esta imagem.'); });
    const k = Math.min(1, 1400 / img.width);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      if (px[i] + px[i + 1] + px[i + 2] < 600) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    if (x1 < 0) throw new Error('A imagem parece vazia. Use uma assinatura escura em fundo claro.');
    const w = x1 - x0 + 1, h = y1 - y0 + 1, e = Math.min(1, 700 / w);
    const s = document.createElement('canvas');
    s.width = Math.round(w * e); s.height = Math.round(h * e);
    s.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, s.width, s.height);
    return s.toDataURL('image/jpeg', .9);
  }

  /* Só entra do arquivo o que tem a forma esperada. */
  const texto = (v, max = 600) => typeof v === 'string' ? v.slice(0, max) : '';
  const inteiro = v => Number.isInteger(v) && v >= 0 && v <= VALORES.MAXIMO ? v : 0;
  function contratoDoArquivo(c) {
    if (!c || typeof c !== 'object') return null;
    return {
      usar: c.usar === true, etapas: Object.keys(CONTRATO.ETAPAS).filter(k => Array.isArray(c.etapas) && c.etapas.includes(k)),
      prazo: texto(c.prazo, 4), rodadas: texto(c.rodadas, 1), endereco: texto(c.endereco, 200),
      assinatura: Object.hasOwn(CONTRATO.ASSINATURAS, c.assinatura) ? c.assinatura : 'papel',
    };
  }
  const parcelasDoArquivo = l => Array.isArray(l) ? l.slice(0, 12).map(p => ({ p: Math.min(100, inteiro(p?.p)), q: texto(p?.q, 80) })) : [];
  function docDoArquivo(d) {
    if (!d || !/^[a-z0-9]{6,30}$/.test(d.id) || !['recibo', 'orcamento'].includes(d.tipo) || !/^\d{4}-\d{2}-\d{2}$/.test(d.data)
      || !(inteiro(d.numero) > 0) || !Array.isArray(d.itens) || !d.itens.length || !texto(d.cliente?.nome)) return null;
    const id = v => /^[a-z0-9]{6,30}$/.test(v) ? v : '';
    return {
      id: d.id, tipo: d.tipo, numero: d.numero, data: d.data, cliente: { nome: texto(d.cliente.nome, 120), doc: texto(d.cliente.doc, 18) },
      itens: d.itens.slice(0, 40).map(i => ({ desc: texto(i?.desc, 300), valor: inteiro(i?.valor) })), desconto: inteiro(d.desconto),
      parcela: texto(d.parcela, 20), projeto: texto(d.projeto, 120), forma: texto(d.forma, 30), parcelas: parcelasDoArquivo(d.parcelas), contrato: contratoDoArquivo(d.contrato),
      validade: texto(d.validade, 3), obs: texto(d.obs), cidade: texto(d.cidade, 60), pix: d.pix === true,
      ...(id(d.orcamentoId) ? { orcamentoId: d.orcamentoId } : {}), ...(inteiro(d.parcelaN) ? { parcelaN: d.parcelaN } : {}), criado: Number(d.criado) || 0, atualizado: Number(d.atualizado) || 0,
    };
  }
  async function restaurar(arquivo) {
    let b;
    try { b = JSON.parse(await arquivo.text()); } catch { throw new Error('Este arquivo não é um backup do JC ARQ Recibos.'); }
    if (b?.app !== 'jcarq-recibos' || !Array.isArray(b.docs)) throw new Error('Este arquivo não é um backup do JC ARQ Recibos.');
    const atuais = new Map((await DB.all('docs')).map(d => [d.id, d]));
    let entraram = 0, ruins = 0;
    for (const bruto of b.docs) {
      const d = docDoArquivo(bruto);
      if (!d) { ruins++; continue; }
      const tem = atuais.get(d.id);
      if (tem && tem.atualizado >= d.atualizado) continue;
      await DB.put('docs', d); entraram++;
    }
    const cont = (await DB.get('config', 'contador')) || { k: 'contador' };
    for (const t of ['recibo', 'orcamento']) cont[t] = Math.max(cont[t] || 1, inteiro(b.contador?.[t]) || 1);
    await DB.put('config', cont);
    const m = await memoria();
    for (const s of Array.isArray(b.memoria?.servicos) ? b.memoria.servicos : []) {
      if (!texto(s?.t, 300)) continue;
      const tem = m.servicos.find(x => chaveTexto(x.t) === chaveTexto(s.t));
      if (tem) { tem.n = Math.max(tem.n, inteiro(s.n)); tem.q = Math.max(tem.q, Number(s.q) || 0); }
      else m.servicos.push({ t: texto(s.t, 300), n: inteiro(s.n), q: Number(s.q) || 0 });
    }
    m.forma ||= texto(b.memoria?.forma, 30);
    if (!m.parcelas && b.memoria?.parcelas) m.parcelas = parcelasDoArquivo(b.memoria.parcelas);
    if (!m.contrato && b.memoria?.contrato) m.contrato = contratoDoArquivo(b.memoria.contrato);
    for (const c of Array.isArray(b.memoria?.clientes) ? b.memoria.clientes : [])
      if (texto(c?.nome, 120) && !m.clientes.some(x => chaveTexto(x.nome) === chaveTexto(c.nome))) m.clientes.push({ nome: texto(c.nome, 120), doc: texto(c.doc, 18), projeto: texto(c.projeto, 120), endereco: texto(c.endereco, 200), q: Number(c.q) || 0 });
    await DB.put('config', m);
    // dados do emitente: o arquivo só preenche o que está em branco aqui (a chave Pix não é trocada sem você ver)
    const meu = (await DB.get('config', 'emitente')) || { k: 'emitente' };
    for (const k of Object.keys(EMITENTE)) {
      const v = b.emitente?.[k];
      if (meu[k] || typeof v !== 'string' || !v) continue;
      if (k === 'assinatura' && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)) continue;
      meu[k] = v;
    }
    await DB.put('config', meu);
    return `${entraram} documento(s) restaurado(s).` + (ruins ? ` ${ruins} com defeito ficaram de fora.` : '');
  }

  async function telaDados() {
    const e = await emitente(), m = await memoria(), docs = await DB.all('docs'), cont = (await DB.get('config', 'contador')) || {};
    const copia = await DB.get('config', 'backup');
    const proximo = t => Math.max(cont[t] || 1, DB.maior(docs, t) + 1);
    const campo = (n, r, extra = '') => `<label>${r}<input name="${n}" value="${esc(e[n])}" maxlength="120" ${extra}></label>`;
    topo('Meus dados');
    view.innerHTML = `<form id="f" autocomplete="off" novalidate>
      <h4>Quem emite</h4>
      ${campo('nome', 'Nome')}${campo('registro', 'Registro profissional')}${campo('doc', 'CPF ou CNPJ <i>(sai no contrato e na assinatura)</i>', 'maxlength="18"')}
      ${campo('cidade', 'Cidade - UF')}${campo('telefone', 'WhatsApp', 'inputmode="tel"')}${campo('email', 'E-mail', 'inputmode="email"')}${campo('endereco', 'Endereço')}
      <h4>Pix</h4>
      <label>Tipo da chave<select name="pixTipo"><option value="">Sem Pix</option>${Object.entries(PIX.TIPOS).map(([k, v]) => `<option value="${k}" ${e.pixTipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${campo('pixChave', 'Chave Pix')}${campo('pixNome', 'Nome do recebedor no banco <i>(se for diferente)</i>')}
      <p class="eco" id="eco-pix"></p>
      <h4>Assinatura</h4>
      <div id="assina"></div>
      <label class="b largo arquivo">Escolher imagem da assinatura<input type="file" id="img" accept="image/*"></label>
      <h4>Numeração</h4>
      <div class="linha"><label class="cresce">Próximo recibo<input name="nrecibo" inputmode="numeric" maxlength="6" value="${proximo('recibo')}"></label><label class="cresce">Próximo orçamento<input name="norcamento" inputmode="numeric" maxlength="6" value="${proximo('orcamento')}"></label></div>
      <p class="eco alerta" id="erro"></p>
      <button class="b forte largo">Salvar meus dados</button>
    </form>
    <h4>Cópia de segurança</h4>
    <p class="nota">${copia ? 'Último backup: ' + new Date(copia.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '.' : 'Nenhum backup ainda.'} O arquivo tem seus dados e os dos clientes: guarde em lugar seu.</p>
    <button class="b largo" id="exportar">Exportar backup</button>
    <label class="b largo arquivo">Restaurar backup<input type="file" id="rest" accept=".json,application/json"></label>
    <h4>Memória</h4>
    <details class="painel"><summary>Serviços memorizados (${m.servicos.length})</summary><div>${m.servicos.map((s, i) => `<p class="lembra"><span>${esc(s.t)}</span><button class="elo perigo" data-s="${i}">Esquecer</button></p>`).join('') || '<p class="nota">Nenhum.</p>'}</div></details>
    <details class="painel"><summary>Clientes memorizados (${m.clientes.length})</summary><div>${m.clientes.map((c, i) => `<p class="lembra"><span>${esc(c.nome)}</span><button class="elo perigo" data-c="${i}">Esquecer</button></p>`).join('') || '<p class="nota">Nenhum.</p>'}</div></details>`;

    const f = $('#f');
    let assinatura = e.assinatura;
    const verAssinatura = () => {
      $('#assina').innerHTML = assinatura
        ? '<img class="assinatura" alt="Sua assinatura"><button type="button" class="elo perigo" id="tirar">Remover assinatura</button>'
        : '<p class="nota">Sem assinatura: o PDF sai com a linha e o seu nome.</p>';
      if (assinatura) { $('#assina img').src = assinatura; $('#tirar').onclick = () => { assinatura = ''; verAssinatura(); avisar('Toque em "Salvar meus dados" para confirmar.'); }; }
    };
    const verPix = () => {
      const t = f.elements.pixTipo.value, c = f.elements.pixChave.value.trim();
      const k = PIX.chave(t, c);
      const el = $('#eco-pix');
      el.textContent = !t || !c ? '' : k ? 'Chave como vai no QR Code: ' + k : 'A chave não combina com o tipo escolhido.';
      el.classList.toggle('alerta', !!t && !!c && !k);
    };
    f.oninput = ev => { if (ev.target.name === 'doc') ev.target.value = formatarDoc(ev.target.value); verPix(); };
    $('#img').onchange = async ev => {
      try { assinatura = await prepararAssinatura(ev.target.files[0]); verAssinatura(); avisar('Toque em "Salvar meus dados" para confirmar.'); }
      catch (err) { avisar(err.message); }
      ev.target.value = '';
    };
    f.onsubmit = async ev => {
      ev.preventDefault();
      const novo = { k: 'emitente', assinatura };
      for (const k of Object.keys(EMITENTE)) if (k !== 'assinatura') novo[k] = f.elements[k].value.trim();
      const falha = t => { $('#erro').textContent = t; };
      if (!novo.nome) return falha('Preencha o nome.');
      if (novo.pixTipo && !PIX.chave(novo.pixTipo, novo.pixChave)) return falha('A chave Pix não combina com o tipo escolhido.');
      const numeros = {};
      for (const t of ['recibo', 'orcamento']) {
        const n = Number(f.elements['n' + t].value), min = DB.maior(docs, t) + 1;
        if (!Number.isInteger(n) || n < min) return falha(`O próximo ${t === 'recibo' ? 'recibo' : 'orçamento'} precisa ser ${min} ou mais, para não repetir número.`);
        numeros[t] = n;
      }
      await DB.put('config', novo);
      await DB.put('config', { k: 'contador', ...numeros });
      $('#erro').textContent = '';
      avisar('Dados salvos.');
      location.replace('#/');
    };
    $('#exportar').onclick = async () => {
      const pacote = {
        app: 'jcarq-recibos', versao: 1, quando: Date.now(), docs: await DB.all('docs'),
        emitente: await DB.get('config', 'emitente'), memoria: await DB.get('config', 'memoria'), contador: await DB.get('config', 'contador'),
      };
      baixar(new Blob([JSON.stringify(pacote)], { type: 'application/json' }), `recibos-backup-${hoje()}.json`);
      await DB.put('config', { k: 'backup', quando: Date.now() });
      avisar('Backup salvo na pasta Downloads.');
      telaDados();
    };
    $('#rest').onchange = async ev => {
      try { avisar(await restaurar(ev.target.files[0])); telaDados(); }
      catch (err) { avisar(err.message); ev.target.value = ''; }
    };
    $$('.lembra button').forEach(b => b.onclick = async () => {
      const lista = b.dataset.s !== undefined ? 'servicos' : 'clientes', i = +(b.dataset.s ?? b.dataset.c);
      const mm = await memoria();
      mm[lista].splice(i, 1);
      await DB.put('config', mm);
      b.parentElement.remove();
      $$('.lembra button').forEach(x => {
        const attr = lista === 'servicos' ? 's' : 'c';
        if (x.dataset[attr] !== undefined && +x.dataset[attr] > i) x.dataset[attr] = +x.dataset[attr] - 1;
      });
    });
    verAssinatura(); verPix();
  }

  /* ---------- navegação ---------- */
  let vez = Promise.resolve();
  function rota() {
    vez = vez.then(async () => {
      const [, a, b] = location.hash.split('/');
      const d = $('#dialogo'); if (d.open) d.close();
      window.scrollTo(0, 0);
      if (a === 'novo') await telaForm(b === 'orcamento' ? 'orcamento' : 'recibo');
      else if (['editar', 'repetir', 'receber'].includes(a)) await telaForm(null, b, a);
      else if (a === 'doc') telaDoc(b).catch(e => avisar(e.message)); // o PDF é gerado sem segurar a navegação
      else if (a === 'dados') await telaDados();
      else await telaInicio();
    }).catch(e => { console.error(e); avisar('Algo deu errado: ' + e.message); });
  }
  addEventListener('hashchange', rota);
  rota();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
})();
