// Avante Lab: cara de cada tela. Faixa do título, símbolos em traço e cor por assunto.
// Só acrescenta os desenhos; não muda dados nem regras. Os traços vêm da lista D de simbolos-avante.js.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], raiz = document.documentElement;
  // título da tela: [símbolo, frase de apoio, cor, símbolo padrão das linhas]
  const TELAS = {
    // Vendas e clientes
    'Vendas realizadas': ['orders', 'Tudo o que foi vendido no ERP e no PDV', 'azul', ''],
    'Orçamentos': ['receipt', 'Propostas enviadas e esperando resposta', 'ambar', 'receipt'],
    'Ordens de produção': ['flow', 'Pedidos, prazos e etapas no mesmo lugar', 'violeta', ''],
    'Clientes': ['customers', 'Quem compra de você e o histórico de cada um', 'violeta', ''],
    // Catálogo
    'Produtos e serviços': ['products', 'O que você vende, com preço e estoque', 'azul', ''],
    'Receitas': ['recipes', 'Fichas técnicas, insumos e custo de cada produto', 'verde', 'recipes'],
    'Registro de percas': ['loss', 'Estoque, causas e ocorrências', 'coral', 'loss'],
    'Estoque por custo médio': ['scale', 'Quanto vale o que está guardado', 'azul', 'products'],
    'Contagens de estoque': ['count', 'Confira o que está na prateleira com o sistema', 'ambar', 'count'],
    'Categorias': ['layers', 'Organize os produtos em grupos', 'violeta', 'layers'],
    // Fornecedores
    'Fornecedores': ['purchases', 'De quem você compra', 'ambar', ''],
    'Transportadoras': ['vendors', 'Quem leva os seus pedidos', 'azul', ''],
    // Financeiro
    'Resumo financeiro': ['safe', 'O dinheiro da empresa em um só lugar', 'azul', ''],
    'Contas a pagar': ['bill', 'Boletos, parcelas e compromissos da empresa', 'coral', 'bill'],
    'Contas a receber': ['coins', 'O que seus clientes ainda vão pagar', 'verde', 'purchases'],
    'Movimentações financeiras': ['flow', 'Tudo o que entrou e saiu, dia a dia', 'azul', 'receipt'],
    'Despesas avulsas': ['orders', 'Gastos do dia a dia que já aconteceram', 'coral', 'orders'],
    'Contas e bancos': ['bank', 'Saldos das contas, do caixa e das aplicações', 'azul', 'bank'],
    'Fluxo de caixa': ['reports', 'O que entra, o que sai e o que está por vir', 'azul', 'calendar'],
    'Conciliação bancária': ['link', 'Confira o extrato do banco com o Avante', 'violeta', ''],
    'Maquininhas e repasses': ['terminal', 'Suas máquinas de cartão e os prazos de repasse', 'azul', ''],
    'Cartões da empresa': ['card', 'Cartões, faturas e vencimentos', 'azul', ''],
    'Empréstimos': ['cash', 'Parcelas, credores e o que falta pagar', 'coral', ''],
    'Aplicações financeiras': ['savings', 'O dinheiro guardado que está rendendo', 'verde', ''],
    'Consórcios': ['key', 'Cartas de crédito e parcelas em andamento', 'ambar', ''],
    'Imóveis e veículos': ['house', 'O patrimônio da empresa', 'violeta', ''],
    'Contratos': ['contract', 'Documentos, prazos e vigências', 'ambar', ''],
    'Operações financeiras': ['layers', 'Cada receita e despesa no grupo certo', 'azul', 'discount'],
    'Centros de custo': ['split', 'Separe os gastos por área da empresa', 'violeta', 'folder'],
    // Relatórios, equipe e configurações
    'Biblioteca de relatórios': ['folder', 'Escolha um relatório pronto ou crie o seu', 'azul', ''],
    'Análises e gráficos': ['reports', 'Compare períodos e entenda os resultados', 'azul', ''],
    'Equipe': ['customers', 'Pessoas e o que cada uma pode acessar', 'violeta', ''],
    'Funcionários e salários': ['badge', 'Cadastro da equipe e pagamentos', 'violeta', ''],
    'Configurações da empresa': ['settings', 'Dados, documentos e preferências', 'azul', ''],
    'Conectores': ['plug', 'Ligue o Avante aos serviços que você já usa', 'verde', ''],
    'Extensões': ['dashboard', 'Escolha as ferramentas para sua operação', 'violeta', ''],
    'Automações': ['flow', 'Escolha o evento, revise as condições e defina a ação', 'verde', ''],
    'Arquivos da empresa': ['image', 'Fotos e documentos guardados no Avante', 'ambar', ''],
  };
  // palavra no texto -> [símbolo, cor]
  const INDICADORES = [
    [/em atraso|vencid/i, 'clock', 'ambar'], [/a receber|entradas?( |$)|recebid/i, 'moneyIn', 'verde'], [/pagamentos registrados/i, 'check', 'verde'], [/a pagar|sa[ií]das?( |$)/i, 'moneyOut', 'coral'],
    [/quitado|conferidos|total das mov/i, 'check', 'verde'], [/a conferir/i, 'search', 'ambar'], [/em aberto/i, 'calendar', 'ambar'], [/valor das parcelas/i, 'bill', 'azul'],
    [/saldo inicial/i, 'coins', 'azul'], [/saldo/i, 'safe', 'azul'], [/varia[çc]/i, 'scale', 'violeta'], [/ticket/i, 'discount', 'ambar'], [/valor vendido|valor l[ií]quido|receita/i, 'coins', 'verde'],
    [/estorn|devolu|cancelad|desconto/i, 'loss', 'coral'], [/registrad|conclu/i, 'check', 'verde'], [/margem|lucro/i, 'reports', 'verde'], [/custo/i, 'scale', 'coral'], [/vend/i, 'purchases', 'azul'],
  ];
  const TITULOS = [
    [/agenda/i, 'calendar', 'ambar'], [/fluxo do per/i, 'cash', 'azul'], [/evolu[çc]/i, 'reports', 'azul'], [/saldos por conta/i, 'safe', 'azul'], [/vencimentos|por dia|por prazo/i, 'calendar', 'ambar'], [/entradas e sa/i, 'reports', 'azul'],
    [/parcelas/i, 'bill', 'azul'], [/extrato/i, 'receipt', 'azul'], [/banc[áa]ri/i, 'bank', 'azul'], [/aplica/i, 'savings', 'verde'], [/compet[êe]ncia|opera/i, 'layers', 'violeta'], [/produtos/i, 'products', 'ambar'], [/credor/i, 'bank', 'coral'], [/composi/i, 'calc', 'violeta'],
    [/prazos e centros/i, 'split', 'violeta'], [/registrar mov/i, 'receipt', 'azul'], [/do banco/i, 'bank', 'azul'], [/do avante/i, 'dashboard', 'azul'],
    [/dados da empresa/i, 'company', 'azul'], [/arquivos e doc/i, 'folder', 'ambar'], [/identidade/i, 'image', 'violeta'], [/conectores|pagamentos e entregas/i, 'plug', 'verde'], [/atividade|m[óo]dulos/i, 'dashboard', 'violeta'], [/fiscal|nota/i, 'receipt', 'azul'],
    [/estoque/i, 'stock', 'ambar'], [/venda|pdv/i, 'purchases', 'azul'], [/aviso|e-?mail/i, 'mail', 'ambar'], [/pagamento|receb/i, 'card', 'verde'], [/detalh/i, 'orders', 'azul'],
  ];
  const ASSUNTOS = [
    [/tarifas? de pagamento/i, 'card', 'azul'], [/material de escrit/i, 'folder', 'azul'], [/encargo/i, 'badge', 'violeta'],
    [/aluguel|im[óo]ve|loca[çc]/i, 'house', 'violeta'], [/ve[ií]culo|carro|caminh|combust|frota/i, 'car', 'azul'], [/cons[óo]rcio/i, 'key', 'ambar'], [/telefon|internet|celular/i, 'phone', 'azul'], [/energia|luz|el[ée]tric/i, 'bulb', 'ambar'], [/limpeza|[áa]gua/i, 'drop', 'azul'],
    [/sal[áa]rio|folha|pr[óo]-?labore/i, 'badge', 'violeta'], [/tarifa|banc|juros/i, 'bank', 'azul'], [/rendimento|aplica|cdb|poupan/i, 'savings', 'verde'], [/empr[ée]stimo|capital/i, 'cash', 'coral'], [/imposto|tributo|fiscal/i, 'calc', 'coral'], [/cart[ãa]o|maquin/i, 'terminal', 'azul'],
    [/venda|receita bruta/i, 'purchases', 'verde'], [/mercadoria|estoque|fornecedor|material/i, 'products', 'ambar'], [/equipamento|produ[çc]|manuten/i, 'tool', 'violeta'], [/fora da dre/i, 'safe', 'azul'], [/financeir/i, 'savings', 'verde'], [/outras/i, 'coins', 'ambar'], [/despesa/i, 'moneyOut', 'coral'], [/classificad/i, 'search', 'ambar'],
    [/jur[íi]dic|advoga/i, 'scale', 'violeta'], [/benef[íi]cio|equipe|recursos humanos|\brh\b/i, 'customers', 'violeta'], [/comiss/i, 'discount', 'verde'], [/condom[íi]n/i, 'company', 'violeta'], [/contabil|cont[áa]b/i, 'reports', 'azul'], [/devolu/i, 'loss', 'coral'],
    [/embalage/i, 'stock', 'ambar'], [/frete|transporte|log[íi]stic|entrega/i, 'vendors', 'azul'], [/marketing|publicid|an[úu]ncio/i, 'megafone', 'violeta'], [/mat[ée]ria|insumo/i, 'layers', 'ambar'], [/multa/i, 'info', 'coral'], [/seguro/i, 'audit', 'verde'],
    [/software|assinatura|sistema|tecnologia|\bti\b/i, 'pdv', 'azul'], [/taxa|licen[çc]a/i, 'contract', 'ambar'], [/viage|hospedage/i, 'mala', 'azul'], [/escola|curso|educa/i, 'recipes', 'azul'], [/sa[úu]de|m[ée]dic|plano/i, 'plus', 'coral'], [/administra|escrit[óo]rio/i, 'folder', 'azul'], [/comercial/i, 'purchases', 'verde'], [/servi[çc]o|terceiro/i, 'link', 'azul'],
  ];
  const AREAS = [[/financ/i, 'verde'], [/estoque|produto/i, 'ambar'], [/fiscal/i, 'coral'], [/opera|acompanh/i, 'violeta'], [/cadastro|equipe|pessoa/i, 'violeta'], [/venda|todas|painel/i, 'azul']];
  const BLOCO = 'M15.6 2h7.6c1.2 0 2.2.6 2.8 1.7L39.4 29.1c.2.5-.1.9-.6.9H28.4c-1.4 0-2.6-.8-3.2-2L14.9 3.1c-.2-.5.1-1.1.7-1.1Z'; // bloco direito da logo
  window.labAssunto = t => { const a = ASSUNTOS.find(([r]) => r.test(t)); return a && [a[1], a[2]]; }; // usado também por filtros-visuais.js
  const acha = (lista, t) => lista.find(([r]) => r.test(t));
  const cor = (e, c) => { if (e && c && e.dataset.labCor !== c) e.dataset.labCor = c; };
  function icone(e, nome, c = '') {
    if (!e || !nome) return;
    let i = e.firstElementChild; if (!i?.classList.contains('lab-ico')) i = null;
    if (i && i.dataset.nome === nome && (i.dataset.labCor || '') === c) return;
    i?.remove(); i = document.createElement('span'); i.className = 'lab-ico'; i.dataset.nome = nome; i.setAttribute('aria-hidden', 'true'); if (c) i.dataset.labCor = c;
    i.innerHTML = `<svg viewBox="0 0 48 48"><path class="t0" transform="translate(9 8) scale(.95)" d="${BLOCO}"/><g transform="translate(9.600 9.600) scale(.6)">${window.labGlifo(nome)}</g></svg>`;
    e.prepend(i);
  }
  const linha = (e, padrao, c, texto = e?.textContent || '') => { const a = acha(ASSUNTOS, texto); a ? icone(e, a[1], a[2]) : icone(e, padrao, c); };

  function tela() {
    const h1 = document.querySelector('.aerp-main .aerp-page-head h1'), t = TELAS[h1?.textContent.trim()];
    if (!t) { if (raiz.dataset.labTela) { delete raiz.dataset.labTela; h1?.querySelector(':scope > .lab-ico')?.remove(); } return; }
    if (raiz.dataset.labTela !== t[0]) raiz.dataset.labTela = t[0];
    icone(h1, t[0]); if (h1.dataset.labFrase !== t[1]) h1.dataset.labFrase = t[1]; cor(h1.parentElement, t[2]); cor(document.querySelector('.aerp-main .aerp-view'), t[2]);
    for (const [n, c] of [['violet', 'violeta'], ['blue', 'azul'], ['cyan', 'azul'], ['teal', 'verde'], ['amber', 'ambar'], ['rose', 'coral']]) for (const e of $$(`.aerp-main :is(.aerp-extension-card.extension-${n}, .aerp-extension-card.aerp-extension-${n}, .aerp-automation-template.tone-${n})`)) cor(e, c);

    // Cada cartão de valor recebe um dos 8 detalhes; a ordem muda de tela para tela e vizinhos não repetem
    const ordem = Object.keys(TELAS).indexOf(h1.textContent.trim()); let n = ordem * 3;
    const faixa = h1.closest('.aerp-page-head'), f = String(ordem % 3 + 1); if (faixa && faixa.dataset.labFaixa !== f) faixa.dataset.labFaixa = f;
    for (const m of $$('.aerp-main :is(.aerp-metric, .aerp-finance-metric-link, .aerp-loan-metric, .aerp-movement-current, .aerp-sales-metric)')) {
      const r = m.querySelector('.aerp-finance-label, .aerp-loan-metric-label, .aerp-report-metric-label') || m.querySelector(':scope > span:not(.lab-ico)'), i = acha(INDICADORES, r?.textContent || '') || [0, 'reports', 'azul'];
      cor(m, i[2]); m.classList.contains('lab-cartao') || m.classList.add('lab-cartao'); icone(m.querySelector('.aerp-finance-metric-content') || m, i[1]);
      const d = String(n++ % 8 + 1); if (m.dataset.labDetalhe !== d) m.dataset.labDetalhe = d;
    }
    for (const [s, c] of [['active', 'verde'], ['paused', 'ambar'], ['pending', 'coral'], ['completed', 'azul']]) for (const a of $$('.aerp-main .aerp-automation-stat.tone-' + s)) cor(a, c);
    for (const d of $$('.aerp-main .aerp-dashboard-due')) { const sai = d.classList.contains('is-expense'); cor(d, sai ? 'coral' : 'verde'); icone(d.querySelector('header'), sai ? 'moneyOut' : 'moneyIn'); }
    for (const h of $$('.aerp-main .aerp-view :is(h2, .aerp-loan-creditors h3, .aerp-reconcile-columns > span)')) { if (h.closest('.aerp-empty, .aerp-workbench-header, .aerp-analysis-panel')) continue; const i = acha(TITULOS, h.textContent); if (i) icone(h, i[1], i[2]); }
    for (const s of $$('.aerp-main .aerp-home-disclosure > summary')) { const i = acha(TITULOS, s.textContent); if (i) icone(s.querySelector('.aerp-home-disclosure-icon'), i[1], i[2]); }
    if (t[3]) for (const r of $$('.aerp-main .aerp-table-wrap:not(.aerp-products-table) tbody tr')) {
      const c = r.cells[0]; if (r.cells.length < 3 || c.classList.contains('lab-iniciais') || c.querySelector('img, input, svg:not(.lab-ico svg)')) continue;
      linha(c, t[3], t[2], c.textContent + ' ' + (t[3] === 'bill' || t[3] === 'orders' ? r.cells[1].textContent : ''));
    }
    for (const m of $$('.aerp-main .aerp-movement-item')) { const sai = m.classList.contains('is-debit'); linha(m.querySelector('.aerp-movement-dot'), sai ? 'moneyOut' : 'moneyIn', sai ? 'coral' : 'verde', m.querySelector('.aerp-movement-copy')?.textContent); }
    for (const g of $$('.aerp-main .aerp-finance-tree-group > summary strong')) linha(g, 'discount', 'azul');
    for (const o of $$('.aerp-main .aerp-finance-tree-operation')) linha(o.querySelector('.aerp-operation-symbol'), 'discount', 'azul', o.querySelector('strong')?.textContent);
    for (const c of $$('.aerp-main .aerp-consortium-card')) linha(c.querySelector('.aerp-consortium-card-icon'), 'key', 'ambar', c.querySelector('.aerp-consortium-card-title')?.textContent.replace(/cons[óo]rcio/i, ''));
    for (const c of $$('.aerp-main .aerp-contract-folder')) icone(c, 'contract', 'ambar');
    for (const c of $$('.aerp-main .aerp-asset-scene')) { const v = c.classList.contains('is-vehicle'); cor(c, v ? 'azul' : 'violeta'); icone(c, v ? 'car' : 'house'); }
    for (const c of $$('.aerp-main :is(.aerp-report-favorite-card, .aerp-report-area)')) cor(c, acha(AREAS, (c.querySelector('.aerp-report-card-head') || c).textContent)?.[1] || 'azul');
  }
  // Cartão da empresa: logo, formas geométricas e dados na ordem de um cartão de verdade
  function cartoes() {
    for (const c of $$('.aerp-card-preview:not(:has(> .lab-cartao-fundo))')) {
      c.insertAdjacentHTML('afterbegin', '<svg class="lab-cartao-fundo" viewBox="0 0 360 227" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><path class="f0" d="M0 0h360v227H0z"/><circle class="f1" cx="290" cy="46" r="156"/><path class="f2" d="M360 34v193H236z"/><path class="f3" d="M250 196.800L360 34v151.500A156 156 0 0 1 250 196.800z"/></svg>');
      c.insertAdjacentHTML('beforeend', '<span class="lab-cartao-marca" aria-hidden="true">' + window.labMarca + '<b>vante</b></span>');
    }
  }
  const agora = () => { if (!window.labGlifo) return; for (const f of document.querySelector('#aerp-app')?.dataset.workspace === 'pdv' ? [] : [tela, cartoes]) try { f(); } catch (e) { console.warn('telas', e); } };
  // Quando os botões descem para baixo do título, a logo em linhas vai para o canto da faixa
  const medida = new ResizeObserver(l => { for (const { target: h } of l) { const t = h.querySelector('h1'), b = h.querySelector('.aerp-page-actions'); if (t && b) h.classList.toggle('lab-quebra', b.childElementCount > 0 && b.getBoundingClientRect().top >= t.getBoundingClientRect().bottom); } });
  const vistas = new WeakSet(), medir = () => { const h = document.querySelector('.aerp-main .aerp-page-head'); if (h && !vistas.has(h)) { vistas.add(h); medida.observe(h); } };
  new MutationObserver(medir).observe(raiz, { childList: true, subtree: true }); medir();
  new MutationObserver(agora).observe(raiz, { childList: true, subtree: true, characterData: true }); agora();
})();
