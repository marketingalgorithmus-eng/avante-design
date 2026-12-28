// Avante Lab: painel de controle do Grupo Empresarial. Carrega DEPOIS de groups.js e ANTES de app.js.
// Envolve o módulo original (window.AERP_GROUPS) e só acrescenta: lê os mesmos dados, com as mesmas permissões, e não grava nada.
(() => {
  const original = window.AERP_GROUPS;
  if (!original) return;
  const NS = 'http://www.w3.org/2000/svg', LIMITE = 20, DIA = 864e5;
  const AREAS = { banking: 'Conciliação bancária', payables: 'Contas a pagar', receivables: 'Valores a receber', centers: 'Centros de custo', reports: 'Relatórios', requests: 'Solicitações', companies: 'Empresas' };
  const METRICAS = { balance: 'Saldo', income: 'Entradas acumuladas', expense: 'Saídas acumuladas' };
  const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;
  const suave = t => 1 - (1 - t) ** 3;
  const br = d => d.split('-').reverse().join('/');
  const somaDia = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
  const svg = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const animar = (ms, passo, fim) => {
    if (parado()) { passo(1); fim?.(); return () => {}; }
    let vivo = true, t0; const q = t => { if (!vivo) return; t0 ??= t; const p = Math.min(1, (t - t0) / ms); passo(suave(p)); if (p < 1) requestAnimationFrame(q); else fim?.(); };
    requestAnimationFrame(q); return () => { vivo = false; };
  };
  // Poucas consultas ao mesmo tempo, para não pesar no servidor em grupos grandes
  const emFila = async (lista, fn, juntas = 4) => { const fila = [...lista]; await Promise.all(Array.from({ length: juntas }, async () => { while (fila.length) await fn(fila.shift()); })); };

  window.AERP_GROUPS = ui => {
    const { el, button, icon, money } = ui;
    let dados = null, serie = 0; const destino = new Map();
    const modulo = original({ ...ui, api: async (caminho, ...resto) => { const r = await ui.api(caminho, ...resto); if (/^groups\/\d+\?/.test(caminho)) dados = r; return r; } });

    const ir = (d, area, empresa) => { destino.set(d.id, empresa); return ui.open(d.id, area, d.period); };
    const ler = (d, empresa, caminho) => ui.api(`groups/${d.id}/finance/${empresa}/${caminho}`);
    const titulos = (d, e, direction) => ler(d, e, 'finance/titles?' + new URLSearchParams({ direction, status: 'open', basis: 'due', per_page: 25, page: 1, category_id: 0, cost_center_id: 0, search: '' }));
    const conferir = (d, e) => ler(d, e, 'finance/bank-transactions?' + new URLSearchParams({ account_id: 0, from: d.period.from, to: d.period.to, status: 'pending', view: 'combined', page: 1, per_page: 25 }));

    /* ---------- Gráfico das empresas ---------- */
    function grafico(d, valido, aoDestacar) {
      const fontes = d.companies.filter(c => c.can_report && c.finance).slice(0, LIMITE);
      if (!fontes.length) return null;
      const dias = []; for (let x = d.period.from; x <= d.period.to && dias.length < 3700; x = somaDia(x, 1)) dias.push(x);
      const titulo = el('h2', {}, METRICAS.balance), palco = el('div', { class: 'gp-palco', tabindex: '0', role: 'img', 'aria-label': 'Gráfico das empresas no período. Use as setas para ver cada dia.' }), dica = el('div', { class: 'gp-dica', role: 'status' }), legenda = el('div', { class: 'gp-legenda', role: 'group', 'aria-label': 'Mostrar ou esconder empresas no gráfico' });
      const caixa = el('section', { class: 'gp-cartao gp-grafico' }, el('header', {}, el('div', {}, titulo, el('p', {}, br(d.period.from) + ' a ' + br(d.period.to)))), legenda, palco, el('p', { class: 'gp-nota' }, d.basis));
      let linhas = [], metrica = 'balance', foco = null, dia = -1, largura = 0, parar = () => {}, desenho = null, topo = 1;
      const altura = 236, M = { t: 10, r: 14, b: 26, l: 62 };
      const px = i => M.l + (dias.length < 2 ? 0 : i / (dias.length - 1)) * (largura - M.l - M.r), py = v => M.t + (1 - v) * (altura - M.t - M.b);
      const visiveis = () => linhas.filter(l => !l.oculta);
      const degrau = v => { const b = 10 ** Math.floor(Math.log10(v)), n = v / b; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * b; };
      const curto = v => { const r = v / 100; return 'R$ ' + (Math.abs(r) >= 1000 ? (r / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : r.toLocaleString('pt-BR', { maximumFractionDigits: 0 })); };
      function escala() {
        const v = visiveis().flatMap(l => l[metrica]), max = Math.max(1, ...v), min = Math.min(0, ...v), passo = degrau((max - min) / 4), cima = Math.ceil(max / passo) * passo, baixo = Math.floor(min / passo) * passo;
        const marcas = []; for (let x = baixo; x <= cima + passo / 2; x += passo) marcas.push(x);
        return { baixo, cima, marcas, n: x => (x - baixo) / (cima - baixo) };
      }
      const caminho = ys => ys.map((y, i) => (i ? 'L' : 'M') + px(i).toFixed(1) + ' ' + py(y).toFixed(1)).join('');
      function pintar(animado) {
        if (!largura || !linhas.length) return;
        const e = escala(); topo = e; parar();
        if (!desenho) { desenho = { raiz: svg('svg', { height: altura, 'aria-hidden': 'true' }), grade: svg('g', { class: 'gp-grade' }), linhas: svg('g', { class: 'gp-linhas' }), mira: svg('g', { class: 'gp-mira' }) }; desenho.raiz.append(desenho.grade, desenho.linhas, desenho.mira); palco.prepend(desenho.raiz); }
        desenho.raiz.setAttribute('width', largura); desenho.raiz.setAttribute('viewBox', `0 0 ${largura} ${altura}`);
        const texto = (x, y, t, a) => { const n = svg('text', { x, y, 'text-anchor': a }); n.textContent = t; return n; };
        desenho.grade.replaceChildren(...e.marcas.flatMap(v => [svg('line', { x1: M.l, x2: largura - M.r, y1: py(e.n(v)), y2: py(e.n(v)) }), texto(M.l - 10, py(e.n(v)) + 4, curto(v), 'end')]),
          ...[...new Set([0, .33, .67, 1].map(p => Math.round(p * (dias.length - 1))))].map((i, k, t) => texto(px(i), altura - 6, br(dias[i]).slice(0, 5), k === 0 ? 'start' : k === t.length - 1 ? 'end' : 'middle')));
        for (const l of linhas) { if (!l.traco) { l.traco = svg('path', { class: 'gp-linha', style: `--serie:${l.cor}` }); desenho.linhas.append(l.traco); } l.de = l.ys || l[metrica].map(() => 0); l.para = l[metrica].map(e.n); l.traco.classList.toggle('esta-oculta', !!l.oculta); }
        const passo = p => { for (const l of linhas) { l.ys = l.para.map((y, i) => l.de[i] + (y - l.de[i]) * p); l.traco.setAttribute('d', caminho(l.ys)); } mira(); };
        if (animado) parar = animar(420, passo); else passo(1);
      }
      function mira() {
        if (!desenho) return; desenho.mira.replaceChildren(); dica.classList.toggle('esta-aberta', dia >= 0); if (dia < 0) return;
        const x = px(dia); desenho.mira.append(svg('line', { x1: x, x2: x, y1: M.t, y2: altura - M.b }), ...visiveis().map(l => svg('circle', { cx: x, cy: py(l.ys[dia]), r: foco && foco !== l.id ? 3 : 4.5, style: `--serie:${l.cor}` })));
        const v = visiveis().sort((a, b) => b[metrica][dia] - a[metrica][dia]);
        dica.replaceChildren(el('strong', {}, br(dias[dia])), ...v.map(l => el('div', { class: foco === l.id ? 'em-foco' : '' }, el('i', { style: `--serie:${l.cor}` }), el('span', {}, l.nome), el('b', {}, money(l[metrica][dia])))), ...(v.length > 1 ? [el('div', { class: 'gp-soma' }, el('span', {}, 'Total'), el('b', {}, money(v.reduce((s, l) => s + l[metrica][dia], 0))))] : []));
        const w = dica.offsetWidth, lado = x + 16 + w > largura ? x - w - 16 : x + 16; dica.style.transform = `translate(${Math.max(0, Math.min(largura - w, lado))}px, 8px)`;
      }
      function destacar(id, avisar = true) { foco = id; caixa.classList.toggle('tem-foco', !!id && linhas.some(l => l.id === id || l.ids?.includes(id))); for (const l of linhas) { const f = !!id && (l.id === id || !!l.ids?.includes(id)); l.traco?.classList.toggle('em-foco', f); l.chave.classList.toggle('em-foco', f); if (f && l.traco) desenho.linhas.append(l.traco); } mira(); if (avisar) aoDestacar(id); }
      function mostrar(m) { if (m === metrica) return; metrica = m; titulo.textContent = METRICAS[m]; for (const l of linhas) l.valor.textContent = money(l[m].at(-1)); pintar(true); }
      palco.addEventListener('pointermove', e => { const x = e.clientX - palco.getBoundingClientRect().left, i = Math.max(0, Math.min(dias.length - 1, Math.round((x - M.l) / (largura - M.l - M.r) * (dias.length - 1)))); if (i !== dia) { dia = i; mira(); } });
      palco.addEventListener('pointerleave', () => { dia = -1; mira(); }); palco.addEventListener('blur', () => { dia = -1; mira(); });
      palco.addEventListener('keydown', e => { const p = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (e.key === 'Escape') dia = -1; else if (p) dia = Math.max(0, Math.min(dias.length - 1, (dia < 0 ? dias.length - 1 - p : dia) + p)); else return; e.preventDefault(); mira(); });
      new ResizeObserver(([x]) => { const w = Math.floor(x.contentRect.width); if (w && w !== largura) { largura = w; pintar(false); } }).observe(palco);
      async function carregar() {
        caixa.classList.add('esta-lendo');
        try {
          const pedir = ids => ui.api(`groups/${d.id}/reports?` + new URLSearchParams({ type: 'finance_flow', from: d.period.from, to: d.period.to, company_ids: ids.join(',') }));
          const mov = new Map(fontes.map(c => [c.id, new Map()])), pôr = (id, r) => { const m = mov.get(id), a = m.get(r[1]) || [0, 0]; a[0] += r[2]; a[1] += r[3]; m.set(r[1], a); };
          if (new Set(fontes.map(c => c.name)).size === fontes.length) { const porNome = new Map(fontes.map(c => [c.name, c.id])); for (const r of (await pedir(fontes.map(c => c.id))).rows) if (porNome.has(r[0])) pôr(porNome.get(r[0]), r); }
          else await emFila(fontes, async c => { for (const r of (await pedir([c.id])).rows) pôr(c.id, r); });
          if (!valido()) return;
          const base = fontes.map((c, i) => {
            const m = mov.get(c.id), income = [], expense = [], balance = []; let e = 0, s = 0; for (const x of dias) { const v = m.get(x) || [0, 0]; e += v[0]; s += v[1]; income.push(e); expense.push(s); }
            const inicio = c.finance.balance_cents - e + s; dias.forEach((_, k) => balance.push(inicio + income[k] - expense[k]));
            return { id: c.id, nome: c.name, cor: `var(--grafico-${i + 1})`, income, expense, balance };
          });
          // Cor é da empresa, não da posição. Acima de 5, as demais viram uma linha neutra somada.
          if (base.length > 5) { const resto = base.splice(4), junta = k => dias.map((_, i) => resto.reduce((s, l) => s + l[k][i], 0)); base.push({ id: 'demais', ids: resto.map(l => l.id), nome: `Outras ${resto.length} empresas`, cor: 'var(--cor-texto-2)', income: junta('income'), expense: junta('expense'), balance: junta('balance') }); }
          for (const l of base) {
            l.valor = el('b', {}, money(l[metrica].at(-1)));
            l.chave = button(el('span', {}, el('i', { style: `--serie:${l.cor}` }), el('span', {}, l.nome), l.valor), () => { if (!l.oculta && visiveis().length === 1) return; l.oculta = !l.oculta; l.chave.setAttribute('aria-pressed', String(!l.oculta)); pintar(true); }, 'gp-chave', { 'aria-pressed': 'true' });
            l.chave.addEventListener('pointerenter', () => destacar(l.id)); l.chave.addEventListener('pointerleave', () => destacar(null)); l.chave.addEventListener('focus', () => destacar(l.id)); l.chave.addEventListener('blur', () => destacar(null));
          }
          linhas = base; legenda.replaceChildren(...linhas.map(l => l.chave)); caixa.classList.remove('esta-lendo'); caixa.classList.add('esta-pronto'); pintar(true);
        } catch (e) { if (valido() && e.name !== 'AbortError') { caixa.classList.remove('esta-lendo'); legenda.replaceChildren(el('p', { role: 'alert' }, 'Não foi possível montar o gráfico. '), button('Tentar novamente', carregar, 'is-small')); } }
      }
      palco.append(dica); carregar();
      return { caixa, destacar, mostrar };
    }

    /* ---------- Próximos vencimentos de todas as empresas ---------- */
    function agenda(d, aoDestacar) {
      const lista = el('ul', { class: 'gp-agenda-lista' }), filtros = el('div', { class: 'gp-filtro', role: 'group', 'aria-label': 'Quais vencimentos mostrar' }); let itens = null, qual = 'tudo';
      const hoje = String(d.generated_at || new Date().toISOString()).slice(0, 10);
      for (const [k, t] of [['tudo', 'Tudo'], ['expense', 'Pagar'], ['income', 'Receber']]) filtros.append(button(t, () => { qual = k; for (const b of filtros.children) b.setAttribute('aria-pressed', String(b.dataset.qual === k)); pintar(); }, '', { 'data-qual': k, 'aria-pressed': String(k === qual) }));
      function pintar() {
        if (!itens) return; const l = itens.filter(i => qual === 'tudo' || i.direction === qual).sort((a, b) => a.quando.localeCompare(b.quando)).slice(0, 6);
        lista.replaceChildren(...l.map((i, n) => {
          const falta = Math.round((Date.parse(i.quando) - Date.parse(hoje)) / DIA), prazo = falta < 0 ? 'Vencida' : falta === 0 ? 'Hoje' : falta === 1 ? 'Amanhã' : `Em ${falta} dias`;
          const b = button(el('span', { class: 'gp-vence' }, el('time', { datetime: i.quando }, br(i.quando).slice(0, 5)), el('span', { class: 'gp-vence-nome' }, el('strong', {}, i.label), el('small', {}, i.empresa.name)), el('span', { class: 'gp-vence-valor' }, el('b', {}, (i.direction === 'income' ? '+ ' : '− ') + money(i.remaining_cents)), el('small', { 'data-atraso': falta < 0 ? '1' : '0' }, prazo))), () => ir(d, i.direction === 'income' ? 'receivables' : 'payables', i.empresa.id), 'gp-vence-botao', { 'data-direcao': i.direction, 'aria-label': `${i.direction === 'income' ? 'Receber' : 'Pagar'} ${i.label}, ${i.empresa.name}, ${money(i.remaining_cents)}, ${prazo}` });
          b.addEventListener('pointerenter', () => aoDestacar(i.empresa.id)); b.addEventListener('pointerleave', () => aoDestacar(null));
          return el('li', { style: `--ordem:${n}` }, b);
        }), ...(l.length ? [] : [el('li', { class: 'gp-vazio' }, 'Nada em aberto por aqui.')]));
      }
      return { caixa: el('section', { class: 'gp-cartao gp-agenda' }, el('header', {}, el('h2', {}, 'Próximos vencimentos'), filtros), lista), pôr(x) { itens = x; pintar(); } };
    }

    /* ---------- Painel do grupo ---------- */
    function painel(page, d, valido) {
      page.classList.add('gp-painel');
      const topo = page.querySelector('.aerp-group-hero'), periodo = page.querySelector(':scope > .aerp-group-period'), cartoes = page.querySelector('.aerp-group-indicators'), lista = page.querySelector('.aerp-group-businesses');
      const conf = topo.querySelector(':scope > button'); if (periodo) topo.insertBefore(periodo, conf); page.querySelector(':scope > .aerp-group-basis')?.remove();
      const resumo = new Map(), acoes = new Map(); let g = null;
      const destacar = id => { g?.destacar(id, false); marcar(id); }, marcar = id => { for (const c of lista.children) c.classList.toggle('em-foco', !!id && c.dataset.companyId === String(id)); };
      g = grafico(d, valido, marcar); const a = agenda(d, destacar), comFinanceiro = d.companies.filter(c => c.can_finance_read);
      if (g || comFinanceiro.length) cartoes.after(el('div', { class: 'gp-controle' + (g && comFinanceiro.length ? '' : ' gp-um-so') }, g?.caixa || null, comFinanceiro.length ? a.caixa : null));

      // Cartões do alto: escolhem o que o gráfico mostra
      const chaves = [null, 'income', 'expense', 'balance'], alvo = [null, d.totals?.income_cents, d.totals?.expense_cents, d.totals?.balance_cents], numeros = [];
      [...cartoes.children].forEach((c, i) => {
        const nome = c.querySelector('span').textContent, k = chaves[i]; if (k && !g) return;
        const b = button(el('span', { class: 'gp-so-leitor' }, k ? `Mostrar ${nome.toLowerCase()} no gráfico` : 'Abrir a lista de empresas'), () => { if (!k) return ui.open(d.id, 'companies', d.period); g.mostrar(k); for (const o of cartoes.querySelectorAll('[aria-pressed]')) o.setAttribute('aria-pressed', String(o === b)); }, 'gp-cobre', k ? { 'aria-pressed': String(k === 'balance') } : {});
        c.append(b); if (k && d.financial_companies && Number.isFinite(alvo[i])) numeros.push([c.querySelector(':scope > strong'), alvo[i]]);
      });
      // Valores contam até o total quando a tela abre
      if (!parado()) {
        for (const [n] of numeros) { n.dataset.final = n.textContent; n.setAttribute('aria-label', n.textContent); n.textContent = money(0); }
        const fim = () => { for (const [n] of numeros) n.textContent = n.dataset.final; }, trava = setTimeout(fim, 6000);
        const espera = () => { if (!valido()) return clearTimeout(trava); if (!page.isConnected) return requestAnimationFrame(espera); animar(650, p => { for (const [n, v] of numeros) n.textContent = money(Math.round(v * p)); }, () => { clearTimeout(trava); fim(); }); }; requestAnimationFrame(espera);
      }

      // Atalhos em cada empresa: um clique até a tarefa
      const ATALHOS = [['banking', 'bank', 'Conciliar', r => r.conferir === undefined ? '' : r.conferir ? r.conferir + ' a conferir' : 'Em dia'], ['payables', 'moneyOut', 'Pagar', r => r.pagar === undefined ? '' : r.pagar ? money(r.pagar) : 'Nada em aberto'], ['receivables', 'moneyIn', 'Receber', r => r.receber === undefined ? '' : r.receber ? money(r.receber) : 'Nada em aberto']];
      const preencher = id => { const r = resumo.get(id) || {}; for (const [k, , , f] of ATALHOS) { const n = acoes.get(id)?.get(k); if (!n) continue; const t = f(r); const atraso = k === 'payables' ? r.vencidoPagar : k === 'receivables' ? r.vencidoReceber : 0; n.replaceChildren(t, ...(atraso ? [el('span', { class: 'gp-atraso' }, money(atraso) + ' vencido')] : [])); n.classList.toggle('esta-pronto', !!t); } };
      const vestir = () => { for (const c of lista.querySelectorAll(':scope > .aerp-group-company')) {
        const id = Number(c.dataset.companyId); if (c.querySelector('.gp-atalhos') || !comFinanceiro.some(x => x.id === id)) continue; const m = new Map(); acoes.set(id, m);
        c.append(el('div', { class: 'gp-atalhos' }, ...ATALHOS.map(([k, s, t]) => { const v = el('small', {}); m.set(k, v); return button(el('span', {}, icon(s), el('strong', {}, t), v), () => ir(d, k, id), 'gp-atalho', { 'data-area': k }); })));
        c.addEventListener('pointerenter', () => destacar(id)); c.addEventListener('pointerleave', () => destacar(null)); preencher(id);
      } };
      vestir(); new MutationObserver(vestir).observe(lista, { childList: true });
      const abertos = [];
      emFila(comFinanceiro.slice(0, LIMITE), async c => {
        const [p, r, b] = await Promise.all([titulos(d, c.id, 'expense'), titulos(d, c.id, 'income'), conferir(d, c.id)].map(x => x.catch(() => null))); if (!valido()) return;
        resumo.set(c.id, { pagar: p?.summary.remaining_cents, vencidoPagar: p?.summary.overdue_cents, receber: r?.summary.remaining_cents, vencidoReceber: r?.summary.overdue_cents, conferir: b?.summary.pending_count });
        for (const t of [...(p?.items || []), ...(r?.items || [])]) if (t.next_due_on) abertos.push({ ...t, empresa: c, quando: t.next_due_on.slice(0, 10) }); preencher(c.id);
      }, 2).then(() => { if (valido()) a.pôr(abertos); });
    }

    /* ---------- Trocar de empresa sem sair da tela ---------- */
    function trocar(page, d, area, valido) {
      const escolha = page.querySelector('select[name=group_company]'), barra = page.querySelector('.aerp-group-finance-toolbar'), conteudo = page.querySelector('.aerp-group-finance-content'); if (!escolha) return;
      const pedido = destino.get(d.id); destino.delete(d.id);
      if (pedido && escolha.value !== String(pedido) && [...escolha.options].some(o => o.value === String(pedido))) { escolha.value = String(pedido); escolha.dispatchEvent(new Event('change', { bubbles: true })); }
      if (escolha.options.length > 8 || escolha.options.length < 2) return; // muitas empresas: fica a lista do sistema
      barra.classList.add('gp-com-abas'); const guia = ui.directory(), ids = [...escolha.options].map(o => Number(o.value)), valores = new Map();
      const abas = el('div', { class: 'gp-empresas', role: 'group', 'aria-label': 'Empresa' }, ...ids.map((id, i) => {
        const c = guia.find(x => x.id === id) || d.companies.find(x => x.id === id), v = el('small', {}); valores.set(id, v);
        return button(el('span', {}, ui.companyBadge(c.kind === 'person' ? { ...c.appearance, icon: 'customers' } : c.appearance, i), el('span', { class: 'gp-empresa-nome' }, el('strong', {}, c.name), area === 'centers' ? null : v)), () => { if (escolha.disabled || escolha.value === String(id)) return; escolha.value = String(id); escolha.dispatchEvent(new Event('change', { bubbles: true })); }, 'gp-empresa', { 'data-empresa': String(id) });
      }));
      const marcar = () => { for (const b of abas.children) b.setAttribute('aria-pressed', String(b.dataset.empresa === escolha.value)); }; escolha.addEventListener('change', marcar); marcar(); barra.before(abas);
      if (area === 'centers') return;
      const contar = async id => { try { const r = area === 'banking' ? await conferir(d, id) : await titulos(d, id, area === 'payables' ? 'expense' : 'income'); if (!valido()) return; const n = area === 'banking' ? r.summary.pending_count : r.summary.remaining_cents, v = valores.get(id); v.textContent = area === 'banking' ? (n ? n + ' a conferir' : 'Em dia') : n ? money(n) + ' em aberto' : 'Nada em aberto'; v.classList.add('esta-pronto'); } catch { /* sem o resumo, a empresa continua disponível */ } };
      let espera, primeira = true; emFila(ids, contar, 2);
      new MutationObserver(() => { clearTimeout(espera); espera = setTimeout(() => { if (primeira) { primeira = false; return; } if (valido()) contar(Number(escolha.value)); }, 500); }).observe(conteudo, { childList: true });
    }

    /* ---------- Aba Empresas: o grupo no alto e as empresas ligadas a ele ---------- */
    function mapa(page, d) {
      const m = page.querySelector('.aerp-group-map'), botoes = [...(m?.querySelectorAll('.aerp-group-map-company') || [])]; if (!m || botoes.length !== d.companies.length) return;
      const guia = ui.directory(), total = d.totals?.balance_cents, reparte = total > 0 && d.companies.every(c => !c.finance || c.finance.balance_cents >= 0), n = d.companies.length;
      m.classList.add('gp-mapa');
      m.querySelector('.aerp-group-map-root').replaceChildren(el('span', { class: 'gp-mapa-nome' }, el('strong', {}, d.name), el('small', {}, n + (n === 1 ? ' empresa vinculada' : ' empresas vinculadas'))), ...(d.financial_companies ? [el('span', { class: 'gp-mapa-saldo' }, el('small', {}, 'Saldo do grupo'), el('strong', {}, money(total)))] : []));
      m.querySelector('.aerp-group-map-label').remove();
      botoes.forEach((b, i) => { // o botão é o original: continua abrindo a empresa
        const c = d.companies[i], g = guia.find(x => x.id === c.id) || c, parte = reparte && c.finance ? c.finance.balance_cents / total * 100 : null;
        b.style.setProperty('--serie', i < 5 ? `var(--grafico-${i + 1})` : 'var(--cor-texto-2)'); b.style.setProperty('--ordem', i);
        b.replaceChildren(el('span', { class: 'gp-mapa-empresa' }, ui.companyBadge(g.kind === 'person' ? { ...g.appearance, icon: 'customers' } : g.appearance, i), el('strong', {}, c.name), icon('arrow'),
          ...(c.finance ? [el('span', { class: 'gp-mapa-valor' }, el('b', {}, money(c.finance.balance_cents)), parte === null ? null : el('small', {}, Math.round(parte) + '% do saldo'))] : []),
          ...(parte === null ? [] : [el('span', { class: 'gp-mapa-parte', 'aria-hidden': 'true' }, el('i', { style: `width:${parte.toFixed(1)}%` }))])));
        const foco = sim => page.querySelector(`.aerp-group-businesses [data-company-id="${c.id}"]`)?.classList.toggle('em-foco', sim);
        for (const [e, sim] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) b.addEventListener(e, () => foco(sim));
      });
    }

    async function render(id, area = 'overview', periodo = null) {
      const eu = ++serie, valido = () => eu === serie, page = await modulo.render(id, area, periodo), d = dados; if (!valido() || d?.id !== id) return page;
      if (area === 'overview') painel(page, d, valido);
      else { const t = page.querySelector('.aerp-group-hero h1'), s = page.querySelector('.aerp-group-hero small'); if (t && AREAS[area]) { t.textContent = AREAS[area]; if (s) s.textContent = d.name; } if (area === 'companies') mapa(page, d); trocar(page, d, area, valido); }
      // O relatório original escreve "null" na tela quando uma parte não existe
      const rel = page.querySelector('.aerp-group-report'); if (rel) new MutationObserver(() => { for (const n of [...rel.childNodes]) if (n.nodeType === 3 && n.data === 'null') n.remove(); }).observe(rel, { childList: true });
      return page;
    }
    return { ...modulo, render, dispose() { ++serie; modulo.dispose(); } };
  };
})();
