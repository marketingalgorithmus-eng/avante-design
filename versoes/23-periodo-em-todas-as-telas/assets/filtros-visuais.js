// Avante Lab: símbolo de cada operação, centro de custo e conta em "Mais filtros".
// O nome escolhe o símbolo pela mesma regra das tabelas (telas.js). Só visual: não muda opções, valores nem consultas.
(() => {
  const ALVO = '.aerp-finance-optional .aerp-picker select:is([name=category_id], [name=cost_center_id], [name=account_id]), .aerp-bank-filters select[name=account_id]';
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
    for (const o of novas) { s.value = o.value; desenhar(); const img = marca.querySelector('img'); if (img) { o.dataset.banco = '1'; o.style.setProperty('--banco', `url("${img.src}")`); } else { o.style.setProperty('--simbolo', imagem(window.labGlifo?.(/caixa(?! econ)|dinheiro|cofre/i.test(o.textContent) ? 'cash' : 'bank') || inicial(o.textContent))); o.style.setProperty('--tom', 'var(--fin-azul)'); o.style.setProperty('--forte', 'var(--fin-azul-forte)'); } }
    s.value = antes; desenhar();
  }
  function escolhida(s) { // o campo fechado mostra o mesmo símbolo da opção escolhida
    const o = s.selectedOptions[0]; for (const p of PARTES) { const v = o?.style.getPropertyValue(p) || ''; if (s.style.getPropertyValue(p) !== v) v ? s.style.setProperty(p, v) : s.style.removeProperty(p); }
    s.toggleAttribute('data-banco', !!o?.dataset.banco);
  }
  /* Busca sempre aberta: mostra as opções enquanto digita; escolher já filtra (o "change" original faz a consulta).
     Procura nas opções carregadas. Só com 100 ou mais (o limite de uma página) pergunta ao sistema, pelo botão "Buscar" original. */
  const limpo = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), PAGINA = 100, NOMES = { category_id: 'operação', cost_center_id: 'centro de custo', account_id: 'conta' };
  let serie = 0;
  function buscar(s) {
    const mais = s.closest('.aerp-picker')?.querySelector('.aerp-picker-more'), campo = mais?.querySelector('input'), [botao] = mais?.querySelectorAll('button') || []; if (!campo || !botao || mais.dataset.fvBusca) return;
    mais.dataset.fvBusca = '1'; mais.open = true; campo.placeholder = 'Buscar ' + NOMES[s.name];
    const lista = document.createElement('div'), id = 'fv-busca-' + ++serie; lista.className = 'fv-lista'; lista.id = id; lista.setAttribute('role', 'listbox'); lista.setAttribute('aria-label', campo.getAttribute('aria-label')); lista.popover = 'manual'; campo.parentElement.append(lista);
    for (const [k, v] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-expanded', 'false'], ['aria-controls', id], ['autocomplete', 'off']]) campo.setAttribute(k, v);
    let achadas = [], atual = 0, espera, doSistema = false;
    const aberta = () => lista.matches(':popover-open');
    const fechar = () => { if (aberta()) lista.hidePopover(); campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant'); };
    const posicionar = () => { const r = campo.getBoundingClientRect(), abaixo = innerHeight - r.bottom - 14, cima = abaixo < 220 && r.top > abaixo; lista.style.left = r.left + 'px'; lista.style.width = r.width + 'px'; lista.style.maxHeight = Math.min(330, cima ? r.top - 14 : abaixo) + 'px'; lista.style.top = cima ? 'auto' : r.bottom + 6 + 'px'; lista.style.bottom = cima ? innerHeight - r.top + 6 + 'px' : 'auto'; };
    const marcar = n => { atual = n; [...lista.children].forEach((e, i) => { if (e.role !== 'option') return; e.setAttribute('aria-selected', String(i === n)); if (i === n) { campo.setAttribute('aria-activedescendant', e.id); e.scrollIntoView({ block: 'nearest' }); } }); };
    const escolher = o => { clearTimeout(espera); campo.value = ''; fechar(); if (s.value !== o.value) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } };
    const perguntar = texto => { clearTimeout(espera); espera = setTimeout(() => { doSistema = !!texto; botao.click(); }, 450); };
    function mostrar() {
      const t = limpo(campo.value.trim()); if (!t) { fechar(); if (doSistema) perguntar(''); return; }
      const todas = [...s.options].filter(o => o.value !== '0'); achadas = todas.filter(o => limpo(o.text).includes(t)).sort((a, b) => limpo(b.text).startsWith(t) - limpo(a.text).startsWith(t)).slice(0, 30);
      if (doSistema || todas.length >= PAGINA) { if (campo.value !== campo.dataset.pedido) { campo.dataset.pedido = campo.value; perguntar(t); } }
      lista.replaceChildren(...achadas.map((o, i) => {
        const e = document.createElement('div'); e.id = id + '-' + i; e.role = 'option'; e.className = 'fv-opcao'; e.style.cssText = o.style.cssText; if (o.dataset.banco) e.dataset.banco = '1';
        const n = document.createElement('span'), p = limpo(o.text).indexOf(t), igual = limpo(o.text).length === o.text.length; // destaca o trecho digitado
        if (igual) { const m = document.createElement('mark'); m.textContent = o.text.slice(p, p + t.length); n.append(o.text.slice(0, p), m, o.text.slice(p + t.length)); } else n.textContent = o.text;
        e.append(n); e.addEventListener('pointerdown', x => x.preventDefault()); e.addEventListener('click', () => escolher(o)); e.addEventListener('pointermove', () => { if (atual !== i) marcar(i); }); return e;
      }));
      if (!achadas.length) { const v = document.createElement('p'); v.className = 'fv-vazio'; v.setAttribute('role', 'status'); v.textContent = todas.length >= PAGINA ? 'Procurando…' : 'Nada com esse nome.'; lista.append(v); }
      if (!aberta()) lista.showPopover(); campo.setAttribute('aria-expanded', 'true'); posicionar(); if (achadas.length) marcar(0);
    }
    campo.addEventListener('input', mostrar); campo.addEventListener('focus', () => { if (campo.value.trim()) mostrar(); }); campo.addEventListener('blur', fechar);
    campo.addEventListener('keydown', e => {
      if (e.isComposing) return; const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); if (aberta() && achadas[atual]) escolher(achadas[atual]); }
      else if (e.key === 'Escape' && campo.value) { e.preventDefault(); e.stopPropagation(); campo.value = ''; mostrar(); }
      else if (passo && aberta() && achadas.length) { e.preventDefault(); marcar((atual + passo + achadas.length) % achadas.length); }
    }, true);
    const seguir = () => { if (aberta()) campo.isConnected ? posicionar() : fechar(); }; const fora = new AbortController();
    for (const ev of ['scroll', 'resize']) addEventListener(ev, () => campo.isConnected ? seguir() : fora.abort(), { capture: true, passive: true, signal: fora.signal });
    // o sistema trouxe opções novas: atualiza a lista aberta depois que elas ganham símbolo
    new MutationObserver(() => setTimeout(() => { if (document.activeElement === campo && campo.value.trim()) mostrar(); })).observe(s, { childList: true });
  }
  function aplicar() {
    for (const s of document.querySelectorAll(ALVO)) {
      const novas = [...s.options].filter(o => o.value !== '0' && !o.dataset.visual); for (const o of novas) { o.dataset.visual = '1'; if (s.name !== 'account_id') vestir(o); }
      if (novas.length && s.name === 'account_id') bancos(s, novas); escolhida(s); buscar(s);
    }
  }
  let pedido = false; const agendar = () => { if (pedido) return; pedido = true; queueMicrotask(() => { pedido = false; aplicar(); }); };
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true }); document.addEventListener('change', agendar); agendar();
})();
