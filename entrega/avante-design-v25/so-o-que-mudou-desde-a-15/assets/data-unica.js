// Avante Lab: calendário do Avante nos campos de uma data só (vencimento, competência, emissão...).
// O campo é o original: digitar, obrigatório, mínima e máxima continuam iguais. Só o calendário do navegador é trocado.
// Vale sozinho para todo input[type=date] da tela. Funções de data em periodo.js (window.labDatas).
(() => {
  const D = window.labDatas; if (!D || !HTMLElement.prototype.showPopover) return; // navegador antigo: fica o calendário dele
  const { MESES, SEMANA, ms, iso, soma, mes1, fimMes, mudaMes, longa, br, hojeBR, el } = D;
  document.documentElement.dataset.labData = '1';
  const PRAZO = /venc|previst|previs|entrega|validade|prazo|vig[êe]ncia|t[ée]rmino|fim|pr[óo]xim|primeir|parcela|agend/i;
  const serve = i => i instanceof HTMLInputElement && i.type === 'date' && !i.disabled && !i.readOnly && !i.closest('.pd-original') && i.closest('#aerp-app');
  let campo = null, mes = '', cursor = '', anos = false, tocado = null, fechou = null, toque = false;

  const titulo = el('button', { type: 'button', class: 'du-titulo', id: 'du-titulo', onclick: () => { anos = !anos; desenhar(); (anos ? meses.querySelector('[aria-pressed=true]:not(:disabled)') || meses.querySelector('button:not(:disabled)') : corpo.querySelector('[tabindex="0"]'))?.focus(); } });
  const antes = el('button', { type: 'button', class: 'pd-seta', onclick: () => andar(-1) }), depois = el('button', { type: 'button', class: 'pd-seta pd-depois', onclick: () => andar(1) });
  const atalhos = el('div', { class: 'du-atalhos', role: 'group', 'aria-label': 'Atalhos' }), corpo = el('div', { role: 'rowgroup' }), meses = el('div', { class: 'du-meses', role: 'group', 'aria-label': 'Meses' });
  const grade = el('div', { class: 'pd-grade', role: 'grid', 'aria-labelledby': 'du-titulo' }, el('div', { class: 'pd-semana', role: 'row' }, ...SEMANA.map(d => el('span', { role: 'columnheader', 'aria-label': d }, d[0].toUpperCase()))), corpo);
  const painel = el('div', { class: 'pd-painel du-painel', popover: 'auto', role: 'dialog' }, el('div', { class: 'pd-calendario' }, atalhos, el('div', { class: 'pd-mes' }, antes, titulo, depois), grade, meses));
  const caixa = el('div', { class: 'du-caixa', 'data-periodo': '1' }, painel);

  const pode = d => (!campo.min || d >= campo.min) && (!campo.max || d <= campo.max), cabe = d => campo.max && d > campo.max ? campo.max : campo.min && d < campo.min ? campo.min : d;
  const rotulo = () => (campo.closest('.aerp-field')?.querySelector('.aerp-field-label')?.firstChild?.textContent || campo.getAttribute('aria-label') || 'Data').trim();
  function escolher(d) {
    const c = campo; painel.hidePopover(); c.focus({ preventScroll: true }); if (c.value === d) return;
    c.value = d; for (const ev of ['input', 'change']) c.dispatchEvent(new Event(ev, { bubbles: true })); // igual ao calendário do navegador
  }
  function andar(n) { mes = mes1(mes, anos ? n * 12 : n); desenhar(); }
  function atalhar() {
    const h = hojeBR(), op = PRAZO.test(rotulo()) ? [['Hoje', h], ['Amanhã', soma(h, 1)], ['Em 7 dias', soma(h, 7)], ['Em 15 dias', soma(h, 15)], ['Em 30 dias', soma(h, 30)]] : [['Ontem', soma(h, -1)], ['Hoje', h], ['Amanhã', soma(h, 1)]];
    const botoes = op.filter(([, d]) => pode(d)).map(([n, d]) => el('button', { type: 'button', 'aria-pressed': String(campo.value === d), title: br(d), onclick: () => escolher(d) }, n));
    if (!campo.required && campo.value) botoes.push(el('button', { type: 'button', class: 'du-limpar', onclick: () => escolher('') }, 'Limpar'));
    atalhos.replaceChildren(...botoes); atalhos.hidden = !botoes.length;
  }
  function desenhar(focar) {
    const h = hojeBR(), inicio = soma(mes, -new Date(ms(mes)).getUTCDay()), linhas = [], ano = mes.slice(0, 4), noAno = d => anos ? d.slice(0, 4) : d.slice(0, 7);
    titulo.textContent = anos ? ano : MESES[+mes.slice(5, 7) - 1] + ' de ' + ano; titulo.setAttribute('aria-expanded', String(anos)); titulo.setAttribute('aria-label', titulo.textContent + (anos ? ', voltar aos dias' : ', escolher mês e ano'));
    antes.setAttribute('aria-label', anos ? 'Ano anterior' : 'Mês anterior'); depois.setAttribute('aria-label', anos ? 'Próximo ano' : 'Próximo mês');
    antes.disabled = !!campo.min && noAno(mes) <= noAno(campo.min); depois.disabled = !!campo.max && noAno(mes) >= noAno(campo.max); grade.hidden = anos; meses.hidden = !anos;
    if (anos) { meses.replaceChildren(...MESES.map((m, i) => { const a = ano + '-' + String(i + 1).padStart(2, '0') + '-01', e = el('button', { type: 'button', 'aria-pressed': String(a === mes), 'aria-label': m + ' de ' + ano, onclick: () => { mes = a; anos = false; desenhar(true); } }, m.slice(0, 3)); e.disabled = (campo.max && a > campo.max) || (campo.min && fimMes(a) < campo.min); return e; })); return; }
    if (cursor.slice(0, 7) !== mes.slice(0, 7)) cursor = mes; cursor = cabe(cursor);
    for (let s = 0; s < 6; s++) linhas.push(el('div', { role: 'row' }, ...Array.from({ length: 7 }, (_, i) => {
      const d = soma(inicio, s * 7 + i); if (d.slice(0, 7) !== mes.slice(0, 7)) return el('span', { role: 'gridcell' });
      const e = el('button', { type: 'button', tabindex: d === cursor ? '0' : '-1', 'aria-label': longa(d) }, String(+d.slice(8))), sel = d === campo.value; if (d === h) e.setAttribute('aria-current', 'date'); e.disabled = !pode(d);
      return el('span', { role: 'gridcell', 'data-dia': d, 'aria-selected': String(sel), class: sel ? 'is-inicio is-fim' : '' }, e);
    })));
    corpo.replaceChildren(...linhas); if (focar) corpo.querySelector('[tabindex="0"]')?.focus();
  }
  function posicionar() {
    if (innerWidth <= 560) { painel.style.cssText = ''; return; }
    painel.style.maxHeight = innerHeight - 16 + 'px'; const r = campo.getBoundingClientRect(), l = painel.offsetWidth, h = painel.offsetHeight;
    painel.style.left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - l - 12)) + 'px';
    painel.style.top = (r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : r.top - 6 - h >= 8 ? r.top - 6 - h : innerHeight - h - 8) + 'px';
  }
  let fora;
  function abrir(c, teclado) {
    if (painel.matches(':popover-open')) painel.hidePopover();
    campo = c; anos = false; cursor = cabe(c.value || hojeBR()); mes = mes1(cursor); painel.setAttribute('aria-label', 'Escolher data: ' + rotulo());
    const casa = c.closest('dialog') || document.getElementById('aerp-app'); if (caixa.parentElement !== casa) casa.append(caixa); // dentro do formulário aberto, senão ele fica inacessível
    atalhar(); desenhar(); painel.showPopover(); posicionar(); if (teclado) corpo.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    if (toque) c.readOnly = true; // no toque, evita que o calendário do celular abra junto
    fora = new AbortController(); for (const ev of ['scroll', 'resize']) addEventListener(ev, e => { if (e.target instanceof Node && painel.contains(e.target)) return; campo.isConnected ? posicionar() : painel.hidePopover(); }, { capture: true, passive: true, signal: fora.signal });
  }
  painel.addEventListener('beforetoggle', e => { if (e.newState !== 'closed') return; fora?.abort(); if (toque) campo.readOnly = false; if (tocado === campo) { fechou = campo; setTimeout(() => { fechou = null; }, 400); } });
  corpo.addEventListener('click', e => { const c = e.target.closest('button')?.parentElement; if (c) escolher(c.dataset.dia); });
  corpo.addEventListener('keydown', e => {
    const sem = new Date(ms(cursor)).getUTCDay(), vai = { ArrowLeft: () => soma(cursor, -1), ArrowRight: () => soma(cursor, 1), ArrowUp: () => soma(cursor, -7), ArrowDown: () => soma(cursor, 7), Home: () => soma(cursor, -sem), End: () => soma(cursor, 6 - sem), PageUp: () => mudaMes(cursor, e.shiftKey ? -12 : -1), PageDown: () => mudaMes(cursor, e.shiftKey ? 12 : 1) }[e.key]; if (!vai) return;
    e.preventDefault(); cursor = cabe(vai()); mes = mes1(cursor); desenhar(true);
  });
  painel.addEventListener('keydown', e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); const c = campo; painel.hidePopover(); c.focus({ preventScroll: true }); });

  // clicar no campo abre; clicar de novo fecha. O foco fica no campo, para continuar digitando
  document.addEventListener('pointerdown', e => { tocado = serve(e.target) ? e.target : null; toque = e.pointerType === 'touch'; if (tocado && toque && !(painel.matches(':popover-open') && campo === tocado)) { tocado.readOnly = true; const c = tocado; setTimeout(() => { if (!painel.matches(':popover-open')) c.readOnly = false; }, 700); } }, true);
  document.addEventListener('click', e => { const c = e.target; if (c !== tocado || !(serve(c) || (toque && c.type === 'date'))) return; e.preventDefault(); if (fechou === c) { fechou = null; return; } abrir(c); }, true);
  document.addEventListener('keydown', e => {
    const c = e.target; if (!serve(c)) return; const aberto = painel.matches(':popover-open') && campo === c;
    if (e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); aberto ? corpo.querySelector('[tabindex="0"]')?.focus() : abrir(c, true); }
    else if (aberto && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); painel.hidePopover(); }
    else if (aberto && (e.key === 'Tab' || e.key === 'Enter')) painel.hidePopover();
  }, true);
  document.addEventListener('input', e => { if (e.target === campo && painel.matches(':popover-open') && campo.value) { cursor = cabe(campo.value); mes = mes1(cursor); anos = false; atalhar(); desenhar(); } }, true); // digitou: o calendário acompanha
})();
