// Avante Lab: símbolo de cada operação, centro de custo, conta e forma de pagamento, nos filtros e nos formulários.
// O nome escolhe o símbolo pela mesma regra das tabelas (telas.js). Só visual: não muda opções, valores nem consultas.
(() => {
  const ALVO = '.aerp-finance-optional .aerp-picker select:is([name=category_id], [name=cost_center_id], [name=account_id]), .aerp-bank-filters select[name=account_id], .aerp-finance-filter-main .aerp-picker select[name=account_id], dialog .aerp-form select:is([name=category_id], [name=cost_center_id], [name=account_id], [name=payment_method], [name=contract_register_id]):not([hidden], [multiple], [size])';
  const CORES = { azul: 1, verde: 1, coral: 1, ambar: 1, violeta: 1 }, PARTES = ['--simbolo', '--tom', '--forte', '--banco'];
  const imagem = miolo => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="#000" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">' + miolo + '</svg>') + '")';
  const inicial = nome => { const l = (nome.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase().replace(/[<&]/g, ''); return '<text x="24" y="38" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-weight="700" font-size="38" fill="#000" stroke="none">' + l + '</text>'; };
  function vestir(o) {
    const nome = o.textContent, achado = window.labAssunto?.(nome), traco = achado && window.labGlifo?.(achado[0]), cor = traco && CORES[achado[1]] ? achado[1] : 'violeta';
    o.style.setProperty('--simbolo', imagem(traco || inicial(nome))); o.style.setProperty('--tom', `var(--fin-${cor})`); o.style.setProperty('--forte', `var(--fin-${cor}-forte)`);
  }
  const pintar = (o, miolo, cor) => { o.style.setProperty('--simbolo', imagem(miolo)); o.style.setProperty('--tom', cor === 'neutro' ? 'var(--cor-neutro-fundo)' : `var(--fin-${cor})`); o.style.setProperty('--forte', cor === 'neutro' ? 'var(--cor-neutro)' : `var(--fin-${cor}-forte)`); };
  const PIX = '<path d="M24 6l18 18-18 18L6 24z"/><path d="M15 15c5 0 5 9 9 9s4-9 9-9M15 33c5 0 5-9 9-9s4 9 9 9"/>', TROCA = '<path d="M8 17h30l-8-8M40 31H10l8 8"/>', VAZIO = '<circle cx="24" cy="24" r="16" stroke-dasharray="6 7"/>';
  const FORMAS = { pix: [PIX, 'verde'], boleto: ['bill', 'ambar'], cash: ['cash', 'verde'], transfer: [TROCA, 'azul'], debit: ['card', 'azul'], credit: ['card', 'violeta'], card: ['card', 'azul'], direct_debit: ['bank', 'azul'], other: ['coins', 'ambar'] };
  function vestirForm(o, s) { // formulários: "Selecione", "A definir" e "Sem vínculo" ficam neutros, para dar para ver o que falta
    if (!o.value || o.value === '0') return pintar(o, VAZIO, 'neutro');
    if (s.name === 'payment_method') { const f = FORMAS[o.value]; return f ? pintar(o, f[0][0] === '<' ? f[0] : window.labGlifo?.(f[0]) || inicial(o.text), f[1]) : vestir(o); }
    if (s.name === 'contract_register_id') return pintar(o, window.labGlifo?.('contract') || inicial(o.text), 'violeta');
    if (s.name === 'account_id') return pintar(o, window.labGlifo?.('bank') || inicial(o.text), 'azul'); // com banco conhecido, bancos() troca pelo logotipo
    vestir(o);
  }
  // O sistema já sabe o banco de cada conta e o desenha ao lado do campo. Pergunta por ele sem disparar "change", então nada é consultado.
  function bancos(s, novas) {
    const marca = s.closest('.aerp-bank-select')?.querySelector('.aerp-bank-select-mark'); if (!marca) return;
    const antes = s.value, desenhar = () => s.dispatchEvent(new Event('aerp-bank-identity'));
    for (const o of novas) { s.value = o.value; desenhar(); const img = marca.querySelector('img'); if (img) { o.dataset.banco = '1'; o.style.setProperty('--banco', `url("${img.src}")`); } else { o.style.setProperty('--simbolo', imagem(window.labGlifo?.(/caixa(?! econ)|dinheiro|cofre/i.test(o.textContent) ? 'cash' : 'bank') || inicial(o.textContent))); o.style.setProperty('--tom', 'var(--fin-azul)'); o.style.setProperty('--forte', 'var(--fin-azul-forte)'); } }
    s.value = antes; desenhar();
  }
  function escolhida(s) {
    if (!s.dataset.visual) s.dataset.visual = '1'; // o campo fechado mostra o mesmo símbolo da opção escolhida
    const o = s.selectedOptions[0]; for (const p of PARTES) { const v = o?.style.getPropertyValue(p) || ''; if (s.style.getPropertyValue(p) !== v) v ? s.style.setProperty(p, v) : s.style.removeProperty(p); }
    s.toggleAttribute('data-banco', !!o?.dataset.banco);
  }
  /* Busca sempre aberta: mostra as opções enquanto digita; escolher já filtra (o "change" original faz a consulta).
     Procura nas opções carregadas. Com 30 ou mais (a menor página que as telas carregam) pode haver outras: pergunta ao sistema, pelo botão "Buscar" original. */
  const limpo = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), PAGINA = 30, POUCAS = 6, NOMES = { category_id: 'operação', cost_center_id: 'centro de custo', account_id: 'conta' };
  let serie = 0;
  function buscar(s) {
    const mais = s.closest('.aerp-picker')?.querySelector('.aerp-picker-more'), campo = mais?.querySelector('input'), [botao] = mais?.querySelectorAll('button') || []; if (!campo || !botao || mais.dataset.fvBusca) return;
    const n = [...s.options].filter(o => o.value !== '0').length; mais.dataset.fvBusca = n && n <= POUCAS && s.closest('dialog, .aerp-finance-filter-main') ? 'poucas' : '1'; mais.open = true; // formulário com poucas opções: a lista basta, a busca some
    campo.placeholder = 'Buscar ' + NOMES[s.name];
    const lista = document.createElement('div'), id = 'fv-busca-' + ++serie; lista.className = 'fv-lista'; lista.id = id; lista.setAttribute('role', 'listbox'); lista.setAttribute('aria-label', campo.getAttribute('aria-label')); lista.popover = 'manual'; campo.parentElement.append(lista);
    for (const [k, v] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-expanded', 'false'], ['aria-controls', id], ['autocomplete', 'off']]) campo.setAttribute(k, v);
    let achadas = [], atual = 0, espera, doSistema = false;
    const aberta = () => lista.matches(':popover-open');
    const fechar = () => { if (aberta()) lista.hidePopover(); campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant'); };
    const posicionar = () => { const r = campo.getBoundingClientRect(), abaixo = innerHeight - r.bottom - 14, cima = abaixo < 220 && r.top > abaixo; lista.style.left = r.left + 'px'; lista.style.width = r.width + 'px'; lista.style.maxHeight = Math.min(330, cima ? r.top - 14 : abaixo) + 'px'; lista.style.top = cima ? 'auto' : r.bottom + 6 + 'px'; lista.style.bottom = cima ? innerHeight - r.top + 6 + 'px' : 'auto'; };
    const marcar = n => { atual = n; [...lista.children].forEach((e, i) => { if (e.role !== 'option') return; e.setAttribute('aria-selected', String(i === n)); if (i === n) { campo.setAttribute('aria-activedescendant', e.id); e.scrollIntoView({ block: 'nearest' }); } }); };
    const escolher = o => { clearTimeout(espera); campo.value = ''; fechar(); if (s.value !== o.value) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } if (doSistema) { delete campo.dataset.pedido; perguntar(''); } }; // depois de buscar no sistema, traz a lista inteira de volta
    const perguntar = texto => { clearTimeout(espera); espera = setTimeout(() => { doSistema = !!texto; botao.click(); }, 450); };
    function mostrar() {
      const t = limpo(campo.value.trim()); if (!t) { fechar(); if (doSistema) { delete campo.dataset.pedido; perguntar(''); } return; }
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
      const form = !!s.closest('dialog .aerp-form'), novas = [...s.options].filter(o => (form || o.value !== '0') && !o.dataset.visual); for (const o of novas) { o.dataset.visual = '1'; if (form) vestirForm(o, s); else if (s.name !== 'account_id') vestir(o); }
      const contas = novas.filter(o => o.value && o.value !== '0'); if (contas.length && s.name === 'account_id') bancos(s, contas); escolhida(s); buscar(s);
    }
  }
  let pedido = false; const agendar = () => { if (pedido) return; pedido = true; queueMicrotask(() => { pedido = false; aplicar(); }); };
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true }); document.addEventListener('change', agendar); agendar();
})();
