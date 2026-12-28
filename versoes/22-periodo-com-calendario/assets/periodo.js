// Avante Lab: um campo "Período" com atalhos e calendário no lugar de De, Até e Consultar.
// Os campos originais continuam na página (escondidos) e são eles que fazem a consulta. Usado na Conciliação bancária.
// Para levar a outra tela, inclua o formulário em ALVO: ele precisa ter input[name=from], input[name=to] e consultar no "submit".
(() => {
  const ALVO = '.aerp-bank-filters', DIA = 864e5;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  // datas como texto AAAA-MM-DD, sempre em UTC, para o fuso não mudar o dia
  const ms = d => Date.parse(d + 'T00:00:00Z'), iso = n => new Date(n).toISOString().slice(0, 10), soma = (d, n) => iso(ms(d) + n * DIA);
  const mes1 = (d, n = 0) => iso(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1)), fimMes = d => soma(mes1(d, 1), -1);
  const mudaMes = (d, n) => { const a = mes1(d, n), f = fimMes(a); return a.slice(0, 8) + (d.slice(8) > f.slice(8) ? f.slice(8) : d.slice(8)); };
  const br = d => d.split('-').reverse().join('/'), curta = (d, ano) => +d.slice(8) + ' ' + MESES[+d.slice(5, 7) - 1].slice(0, 3) + (ano ? ' ' + d.slice(0, 4) : '');
  const longa = d => +d.slice(8) + ' de ' + MESES[+d.slice(5, 7) - 1] + ' de ' + d.slice(0, 4);
  const ler = t => { const m = /^(\d{1,2})\D?(\d{1,2})\D?(\d{4}|\d{2})$/.exec(t.trim()); if (!m) return ''; const d = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), n = ms(d); return Number.isFinite(n) && iso(n) === d ? d : ''; };
  const ATALHOS = [['Hoje', h => [h, h]], ['Ontem', h => [soma(h, -1), soma(h, -1)]], ['Últimos 7 dias', h => [soma(h, -6), h]], ['Últimos 30 dias', h => [soma(h, -29), h]], ['Últimos 90 dias', h => [soma(h, -89), h]], ['Este mês', h => [mes1(h), h]], ['Mês passado', h => [mes1(h, -1), soma(mes1(h), -1)]]];
  const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k === 'class' ? e.className = v : k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...filhos); return e; };
  let serie = 0;

  function montar(form) {
    const de = form.querySelector('input[name=from]'), ate = form.querySelector('input[name=to]'); if (!de || !ate) return;
    const hoje = () => ate.max || iso(Date.now()), id = 'pd-' + ++serie;
    let a = de.value, b = ate.value, visto = a + b, cursor = b, mes = mes1(b), escolhendo = false;

    const titulo = el('strong'), detalhe = el('small');
    const botao = el('button', { type: 'button', class: 'pd-botao', id: id + '-b', popovertarget: id, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-labelledby': `${id}-r ${id}-b` }, el('span', { class: 'pd-textos' }, titulo, detalhe));
    const atalhos = ATALHOS.map(([nome, faz]) => el('button', { type: 'button', onclick: () => aplicar(...faz(hoje())) }, nome));
    const campo = nome => el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '10', placeholder: 'dd/mm/aaaa', 'aria-label': nome, 'aria-describedby': id + '-d' });
    const cDe = campo('Primeiro dia'), cAte = campo('Último dia'), dica = el('p', { class: 'pd-dica', id: id + '-d', role: 'status' });
    const nomeMes = el('strong', { id: id + '-m', 'aria-live': 'polite' }), antes = el('button', { type: 'button', class: 'pd-seta', 'aria-label': 'Mês anterior', onclick: () => irMes(-1) }), depois = el('button', { type: 'button', class: 'pd-seta pd-depois', 'aria-label': 'Próximo mês', onclick: () => irMes(1) });
    const corpo = el('div', { role: 'rowgroup' }), grade = el('div', { class: 'pd-grade', role: 'grid', 'aria-labelledby': id + '-m' }, el('div', { class: 'pd-semana', role: 'row' }, ...SEMANA.map(d => el('span', { role: 'columnheader', 'aria-label': d }, d[0].toUpperCase()))), corpo);
    const painel = el('div', { class: 'pd-painel', id, popover: 'auto', role: 'dialog', 'aria-label': 'Escolher período' },
      el('div', { class: 'pd-atalhos', role: 'group', 'aria-label': 'Atalhos' }, ...atalhos),
      el('div', { class: 'pd-calendario' }, el('div', { class: 'pd-digitar' }, cDe, el('span', { 'aria-hidden': 'true' }, 'até'), cAte), dica, el('div', { class: 'pd-mes' }, antes, nomeMes, depois), grade));

    function resumo() {
      const x = de.value, y = ate.value, h = hoje(), i = ATALHOS.findIndex(([, f]) => f(h).join() === [x, y].join()), ano = x.slice(0, 4) !== h.slice(0, 4) || y.slice(0, 4) !== h.slice(0, 4), dias = Math.round((ms(y) - ms(x)) / DIA) + 1;
      const faixa = x === y ? curta(x, ano) : (x.slice(0, 7) === y.slice(0, 7) ? +x.slice(8) : curta(x, ano)) + ' a ' + curta(y, ano);
      titulo.textContent = i < 0 ? faixa : ATALHOS[i][0]; detalhe.textContent = i < 0 ? dias + (dias === 1 ? ' dia' : ' dias') : faixa; atalhos.forEach((e, n) => e.setAttribute('aria-pressed', String(n === i)));
    }
    const dizer = (t, erro) => { dica.textContent = t; dica.classList.toggle('is-erro', !!erro); };
    function pintar(ponta = b) { // ponta: dia sob o mouse enquanto falta escolher o último
      const [x, y] = ponta && ponta < a ? [ponta, a] : [a, ponta || a];
      for (const c of corpo.querySelectorAll('[data-dia]')) { const d = c.dataset.dia, dentro = d >= x && d <= y; c.classList.toggle('is-dentro', dentro); c.classList.toggle('is-inicio', d === x); c.classList.toggle('is-fim', d === y); c.setAttribute('aria-selected', String(dentro)); }
    }
    function desenhar(focar) {
      const h = hoje(), inicio = soma(mes, -new Date(ms(mes)).getUTCDay()), linhas = [];
      nomeMes.textContent = MESES[+mes.slice(5, 7) - 1] + ' de ' + mes.slice(0, 4); depois.disabled = mes >= mes1(h);
      if (cursor.slice(0, 7) !== mes.slice(0, 7)) cursor = mes; if (cursor > h) cursor = h;
      for (let s = 0; s < 6; s++) linhas.push(el('div', { role: 'row' }, ...Array.from({ length: 7 }, (_, i) => { // sempre 6 semanas: a altura não pula
        const d = soma(inicio, s * 7 + i); if (d.slice(0, 7) !== mes.slice(0, 7)) return el('span', { role: 'gridcell' });
        const e = el('button', { type: 'button', tabindex: d === cursor ? '0' : '-1', 'aria-label': longa(d) }, String(+d.slice(8))); if (d === h) e.setAttribute('aria-current', 'date'); if (d > h) e.disabled = true;
        return el('span', { role: 'gridcell', 'data-dia': d }, e);
      })));
      corpo.replaceChildren(...linhas); pintar(); if (focar) corpo.querySelector('[tabindex="0"]')?.focus();
    }
    const irMes = n => { mes = mes1(mes, n); desenhar(); posicionar(); };
    const escrever = () => { cDe.value = br(a); cAte.value = b ? br(b) : ''; };
    function aplicar(x, y) { if (x > y) [x, y] = [y, x]; de.value = x; ate.value = y; escolhendo = false; visto = x + y; resumo(); painel.hidePopover(); form.requestSubmit(); }
    function clicar(d) {
      cursor = d; if (escolhendo) return aplicar(a, d);
      escolhendo = true; a = d; b = ''; escrever(); dizer('Agora clique no último dia.'); atalhos.forEach(e => e.setAttribute('aria-pressed', 'false')); for (const e of corpo.querySelectorAll('button')) e.tabIndex = e.parentElement.dataset.dia === d ? 0 : -1; pintar();
    }
    corpo.addEventListener('click', e => { const c = e.target.closest('button')?.parentElement; if (c) clicar(c.dataset.dia); });
    corpo.addEventListener('pointerover', e => { const c = e.target.closest('[data-dia]'); if (escolhendo && c && c.dataset.dia <= hoje()) pintar(c.dataset.dia); });
    corpo.addEventListener('pointerleave', () => { if (escolhendo) pintar(''); });
    corpo.addEventListener('keydown', e => {
      const sem = new Date(ms(cursor)).getUTCDay(), vai = { ArrowLeft: () => soma(cursor, -1), ArrowRight: () => soma(cursor, 1), ArrowUp: () => soma(cursor, -7), ArrowDown: () => soma(cursor, 7), Home: () => soma(cursor, -sem), End: () => soma(cursor, 6 - sem), PageUp: () => mudaMes(cursor, -1), PageDown: () => mudaMes(cursor, 1) }[e.key]; if (!vai) return;
      e.preventDefault(); const d = vai(); cursor = d > hoje() ? hoje() : d; mes = mes1(cursor); desenhar(true); if (escolhendo) pintar(cursor);
    });
    for (const c of [cDe, cAte]) {
      c.addEventListener('focus', () => c.select());
      c.addEventListener('input', e => { if (!/^delete/.test(e.inputType || '') && c.selectionStart === c.value.length && !/[^\d/]/.test(c.value)) { const n = c.value.replace(/\D/g, ''); c.value = n.length >= 4 ? n.slice(0, 2) + '/' + n.slice(2, 4) + '/' + n.slice(4, 8) : n.length >= 2 ? n.slice(0, 2) + '/' + n.slice(2) : n; } c.removeAttribute('aria-invalid'); });
      c.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return; e.preventDefault(); const x = ler(cDe.value), y = ler(cAte.value), h = hoje();
        for (const [k, v] of [[cDe, x], [cAte, y]]) if (!v || v > h) { if (k !== c && !k.value) { k.focus(); return; } k.setAttribute('aria-invalid', 'true'); dizer(v ? 'Só dá para consultar até hoje, ' + br(h) + '.' : 'Confira a data. Exemplo: ' + br(h) + '.', true); k.focus(); return; }
        aplicar(x, y);
      });
    }
    const posicionar = () => {
      if (innerWidth <= 560) { painel.style.cssText = ''; return; } // celular: abre embaixo, inteiro (periodo.css)
      painel.style.maxHeight = innerHeight - 16 + 'px'; const r = botao.getBoundingClientRect(), l = painel.offsetWidth, h = painel.offsetHeight;
      painel.style.left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - l - 12)) + 'px';
      painel.style.top = (r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : r.top - 6 - h >= 8 ? r.top - 6 - h : innerHeight - h - 8) + 'px'; // sem espaço dos dois lados: encosta embaixo, inteiro
    };
    painel.addEventListener('beforetoggle', e => { if (e.newState !== 'open') return; a = de.value; b = ate.value; escolhendo = false; cursor = b; mes = mes1(b); painel.style.maxHeight = ''; escrever(); for (const c of [cDe, cAte]) c.removeAttribute('aria-invalid'); dizer('Clique no primeiro dia ou digite as datas.'); resumo(); desenhar(); });
    let fora; painel.addEventListener('toggle', e => { const abriu = e.newState === 'open'; botao.setAttribute('aria-expanded', String(abriu)); fora?.abort(); if (!abriu) return; posicionar(); corpo.querySelector('[tabindex="0"]')?.focus({ preventScroll: true }); fora = new AbortController(); for (const ev of ['scroll', 'resize']) addEventListener(ev, x => { if (!(x.target instanceof Node && painel.contains(x.target))) posicionar(); }, { capture: true, passive: true, signal: fora.signal }); });

    const bloco = el('div', { class: 'aerp-field pd-campo' }, el('span', { class: 'aerp-field-label', id: id + '-r' }, 'Período'), botao, painel);
    de.closest('.aerp-field').before(bloco); for (const e of [de.closest('.aerp-field'), ate.closest('.aerp-field'), form.querySelector('button[type=submit]')]) e?.classList.add('pd-original');
    form.dataset.periodo = '1'; resumo();
    form.pdConferir = () => { if (de.value + ate.value !== visto && de.value && ate.value) { visto = de.value + ate.value; resumo(); } }; // a tela mudou as datas sozinha (importar extrato)
  }
  let pedido = false; const agendar = () => { if (pedido) return; pedido = true; queueMicrotask(() => { pedido = false; for (const f of document.querySelectorAll(ALVO)) f.dataset.periodo ? f.pdConferir?.() : montar(f); }); };
  if (HTMLElement.prototype.showPopover) { new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true }); agendar(); } // navegador antigo: ficam De, Até e Consultar
})();
