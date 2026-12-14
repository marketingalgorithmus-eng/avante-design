// Avante Lab: ícones realistas do Financeiro. Só marca cada peça com o ícone do assunto dela; não muda dados nem regras.
// Os desenhos ficam em assets/icones/ e são gerados por servidor/icones-realistas.js.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)], raiz = document.documentElement;
  // título da tela: [ícone, frase de apoio, cor da faixa, ícone padrão das linhas]
  const TELAS = {
    'Resumo financeiro': ['cofre', 'O dinheiro da empresa em um só lugar', 'azul', ''],
    'Contas a pagar': ['boleto', 'Boletos, parcelas e compromissos da empresa', 'coral', 'boleto'],
    'Contas a receber': ['saco', 'O que seus clientes ainda vão pagar', 'verde', 'sacola'],
    'Movimentações financeiras': ['livro', 'Tudo o que entrou e saiu, dia a dia', 'azul', 'recibo'],
    'Despesas avulsas': ['recibo', 'Gastos do dia a dia que já aconteceram', 'ambar', 'recibo'],
    'Contas e bancos': ['banco', 'Saldos das contas, do caixa e das aplicações', 'azul', 'banco'],
    'Fluxo de caixa': ['grafico', 'O que entra, o que sai e o que está por vir', 'azul', 'calendario'],
    'Conciliação bancária': ['balanca', 'Confira o extrato do banco com o Avante', 'ambar', ''],
    'Maquininhas e repasses': ['maquininha', 'Suas máquinas de cartão e os prazos de repasse', 'azul', ''],
    'Cartões da empresa': ['cartao', 'Cartões, faturas e vencimentos', 'azul', ''],
    'Empréstimos': ['notas', 'Parcelas, credores e o que falta pagar', 'verde', ''],
    'Aplicações financeiras': ['porquinho', 'O dinheiro guardado que está rendendo', 'coral', ''],
    'Consórcios': ['chaves', 'Cartas de crédito e parcelas em andamento', 'ambar', ''],
    'Imóveis e veículos': ['casa', 'O patrimônio da empresa', 'verde', ''],
    'Contratos': ['contrato', 'Documentos, prazos e vigências', 'ambar', ''],
    'Operações financeiras': ['gaveteiro', 'Cada receita e despesa na gaveta certa', 'azul', 'etiqueta'],
    'Centros de custo': ['pasta', 'Separe os gastos por área da empresa', 'ambar', 'pasta'],
  };
  // palavra no texto -> [ícone, cor]
  const INDICADORES = [
    [/em atraso|vencid/i, 'despertador', 'ambar'], [/a receber|entradas?( |$)|recebid/i, 'moedas', 'verde'], [/pagamentos registrados/i, 'carimbo', 'verde'], [/a pagar|sa[ií]das?( |$)/i, 'carteira', 'coral'],
    [/quitado|conferidos|total das mov/i, 'carimbo', 'verde'], [/a conferir/i, 'lupa', 'ambar'], [/em aberto/i, 'calendario', 'ambar'], [/valor das parcelas/i, 'boleto', 'azul'],
    [/saldo inicial/i, 'notas', 'ambar'], [/saldo/i, 'cofre', 'azul'], [/varia[çc]/i, 'balanca', 'azul'], [/ticket/i, 'etiqueta', 'ambar'], [/vendas no/i, 'sacola', 'azul'], [/valor vendido/i, 'registradora', 'verde'],
  ];
  const TITULOS = [
    [/agenda/i, 'calendario'], [/fluxo do per/i, 'carteira'], [/evolu[çc]/i, 'grafico'], [/saldos por conta/i, 'cofre'], [/vencimentos|por dia|por prazo/i, 'calendario'], [/entradas e sa/i, 'grafico'],
    [/parcelas/i, 'boleto'], [/extrato/i, 'livro'], [/banc[áa]ri/i, 'banco'], [/aplica/i, 'porquinho'], [/compet[êe]ncia|opera/i, 'gaveteiro'], [/produtos/i, 'caixa'], [/credor/i, 'banco'], [/composi/i, 'calculadora'], [/centro/i, 'pasta'],
    [/prazos e centros/i, 'calculadora'], [/registrar mov/i, 'envelope'], [/do banco/i, 'banco'], [/do avante/i, 'livro'],
  ];
  const ASSUNTOS = [
    [/aluguel|im[óo]ve|loca[çc]/i, 'casa'], [/ve[ií]culo|carro|caminh|combust|frota/i, 'carro'], [/cons[óo]rcio/i, 'chaves'], [/telefon|internet|celular/i, 'telefone'], [/energia|luz|el[ée]tric/i, 'lampada'], [/limpeza|[áa]gua/i, 'balde'],
    [/sal[áa]rio|folha|pr[óo]-?labore/i, 'envelope'], [/tarifa|banc|juros/i, 'banco'], [/rendimento|aplica|cdb|poupan/i, 'porquinho'], [/empr[ée]stimo|capital/i, 'notas'], [/imposto|tributo|fiscal/i, 'calculadora'], [/cart[ãa]o|maquin/i, 'maquininha'],
    [/venda|receita bruta/i, 'sacola'], [/mercadoria|estoque|fornecedor|material/i, 'caixa'], [/equipamento|produ[çc]|manuten/i, 'engrenagem'], [/fora da dre/i, 'cofre'], [/financeir/i, 'porquinho'], [/outras/i, 'moedas'], [/despesa/i, 'carteira'], [/classificad/i, 'lupa'],
  ];
  const acha = (lista, t) => lista.find(([r]) => r.test(t));
  const poe = (e, nome, tom) => {
    if (!e || !nome) return;
    if (e.dataset.labReal !== nome) { e.dataset.labReal = nome; e.style.setProperty('--real', `url("/assets/icones/${nome}.svg")`); }
    if (tom && e.dataset.labTom !== tom) e.dataset.labTom = tom;
  };
  const linha = (e, padrao, texto = e?.textContent || '') => poe(e, (acha(ASSUNTOS, texto) || [0, padrao])[1]);

  function menu() {
    for (const a of $$('.aerp-nav-flyout :is(a, button)')) { const t = TELAS[a.textContent.trim()]; if (t) poe(a, t[0]); }
  }
  function tela() {
    const h1 = document.querySelector('.aerp-main .aerp-page-head h1'), t = TELAS[h1?.textContent.trim()];
    if (!t) { if (raiz.dataset.labFin) delete raiz.dataset.labFin; return; }
    if (raiz.dataset.labFin !== t[0]) raiz.dataset.labFin = t[0];
    poe(h1, t[0]); if (h1.dataset.labFrase !== t[1]) h1.dataset.labFrase = t[1];
    if (h1.parentElement.dataset.labTom !== t[2]) h1.parentElement.dataset.labTom = t[2];

    for (const m of $$('.aerp-main :is(.aerp-metric, .aerp-finance-metric-link, .aerp-loan-metric, .aerp-movement-current)')) {
      const r = m.querySelector('.aerp-finance-label, .aerp-loan-metric-label, :scope > span'), i = acha(INDICADORES, r?.textContent || ''); if (i) poe(m, i[1], i[2]);
    }
    for (const d of $$('.aerp-main .aerp-dashboard-due')) { const sai = d.classList.contains('is-expense'); poe(d, sai ? 'carteira' : 'moedas', sai ? 'coral' : 'verde'); }
    for (const h of $$('.aerp-main .aerp-view :is(h2, .aerp-loan-creditors h3, .aerp-reconcile-columns > span)')) { const i = acha(TITULOS, h.textContent); if (i) poe(h, i[1]); }
    for (const s of $$('.aerp-main .aerp-home-disclosure > summary')) { const i = acha(TITULOS, s.textContent); if (i) poe(s.querySelector('.aerp-home-disclosure-icon'), i[1]); }
    for (const r of $$('.aerp-main .aerp-table-wrap tbody tr')) { const c = r.cells[0]; if (r.cells.length > 2 && !c.querySelector('img, svg, input')) linha(c, t[3], r.cells[0].textContent + ' ' + (t[3] === 'boleto' || t[3] === 'recibo' ? r.cells[1].textContent : '')); }
    for (const m of $$('.aerp-main .aerp-movement-item')) linha(m.querySelector('.aerp-movement-dot'), m.classList.contains('is-debit') ? 'carteira' : 'moedas', m.querySelector('.aerp-movement-copy')?.textContent);
    for (const g of $$('.aerp-main .aerp-finance-tree-group > summary')) linha(g.querySelector('strong'), 'etiqueta');
    for (const o of $$('.aerp-main .aerp-finance-tree-operation')) linha(o.querySelector('.aerp-operation-symbol'), 'etiqueta', o.querySelector('strong')?.textContent);
    for (const c of $$('.aerp-main .aerp-consortium-card')) linha(c.querySelector('.aerp-consortium-card-icon'), 'chaves', c.querySelector('.aerp-consortium-card-title')?.textContent.replace(/cons[óo]rcio/i, ''));
    for (const c of $$('.aerp-main .aerp-contract-folder')) poe(c, 'contrato');
    for (const c of $$('.aerp-main .aerp-asset-scene')) poe(c, c.classList.contains('is-vehicle') ? 'carro' : 'casa');
    for (const c of $$('.aerp-main .aerp-investment-tile')) poe(c, 'porquinho');
  }
  const agora = () => { if (document.querySelector('#aerp-app')?.dataset.workspace === 'pdv') return; for (const f of [menu, tela]) try { f(); } catch (e) { console.warn('financeiro', e); } };
  new MutationObserver(agora).observe(raiz, { childList: true, subtree: true, characterData: true }); agora();
})();
