// Avante Lab: peças do visual novo. Só reorganiza o que o Avante já mostra; não muda dados nem regras.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], raiz = document.documentElement;
  const cria = (tag, classe, html) => { const e = document.createElement(tag); if (classe) e.className = classe; if (html != null) e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
  const classe = (e, c, sim) => { if (e.classList.contains(c) !== sim) e.classList.toggle(c, sim); };
  const ler = (k, p) => { try { return localStorage.getItem(k) || p; } catch { return p; } }, gravar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const PAPEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5"/></svg>';
  const CAIXA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16v12H4zM7 8l2-4h6l2 4M8 13h8"/></svg>';
  let visao = ler('lab-catalogo', 'blocos'); raiz.dataset.labPdv = 'venda';

  // Abas do topo: as telas da mesma área do menu
  function abas() {
    const app = $('#aerp-app'), esq = $('.aerp-topbar-left'); if (!app || !esq || app.dataset.workspace === 'pdv') return;
    const todos = $$('.aerp-sidebar-panel .aerp-nav-group.has-active a.aerp-nav-link'), i = todos.findIndex(a => a.classList.contains('is-active'));
    const links = i > 3 ? [...todos.slice(0, 2), todos[i]] : todos.slice(0, 4), mostra = i >= 0 && links.length > 1;
    let nav = $('.lab-abas'); classe(app, 'lab-tem-abas', mostra);
    if (!mostra) return nav?.remove();
    const chave = links.map(a => a.href + a.classList.contains('is-active')).join();
    if (nav?.dataset.chave === chave) return;
    nav?.remove(); nav = cria('nav', 'lab-abas'); nav.dataset.chave = chave; nav.setAttribute('aria-label', 'Telas desta área');
    for (const a of links) {
      const b = cria('a', 'lab-aba'); b.href = a.href; b.textContent = a.textContent.trim();
      if (a.classList.contains('is-active')) b.setAttribute('aria-current', 'page');
      b.onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); a.click(); };
      nav.append(b);
    }
    esq.after(nav);
    for (let n = links.length; n > 2 && nav.lastElementChild.offsetTop > nav.firstElementChild.offsetTop + 8; n--) [...nav.children].findLast(b => !b.hasAttribute('aria-current')).remove();
  }

  // Menu: ao abrir um grupo, os outros se guardam
  addEventListener('click', e => {
    if (!e.isTrusted) return;
    const g = e.target.closest?.('.aerp-sidebar-panel .aerp-nav-group > summary')?.parentElement;
    if (g && !g.open) for (const o of $$('.aerp-sidebar-panel .aerp-nav-group[open]')) if (o !== g) $('summary', o).click();
  }, true);

  // ...e, ao trocar de área, só o grupo da tela aberta continua à vista
  let guardar;
  const recolher = () => { clearTimeout(guardar); guardar = setTimeout(() => { for (const o of $$('.aerp-sidebar-panel .aerp-nav-group[open]:not(.has-active)')) $('summary', o).click(); }, 350); };

  function painel() {
    for (const k of $$('.aerp-painel-kpi')) { const t = $('.aerp-painel-kpi-top', k)?.textContent || ''; classe(k, 'lab-receber', /receber/i.test(t)); classe(k, 'lab-pagar', /pagar/i.test(t)); }
    for (const s of $$('.aerp-painel-view > section')) { classe(s, 'lab-visao', Boolean($('.aerp-painel-flow', s))); classe(s, 'lab-pendencias', Boolean($('.aerp-painel-attention', s))); }
  }

  function catalogo() {
    const alvo = $('.aerp-catalog-head-tools'), produtos = Boolean($('.aerp-catalog-status'));
    $$('.aerp-products-table').forEach(t => classe(t, 'lab-blocos', produtos && visao === 'blocos'));
    for (const c of $$('.aerp-catalog-status .aerp-catalog-tab-count')) if (/[()]/.test(c.textContent)) c.textContent = c.textContent.replace(/[()]/g, '');
    if (!alvo || !produtos || !$('.aerp-products-table') || $('.lab-visao-catalogo', alvo)) return;
    const g = cria('div', 'lab-visao-catalogo'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Como ver os produtos');
    for (const [v, t] of [['blocos', 'Blocos'], ['lista', 'Lista']]) {
      const b = cria('button', '', t); b.setAttribute('aria-pressed', visao === v);
      b.onclick = () => { visao = v; gravar('lab-catalogo', v); $$('button', g).forEach(x => x.setAttribute('aria-pressed', x === b)); catalogo(); };
      g.append(b);
    }
    alvo.prepend(g);
  }

  function iniciais() {
    for (const t of $$('.aerp-main table')) {
      if (!/^(Cliente|Fornecedor|Pessoa|Transportadora|Funcionário|Nome)$/.test(t.tHead?.rows[0]?.cells[0]?.textContent.trim() || '')) continue;
      for (const r of t.tBodies[0]?.rows || []) {
        const c = r.cells[0]; if (r.cells.length < 2 || c.classList.contains('lab-iniciais')) continue;
        const p = (document.createTreeWalker(c, NodeFilter.SHOW_TEXT).nextNode()?.data || '').trim().split(/\s+/).filter(x => /^\p{L}/u.test(x));
        if (p.length) { c.dataset.labIni = (p[0][0] + (p.length > 1 ? p.at(-1)[0] : '')).toUpperCase(); c.classList.add('lab-iniciais'); }
      }
    }
  }

  // PDV
  function modo(v) { raiz.dataset.labPdv = v; $$('.lab-modo button').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === v)); }
  addEventListener('click', e => { if (e.target.closest?.('.aerp-new-sale')) modo('venda'); }, true);
  // No modo orçamento, o atalho de pagamento salva o orçamento
  addEventListener('keydown', e => { if (raiz.dataset.labPdv !== 'orcamento' || e.key !== 'Enter' || !e.ctrlKey || $('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); const s = $('.lab-salvar-orcamento'); if (s && !s.disabled) s.click(); }, true);
  function categorias() {
    const sel = $('.aerp-pos-catalog-filters select'); if (!sel?.options.length) return;
    const chave = [...sel.options].map(o => o.value + o.text).join() + '|' + sel.value; let c = $('.aerp-pos-catalog-filters .lab-chips');
    if (c?.dataset.chave === chave) return;
    const rolagem = c?.scrollLeft || 0; c?.remove(); c = cria('div', 'lab-chips'); c.dataset.chave = chave;
    c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Categorias');
    for (const o of sel.options) {
      const b = cria('button', 'lab-chip'); b.textContent = o.text.replace(/^Todas as categorias$/, 'Todas'); b.setAttribute('aria-pressed', o.value === sel.value);
      b.onclick = () => { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); categorias(); };
      c.append(b);
    }
    sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true'); sel.before(c); c.scrollLeft = rolagem;
  }
  function orcamento() {
    const carrinho = $('.aerp-cart'), original = carrinho && $('.aerp-pos-quote', carrinho);
    if (carrinho && !original && raiz.dataset.labPdv !== 'venda') modo('venda');
    if (!original) return;
    if (!$('.lab-modo', carrinho)) {
      const m = cria('div', 'lab-modo'); m.setAttribute('role', 'group'); m.setAttribute('aria-label', 'Tipo de atendimento');
      for (const [v, t, i] of [['venda', 'Venda', CAIXA], ['orcamento', 'Orçamento', PAPEL]]) { const b = cria('button', '', i + t); b.dataset.modo = v; b.setAttribute('aria-pressed', raiz.dataset.labPdv === v); b.onclick = () => modo(v); m.append(b); }
      carrinho.prepend(m);
      const a = cria('div', 'lab-orcamento-acoes'), s = cria('button', 'aerp-button is-primary lab-salvar-orcamento', PAPEL + 'Salvar orçamento');
      s.onclick = () => $('.aerp-cart .aerp-pos-quote')?.click();
      a.append(s, cria('p', '', original.disabled ? 'Escolha os produtos para montar o orçamento.' : 'Não precisa abrir o caixa para fazer orçamento.'));
      const pagar = $('.aerp-checkout-button', carrinho); pagar ? pagar.after(a) : carrinho.append(a);
    }
    const s = $('.lab-salvar-orcamento', carrinho); if (s && s.disabled !== original.disabled) s.disabled = original.disabled;
    const venda = $('.aerp-pos-operation-head .aerp-new-sale');
    if (venda && !$('.lab-novo-orcamento')) { const n = cria('button', 'aerp-button lab-orcar lab-novo-orcamento', PAPEL + 'Novo orçamento'); n.onclick = () => { modo('orcamento'); $('.aerp-pos-search-box input')?.focus(); }; venda.after(n); }
  }

  // Vendas e Orçamentos viram abas fixas do topo, em vez de um submenu
  function abasPdv() { const g = $('.aerp-pos-navigation .aerp-nav-group'); if (g && !g.open) g.open = true; }

  const agora = () => {
    const pdv = $('#aerp-app')?.dataset.workspace === 'pdv';
    for (const f of pdv ? [abasPdv, categorias, orcamento] : [abas, painel, catalogo]) try { f(); } catch (e) { console.warn('visual novo', e); }
  };
  let espera;
  new MutationObserver(() => { agora(); clearTimeout(espera); espera = setTimeout(iniciais, 60); }).observe(raiz, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'data-workspace'] });
  addEventListener('hashchange', () => { setTimeout(agora, 50); recolher(); }); agora(); setTimeout(recolher, 1500);
})();
