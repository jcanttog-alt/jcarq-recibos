'use strict';
/* Codificador de QR Code (ISO/IEC 18004): modo byte, correção de erro nível M, versões 1 a 20.
   Conferido com o leitor quirc em tools/testes.js. */

const QR = (() => {
  const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  const BLOCOS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];

  const modulosBrutos = v => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return Math.floor(r / 8);
  };
  const bytesDeDados = v => modulosBrutos(v) - ECC[v - 1] * BLOCOS[v - 1];

  /* Reed-Solomon em GF(256), polinômio 0x11D. */
  const mul = (x, y) => {
    let z = 0;
    for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
    return z;
  };
  function divisor(grau) {
    const r = new Array(grau).fill(0);
    r[grau - 1] = 1;
    let raiz = 1;
    for (let i = 0; i < grau; i++) {
      for (let j = 0; j < grau; j++) { r[j] = mul(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; }
      raiz = mul(raiz, 2);
    }
    return r;
  }
  function resto(dados, div) {
    const r = div.map(() => 0);
    for (const b of dados) {
      const f = b ^ r.shift();
      r.push(0);
      div.forEach((c, i) => r[i] ^= mul(c, f));
    }
    return r;
  }

  function codigos(bytes, v) {
    const bits = [];
    const por = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    por(4, 4);
    por(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(b => por(b, 8));
    const cap = bytesDeDados(v) * 8;
    por(0, Math.min(4, cap - bits.length));
    por(0, (8 - bits.length % 8) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) por(p, 8);
    const dados = [];
    for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(''), 2));

    const nb = BLOCOS[v - 1], ecc = ECC[v - 1], bruto = modulosBrutos(v);
    const curtos = nb - bruto % nb, tam = Math.floor(bruto / nb), div = divisor(ecc), blocos = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = dados.slice(k, k += tam - ecc + (i < curtos ? 0 : 1));
      blocos.push({ d, e: resto(d, div) });
    }
    const out = [];
    for (let i = 0; i <= tam - ecc; i++) blocos.forEach(b => i < b.d.length && out.push(b.d[i]));
    for (let i = 0; i < ecc; i++) blocos.forEach(b => out.push(b.e[i]));
    return out;
  }

  function alinhamentos(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, passo = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6];
    for (let pos = v * 4 + 10; r.length < n; pos -= passo) r.splice(1, 0, pos);
    return r;
  }

  const MASCARAS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3,
    (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];

  function penalidade(m) {
    const n = m.length;
    let p = 0, pretos = 0;
    const linhas = [...m.map(l => l.join('')), ...m.map((_, x) => m.map(l => l[x]).join(''))];
    for (const l of linhas) {
      for (const s of l.match(/0{5,}|1{5,}/g) || []) p += s.length - 2;
      const q = '0000' + l + '0000';
      for (let i = q.indexOf('1011101'); i >= 0; i = q.indexOf('1011101', i + 1))
        if (q.slice(i - 4, i) === '0000' || q.slice(i + 7, i + 11) === '0000') p += 40;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      pretos += m[y][x];
      if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    }
    return p + (Math.ceil(Math.abs(pretos * 20 - n * n * 10) / (n * n)) - 1) * 10;
  }

  /* Devolve a matriz [linha][coluna] de 0 e 1, sem a margem branca. */
  function matriz(texto) {
    const bytes = [...new TextEncoder().encode(texto)];
    let v = 1;
    while (v <= 20 && bytes.length > Math.floor((bytesDeDados(v) * 8 - 4 - (v < 10 ? 8 : 16)) / 8)) v++;
    if (v > 20) throw new Error('Texto longo demais para o QR Code.');
    const n = v * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(0));
    const fixo = Array.from({ length: n }, () => new Array(n).fill(false));
    const por = (x, y, escuro) => { m[y][x] = escuro ? 1 : 0; fixo[y][x] = true; };

    for (let i = 0; i < n; i++) { por(6, i, i % 2 === 0); por(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) por(x, y, d !== 2 && d !== 4);
      }
    const al = alinhamentos(v), u = al.length - 1;
    al.forEach((cx, i) => al.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === u) || (i === u && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) por(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    function formato(mascara) {
      let r = mascara; // nível M = 00
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const bits = ((mascara << 10) | r) ^ 0x5412, b = i => (bits >>> i) & 1;
      for (let i = 0; i <= 5; i++) por(8, i, b(i));
      por(8, 7, b(6)); por(8, 8, b(7)); por(7, 8, b(8));
      for (let i = 9; i < 15; i++) por(14 - i, 8, b(i));
      for (let i = 0; i < 8; i++) por(n - 1 - i, 8, b(i));
      for (let i = 8; i < 15; i++) por(8, n - 15 + i, b(i));
      por(8, n - 8, 1);
    }
    formato(0);
    if (v >= 7) {
      let r = v;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const bits = (v << 12) | r;
      for (let i = 0; i < 18; i++) {
        const b = (bits >>> i) & 1, a = n - 11 + i % 3, c = Math.floor(i / 3);
        por(a, c, b); por(c, a, b);
      }
    }
    const cw = codigos(bytes, v);
    let i = 0;
    for (let dir = n - 1; dir >= 1; dir -= 2) {
      if (dir === 6) dir = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = dir - j, y = ((dir + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fixo[y][x] && i < cw.length * 8) { m[y][x] = (cw[i >>> 3] >>> (7 - (i & 7))) & 1; i++; }
      }
    }
    const aplicar = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y][x] && MASCARAS[k](x, y) === 0) m[y][x] ^= 1; };
    let melhor = 0, menor = Infinity;
    for (let k = 0; k < 8; k++) {
      aplicar(k); formato(k);
      const p = penalidade(m);
      if (p < menor) { menor = p; melhor = k; }
      aplicar(k);
    }
    aplicar(melhor); formato(melhor);
    return m;
  }

  return { matriz };
})();

if (typeof module !== 'undefined') module.exports = QR;
