// Avante Lab: Grupo Empresarial. Dá a cor de cada cartão pelo assunto; não muda dados nem regras.
(() => {
  const CORES = [[/em aberto|vencid|a conferir|diferen[çc]a/i, 'ambar'], [/entradas?|quitado|conferidos|receb/i, 'verde'], [/sa[ií]das?|pago/i, 'coral'], [/saldo|resultado|valor/i, 'azul']];
  const marcar = () => {
    if (!document.querySelector('#aerp-app.is-group-context')) return;
    for (const c of document.querySelectorAll('.aerp-group-indicators > article, .aerp-group-finance-content .aerp-metric')) {
      const t = (c.querySelector('span') || c).textContent, cor = CORES.find(([r]) => r.test(t))?.[1] || 'violeta';
      if (c.dataset.grupoCor !== cor) c.dataset.grupoCor = cor;
    }
  };
  new MutationObserver(marcar).observe(document.documentElement, { childList: true, subtree: true }); marcar();
})();
