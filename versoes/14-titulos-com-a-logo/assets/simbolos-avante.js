// Avante Lab: símbolos próprios, desenhados com o traço da logo. Só troca o desenho; não muda dados nem regras.
(() => {
  // Os dois blocos inclinados da logo (grade 40 x 32)
  const DIREITA = 'M15.6 2h7.6c1.2 0 2.2.6 2.8 1.7L39.4 29.1c.2.5-.1.9-.6.9H28.4c-1.4 0-2.6-.8-3.2-2L14.9 3.1c-.2-.5.1-1.1.7-1.1Z';
  const ESQUERDA = 'M10.6 13.7h8.6L11.9 28.2c-.6 1.1-1.7 1.8-3 1.8H.9c-.5 0-.8-.5-.5-.9l8.3-14.1c.4-.8 1.1-1.3 1.9-1.3Z';
  const logo = classe => `<path class="${classe} a" pathLength="1" d="${DIREITA}"/><path class="${classe} b" pathLength="1" d="${ESQUERDA}"/>`;

  // [traço principal, traço de destaque] numa grade de 48. As inclinações seguem a logo (1 para 2).
  const CIRCULO = 'M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34';
  const D = {
    dashboard: ['M8 8h13v13H8zM27 27h13v13H27z', 'M27 8h7l6 13h-7zM15 27h6l-6 13H8z'],
    products: ['M24 6l16 8v19l-16 8-16-8V14z', 'M8 14l16 8 16-8M24 22v19M16 10l16 8v7'],
    stock: ['M7 7v34M41 7v34M7 24h34M7 39h34M14 39v-8h12v8', 'M23 10h6l6 14h-6zM20 17l-4 7'],
    recipes: ['M11 7h19l7 7v27H11z', 'M30 7v7h7M17 21h14M17 27h14M17 33l4 0M27 33l4 0'],
    orders: ['M12 7h24v34l-6-4-6 4-6-4-6 4z', 'M18 16h12M18 23h12M18 30h5'],
    receipt: ['M22 41H11V7h17l8 8v6', 'M28 7v8h8M17 20h9M17 27h5M27 41l2-7 9-9 5 5-9 9z'],
    link: ['M9 9h11q2 0 3 2l6 13q1 2-1 2H17q-2 0-3-2L8 11q-1-2 1-2z', 'M20 22h11q2 0 3 2l6 13q1 2-1 2H28q-2 0-3-2l-6-13q-1-2 1-2z'],
    bank: ['M24 6l18 10H6zM6 41h36M9 35h30', 'M13 22v13M24 22v13M35 22v13'],
    settings: ['M6 15h8M22 15h20M6 33h20M34 33h8', 'M12 8h5l7 14h-5zM24 26h5l7 14h-5z'],
    reports: ['M6 41h36M10 41V30l7-3v14M21 41V22l7-3v22M32 41V13l7-3v31', 'M9 21l10-6 6 2L35 5'],
    pdv: ['M7 9h34v22H7zM24 31v9M14 40h20', 'M23 14h4l6 12h-5zM21 19l-4 7h-4'],
    clock: [CIRCULO, 'M24 14v11l9 5'],
    check: ['M40 21a17 17 0 1 1-9-12', 'M16 23l8 8 17-20'],
    moneyIn: ['M7 27v14h34V27M7 27h7l4 7h12l4-7h7', 'M24 6v20M16 18l8 8 8-8'],
    moneyOut: ['M7 27v14h34V27M7 27h7l4 7h12l4-7h7', 'M24 27V7M16 15l8-8 8 8'],
    company: ['M9 41V17l14-8v32M23 19h16v22M5 41h38', 'M14 22h4M14 29h4M29 26h4M29 33h4'],
    customers: ['M20 7a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15M6 41l5-11q1-2 4-2h10q3 0 4 2l5 11', 'M31 8a7.500 7.500 0 0 1 0 13M34 28q3 0 4 2l5 11'],
    cash: ['M38 15V9L9 14M9 14h30q2 0 2 2v22q0 2-2 2H9q-2 0-2-2V16q0-2 2-2z', 'M41 22H31l-3 5 3 5h10'],
    card: ['M9 10h30q3 0 3 3v22q0 3-3 3H9q-3 0-3-3V13q0-3 3-3z', 'M6 18h36M12 30h9M30 32l3-6M35 32l3-6'],
    layers: ['M24 6l18 9-18 9-18-9z', 'M6 24l18 9 18-9M6 32l18 9 18-9'],
    split: ['M24 42V29M24 29l-12-7V8M24 29l12-7V8', 'M7 14l5-7 5 7M31 14l5-7 5 7'],
    vendors: ['M9 34H5V11h22v23h-8M27 19h9l7 8v7h-3M30 34h-3', 'M14 30a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9M35 30a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9M11 17l5 10'],
    purchases: ['M11 16h26l4 25H7z', 'M17 22v-7a7 7 0 0 1 14 0v7'],
    search: ['M21 7a14 14 0 1 0 0 28 14 14 0 0 0 0-28', 'M31 31l10 10M15 21a6 6 0 0 1 6-6'],
    info: [CIRCULO, 'M24 22v11M24 15v.4'],
    lock: ['M10 21h28v20H10z', 'M16 21v-6a8 8 0 0 1 16 0v6M24 28v6'],
    mail: ['M6 10h36v28H6z', 'M6 11l18 15 18-15'],
    chat: ['M7 8h34v24H22l-10 9v-9H7z', 'M14 17h20M14 24h12'],
    radar: ['M24 7a17 17 0 1 0 17 17', 'M24 15a9 9 0 1 0 9 9M24 24l8-16'],
    audit: ['M24 6l16 7v12c0 9-7 14-16 17-9-3-16-8-16-17V13z', 'M16 24l6 6 11-13'],
    arrow: ['M7 24h32', 'M27 11l13 13-13 13'],
    eye: ['M5 24s7-12 19-12 19 12 19 12-7 12-19 12S5 24 5 24z', 'M24 18a6 6 0 1 0 0 12 6 6 0 0 0 0-12'],
    discount: ['M8 24V8h16l17 17-16 16z', 'M16 16h.4M21 30l7-9'],
    expand: ['M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30', 'M20 20l-6-6M28 28l6 6'],
    plus: ['M24 8v32', 'M8 24h32'],
    // Símbolos das telas
    safe: ['M7 8h34v30H7zM13 38v4M35 38v4', 'M23 15a8 8 0 1 0 0 16 8 8 0 0 0 0-16M23 15v5M23 26v5M36 18v10'],
    calendar: ['M8 11h32v30H8zM8 20h32', 'M16 6v9M32 6v9M23 26h6l4 8h-6z'],
    savings: ['M12 28h24l-3 13H15z', 'M24 28V14M24 19c0-7 4-11 12-11 0 7-4 11-12 11M24 24c0-5-4-9-11-9 0 6 4 9 11 9'],
    house: ['M6 23L24 8l18 15M11 19v22h26V19', 'M20 41V29h8v12'],
    car: ['M8 33H6v-8l6-3 5-9h14l7 9 4 3v8h-2M19 33h10', 'M13.5 28.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10M34.5 28.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 22h26M24 13v9'],
    key: ['M16 7a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M23 24l17 17M34 35l5-5M28 29l4-4'],
    folder: ['M6 10h13l5 7h18v24H6z', 'M6 25h36M28 31h5l3 5h-5z'],
    phone: ['M14 5h20v38H14z', 'M21 37h6M19 15h4l6 12h-5z'],
    bulb: ['M18 33c0-5-6-8-6-15a12 12 0 0 1 24 0c0 7-6 10-6 15z', 'M18 39h12M21 44h6M24 33V22M19 18l5 4 5-4'],
    drop: ['M24 6c7 9 12 14 12 21a12 12 0 0 1-24 0c0-7 5-12 12-21z', 'M18 28a6 6 0 0 0 6 6'],
    tool: ['M24 6l16 9v18l-16 9-16-9V15z', 'M24 17a7 7 0 1 0 0 14 7 7 0 0 0 0-14'],
    scale: ['M24 7v34M15 41h18M9 13h30', 'M9 13L4 28h10zM39 13l-5 15h10z'],
    terminal: ['M12 5h24v38H12z', 'M17 11h14v9H17zM18 27h1M24 27h.4M29 27h1M18 35h1M24 35h.4M29 35h1'],
    coins: ['M18 8c7 0 12 2 12 5s-5 5-12 5-12-2-12-5 5-5 12-5M6 13v17c0 3 4 5 8 5M6 21c0 3 4 5 8 5', 'M30 23c7 0 12 2 12 5s-5 5-12 5-12-2-12-5 5-5 12-5M18 28v9c0 3 5 5 12 5s12-2 12-5v-9'],
    contract: ['M10 6h20l8 8v28H10z', 'M30 6v8h8M16 22h14M16 28h8M15 37q4-7 6 0t8-2'],
    bill: ['M8 8h32v32H8zM8 18h32', 'M14 24v10M19 24v10M23 24v10M29 24v10M34 24v10'],
    calc: ['M11 6h26v36H11z', 'M16 12h16v8H16zM17 27h.4M24 27h.4M31 27h.4M17 35h.4M24 35h.4M31 35h.4'],
    loss: ['M24 6l16 8v19l-16 8-16-8V14z', 'M18 17l12 13M30 17L18 30'],
    count: ['M12 10h24v32H12zM19 6h10v8H19z', 'M18 24l3 3 6-7M18 34h12'],
    badge: ['M9 12h30v30H9zM20 6h8v9h-8z', 'M24 20a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M16 37q1-5 8-5t8 5'],
    image: ['M7 9h34v30H7z', 'M7 33l10-11 8 9 5-5 11 11M31 17h.4'],
    plug: ['M17 6v11M31 6v11M11 17h26v7c0 7-6 12-13 12s-13-5-13-12z', 'M24 36v8M21 22h3l4 8h-3z'],
    flow: ['M8 8h13v13H8zM27 27h13v13H27z', 'M21 14h13v13M14 21v13h13'],
  };
  for (const [a, b] of [['team', 'customers'], ['note', 'chat'], ['companyBuilding', 'company'], ['archive', 'stock'], ['barcode', 'stock'], ['copy', 'receipt'], ['bell', 'radar'], ['refresh', 'clock'], ['chart', 'reports'], ['trend', 'reports'], ['users', 'customers'], ['file', 'recipes']]) D[a] = D[b];

  const glifo = nome => D[nome] ? `<path class="t1" d="${D[nome][0]}"/><path class="t2" d="${D[nome][1]}"/>` : '';
  const desenho = (nome, peca) => peca
    ? `<g class="lab-fundo" transform="translate(13 15) scale(1.2)">${logo('tl')}</g><g transform="translate(9.1 9.1) scale(.62)">${glifo(nome)}</g>`
    : glifo(nome);

  // Símbolos que viram uma peça do menu (azul-marinho com as linhas da logo)
  const PECAS = ['aerp-workbench-emblem', 'aerp-production-empty-symbol', 'aerp-empty-icon', 'aerp-loss-emblem', 'aerp-market-heading-icon', 'aerp-extension-mark', 'aerp-context-symbol', 'aerp-operation-symbol', 'aerp-form-context-icon', 'aerp-welcome-symbol', 'aerp-template-symbol', 'aerp-program-symbol', 'aerp-partner-mark', 'aerp-partner-form-mark', 'aerp-notice-symbol', 'aerp-investment-tile-icon', 'aerp-register-tile-icon', 'aerp-monitor-alert-icon', 'aerp-workflow-symbol', 'aerp-setup-success-icon', 'aerp-suggestion-icon', 'aerp-gateway-receipt-icon', 'aerp-home-disclosure-icon', 'aerp-monitor-clear-check', 'aerp-builder-step-icon', 'aerp-document-block-icon'].map(c => '.' + c + '>svg[data-icon]').join();
  const SOLTOS = '.aerp-recipes-heading>svg[data-icon], .aerp-team-intro>svg[data-icon]';
  // Símbolos pequenos: só o traço novo, sem a peça
  const TRACOS = '.aerp-editor-photo-preview>svg[data-icon], .aerp-form-context>svg[data-icon], .aerp-automation-effect>svg[data-icon], .aerp-loan-lender-logo>svg[data-icon], .aerp-owner-warning>svg[data-icon], .aerp-bank-select-mark>svg[data-icon], .aerp-cue>svg[data-icon], .aerp-painel-kpi-top>svg[data-icon], .aerp-monitor-indicator-top>svg[data-icon], .aerp-product-miniature>svg[data-icon], .aerp-product-icon>svg[data-icon], .aerp-painel-orbit>svg[data-icon], .aerp-market-shelf>svg[data-icon], .aerp-loan-metric-label>svg[data-icon], .aerp-automation-stat svg[data-icon], .aerp-assistant-task>svg[data-icon], .hera-suggestion-group svg[data-icon], .hera-tool-option>svg[data-icon], .aerp-main :is(header,h2,h3)>svg[data-icon]';

  function trocar(svg, peca) {
    const nome = svg.dataset.icon; if (svg.dataset.lab === nome || !D[nome]) return;
    svg.dataset.lab = nome; svg.setAttribute('viewBox', '0 0 48 48'); svg.classList.add(peca ? 'lab-simbolo' : 'lab-traco');
    svg.innerHTML = desenho(nome, peca);
  }
  const svgLogo = classe => { const s = document.createElement('span'); s.className = classe; s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<svg viewBox="-1 0 42 32">${logo('tl')}</svg>`; return s; };
  const MARCA = `<svg viewBox="0 0 40 32" class="lab-marca" aria-hidden="true"><path class="m1" d="${DIREITA}"/><path class="m2" d="${ESQUERDA}"/></svg>`;

  window.labGlifo = glifo; window.labMarca = MARCA;
  function aplicar() {
    for (const s of document.querySelectorAll(PECAS)) { s.parentElement.classList.contains('lab-peca') || s.parentElement.classList.add('lab-peca'); trocar(s, true); }
    for (const s of document.querySelectorAll(SOLTOS)) { s.classList.contains('lab-peca') || s.classList.add('lab-peca'); trocar(s, true); }
    for (const s of document.querySelectorAll(TRACOS)) trocar(s, false);
    // Hera: a logo entra no lugar do urso e do átomo
    for (const m of document.querySelectorAll('.hera-companion:not(:has(>.lab-marca))')) m.insertAdjacentHTML('beforeend', MARCA);
    for (const g of document.querySelectorAll('img.hera-trigger-mark, img[src*="hera-orbit"]')) { g.hidden || (g.hidden = true); if (!g.nextElementSibling?.classList.contains('lab-marca')) g.insertAdjacentHTML('afterend', MARCA); }
    for (const a of document.querySelectorAll('.hera-atmosphere:not(:has(.lab-linhas))')) a.append(svgLogo('lab-linhas'));
    // Radar: linhas da logo no lugar do círculo
    for (const h of document.querySelectorAll('.aerp-control-hero:not(:has(>.lab-linhas))')) h.append(svgLogo('lab-linhas'), svgLogo('lab-linhas lab-varredura'));
    for (const r of document.querySelectorAll('.aerp-radar-mini:not(:has(>svg))')) r.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 48 48" class="lab-traco">${glifo('radar')}</svg>`);
  }
  let pedido; const agendar = () => { if (!pedido) pedido = queueMicrotask(() => { pedido = 0; aplicar(); }) || 1; };
  new MutationObserver(agendar).observe(document.documentElement, { childList: true, subtree: true });
  aplicar();
})();
