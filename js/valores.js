'use strict';
/* Dinheiro (sempre em centavos inteiros), valor por extenso, CPF/CNPJ e datas. */

const VALORES = (() => {
  const MAXIMO = 99999999999; // R$ 999.999.999,99

  /* Máscara de caixa registradora: os dígitos entram pela direita, então "1500" vira 15,00 à vista. */
  const centavos = texto => Math.min(Number(String(texto ?? '').replace(/\D/g, '').slice(0, 11)) || 0, MAXIMO);
  const numero = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const reais = c => 'R$\u00a0' + numero(c); // espaço não separável: o valor não quebra de linha

  const UNI = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const CEN = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

  function ate999(n) {
    if (n === 100) return 'cem';
    const partes = [];
    if (n >= 100) partes.push(CEN[Math.floor(n / 100)]);
    const r = n % 100;
    if (r >= 20) { partes.push(DEZ[Math.floor(r / 10)]); if (r % 10) partes.push(UNI[r % 10]); }
    else if (r) partes.push(UNI[r]);
    return partes.join(' e ');
  }

  function inteiro(n) {
    const grupos = [[Math.floor(n / 1e6), v => ate999(v) + (v === 1 ? ' milhão' : ' milhões')],
      [Math.floor(n / 1000) % 1000, v => v === 1 ? 'mil' : ate999(v) + ' mil'],
      [n % 1000, ate999]].filter(g => g[0]);
    return grupos.reduce((txt, [v, escreve], i) =>
      txt + (i ? (v < 100 || v % 100 === 0 ? ' e ' : ', ') : '') + escreve(v), '');
  }

  function extenso(c) {
    if (!c) return '';
    const r = Math.floor(c / 100), cent = c % 100, partes = [];
    if (r) partes.push(inteiro(r) + (r % 1e6 === 0 ? ' de reais' : r === 1 ? ' real' : ' reais'));
    if (cent) partes.push(ate999(cent) + (cent === 1 ? ' centavo' : ' centavos'));
    const t = partes.join(' e ');
    return t[0].toUpperCase() + t.slice(1);
  }

  /* Divide em parcelas pelos percentuais. O centavo que sobra fica na última: a soma fecha com o total. */
  function dividir(total, pcts) {
    const partes = pcts.slice(0, -1).map(p => Math.floor(total * p / 100));
    return pcts.length ? [...partes, total - partes.reduce((s, v) => s + v, 0)] : [];
  }

  /* CPF e CNPJ. O CNPJ novo pode ter letras; a conta usa o código do caractere menos 48. */
  const limpo = s => String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 14);
  function formatarDoc(s) {
    const t = limpo(s);
    if (!t) return '';
    const cpf = t.length <= 11 && /^\d+$/.test(t);
    const cortes = cpf ? [[3, '.'], [6, '.'], [9, '-']] : [[2, '.'], [5, '.'], [8, '/'], [12, '-']];
    let out = '';
    for (let i = 0; i < t.length; i++) out += (cortes.find(c => c[0] === i)?.[1] || '') + t[i];
    return out;
  }
  const dv = (s, pesos) => {
    const r = pesos.reduce((soma, p, i) => soma + p * (s.charCodeAt(i) - 48), 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  function docValido(s) {
    const t = limpo(s);
    if (/^\d{11}$/.test(t)) {
      if (/^(\d)\1{10}$/.test(t)) return false;
      const p = n => Array.from({ length: n }, (_, i) => n + 1 - i);
      return dv(t, p(9)) === +t[9] && dv(t, p(10)) === +t[10];
    }
    if (/^[0-9A-Z]{12}\d{2}$/.test(t)) {
      if (/^(\d)\1{13}$/.test(t)) return false;
      const p = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      return dv(t, p.slice(1)) === +t[12] && dv(t, p) === +t[13];
    }
    return false;
  }

  /* Datas como texto AAAA-MM-DD, no fuso do aparelho. */
  const hoje = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dataCurta = iso => String(iso || '').split('-').reverse().join('/');
  const dataLonga = iso => { const [a, m, d] = String(iso).split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };
  const mesNome = am => { const [a, m] = am.split('-').map(Number); return MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1) + ' de ' + a; };
  const somaMes = (am, n) => { const [a, m] = am.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

  return { MAXIMO, dividir, centavos, numero, reais, extenso, limpo, formatarDoc, docValido, hoje, dataCurta, dataLonga, mesNome, somaMes };
})();

if (typeof module !== 'undefined') module.exports = VALORES;
