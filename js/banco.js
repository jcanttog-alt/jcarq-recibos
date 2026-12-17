'use strict';
/* Banco local (IndexedDB). Nada sai do aparelho. O nome é próprio: o app divide o endereço com o de levantamentos. */

const DB = (() => {
  let db;
  const open = () => db ? Promise.resolve(db) : new Promise((ok, no) => {
    const r = indexedDB.open('jcarq-recibos', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('docs', { keyPath: 'id' });
      r.result.createObjectStore('config', { keyPath: 'k' });
    };
    r.onblocked = () => no(new Error('Feche as outras abas do app e abra de novo.'));
    r.onsuccess = () => { db = r.result; db.onversionchange = () => { db.close(); db = null; }; ok(db); };
    r.onerror = () => no(r.error);
  });
  async function tx(lojas, modo, fn) {
    const d = await open();
    return new Promise((ok, no) => {
      const t = d.transaction(lojas, modo);
      const saida = {};
      fn(t, saida);
      t.oncomplete = () => ok(saida.valor);
      t.onerror = t.onabort = () => no(t.error || new Error('Não foi possível gravar.'));
    });
  }
  const um = (loja, modo, fn) => tx(loja, modo, (t, s) => { const r = fn(t.objectStore(loja)); r.onsuccess = () => s.valor = r.result; });

  const maior = (docs, tipo) => docs.reduce((m, d) => d.tipo === tipo ? Math.max(m, d.numero) : m, 0);

  return {
    get: (loja, k) => um(loja, 'readonly', o => o.get(k)),
    all: loja => um(loja, 'readonly', o => o.getAll()),
    put: (loja, v) => um(loja, 'readwrite', o => o.put(v)),
    del: (loja, k) => um(loja, 'readwrite', o => o.delete(k)),
    maior,
    /* Numera e grava numa única transação: o número não se repete nem com o app aberto duas vezes. */
    emitir: doc => tx(['docs', 'config'], 'readwrite', (t, saida) => {
      const docs = t.objectStore('docs'), config = t.objectStore('config');
      const todos = docs.getAll(), cont = config.get('contador');
      cont.onsuccess = () => {
        const c = cont.result || { k: 'contador' };
        const numero = Math.max(c[doc.tipo] || 1, maior(todos.result, doc.tipo) + 1);
        const novo = { ...doc, numero };
        docs.put(novo);
        config.put({ ...c, [doc.tipo]: numero + 1 });
        saida.valor = novo;
      };
    }),
  };
})();
