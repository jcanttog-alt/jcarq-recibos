'use strict';
/* Contrato de prestação de serviços, gerado a partir do orçamento. Mesmo número, em A4. */

const CONTRATO = (() => {
  const AZUL = '#243956', LARANJA_ESCURO = '#C85F16', AREIA = '#EFEAE4', GRAFITE = '#14202E', CINZA = '#5B6B7C', LINHA = '#D8D2C8';
  const M = 52, RODAPE = 52;
  const ETAPAS = { ep: 'Estudo preliminar', ap: 'Anteprojeto', pl: 'Projeto legal (prefeitura)', pe: 'Projeto executivo', ao: 'Acompanhamento de obra' };
  const ASSINATURAS = { papel: 'No papel, com duas testemunhas', govbr: 'Eletrônica, pelo gov.br', aceite: 'Aceite por WhatsApp ou e-mail' };
  const PADRAO = { usar: true, etapas: ['ep', 'ap', 'pl', 'pe'], prazo: '', rodadas: '2', endereco: '', assinatura: 'papel' };
  const PARCELAS = [{ p: 30, q: 'na assinatura (entrada)' }, { p: 50, q: 'na aprovação do anteprojeto' }, { p: 20, q: 'na entrega final' }];
  const VAZIO = '________________________________';

  const arquivo = doc => DOCUMENTO.arquivo(doc).replace(/^Orcamento/, 'Contrato');

  async function gerar(doc, emitente) {
    const { fontes, logo } = await DOCUMENTO.recursos();
    const assinatura = emitente.assinatura ? await DOCUMENTO.jpeg(emitente.assinatura) : null;
    const pdf = new PDF(fontes), W = pdf.W, H = pdf.H, util = W - 2 * M, chao = H - RODAPE - 8;
    const c = { ...PADRAO, ...doc.contrato };
    const num = DOCUMENTO.numero(doc), soma = DOCUMENTO.total(doc), cliente = doc.cliente;
    const parcelas = doc.parcelas?.length ? doc.parcelas : [{ p: 100, q: 'na assinatura' }];
    const valores = VALORES.dividir(soma, parcelas.map(x => x.p));
    const cidade = doc.cidade || emitente.cidade;
    let y = 0;
    const modo = ASSINATURAS[c.assinatura] ? c.assinatura : 'papel';
    const campo = (rotulo, v) => v || modo === 'papel' ? `${rotulo}: ${v || VAZIO}` : '';

    const nova = () => { pdf.addPage(); y = 56; };
    const cabe = h => { if (y + h > chao) nova(); };
    const texto = (t, { x = M, f = 'r', size = 10, color = GRAFITE, depois = 4 } = {}) => {
      for (const l of pdf.quebrar(t, f, size, M + util - x)) { cabe(0); pdf.text(l, x, y, { f, size, color }); y += size + 4; }
      y += depois;
    };
    const clausula = (n, titulo) => {
      cabe(52); y += 8;
      pdf.text(`CLÁUSULA ${n}ª – ${titulo}`, M, y, { f: 'b', size: 10, color: AZUL });
      pdf.line(M, y + 6, W - M, y + 6, LINHA, .8);
      y += 22;
    };
    const item = (n, t) => { cabe(14); pdf.text(n, M, y, { f: 'm', size: 10, color: AZUL }); texto(t, { x: M + 26 }); };

    /* cabeçalho */
    pdf.image(logo, M, 32, 130, 130 * logo.h / logo.w);
    pdf.text('CONTRATO', W - M, 56, { f: 'b', size: 20, color: AZUL, align: 'right' });
    pdf.text('de prestação de serviços de arquitetura', W - M, 72, { size: 10, color: CINZA, align: 'right' });
    pdf.text('Nº ' + num, W - M, 90, { f: 'm', size: 12, color: LARANJA_ESCURO, align: 'right' });
    pdf.line(M, 112, W - M, 112, AZUL, 1.2);
    y = 130;

    /* partes */
    const parte = (papel, nome, dados) => {
      const linhas = dados.flatMap(t => pdf.quebrar(t, 'r', 9.5, util - 24));
      const titulos = pdf.quebrar(nome, 'b', 11, util - 24), extra = (titulos.length - 1) * 14;
      const alto = 36 + extra + linhas.length * 13;
      cabe(alto);
      pdf.rect(M, y, util, alto, { fill: AREIA });
      pdf.text(papel, M + 12, y + 15, { f: 'b', size: 8.5, color: AZUL });
      titulos.forEach((t, i) => pdf.text(t, M + 12, y + 30 + i * 14, { f: 'b', size: 11 }));
      linhas.forEach((t, i) => pdf.text(t, M + 12, y + 44 + extra + i * 13, { size: 9.5 }));
      y += alto + 6;
    };
    parte('CONTRATADO', emitente.nome, [
      [emitente.registro, campo('CPF/CNPJ', emitente.doc)].filter(Boolean).join(' · '),
      campo('Endereço', emitente.endereco),
      [emitente.telefone && 'WhatsApp: ' + emitente.telefone, emitente.email && 'E-mail: ' + emitente.email].filter(Boolean).join(' · '),
    ].filter(Boolean));
    parte('CONTRATANTE', cliente.nome, [campo('CPF/CNPJ', cliente.doc), campo('Endereço', c.endereco)].filter(Boolean));
    y += 6;
    texto('As partes acima ajustam a prestação dos serviços descritos neste contrato, nas condições a seguir.');

    clausula(1, 'OBJETO');
    const servicos = doc.itens.map(i => i.desc.replace(/[.;]+$/, '')).join('; ');
    item('1.1', `Prestação dos serviços de: ${servicos}.`);
    item('1.2', `Projeto / local da obra: ${doc.projeto || VAZIO}.`);
    item('1.3', `Etapas incluídas: ${Object.keys(ETAPAS).filter(k => c.etapas.includes(k)).map(k => ETAPAS[k]).join('; ')}.`);
    const fora = ['projetos complementares (estrutural, elétrico, hidrossanitário e outros)',
      c.etapas.includes('ao') ? 'execução da obra' : 'acompanhamento e execução da obra', 'taxas da prefeitura, de cartório e de outros órgãos'];
    item('1.4', `Não estão incluídos, salvo acordo por escrito: ${fora.join('; ')}.`);
    if (doc.obs) item('1.5', `Observações: ${doc.obs}`);

    clausula(2, 'HONORÁRIOS E PAGAMENTO');
    item('2.1', `Pelos serviços, o CONTRATANTE pagará ${VALORES.reais(soma)} (${VALORES.extenso(soma).toLowerCase()}), ${parcelas.length > 1 ? 'assim divididos' : 'em parcela única'}:`);
    const col = [M + 26, M + 92, M + 196];
    cabe(20 + Math.min(parcelas.length, 3) * 16);
    pdf.text('PARCELA', col[0], y, { f: 'b', size: 8.5, color: AZUL });
    pdf.text('VALOR', col[1], y, { f: 'b', size: 8.5, color: AZUL });
    pdf.text('QUANDO', col[2], y, { f: 'b', size: 8.5, color: AZUL });
    pdf.line(col[0], y + 5, W - M, y + 5, AZUL, .8);
    y += 19;
    parcelas.forEach((x, i) => {
      const quando = pdf.quebrar(x.q, 'r', 10, W - M - col[2]);
      cabe(quando.length * 13);
      pdf.text(`${i + 1}ª (${x.p}%)`, col[0], y, { size: 10 });
      pdf.text(VALORES.reais(valores[i]), col[1], y, { f: 'm', size: 10 });
      quando.forEach((l, k) => pdf.text(l, col[2], y + k * 13, { size: 10 }));
      y += quando.length * 13;
      pdf.line(col[0], y - 7, W - M, y - 7, LINHA, .6);
      y += 7;
    });
    y += 4;
    item('2.2', `Os serviços começam após o pagamento da ${parcelas.length > 1 ? '1ª parcela' : 'parcela'}.`);
    item('2.3', 'O atraso gera multa de 2%, juros de 1% ao mês e correção monetária pelo IPCA. Passados 15 dias, o CONTRATADO pode suspender os serviços até a regularização.');
    item('2.4', 'Os arquivos finais são entregues após o pagamento da última parcela.');
    const chave = doc.pix && PIX.chave(emitente.pixTipo, emitente.pixChave);
    if (chave) item('2.5', `Pagamento por Pix, chave (${PIX.TIPOS[emitente.pixTipo]}): ${chave}, em nome de ${emitente.pixNome || emitente.nome}.`);

    clausula(3, 'PRAZOS E APROVAÇÕES');
    item('3.1', `Prazo estimado: ${c.prazo ? c.prazo + ' dias corridos' : 'a combinar por escrito'}, contados do pagamento da entrada e da entrega, pelo CONTRATANTE, das informações e documentos necessários.`);
    item('3.2', 'Cada etapa apresentada deve ser aprovada, ou ter os ajustes pedidos por escrito, em até 10 dias corridos. Sem resposta, o CONTRATADO enviará um aviso; passados mais 5 dias, a etapa é considerada aprovada.');
    const n = Number(c.rodadas) || 0;
    item('3.3', `${n ? `${n === 1 ? 'Está incluída 1 rodada' : `Estão incluídas até ${n} rodadas`} de ajustes por etapa. Ajustes além disso, alterações` : 'Alterações'} em etapa já aprovada e mudanças no programa são orçados à parte.`);
    item('3.4', 'O prazo fica suspenso enquanto se aguardam aprovação, documentos, pagamento em atraso ou resposta de órgão público.' +
      (c.etapas.includes('pl') ? ' A aprovação na prefeitura depende do órgão, cujo prazo e decisão o CONTRATADO não controla.' : ''));

    clausula(4, 'OBRIGAÇÕES');
    item('4.1', 'Do CONTRATADO: executar os serviços com zelo, conforme as normas técnicas e a legislação; registrar a responsabilidade técnica (RRT) no CAU; avisar sobre o que afete prazo ou custo; e guardar sigilo sobre as informações recebidas.');
    item('4.2', 'Do CONTRATANTE: fornecer documentos do imóvel e informações verdadeiras; analisar e responder nos prazos; e pagar nas datas combinadas.');

    clausula(5, 'DIREITOS AUTORAIS');
    item('5.1', 'O projeto é obra intelectual protegida pelas Leis nº 9.610/1998 e nº 12.378/2010. A autoria é do CONTRATADO.');
    item('5.2', 'Após a quitação, o CONTRATANTE pode usar o projeto para executar uma única obra, no local indicado. Repetir, ceder ou alterar o projeto depende de autorização escrita.');
    item('5.3', 'O CONTRATADO pode divulgar imagens do projeto em seu portfólio, sem identificar o CONTRATANTE nem o endereço.');

    clausula(6, 'ENCERRAMENTO');
    item('6.1', 'Qualquer das partes pode encerrar o contrato, avisando por escrito com 15 dias de antecedência.');
    item('6.2', 'São devidos os serviços realizados até a data do aviso, inclusive a parte feita da etapa em andamento. O que tiver sido pago além disso é devolvido.');
    item('6.3', 'Se o encerramento se der por descumprimento, quem descumpriu paga multa de 10% sobre o valor dos serviços ainda não executados.');

    /* última cláusula e assinaturas ficam juntas: a assinatura nunca vai sozinha para uma página */
    const forma = {
      papel: 'Este contrato é assinado em duas vias de igual teor, uma para cada parte, na presença de duas testemunhas.',
      govbr: 'As partes assinam este contrato eletronicamente, pelo gov.br ou por outra plataforma de assinatura eletrônica, e reconhecem essa forma como válida.',
      aceite: `O CONTRATANTE declara que leu e aceita este contrato ao responder por escrito, por WhatsApp ou e-mail, “ACEITO o Contrato Nº ${num}” e pagar a ${parcelas.length > 1 ? '1ª parcela' : 'parcela'}. As partes reconhecem esse aceite como válido.`,
    };
    const finais = [
      ['7.1', forma[modo]],
      ['7.2', 'Mensagens por WhatsApp e e-mail, nos contatos das partes, valem como comunicação escrita.'],
      ['7.3', `Fica eleito o foro da comarca de ${emitente.cidade || VAZIO} para resolver questões deste contrato.`],
    ];
    const linhasFinais = finais.reduce((s, [, t]) => s + pdf.quebrar(t, 'r', 10, util - 26).length, 0);
    const extraNome = (pdf.quebrar(cliente.nome, 'm', 9.5, (util - 30) / 2).length - 1) * 12;
    const blocoFinal = 40 + linhasFinais * 14 + 12 + (modo === 'papel' ? 215 : 195) + extraNome;
    cabe(blocoFinal);

    clausula(7, 'ACEITE, ASSINATURA E FORO');
    finais.forEach(([k, t]) => item(k, t));

    y += 12;
    pdf.text(`${cidade ? cidade + ', ' : ''}${VALORES.dataLonga(doc.data)}.`, W - M, y, { size: 10, align: 'right' });
    y += 68;
    const meia = (util - 30) / 2, esq = M + meia / 2, dir = W - M - meia / 2;
    const assinar = (cx, nome, papel) => {
      pdf.line(cx - meia / 2, y, cx + meia / 2, y, AZUL, .9);
      const linhas = pdf.quebrar(nome, 'm', 9.5, meia);
      linhas.forEach((t, i) => pdf.text(t, cx, y + 13 + i * 12, { f: 'm', size: 9.5, align: 'center' }));
      pdf.text(papel, cx, y + 13 + linhas.length * 12, { size: 9, color: CINZA, align: 'center' });
    };
    if (assinatura) { // vem antes da linha para o fundo branco não cobri-la
      const k = Math.min((meia - 20) / assinatura.w, 56 / assinatura.h);
      pdf.image(assinatura, esq - assinatura.w * k / 2, y - assinatura.h * k - 3, assinatura.w * k, assinatura.h * k);
    }
    assinar(esq, emitente.nome, 'CONTRATADO');
    if (modo !== 'aceite') assinar(dir, cliente.nome, 'CONTRATANTE');
    y += 44 + extraNome;

    if (modo === 'papel') {
      pdf.text('TESTEMUNHAS', M, y + 4, { f: 'b', size: 8.5, color: AZUL });
      y += 40;
      [M, W - M - meia].forEach(x => {
        pdf.line(x, y, x + meia, y, CINZA, .7);
        pdf.text('Nome:', x, y + 13, { size: 9, color: CINZA });
        pdf.text('CPF:', x, y + 27, { size: 9, color: CINZA });
      });
    } else {
      const como = modo === 'govbr'
        ? 'Como assinar: envie este PDF ao Portal de Assinatura Eletrônica do gov.br, com conta prata ou ouro, e devolva o arquivo assinado.'
        : `Para aceitar: responda “ACEITO o Contrato Nº ${num}”${emitente.telefone ? ' no WhatsApp ' + emitente.telefone : ''} e pague a ${parcelas.length > 1 ? '1ª parcela' : 'parcela'} (${VALORES.reais(valores[0])}).`;
      const linhas = pdf.quebrar(como, 'm', 9.5, util - 24);
      pdf.rect(M, y, util, linhas.length * 13 + 16, { fill: AREIA });
      linhas.forEach((l, i) => pdf.text(l, M + 12, y + 17 + i * 13, { f: 'm', size: 9.5, color: AZUL }));
    }

    /* rodapé, depois de saber quantas páginas são */
    pdf.paginas.forEach((pg, i) => {
      pdf.pg = pg;
      pdf.line(M, H - 40, W - M, H - 40, AZUL, .6);
      pdf.text('Contrato Nº ' + num, M, H - 24, { size: 8, color: CINZA });
      if (modo === 'papel') pdf.text('Rubricas: ________   ________', W / 2, H - 24, { size: 8, color: CINZA, align: 'center' });
      pdf.text(`Página ${i + 1} de ${pdf.paginas.length}`, W - M, H - 24, { size: 8, color: CINZA, align: 'right' });
    });

    return pdf.output();
  }

  return { gerar, arquivo, ETAPAS, ASSINATURAS, PADRAO, PARCELAS };
})();
