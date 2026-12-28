// Avante Lab: símbolo de cada operação, centro de custo e conta em "Mais filtros".
// O nome escolhe o símbolo pela mesma regra das tabelas (telas.js). Só visual: não muda opções, valores nem consultas.
(() => {
  const ALVO = '.aerp-finance-optional .aerp-picker select:is([name=category_id], [name=cost_center_id], [name=account_id])';
  const CORES = { azul: 1, verde: 1, coral: 1, ambar: 1, violeta: 1 }, PARTES = ['--simbolo', '--tom', '--forte', '--banco'];
  const imagem = miolo => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="#000" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">' + miolo + '</svg>') + '")';
  const inicial = nome => { const l = (nome.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase().replace(/[<&]/g, ''); return '<text x="24" y="38" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-weight="700" font-size="38" fill="#000" stroke="none">' + l + '</text>'; };
  function vestir(o) {
    const nome = o.textContent, achado = window.labAssunto?.(nome), traco = achado && window.labGlifo?.(achado[0]), cor = traco && CORES[achado[1]] ? achado[1] : 'violeta';
    o.style.setProperty('--simbolo', imagem(traco || inicial(nome))); o.style.setProperty('--tom', `var(--fin-${cor})`); o.style.setProperty('--forte', `var(--fin-${cor}-forte)`);
  }
  // O sistema já sabe o banco de cada conta e o desenha ao lado do campo. Pergunta por ele sem disparar "change", então nada é consultado.
  function bancos(s, novas) {
    const marca = s.closest('.aerp-bank-select')?.querySelector('.aerp-bank-select-mark'); if (!marca) return;
    const antes = s.value, desenhar = () => s.dispatchEvent(new Event('aerp-bank-identity'));
    for (const o of novas) { s.value = o.value; desenhar(); const img = marca.querySelector('img'); if (img) { o.dataset.banco = '1'; o.style.setProperty('--banco', `url("${img.src}")`); } else { o.style.setProperty('--simbolo', imagem(window.labGlifo?.('bank') || inicial(o.textContent))); o.style.setProperty('--tom', 'var(--fin-azul)'); o.style.setProperty('--forte', 'var(--fin-azul-forte)'); } }
    s.value = antes; desenhar();
  }
  function escolhida(s) { // o campo fechado mostra o mesmo símbolo da opção escolhida
    const o = s.selectedOptions[0]; for (const p of PARTES) { const v = o?.style.getPropertyValue(p) || ''; if (s.style.getPropertyValue(p) !== v) v ? s.style.setProperty(p, v) : s.style.removeProperty(p); }
    s.toggleAttribute('data-banco', !!o?.dataset.banco);
  }
  function aplicar() {
    for (const s of document.querySelectorAll(ALVO)) {
      const novas = [...s.options].filter(o => o.value !== '0' && !o.dataset.visual); for (const o of novas) { o.dataset.visual = '1'; if (s.name !== 'account_id') vestir(o); }
      if (novas.length && s.name === 'account_id') bancos(s, novas); escolhida(s);
    }
  }
  let pedido = false; const agendar = () => { if (pedido) return; pedido = true; queueMicrotask(() => { pedido = false; aplicar(); }); };
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true }); document.addEventListener('change', agendar); agendar();
})();
