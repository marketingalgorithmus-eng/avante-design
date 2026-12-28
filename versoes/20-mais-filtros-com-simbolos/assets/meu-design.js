// Avante Lab: marca as colunas de número (dinheiro, quantidade, %) para o design alinhar à direita.
(() => {
  const numero = /^[-–−+]?\s*(R\$)?\s*[-–−+]?\s*\d[\d.,]*\s*%?$/, vazio = /^(—|-|–)?$/;
  function marcar() {
    for (const t of document.querySelectorAll('#aerp-app table:not(.aerp-products-table table)')) {
      const ths = t.tHead?.rows[0]?.cells, linhas = [...(t.tBodies[0]?.rows || [])].filter(r => r.cells.length === ths?.length).slice(0, 60);
      if (!ths || !linhas.length) continue;
      [...ths].forEach((th, i) => {
        const textos = linhas.map(r => r.cells[i].querySelector('input,select,button') ? 'x' : r.cells[i].textContent.trim());
        const sim = textos.some(x => numero.test(x)) && textos.every(x => numero.test(x) || vazio.test(x));
        for (const c of [th, ...linhas.map(r => r.cells[i])]) if (c.classList.contains('lab-num') !== sim) c.classList.toggle('lab-num', sim);
      });
    }
  }
  let espera; const agendar = () => { clearTimeout(espera); espera = setTimeout(marcar, 60); };
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true }); agendar();
})();
