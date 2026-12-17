'use strict';
/* Desenha o recibo ou o orçamento em A4. */

const DOCUMENTO = (() => {
  const AZUL = '#243956', LARANJA = '#EE7828', LARANJA_ESCURO = '#C85F16', AREIA = '#EFEAE4', GRAFITE = '#14202E', CINZA = '#5B6B7C', LINHA = '#D8D2C8';
  const M = 44, RODAPE = 40;
  let prontos;

  const subtotal = d => d.itens.reduce((s, i) => s + i.valor, 0);
  const total = d => Math.max(0, subtotal(d) - (d.desconto || 0));
  const numero = d => String(d.numero).padStart(4, '0');
  /* No orçamento parcelado o QR Code cobra só a entrada. */
  const valorPix = d => d.tipo === 'orcamento' && d.parcelas?.length > 1 ? VALORES.dividir(total(d), d.parcelas.map(p => p.p))[0] : total(d);
  const condicoes = d => {
    if (!d.parcelas?.length) return '';
    const v = VALORES.dividir(total(d), d.parcelas.map(p => p.p));
    return d.parcelas.map((p, i) => `${d.parcelas.length > 1 ? `${i + 1}ª (${p.p}%): ` : ''}${VALORES.reais(v[i])} ${p.q}`).join('\n');
  };
  const titulo = d => d.tipo === 'recibo' ? 'Recibo' : 'Orçamento';
  const arquivo = d => `${d.tipo === 'recibo' ? 'Recibo' : 'Orcamento'}-${numero(d)}-${d.cliente.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'cliente'}.pdf`;

  /* O gerador de PDF só aceita JPEG: a imagem vai para um fundo branco. */
  async function jpeg(url) {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92));
    return { w: c.width, h: c.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
  }
  const recursos = () => prontos ||= (async () => {
    const fonte = async f => { const r = await fetch('fonts/' + f); if (!r.ok) throw new Error('Fonte não carregada: ' + f); return new TTF(await r.arrayBuffer()); };
    const [r, m, b, logo] = await Promise.all([fonte('Ubuntu-Regular.ttf'), fonte('Ubuntu-Medium.ttf'), fonte('Ubuntu-Bold.ttf'), jpeg('img/logo.png')]);
    return { fontes: { r, m, b }, logo };
  })().catch(e => { prontos = null; throw e; });

  /* Parágrafo com trechos em negrito: partes = [['texto', 'r' | 'b'], ...]. Devolve a altura final. */
  function paragrafo(pdf, partes, x, y, largura, tam, salto, folga) {
    const palavras = [];
    let cola = false;
    for (const [texto, f] of partes) {
      const pedacos = String(texto).split(/[ \t\r\n]+/); // o espaço não separável do "R$ 1,00" fica
      pedacos.forEach((p, i) => {
        if (i) cola = false;
        if (!p) return;
        if (cola && palavras.length) palavras.at(-1).push([p, f]); else palavras.push([[p, f]]);
        cola = true;
      });
      if (/[ \t\r\n]$/.test(texto)) cola = false;
    }
    const espaco = pdf.largura(' ', 'r', tam);
    const medir = pal => pal.reduce((s, [t, f]) => s + pdf.largura(t, f, tam), 0);
    let cx = x;
    for (let pal of palavras) {
      if (medir(pal) > largura) pal = [[pdf.quebrar(pal.map(t => t[0]).join(''), pal[0][1], tam, largura)[0] + '…', pal[0][1]]];
      const w = medir(pal);
      if (cx > x && cx + w > x + largura) { y += salto; cx = x; y = folga(y); }
      for (const [t, f] of pal) { pdf.text(t, cx, y, { f, size: tam }); cx += pdf.largura(t, f, tam); }
      cx += espaco;
    }
    return y + salto;
  }

  async function gerar(doc, emitente) {
    const { fontes, logo } = await recursos();
    const pdf = new PDF(fontes), W = pdf.W, H = pdf.H, util = W - 2 * M;
    const recibo = doc.tipo === 'recibo', soma = total(doc);

    const rodape = () => {
      pdf.rect(0, H - RODAPE, W, RODAPE, { fill: AZUL });
      pdf.rect(0, H - RODAPE - 3, W, 3, { fill: LARANJA });
      const direita = [emitente.telefone, emitente.email].filter(Boolean).join('  ·  ');
      pdf.text(direita, W - M, H - 16, { size: 9, color: AREIA, align: 'right' });
      const esq = emitente.endereco || emitente.cidade || '';
      pdf.text(pdf.quebrar(esq, 'r', 9, util - pdf.largura(direita, 'r', 9) - 20)[0], M, H - 16, { size: 9, color: AREIA });
    };
    const novaPagina = () => { pdf.addPage(); rodape(); return M + 10; };
    const folga = (y, precisa = 0) => y + precisa > H - RODAPE - 16 ? novaPagina() : y;
    rodape();

    /* cabeçalho */
    const larguraLogo = 150;
    pdf.image(logo, M, 32, larguraLogo, larguraLogo * logo.h / logo.w);
    pdf.text(titulo(doc).toUpperCase(), W - M, 66, { f: 'b', size: 22, color: AZUL, align: 'right' });
    pdf.text('Nº ' + numero(doc), W - M, 86, { f: 'm', size: 13, color: LARANJA_ESCURO, align: 'right' });
    pdf.line(M, 122, W - M, 122, AZUL, 1.2);

    pdf.rect(M, 136, util, 54, { fill: AZUL });
    pdf.rect(M, 136, 6, 54, { fill: LARANJA });
    pdf.text(recibo ? 'VALOR RECEBIDO' : 'VALOR TOTAL', M + 20, 156, { size: 9, color: AREIA });
    pdf.text(VALORES.reais(soma), M + 20, 180, { f: 'b', size: 22, color: '#FFFFFF' });

    /* texto principal */
    const lista = !recibo || doc.itens.length > 1 || doc.desconto > 0;
    const cliente = doc.cliente, docCliente = cliente.doc ? [[', inscrito(a) no CPF/CNPJ nº ', 'r'], [cliente.doc, 'b']] : [];
    const parcela = doc.parcela ? ` – parcela ${doc.parcela}` : '';
    const partes = recibo
      ? [['Recebi de ', 'r'], [cliente.nome, 'b'], ...docCliente, [', a importância de ', 'r'], [VALORES.reais(soma), 'b'],
        [` (${VALORES.extenso(soma).toLowerCase()}), referente `, 'r'],
        ...(lista ? [['aos serviços discriminados abaixo', 'r']] : [['a ', 'r'], [doc.itens[0].desc, 'b']]),
        [`${parcela}. Por ser verdade, firmo o presente recibo, dando plena e geral quitação do valor acima.`, 'r']]
      : [[cliente.nome, 'b'], ...docCliente, [`, segue o orçamento dos serviços abaixo${parcela}.`, 'r']];
    let y = paragrafo(pdf, partes, M, 218, util, 11.5, 17, v => folga(v)) + 6;

    if (lista) {
      y = folga(y, 40);
      pdf.text('SERVIÇO', M, y, { f: 'b', size: 9, color: AZUL });
      pdf.text('VALOR', W - M, y, { f: 'b', size: 9, color: AZUL, align: 'right' });
      pdf.line(M, y + 6, W - M, y + 6, AZUL, .8);
      y += 22;
      const linhaValor = (rotulo, valor, f = 'r') => {
        const linhas = pdf.quebrar(rotulo, f, 10.5, util - 110);
        linhas.forEach((l, i) => {
          y = folga(y);
          pdf.text(l, M, y, { f, size: 10.5 });
          if (!i) pdf.text(valor, W - M, y, { f, size: 10.5, align: 'right' });
          y += 14;
        });
        pdf.line(M, y - 6, W - M, y - 6, LINHA, .6);
        y += 9;
      };
      doc.itens.forEach(i => linhaValor(i.desc, VALORES.reais(i.valor)));
      if (doc.desconto > 0) {
        linhaValor('Subtotal', VALORES.reais(subtotal(doc)));
        linhaValor('Desconto', '- ' + VALORES.reais(doc.desconto));
      }
      linhaValor('Total', VALORES.reais(soma), 'b');
      if (!recibo) { y = folga(y); pdf.text(VALORES.extenso(soma), M, y, { size: 9.5, color: CINZA }); y += 16; }
    }

    /* quadro de condições */
    const linhas = [
      recibo ? ['Forma de pagamento', doc.forma] : ['Condições de pagamento', condicoes(doc)],
      recibo ? ['Data do recebimento', VALORES.dataCurta(doc.data)] : ['Validade da proposta', doc.validade ? doc.validade + ' dias' : ''],
      ['Projeto / obra', doc.projeto], ['Observações', doc.obs],
    ].filter(l => l[1]).flatMap(([rotulo, valor]) =>
      pdf.quebrar(valor, 'r', 10, util - 150).map((t, i) => [i ? '' : rotulo, t]));
    if (linhas.length) {
      y += 6;
      let i = 0;
      while (i < linhas.length) {
        y = folga(y, 34);
        const cabem = Math.max(1, Math.floor((H - RODAPE - 16 - y - 14) / 15));
        const bloco = linhas.slice(i, i + cabem);
        pdf.rect(M, y, util, bloco.length * 15 + 14, { fill: AREIA });
        bloco.forEach(([rotulo, t], k) => {
          pdf.text(rotulo, M + 12, y + 18 + k * 15, { f: 'm', size: 9.5, color: AZUL });
          pdf.text(t, M + 142, y + 18 + k * 15, { size: 10 });
        });
        y += bloco.length * 15 + 26;
        i += bloco.length;
      }
    }

    /* Pix */
    if (doc.pix) {
      const pix = PIX.payload(emitente, valorPix(doc));
      if (pix.erro) throw new Error(pix.erro);
      y = folga(y + 4, 128);
      const m = QR.matriz(pix.texto), lado = 116, q = lado / (m.length + 8);
      pdf.rect(M, y, lado, lado, { fill: '#FFFFFF', stroke: LINHA });
      m.forEach((linha, j) => {
        for (let i = 0; i < linha.length; i++) {
          if (!linha[i]) continue;
          let fim = i;
          while (linha[fim + 1]) fim++;
          pdf.rect(M + (i + 4) * q, y + (j + 4) * q, (fim - i + 1) * q, q + .05, { fill: '#000000' });
          i = fim;
        }
      });
      const tx = M + lado + 14, tw = util - lado - 14;
      pdf.text(valorPix(doc) < soma ? `Pague a entrada com Pix: ${VALORES.reais(valorPix(doc))}` : 'Pague com Pix', tx, y + 14, { f: 'b', size: 12, color: AZUL });
      pdf.text(`Recebedor: ${emitente.pixNome || emitente.nome}`, tx, y + 31, { size: 9.5 });
      pdf.text(pdf.quebrar(`Chave (${PIX.TIPOS[emitente.pixTipo]}): ${pix.chave}`, 'r', 9.5, tw)[0], tx, y + 45, { size: 9.5 });
      pdf.text('Pix copia e cola:', tx, y + 63, { f: 'm', size: 9, color: CINZA });
      pdf.quebrar(pix.texto, 'r', 8, tw).slice(0, 5).forEach((l, i) => pdf.text(l, tx, y + 75 + i * 10, { size: 8, color: GRAFITE }));
      y += lado + 14;
    }

    /* local, data e assinatura */
    const assinatura = emitente.assinatura ? await jpeg(emitente.assinatura) : null;
    y = folga(y + 4, 138);
    const cidade = doc.cidade || emitente.cidade;
    pdf.text(`${cidade ? cidade + ', ' : ''}${VALORES.dataLonga(doc.data)}.`, W - M, y + 10, { size: 10.5, align: 'right' });
    const meio = W / 2, linhaY = y + 100;
    if (assinatura) { // vem antes da linha para o fundo branco não cobri-la
      const k = Math.min(220 / assinatura.w, 78 / assinatura.h);
      pdf.image(assinatura, meio - assinatura.w * k / 2, linhaY - assinatura.h * k - 3, assinatura.w * k, assinatura.h * k);
    }
    pdf.line(meio - 120, linhaY, meio + 120, linhaY, AZUL, .9);
    const sob = [...(assinatura ? [] : [emitente.nome, emitente.registro]), emitente.doc ? 'CPF/CNPJ ' + emitente.doc : ''].filter(Boolean);
    sob.forEach((t, i) => pdf.text(t, meio, linhaY + 14 + i * 12, { f: i ? 'r' : 'm', size: 9.5, color: i ? CINZA : GRAFITE, align: 'center' }));

    return pdf.output();
  }

  return { gerar, subtotal, total, valorPix, condicoes, numero, titulo, arquivo, recursos, jpeg };
})();
