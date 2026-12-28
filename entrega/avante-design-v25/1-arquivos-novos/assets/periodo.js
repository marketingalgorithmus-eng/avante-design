// Avante Lab: um campo "Período" com atalhos e calendário no lugar de De e Até, em todas as telas que têm intervalo de datas.
// Os campos originais continuam na página (escondidos) e são eles que fazem a consulta, com as regras de cada tela.
// Tela nova: acrescente uma linha em TELAS (ordem importa: vale a primeira que servir).
(() => {
  const DIA = 864e5;
  // onde: caixa que contém os dois campos | faz: como a tela consulta (submit, change, input, ambos = change nos dois, ou o seletor de um botão)
  // some: botão que deixa de ser preciso | abre: seletor de período que, ao escolher "datas", já abre o calendário | futuro: atalhos para a frente
  const TELAS = [
    { onde: '.aerp-bank-filters', faz: 'submit', some: 'button[type=submit]' }, // Conciliação bancária
    { onde: '.aerp-group-report-form .aerp-group-period', faz: 'change' }, // Relatórios do grupo: só gera ao clicar em Gerar
    { onde: '.aerp-group-period', faz: 'submit', some: 'button[type=submit]' }, // Painel do grupo
    { onde: '.aerp-finance-period', faz: 'change', futuro: true }, // Fluxo de caixa
    { onde: '.aerp-finance-dates', faz: 'filtro', rotulo: 'Datas', abre: 'period', futuro: true }, // Contas a pagar e a receber, Movimentações, Resumo
    { onde: '.aerp-loss-range', de: 'input[type=date]', ate: '.aerp-field:last-child input[type=date]', faz: 'change' }, // Registro de percas
    { onde: '.aerp-stock-cmp-filters', faz: 'estoque' }, // Estoque por custo médio, ficha MPM
    { onde: '.aerp-sales-dates', faz: 'button', some: 'button', rotulo: 'Datas', abre: 'period', ateHoje: true }, // Vendas realizadas
    { onde: '.aerp-report-dates', faz: 'input', rotulo: 'Datas', abre: 'period' }, // Relatórios
    { onde: '.aerp-fields:has(> .aerp-field [name=compare_from])', de: '[name=compare_from]', ate: '[name=compare_to]', faz: 'change', rotulo: 'Comparar com', abre: 'comparison' }, // Relatórios, comparação
    { onde: '.aerp-document-dates', de: '[name=document_from]', ate: '[name=document_to]', faz: 'change' }, // Documento de relatório
    { onde: '.aerp-composer-filters', faz: 'ambos' }, // Relatório montado em blocos
    { onde: 'dialog form', faz: 'submit', aoMontar: true, serve: f => f.querySelectorAll('input[type=date]').length === 2 && f.querySelectorAll('.aerp-field').length === 2 }, // Painel, "Personalizar período"
  ];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  // datas como texto AAAA-MM-DD, sempre em UTC, para o fuso não mudar o dia
  const ms = d => Date.parse(d + 'T00:00:00Z'), iso = n => new Date(n).toISOString().slice(0, 10), soma = (d, n) => iso(ms(d) + n * DIA);
  const mes1 = (d, n = 0) => iso(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1)), fimMes = d => soma(mes1(d, 1), -1);
  const mudaMes = (d, n) => { const a = mes1(d, n), f = fimMes(a); return a.slice(0, 8) + (d.slice(8) > f.slice(8) ? f.slice(8) : d.slice(8)); };
  const br = d => d.split('-').reverse().join('/'), curta = (d, ano) => +d.slice(8) + ' ' + MESES[+d.slice(5, 7) - 1].slice(0, 3) + (ano ? ' ' + d.slice(0, 4) : '');
  const longa = d => +d.slice(8) + ' de ' + MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4);
  const ler = t => { const m = /^(\d{1,2})\D?(\d{1,2})\D?(\d{4}|\d{2})$/.exec(t.trim()); if (!m) return ''; const d = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), n = ms(d); return Number.isFinite(n) && iso(n) === d ? d : ''; };
  const hojeBR = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const FUTUROS = [['Hoje', h => [h, h]], ['Próximos 7 dias', h => [h, soma(h, 6)]], ['Próximos 30 dias', h => [h, soma(h, 29)]], ['Próximos 90 dias', h => [h, soma(h, 89)]], ['Este mês', h => [mes1(h), fimMes(h)]], ['Próximo mês', h => [mes1(h, 1), fimMes(mes1(h, 1))]], ['Últimos 30 dias', h => [soma(h, -29), h]], ['Mês passado', h => [mes1(h, -1), soma(mes1(h), -1)]]];
  const PASSADOS = [['Hoje', h => [h, h]], ['Ontem', h => [soma(h, -1), soma(h, -1)]], ['Últimos 7 dias', h => [soma(h, -6), h]], ['Últimos 30 dias', h => [soma(h, -29), h]], ['Últimos 90 dias', h => [soma(h, -89), h]], ['Este mês', h => [mes1(h), h]], ['Mês passado', h => [mes1(h, -1), soma(mes1(h), -1)]]];
  const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k === 'class' ? e.className = v : k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...filhos); return e; };
  window.labDatas = { MESES, SEMANA, ms, iso, soma, mes1, fimMes, mudaMes, longa, br, hojeBR, el }; // usado por data-unica.js
  let serie = 0;

  function montar(form, tela) {
    const de = form.querySelector(tela.de || 'input[name=from]'), ate = form.querySelector(tela.ate || 'input[name=to]'); if (!de || !ate || de === ate || de.dataset.pd) return; de.dataset.pd = '1';
    const limite = () => ate.max || (tela.ateHoje ? hojeBR() : ''), hoje = () => { const h = hojeBR(); return limite() && limite() < h ? limite() : h; }; // limite vazio: a tela aceita datas futuras
    const lista = () => tela.futuro && !limite() ? FUTUROS : PASSADOS, id = 'pd-' + ++serie;
    let a = de.value, b = ate.value, visto = a + b, cursor = b, mes = mes1(b), escolhendo = false;

    const titulo = el('strong'), detalhe = el('small');
    const botao = el('button', { type: 'button', class: 'pd-botao', id: id + '-b', popovertarget: id, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-labelledby': `${id}-r ${id}-b` }, el('span', { class: 'pd-textos' }, titulo, detalhe));
    let atalhos = [], usada; const grupo = el('div', { class: 'pd-atalhos', role: 'group', 'aria-label': 'Atalhos' });
    const listar = () => { if (usada === lista()) return; usada = lista(); atalhos = usada.map(([nome, faz]) => el('button', { type: 'button', onclick: () => aplicar(...faz(hoje())) }, nome)); grupo.replaceChildren(...atalhos); };
    const campo = nome => el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '10', placeholder: 'dd/mm/aaaa', 'aria-label': nome, 'aria-describedby': id + '-d' });
    const cDe = campo('Primeiro dia'), cAte = campo('Último dia'), dica = el('p', { class: 'pd-dica', id: id + '-d', role: 'status' });
    const nomeMes = el('strong', { id: id + '-m', 'aria-live': 'polite' }), antes = el('button', { type: 'button', class: 'pd-seta', 'aria-label': 'Mês anterior', onclick: () => irMes(-1) }), depois = el('button', { type: 'button', class: 'pd-seta pd-depois', 'aria-label': 'Próximo mês', onclick: () => irMes(1) });
    const corpo = el('div', { role: 'rowgroup' }), grade = el('div', { class: 'pd-grade', role: 'grid', 'aria-labelledby': id + '-m' }, el('div', { class: 'pd-semana', role: 'row' }, ...SEMANA.map(d => el('span', { role: 'columnheader', 'aria-label': d }, d[0].toUpperCase()))), corpo);
    const painel = el('div', { class: 'pd-painel', id, popover: 'auto', role: 'dialog', 'aria-label': 'Escolher período' },
      grupo,
      el('div', { class: 'pd-calendario' }, el('div', { class: 'pd-digitar' }, cDe, el('span', { 'aria-hidden': 'true' }, 'até'), cAte), dica, el('div', { class: 'pd-mes' }, antes, nomeMes, depois), grade));

    function resumo() {
      listar(); const x = de.value, y = ate.value; if (!x || !y) { titulo.textContent = 'Escolher datas'; detalhe.textContent = ''; return; }
      const h = hoje(), i = usada.findIndex(([, f]) => f(h).join() === [x, y].join()), ano = x.slice(0, 4) !== h.slice(0, 4) || y.slice(0, 4) !== h.slice(0, 4), dias = Math.round((ms(y) - ms(x)) / DIA) + 1;
      const faixa = x === y ? curta(x, ano) : (x.slice(0, 7) === y.slice(0, 7) ? +x.slice(8) : curta(x, ano)) + ' a ' + curta(y, ano);
      titulo.textContent = i < 0 ? faixa : usada[i][0]; detalhe.textContent = i < 0 ? dias + (dias === 1 ? ' dia' : ' dias') : faixa; atalhos.forEach((e, n) => e.setAttribute('aria-pressed', String(n === i)));
    }
    const dizer = (t, erro) => { dica.textContent = t; dica.classList.toggle('is-erro', !!erro); };
    function pintar(ponta = b) { // ponta: dia sob o mouse enquanto falta escolher o último
      const [x, y] = ponta && ponta < a ? [ponta, a] : [a, ponta || a];
      for (const c of corpo.querySelectorAll('[data-dia]')) { const d = c.dataset.dia, dentro = d >= x && d <= y; c.classList.toggle('is-dentro', dentro); c.classList.toggle('is-inicio', d === x); c.classList.toggle('is-fim', d === y); c.setAttribute('aria-selected', String(dentro)); }
    }
    function desenhar(focar) {
      const h = hoje(), lim = limite(), inicio = soma(mes, -new Date(ms(mes)).getUTCDay()), linhas = [];
      nomeMes.textContent = MESES[+mes.slice(5, 7) - 1] + ' de ' + mes.slice(0, 4); depois.disabled = !!lim && mes >= mes1(lim);
      if (cursor.slice(0, 7) !== mes.slice(0, 7)) cursor = mes; if (lim && cursor > lim) cursor = lim;
      for (let s = 0; s < 6; s++) linhas.push(el('div', { role: 'row' }, ...Array.from({ length: 7 }, (_, i) => { // sempre 6 semanas: a altura não pula
        const d = soma(inicio, s * 7 + i); if (d.slice(0, 7) !== mes.slice(0, 7)) return el('span', { role: 'gridcell' });
        const e = el('button', { type: 'button', tabindex: d === cursor ? '0' : '-1', 'aria-label': longa(d) }, String(+d.slice(8))); if (d === h) e.setAttribute('aria-current', 'date'); if (lim && d > lim) e.disabled = true;
        return el('span', { role: 'gridcell', 'data-dia': d }, e);
      })));
      corpo.replaceChildren(...linhas); pintar(); if (focar) corpo.querySelector('[tabindex="0"]')?.focus();
    }
    const irMes = n => { mes = mes1(mes, n); desenhar(); posicionar(); };
    const escrever = () => { cDe.value = br(a); cAte.value = b ? br(b) : ''; };
    function aplicar(x, y) { if (x > y) [x, y] = [y, x]; de.value = x; ate.value = y; escolhendo = false; visto = x + y; if (de.max && de.max !== ate.max) de.removeAttribute('max'); resumo(); painel.hidePopover(); consultar(); }
    function consultar() { // avisa a tela do jeito que ela espera
      const avisa = (c, ev) => c.dispatchEvent(new Event(ev, { bubbles: true })), f = de.form, enviar = f?.querySelector('button[type=submit]');
      if (tela.faz === 'submit') f.requestSubmit(); else if (tela.faz === 'change' || tela.faz === 'input') avisa(ate, tela.faz); else if (tela.faz === 'ambos') { avisa(de, 'change'); avisa(ate, 'change'); }
      else if (tela.faz === 'filtro') enviar ? f.requestSubmit() : avisa(ate, 'change'); else if (tela.faz === 'estoque') { avisa(ate, 'change'); if (!enviar?.disabled) f.requestSubmit(); } else form.querySelector('button:not(.pd-campo button)')?.click();
    }
    function clicar(d) {
      cursor = d; if (escolhendo) return aplicar(a, d);
      escolhendo = true; a = d; b = ''; escrever(); dizer('Agora clique no último dia.'); atalhos.forEach(e => e.setAttribute('aria-pressed', 'false')); for (const e of corpo.querySelectorAll('button')) e.tabIndex = e.parentElement.dataset.dia === d ? 0 : -1; pintar();
    }
    corpo.addEventListener('click', e => { const c = e.target.closest('button')?.parentElement; if (c) clicar(c.dataset.dia); });
    corpo.addEventListener('pointerover', e => { const c = e.target.closest('[data-dia]'); if (escolhendo && c && !c.firstChild.disabled) pintar(c.dataset.dia); });
    corpo.addEventListener('pointerleave', () => { if (escolhendo) pintar(''); });
    corpo.addEventListener('keydown', e => {
      const sem = new Date(ms(cursor)).getUTCDay(), vai = { ArrowLeft: () => soma(cursor, -1), ArrowRight: () => soma(cursor, 1), ArrowUp: () => soma(cursor, -7), ArrowDown: () => soma(cursor, 7), Home: () => soma(cursor, -sem), End: () => soma(cursor, 6 - sem), PageUp: () => mudaMes(cursor, -1), PageDown: () => mudaMes(cursor, 1) }[e.key]; if (!vai) return;
      e.preventDefault(); const d = vai(); cursor = limite() && d > limite() ? limite() : d; mes = mes1(cursor); desenhar(true); if (escolhendo) pintar(cursor);
    });
    for (const c of [cDe, cAte]) {
      c.addEventListener('focus', () => c.select());
      c.addEventListener('input', e => { if (!/^delete/.test(e.inputType || '') && c.selectionStart === c.value.length && !/[^\d/]/.test(c.value)) { const n = c.value.replace(/\D/g, ''); c.value = n.length >= 4 ? n.slice(0, 2) + '/' + n.slice(2, 4) + '/' + n.slice(4, 8) : n.length >= 2 ? n.slice(0, 2) + '/' + n.slice(2) : n; } c.removeAttribute('aria-invalid'); });
      c.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return; e.preventDefault(); const x = ler(cDe.value), y = ler(cAte.value), h = limite();
        for (const [k, v] of [[cDe, x], [cAte, y]]) if (!v || (h && v > h)) { if (k !== c && !k.value) { k.focus(); return; } k.setAttribute('aria-invalid', 'true'); dizer(v ? 'Só dá para consultar até ' + (h === hoje() ? 'hoje, ' : '') + br(h) + '.' : 'Confira a data. Exemplo: ' + br(hoje()) + '.', true); k.focus(); return; }
        aplicar(x, y);
      });
    }
    const posicionar = () => {
      if (innerWidth <= 560) { painel.style.cssText = ''; return; } // celular: abre embaixo, inteiro (periodo.css)
      painel.style.maxHeight = innerHeight - 16 + 'px'; const r = botao.getBoundingClientRect(), l = painel.offsetWidth, h = painel.offsetHeight;
      painel.style.left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - l - 12)) + 'px';
      painel.style.top = (r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : r.top - 6 - h >= 8 ? r.top - 6 - h : innerHeight - h - 8) + 'px'; // sem espaço dos dois lados: encosta embaixo, inteiro
    };
    painel.addEventListener('beforetoggle', e => { if (e.newState !== 'open') return; a = de.value || hoje(); b = ate.value || a; escolhendo = false; cursor = b; mes = mes1(b); painel.style.maxHeight = ''; escrever(); for (const c of [cDe, cAte]) c.removeAttribute('aria-invalid'); dizer('Clique no primeiro dia ou digite as datas.'); resumo(); desenhar(); });
    let fora; painel.addEventListener('toggle', e => { const abriu = e.newState === 'open'; botao.setAttribute('aria-expanded', String(abriu)); fora?.abort(); if (!abriu) return; posicionar(); corpo.querySelector('[tabindex="0"]')?.focus({ preventScroll: true }); fora = new AbortController(); for (const ev of ['scroll', 'resize']) addEventListener(ev, x => { if (!(x.target instanceof Node && painel.contains(x.target))) posicionar(); }, { capture: true, passive: true, signal: fora.signal }); });

    const bloco = el('div', { class: 'aerp-field pd-campo' }, el('span', { class: 'aerp-field-label', id: id + '-r' }, tela.rotulo || 'Período'), botao, painel);
    const campoDe = de.closest('.aerp-field') || de, campoAte = ate.closest('.aerp-field') || ate, some = tela.some && form.querySelector(tela.some);
    campoDe.before(bloco); for (const e of [campoDe, campoAte, some]) e?.classList.add('pd-original');
    const espelhar = () => { bloco.hidden = campoDe.hidden; }; new MutationObserver(espelhar).observe(campoDe, { attributes: true, attributeFilter: ['hidden'] }); espelhar();
    bloco.pdTela = tela; bloco.pdAbrir = () => { if (botao.offsetWidth && !painel.matches(':popover-open')) painel.showPopover(); }; if (tela.aoMontar) setTimeout(bloco.pdAbrir, 260);
    form.dataset.periodo = '1'; resumo();
    form.pdConferir = () => { if (de.value + ate.value !== visto && de.value && ate.value) { visto = de.value + ate.value; resumo(); } }; // a tela mudou as datas sozinha (importar extrato)
  }
  let pedido = false; const agendar = () => { if (pedido) return; pedido = true; queueMicrotask(() => { pedido = false; for (const t of TELAS) for (const f of document.querySelectorAll(t.onde)) f.dataset.periodo ? f.pdConferir?.() : (!t.serve || t.serve(f)) && montar(f, t); }); };
  // escolheu "datas" no seletor de período: o calendário já abre
  document.addEventListener('change', e => { const s = e.target; if (s.tagName !== 'SELECT' || s.value !== 'custom') return; setTimeout(() => { for (const b of document.querySelectorAll('.pd-campo')) if (b.pdTela?.abre === s.name && b.querySelector('.pd-botao').offsetWidth) return b.pdAbrir(); }, 160); });
  if (HTMLElement.prototype.showPopover) { new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true }); agendar(); } // navegador antigo: ficam De, Até e Consultar
})();
