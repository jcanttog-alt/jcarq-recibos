'use strict';
/* Pix estático ("copia e cola"), conforme o Manual do BR Code e o Manual de Iniciação do Pix (Banco Central). */

const PIX = (() => {
  const TIPOS = { cpf: 'CPF', cnpj: 'CNPJ', telefone: 'Celular', email: 'E-mail', aleatoria: 'Chave aleatória' };

  /* O tipo é escolhido por quem cadastra: onze dígitos tanto podem ser CPF quanto celular. */
  function chave(tipo, valor) {
    const t = String(valor ?? '').trim(), dig = t.replace(/\D/g, '');
    if (tipo === 'cpf') return /^[\d.\-\s]+$/.test(t) && dig.length === 11 ? dig : null;
    if (tipo === 'cnpj') { const c = t.toUpperCase().replace(/[.\-\/\s]/g, ''); return /^[0-9A-Z]{12}\d{2}$/.test(c) ? c : null; }
    if (tipo === 'telefone') {
      if (!/^[+\d()\-\s.]+$/.test(t)) return null;
      const n = t.startsWith('+') ? dig : dig.length === 10 || dig.length === 11 ? '55' + dig : dig;
      return /^55\d{10,11}$/.test(n) ? '+' + n : null;
    }
    if (tipo === 'email') { const e = t.toLowerCase(); return e.length <= 77 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && /^[\x21-\x7e]+$/.test(e) ? e : null; }
    if (tipo === 'aleatoria') { const u = t.toLowerCase(); return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(u) ? u : null; }
    return null;
  }

  const ascii = (s, max) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .,\-]/g, ' ').replace(/ +/g, ' ').trim().slice(0, max).trim();

  function crc16(s) {
    let c = 0xffff;
    for (let i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (let k = 0; k < 8; k++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff;
    }
    return c.toString(16).toUpperCase().padStart(4, '0');
  }

  const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;

  /* Monta o texto a partir de dados já normalizados. */
  function montar({ chave: k, nome, cidade, centavos = 0, txid = '***' }) {
    const corpo = tlv('00', '01')
      + tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', k))
      + tlv('52', '0000') + tlv('53', '986')
      + (centavos > 0 ? tlv('54', (centavos / 100).toFixed(2)) : '')
      + tlv('58', 'BR') + tlv('59', nome) + tlv('60', cidade)
      + tlv('62', tlv('05', txid)) + '6304';
    return corpo + crc16(corpo);
  }

  /* Devolve { texto, chave } ou { erro } para os dados do cadastro. */
  function payload(dados, centavos) {
    const k = chave(dados.pixTipo, dados.pixChave);
    if (!k) return { erro: 'Confira a chave Pix em Meus dados: ela não combina com o tipo escolhido.' };
    const nome = ascii(dados.pixNome || dados.nome, 25), cidade = ascii(String(dados.cidade || '').split(/\s*[-\/,]\s*/)[0], 15);
    if (!nome || !cidade) return { erro: 'Preencha o nome e a cidade em Meus dados para gerar o Pix.' };
    return { texto: montar({ chave: k, nome, cidade, centavos }), chave: k, nome };
  }

  return { TIPOS, chave, ascii, crc16, montar, payload };
})();

if (typeof module !== 'undefined') module.exports = PIX;
