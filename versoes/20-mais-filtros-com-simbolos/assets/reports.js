/* Full filtered datasets, analytical views and session-authorized downloads. */
window.AERP_REPORTS=function(ui){
    'use strict';
    const errorMessage=error=>['TypeError','ReferenceError','SyntaxError'].includes(error.name)?'Não foi possível apresentar os dados. Atualize a consulta.':error.message;
    const {state,api,el,icon,button,input,field,helpIcon,select,muted,number,can,feature,toast,table,empty,paging,pageLink,showOrder,showFinanceTitle,openBank,skeleton,remotePicker,refresh,screens,formModal}=ui;
    let reportCurrency='BRL',moneyFormat=new Intl.NumberFormat('pt-BR',{style:'currency',currency:reportCurrency});
    const money=value=>moneyFormat.format(Number(value||0)/100);
    const catalog=window.AERP?.reportCatalog||{};
    const catalogPosition=type=>catalog[type]?.[4]===true;
    const productStatement=type=>type==='inventory_product_statement';
    const titleHistory=type=>type==='finance_title_history';
    const postingReports=[
        ['finance_cost_center_accounts','Contas por centro de custo'],
        ['finance_operation_detail','Movimento por operação específica'],
        ['finance_operation_general','Movimento por operação geral'],
        ['finance_operation_plan_detail','Movimento por plano de operações'],
        ['finance_bank_history','Movimento bancário por histórico'],
    ];
    const postingType=type=>postingReports.some(([id])=>id===type);
    const specificOperation=type=>type==='finance_operation_detail';
    const postingFilters=(type,f)=>({
        account_id:f.account_id,
        cost_center_id:f.cost_center_id,
        ...(specificOperation(type)?{category_id:f.category_id}:{}),
    });
    let appliedPreset=null,epoch=0,filterCompany=null,pendingRead=null,autoTimer=null;const defaults={at:'',method:'weighted_moving',group:'sales',type:'sales_trend',days:'30',from:'',to:'',search:'',basis:'posted',account_id:'0',category_id:'0',cost_center_id:'0',scope:'company',comparison:'none',compare_from:'',compare_to:'',include_transfers:'0',view:'detail',group_by:'category',status:'all',direction:'all',vendor_id:'0',product_category:'',product_type:'all',purchase_source:'all'},filters={...defaults};
    const dateLabel=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}/.test(value)?value.slice(0,10).split('-').reverse().join('/'):'—';
    const metricHints={'Principal quitado':'Principal coberto pelas baixas válidas, incluindo descontos. O valor líquido recebido ou pago pode ser diferente.','Saldo anterior':'Saldo registrado antes do primeiro dia do período, com o saldo inicial informado.','Saldo ao final':'Saldo anterior mais ajustes iniciais e entradas, menos saídas, até o último dia do período.','Entradas no período':'Movimentos positivos registrados nos filtros escolhidos, incluindo reversões quando aplicáveis.','Saídas no período':'Movimentos negativos registrados nos filtros escolhidos, incluindo reversões quando aplicáveis.','Movimentação líquida':'Entradas menos saídas dos filtros; não é saldo bancário nem lucro.','Movimentos':'Quantidade de componentes financeiros registrados. Principal, juros e tarifa podem ocupar linhas distintas.','Títulos':'Quantidade de títulos ativos cuja competência está no período.','Baixas':'Quantidade de registros de recebimento ou pagamento válidos no período.','Parcelas':'Quantidade de parcelas com principal aberto e vencimento no período.','Títulos ativos':'Quantidade de títulos que permanecem ativos no período de competência escolhido.','Cancelados':'Quantidade de títulos cancelados no período de competência escolhido.','Diferença registrada':'Recebimentos líquidos menos pagamentos líquidos registrados; não é lucro contábil.','Diferença prevista':'Principal aberto a receber menos principal aberto a pagar por vencimento; não é saldo bancário.','Entradas registradas':'Recebimentos informados nas baixas feitas no período.','Saídas registradas':'Pagamentos informados nas baixas feitas no período.','A receber no período':'Principal ainda aberto de parcelas com vencimento no período.','A pagar no período':'Principal ainda aberto de parcelas com vencimento no período.','Recebimentos registrados':'Valor líquido das baixas de recebimento válidas no período.','Pagamentos registrados':'Valor líquido das baixas de pagamento válidas no período.','A receber':'Principal aberto por vencimento.','A pagar':'Principal aberto por vencimento.','Receitas em títulos':'Valor nominal dos títulos ativos na data de competência escolhida.','Despesas em títulos':'Valor nominal dos títulos ativos na data de competência escolhida.','Diferença nominal':'Receitas menos despesas nominais dos títulos ativos; não é lucro contábil.','Saldo ainda aberto':'Parte dos títulos ativos que ainda não foi recebida ou paga na data de geração.','Valor nominal ativo':'Total original dos títulos ativos no período.','Recebimentos vencidos':'Principal aberto de parcelas de recebimento já vencidas.','Pagamentos vencidos':'Principal aberto de parcelas de pagamento já vencidas.'};
    const explanation=data=>{
        if(['finance_categories','finance_centers'].includes(data.type))return ({posted:'Valores líquidos de recebimentos e pagamentos registrados no período; não há conciliação com bancos.',due:'Principal ainda aberto das parcelas que vencem no período, inclusive datas futuras.',competence:'Valor nominal dos títulos ativos atribuído à data de competência, independentemente do pagamento.'})[data.basis];
        if(data.type==='finance_bank')return 'Movimentos do extrato importado e a conferência feita no ERP, com descrições e anotações preservadas.';
        if(data.type==='finance_statement')return 'Saldo anterior e movimentos da conta no período, com saldo acumulado após cada registro.';
        if(data.type==='finance_movements')return 'Entradas e saídas registradas, incluindo estornos. A visão resumida reúne os mesmos movimentos do detalhamento.';
        if(data.type==='finance_flow')return 'Entradas e saídas foram registradas nos pagamentos; valores a receber e pagar são parcelas ainda abertas por vencimento.';
        if(data.type==='finance_cash')return 'Movimentos realizados e saldos das contas selecionadas. Entradas e saídas seguem os filtros; o saldo considera todo o histórico dessas contas.';
        if(['finance_income','finance_expense'].includes(data.type))return data.basis==='posted'?'Baixas válidas pela data de pagamento ou recebimento. Cada pagamento parcial aparece uma vez.':'Parcelas pela data escolhida. Valor quitado e em aberto são a posição atual na geração.';
        if(data.type==='finance_aging')return 'Posição atual das parcelas abertas, agrupadas pelo tempo desde o vencimento.';
        return '';
    };
    const display=(value,kind)=>value===null?'—':kind==='money'?money(value):kind==='percent'?new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(value/100)+'%':kind==='integer'?number(value):value;
    const chartObservers=new Set();
    function clearCharts(){chartObservers.forEach(observer=>observer.disconnect());chartObservers.clear();}
    function observeChart(graph,plot){
        const generation=epoch;
        requestAnimationFrame(()=>{
            if(generation!==epoch||!graph.isConnected)return;
            let previous=Math.round(graph.clientWidth),frame=0;plot(previous);
            if(typeof ResizeObserver!=='function')return;
            const observer=new ResizeObserver(entries=>{const width=Math.round(entries[0].contentRect.width);if(width>0&&width!==previous){previous=width;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(generation===epoch&&graph.isConnected)plot(width);});}});
            chartObservers.add({disconnect:()=>{cancelAnimationFrame(frame);observer.disconnect();}});observer.observe(graph.parentElement);
        });
    }
    function dispose(){clearTimeout(autoTimer);++epoch;pendingRead?.abort();pendingRead=null;clearCharts();}
    function reset(){appliedPreset=null;dispose();Object.assign(filters,defaults);filterCompany=null;}
    const svg=(tag,attrs={},...children)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));children.flat().forEach(c=>n.append(c instanceof Node?c:document.createTextNode(String(c))));return n;};
    function chart(model,dayClick){
        const section=el('section',{class:'aerp-card aerp-analysis-panel'},el('h2',{},model.title));
        if(!model.items.length||model.items.every(i=>!i.value&&!i.previous)){section.append(el('div',{class:'aerp-chart-empty'},'Nenhum valor registrado neste conjunto.'),muted(model.note||''));return section;}
        if(model.kind==='columns'){
            const items=model.items,maximum=Math.max(...items.map(item=>item.value),1),h=205,top=16,bottom=34;
            const graph=svg('svg',{class:'aerp-hourly-chart',role:'img','aria-label':model.title+'. Selecione a hora pelo controle abaixo.'}),cursor=select('chart_hour',items.map((item,i)=>[i,item.label]),String(items.reduce((best,item,i)=>item.value>items[best].value?i:best,0))),readout=el('output',{class:'aerp-report-chart-readout','aria-live':'polite'});
            cursor.setAttribute('aria-label','Escolher horário no gráfico');
            const update=()=>{const index=Number(cursor.value),item=items[index];readout.textContent=item.label+' · '+display(item.value,model.unit);graph.querySelectorAll('[data-hour]').forEach(bar=>bar.classList.toggle('is-selected',Number(bar.dataset.hour)===index));};
            const plot=width=>{const w=Math.max(290,width),left=14,right=14,step=(w-left-right)/items.length;graph.setAttribute('viewBox','0 0 '+w+' '+h);graph.replaceChildren(svg('line',{x1:left,x2:w-right,y1:h-bottom,y2:h-bottom,class:'aerp-chart-grid'}));
                items.forEach((item,i)=>{const height=Math.max(1,item.value/maximum*(h-top-bottom)),bar=svg('rect',{x:left+i*step+step*.16,y:h-bottom-height,width:step*.68,height,rx:2,'data-hour':i,class:'aerp-hourly-bar'},svg('title',{},item.label+': '+display(item.value,model.unit)));bar.addEventListener('click',()=>{cursor.value=String(i);update();});graph.append(bar);if([0,6,12,18,23].includes(i))graph.append(svg('text',{x:left+(i+.5)*step,y:h-10,'text-anchor':'middle',class:'aerp-chart-axis'},item.label.slice(0,2)+'h'));});update();};plot(760);
            observeChart(graph,plot);
            cursor.addEventListener('change',update);section.append(graph,el('div',{class:'aerp-report-chart-control'},cursor,readout));
        }else if(model.kind==='bars'){
            const maximum=Math.max(...model.items.map(item=>Math.abs(item.value)),1);
            const bars=model.items.map(item=>{
                const label=el('div',{class:'aerp-analysis-bar-label'},el('span',{title:item.label},item.label),el('strong',{},display(item.value,model.unit)));
                const track=el('div',{class:'aerp-analysis-bar-track','aria-hidden':'true'},el('span',{class:['income','expense'].includes(item.tone)?'is-'+item.tone:'',style:'width:'+Math.max(0,Math.abs(item.value)/maximum*100)+'%'}));
                return el('div',{class:'aerp-analysis-bar-row'},label,track);
            });section.append(el('div',{class:'aerp-analysis-bars'},bars));
        }else{
            const items=model.items,h=245,left=78,right=20,top=18,bottom=38,compared=items.some(item=>item.previous!==undefined),values=items.flatMap(i=>[i.value,...(compared?[i.previous||0]:[])]),minimum=Math.min(0,...values),maximum=Math.max(...values,1);
            const graph=svg('svg',{role:'img','aria-label':model.title+'. Valores completos no detalhamento.',class:'aerp-analysis-line'});
            const plot=width=>{const w=Math.max(290,width),x=i=>left+i*(w-left-right)/Math.max(1,items.length-1),y=value=>h-bottom-(value-minimum)/(maximum-minimum)*(h-top-bottom);graph.setAttribute('viewBox','0 0 '+w+' '+h);graph.replaceChildren();
            for(let i=0;i<=3;i++){const value=minimum+(maximum-minimum)*i/3,axis=model.unit==='money'?new Intl.NumberFormat('pt-BR',{style:'currency',currency:reportCurrency,notation:'compact',maximumFractionDigits:1}).format(value/100):display(Math.round(value),model.unit);graph.append(svg('line',{x1:left,x2:w-right,y1:y(value),y2:y(value),class:'aerp-chart-grid'}),svg('text',{x:left-9,y:y(value)+4,'text-anchor':'end',class:'aerp-chart-axis'},axis));}
            if(compared)graph.append(svg('polyline',{points:items.map((v,i)=>x(i)+','+y(v.previous||0)).join(' '),class:'aerp-chart-previous'}));graph.append(svg('polyline',{points:items.map((v,i)=>x(i)+','+y(v.value)).join(' '),class:'aerp-chart-current'}));
            const ticks=[...new Set([0,Math.floor((items.length-1)/2),items.length-1])];ticks.forEach(i=>graph.append(svg('text',{x:x(i),y:h-10,'text-anchor':i===0?'start':i===items.length-1?'end':'middle',class:'aerp-chart-axis'},dateLabel(items[i].label))));
            items.forEach((item,i)=>graph.append(svg('circle',{cx:x(i),cy:y(item.value),r:items.length>100?2:3,class:'aerp-chart-dot'},svg('title',{},dateLabel(item.label)+': '+display(item.value,model.unit)))));};plot(760);
            observeChart(graph,plot);
            const labels=model.series||['Período selecionado','Período anterior'];
            const cursor=select('chart_date',items.map((item,i)=>[i,dateLabel(item.label)]),String(items.length-1)),readout=el('output',{class:'aerp-report-chart-readout','aria-live':'polite'}),open=dayClick?button('Ver vendas deste dia',()=>dayClick(items[Number(cursor.value)].label),'is-small'):null;
            cursor.setAttribute('aria-label','Escolher dia no gráfico');
            const updateReadout=()=>{const item=items[Number(cursor.value)];readout.textContent=dateLabel(item.label)+' · '+labels[0]+': '+display(item.value,model.unit)+(compared?' · '+labels[1]+': '+display(item.previous||0,model.unit):'');};cursor.addEventListener('change',updateReadout);updateReadout();
            section.append(graph,el('div',{class:'aerp-report-chart-control'},cursor,readout,open),el('div',{class:'aerp-chart-legend'},el('span',{class:'is-current'},labels[0]),compared?el('span',{class:'is-previous'},labels[1]):null));
        }
        section.append(el('p',{class:'aerp-analysis-method'},model.note||''));if(dayClick)section.append(el('p',{class:'aerp-analysis-method'},'Abra uma data no detalhamento para consultar as vendas daquele dia.'));return section;
    }
    function metric(item){
        let comparison=null;if(item.value!==null&&item.previous!==null&&item.previous!==undefined){const change=item.value-item.previous,ratio=item.previous>0?Math.round(change/item.previous*1000)/10:null;comparison=el('small',{class:'aerp-metric-comparison'},'Anterior: '+display(item.previous,item.kind)+' · '+(change===0?'sem variação':(change>0?'+':'')+display(change,item.kind)+(ratio!==null?' ('+(ratio>0?'+':'')+new Intl.NumberFormat('pt-BR').format(ratio)+'%)':'')));}
        if(item.value===null)comparison=el('small',{class:'aerp-metric-comparison'},item.kind==='percent'?'Sem receita para calcular a margem.':'Sem vendas concluídas para calcular.');
        return el('article',{class:'aerp-card aerp-metric aerp-report-metric'},el('span',{class:'aerp-report-metric-label'},muted(item.label),metricHints[item.label]?helpIcon(item.label,metricHints[item.label]):null),el('strong',{class:item.value<0?'is-negative':''},display(item.value,item.kind)),comparison);
    }
    function reportGroups(){
        const rawGroups=[['sales','Vendas',[['sales_trend','Evolução das vendas'],['sales_origin','Vendas por origem · ERP e PDV'],['sales_hour','Vendas por horário · BRT'],['products','Produtos vendidos'],['services','Serviços vendidos'],['product_abc','Curva ABC de produtos'],['sales_categories','Vendas por categoria'],['sales','Vendas e estornos'],['returns','Devoluções por item']]],...(feature('inventory')?[['inventory','Produtos e estoque',[['inventory_health','Estoque e reposição'],['inventory','Inventário atual'],['inventory_weighted','Estoque por custo médio ponderado'],['inventory_valuation','Posição retroativa de estoque'],['inventory_cost_card','Custo médio ponderado · ficha de estoque'],['deliveries','Entregas pendentes']]]]:[]),...(feature('purchases')&&feature('vendors')&&can('purchase_manage')&&can('vendor_read')&&can('product_read')?[['buying','Compras',[['purchased_products','Produtos comprados por fornecedor']]]]:[]),...(can('company_settings')?[['fiscal','Fiscal',[['fiscal_documents','Documentos fiscais registrados'],['fiscal_status_summary','Resumo fiscal por situação'],['fiscal_pending','Pendências fiscais registradas'],...(feature('purchases')&&can('purchase_manage')?[['fiscal_entries','Documentos fiscais de entrada']]:[]),...(feature('sales')&&can('order_read')&&can('order_all')?[['fiscal_sales','Documentos fiscais de saída']]:[])]]]:[]),['operation','Acompanhamento de operações',[['operational_records','Histórico de operações'],...(feature('pos')&&can('cash_all')?[['cash','Conferência de caixas'],['cash_movements','Entradas e saídas do caixa']]:[]),['expenses','Despesas avulsas']]],...(feature('finance')&&can('finance_read')?[['finance','Financeiro',[['finance_integrity','Conferência dos dados financeiros'],['finance_dre','DRE gerencial'],['finance_ebitda','EBITDA / LAJIDA'],['finance_investor_performance','Desempenho mensal para investidores'],['finance_credit_schedule','Empréstimos para análise de crédito'],['finance_ebit','EBIT / LAJIR'],['finance_dfc','DFC gerencial'],['finance_operation_plan','Plano de operações financeiras'],['finance_cash','Movimentos registrados'],['finance_general_statement','Extrato geral e conciliação'],['finance_bank','Extrato importado e conciliação'],['finance_portfolio','Patrimônio e contratos'],['finance_statement','Extrato de conta'],['finance_movements','Movimentação financeira'],['finance_flow','Fluxo previsto e realizado'],...postingReports,['finance_operation_spending','Gastos por operação financeira'],['finance_categories','Valores por operação financeira'],['finance_centers','Valores por centro de custo'],['finance_income','Contas a receber'],['finance_expense','Contas a pagar'],...(feature('vendors')&&can('vendor_read')?[['finance_vendor_spending','Pagamentos por fornecedor']]:[]),...(feature('sales')&&feature('catalog')&&can('order_all')&&can('product_read')?[['finance_product_operations','Vendas por operação financeira']]:[]),['finance_aging','Valores por atraso']]]]:[])];
        const available=type=>{
            if(['products','services','product_abc','sales_categories','sales_trend','inventory','inventory_valuation','inventory_weighted','inventory_cost_card','inventory_health','purchased_products'].includes(type)&&!can('product_cost_read'))return false;
            if(type.startsWith('fiscal_'))return can('company_settings');
            if(type==='expenses')return true;
            if(type.startsWith('finance_'))return feature('finance')&&can('finance_read');
            if(type==='purchased_products')return feature('catalog')&&feature('purchases')&&feature('vendors')&&can('product_read')&&can('purchase_manage')&&can('vendor_read');
            if(['cash','cash_movements'].includes(type))return feature('pos')&&can('cash_read')&&can('cash_all');
            if(['inventory','inventory_valuation','inventory_weighted','inventory_cost_card'].includes(type))return feature('inventory')&&can('product_read');
            if(['inventory_health','deliveries'].includes(type))return feature('inventory')&&feature('sales')&&can('product_read')&&can('order_read')&&can('order_all');
            return feature('sales')&&can('order_read')&&can('order_all')&&(!['products','services','product_abc','sales_categories'].includes(type)||(feature('catalog')&&can('product_read')));
        };
        const groupLabels={registry:'Cadastros',buying:'Compras',inventory:'Produtos e estoque',sales:'Vendas',fiscal:'Fiscal',finance:'Financeiro'};
        for(const [type,[id,title,features,permissions]] of Object.entries(catalog)){
            if(!features.every(feature)||!permissions.every(can)||(id==='finance'&&(!feature('finance')||!can('finance_read'))))continue;
            let group=rawGroups.find(([groupId])=>groupId===id);
            if(!group){group=[id,groupLabels[id],[]];rawGroups.push(group);}
            group[2].push([type,title]);
        }
        const groups=rawGroups.map(([id,label,types])=>[id,label,types.filter(([type])=>Object.hasOwn(catalog,type)||available(type))]).filter(group=>group[2].length);
        return groups;
    }
    const reportDescriptions={
        finance_integrity:'Confira vínculos, classificações e pendências antes de compartilhar os dados.',
        inventory_losses:'Consulte perdas e estornos por data, produto, causa e fabricação.',
        sales_customers:'Compare o valor líquido vendido e a quantidade de vendas por cliente.',
        sales_items_operator:'Veja quais produtos cada operador vendeu e quanto vendeu no período.',
        sales_daily:'Consolide vendas e descontos pela data em que a venda foi registrada.',
        sales_quotes:'Acompanhe situação, validade e valor dos orçamentos.',
        purchase_orders_period:'Liste pedidos de compra com situação e valor previsto.',
        purchase_daily:'Confira a quantidade de compras recebidas e o valor de mercadorias a cada dia.',
        purchase_center_entries:'Confira as compras recebidas e o centro do título a pagar vinculado.',
        purchase_center_items:'Veja os produtos recebidos por centro de custo, unidade e compra.',
        purchase_vendor_ranking:'Ordene fornecedores pelo valor de mercadorias recebidas.',
        purchase_sales_comparison:'Compare o valor comprado e vendido em cada categoria.',
        purchase_inventory_comparison:'Compare o que chegou no período com o estoque atual.',
        inventory_groups:'Veja a quantidade disponível por categoria e unidade.',
        inventory_vendors:'Veja os saldos físicos por fornecedor cadastrado.',
        inventory_reorder_groups:'Localize categorias com produtos no estoque mínimo.',
        inventory_reorder_vendors:'Localize fornecedores de produtos no estoque mínimo.',
        inventory_no_turnover:'Encontre produtos que ainda têm saldo e não venderam no período.',
        inventory_product_statement:'Acompanhe as entradas e saídas por data, produto e origem.',
        inventory_value_abc:'Classifique produtos pela participação no valor atual do estoque.',
        fiscal_catalog_taxes:'Confira NCM, CFOP e CST cadastrados nos itens.',
        finance_receivables_customer:'Veja o principal ainda em aberto por cliente.',
        finance_customer_statement:'Confira parcelas em aberto e quitadas por cliente.',
        finance_sales_receipts:'Veja as baixas registradas em títulos vinculados a vendas.',
        finance_title_history:'Consulte o histórico de baixas, correções e estornos de títulos.',
        finance_boletos:'Acompanhe os boletos registrados no ERP por período e situação.',
        finance_receivables_due:'Some parcelas em aberto pela data de vencimento.',
        finance_daily_billings:'Veja a quantidade e o valor nominal de títulos a receber emitidos por dia.',
        finance_settlements_daily:'Some recebimentos e pagamentos registrados por dia.',
        finance_crossyear_settlements:'Localize baixas de títulos cuja emissão ocorreu em outro ano.',
        finance_electronic_payments:'Confira débitos em conta, cobranças e repasses identificados.',
        finance_receipts_period:'Veja recibos lançados com ou sem título vinculado.',
        
        finance_cost_center_accounts:'Compare o saldo atribuído a cada conta e centro antes e depois do período.',
        finance_operation_detail:'Confira os lançamentos, documentos e o gasto ou recebimento líquido de uma operação.',
        finance_operation_general:'Compare entradas, saídas e valores líquidos de todas as operações.',
        finance_operation_plan_detail:'Veja quanto movimentou cada operação na sua classificação gerencial da DRE.',
        finance_bank_history:'Resuma os movimentos das contas bancárias pelo histórico do lançamento.',
        inventory_weighted:'Veja quantidade, custo médio unitário e valor do estoque na data escolhida.',fiscal_status_summary:'Separe registros por situação, modelo e ambiente fiscal.',fiscal_pending:'Encontre registros que ainda exigem conferência.',finance_investor_performance:'Acompanhe receita, resultado, LAJIR, LAJIDA e margem por mês.',finance_credit_schedule:'Consulte principal contratado, parcelas abertas e próximos vencimentos.',finance_operation_spending:'Veja quanto saiu por operação de despesa, com os estornos separados.',operational_records:'Acompanhe orçamentos, pedidos de compra, importações de XML, contagens e produção.',finance_general_statement:'Reúna todas as contas, baixas do ERP e linhas do banco.',finance_portfolio:'Consulte imóveis, veículos, empréstimos, aplicações, consórcios e contratos autorizados.',finance_operation_plan:'Consulte as operações ativas, agrupadas por receita e despesa, e as classificações da DRE e DFC.',inventory_valuation:'Veja o saldo ao fim da data escolhida e compare métodos de custeio.',inventory_cost_card:'Confira entradas, saídas, média móvel e saldo de um produto.',fiscal_documents:'Acompanhe NF-e e NFC-e por ambiente, origem e situação registrada.',fiscal_entries:'Consulte os documentos registrados pelo Avante para entradas.',fiscal_sales:'Consulte as NF-e e NFC-e registradas pelo Avante para vendas.',finance_ebit:'Reconcilie a DRE com o lucro antes de juros e tributos sobre o resultado.',finance_ebitda:'Reconcilie a DRE, depreciação e amortização para apurar o EBITDA gerencial.',"sales_trend":"Compare as vendas de cada dia com o período anterior.","sales_origin":"Separe os resultados das vendas no ERP e no PDV.","sales_hour":"Identifique os horários com mais vendas.","products":"Consulte quantidades e valores vendidos por produto.","services":"Veja os serviços vendidos e a receita registrada.","product_abc":"Encontre os produtos com maior participação nas vendas.","sales_categories":"Compare as vendas entre categorias de produtos.","sales":"Consulte vendas registradas e estornadas.","returns":"Confira os itens devolvidos e seus valores.","inventory_health":"Identifique estoque baixo e necessidade de reposição.","inventory":"Confira os saldos atuais de cada produto.","deliveries":"Consulte produtos vendidos que aguardam entrega.","purchased_products":"Veja o que foi comprado de cada fornecedor.","cash":"Confira abertura, fechamento e diferenças dos caixas.","cash_movements":"Consulte entradas e saídas da gaveta do caixa.","expenses":"Consulte as despesas avulsas registradas.","finance_dre":"Receitas, custos e despesas pela competência.","finance_dfc":"Entradas e saídas de dinheiro por atividade.","finance_cash":"Confira os movimentos registrados e o saldo das contas.","finance_bank":"Consulte movimentos importados e sua conciliação.","finance_statement":"Saldo anterior, movimentos e saldo acumulado da conta.","finance_movements":"Detalhe ou agrupe as entradas e saídas registradas.","finance_flow":"Compare os valores realizados com os vencimentos previstos.","finance_categories":"Compare os valores por operação financeira.","finance_centers":"Analise receitas e despesas por centro de custo.","finance_income":"Confira parcelas a receber, vencimentos e baixas.","finance_expense":"Confira parcelas a pagar, vencimentos e baixas.","finance_vendor_spending":"Saiba quanto foi pago a cada fornecedor.","finance_product_operations":"Veja as vendas pelo rateio financeiro dos produtos.","finance_aging":"Identifique valores abertos por faixa de atraso."};
    function ensureCompany(){if(filterCompany!==state.session?.company?.id){appliedPreset=null;Object.assign(filters,defaults);filterCompany=state.session?.company?.id;}}
    function openTemplate(group,type,preset=null){
        ensureCompany();appliedPreset=preset;Object.assign(filters,defaults,preset?.filters||{group,type,days:type.startsWith('finance_')?'month':'30',...(['finance_income','finance_expense'].includes(type)?{basis:'due',status:'open'}:{})});
        return ui.navigate('report_analysis');
    }
    const sectionNames={indicators:'Indicadores',chart:'Gráfico',table:'Tabela detalhada',method:'Critérios e filtros'};
    const baseLayout=['indicators','chart','table','method'];
    function fileDownload(blob,name){const url=URL.createObjectURL(blob),link=el('a',{href:url,download:name});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
    async function documentModal(groupId,reportType,preset=null,custom=false){
        ensureCompany();const company=state.session?.company?.id,generation=epoch,groups=reportGroups(),entries=groups.flatMap(([group,label,types])=>types.map(([type,title])=>({group,label,type,title})));let response=null,query=null,read=null,timer=null,sequence=0,history=[],busy=false;
        const valid=()=>company===state.session?.company?.id&&generation===epoch&&popup.dialog.isConnected;
        const initial={...defaults,...(preset?.filters||{}),group:groupId,type:reportType};
        const typeSelect=select('document_type',entries.map(item=>[item.type,item.title]),reportType),today=ui.today?.()||new Date().toISOString().slice(0,10),from=input('document_from',initial.from||today.slice(0,8)+'01','date',{required:true}),to=input('document_to',initial.to||today,'date',{required:true}),account=select('document_account',[['0','Selecione uma conta']]),center=select('document_center',[['0','Todos os centros']]),method=select('document_method',[['weighted_moving','Custo médio móvel'],['weighted_periodic','Média ponderada acumulada'],['fifo','PEPS / FIFO'],['lifo','UEPS / LIFO · simulação']],initial.method||'weighted_moving'),at=input('document_at',initial.at||today,'date',{required:true,max:today});
        const productSearch=input('document_product',initial.search||'','search',{maxlength:100,placeholder:'SKU ou nome do produto'}),productField=field('Produto',productSearch);
        const operation=select('document_operation',[['0','Todas as despesas']]);
        const operationField=field('Operação financeira',operation);
        const companyPicker=select('document_company',[[company,state.session.company.name]],company);
        const companyField=field('Empresa',companyPicker);
        const scope=select('document_scope',[['company','Empresa selecionada'],['organization','Centro de custo · empresas da organização']],initial.scope);
        const scopeField=field('Abrangência',scope);
        let documentAccounts=[];
        const accountField=field('Conta',ui.bankSelect(account,id=>documentAccounts.find(a=>String(a.id)===id)?.bank_code)),centerField=field('Centro de custo',center),methodFields=el('div',{class:'aerp-document-dates'},field('Posição em',at),field('Avaliação',method)),dateFields=el('div',{class:'aerp-document-dates'},field('De',from),field('Até',to));
        const compare=select('document_compare',[['','Sem comparação']]),format=select('document_format',[['pdf','PDF'],['xlsx','Excel (.xlsx)'],['csv','CSV (.csv)'],['evidence','Ficha de conferência (.json)']]),orientation=select('document_orientation',[['portrait','Vertical'],['landscape','Horizontal']],['finance_dre','finance_ebit','finance_ebitda','finance_dfc','finance_operation_plan'].includes(reportType)?'portrait':'landscape');
        const name=input('document_name',preset?.name||'','text',{maxlength:100,placeholder:'Nome do relatório'}),savePreset=input('document_save_preset','1','checkbox',{checked:false}),keep=input('document_keep','1','checkbox',{checked:false});
        const sections=el('ol',{class:'aerp-document-sections'}),columnChoices=el('div',{class:'aerp-document-columns'}),preview=el('div',{class:'aerp-document-preview'}),status=el('p',{class:'aerp-document-status',role:'status'});
        let layout=[...(preset?.layout||baseLayout)],enabled=new Set(layout),hidden=new Set(preset?.hidden||[]);if(hidden.has('charts'))enabled.delete('chart');if(hidden.has('indicators'))enabled.delete('indicators');baseLayout.forEach(key=>{if(!layout.includes(key))layout.push(key);});
        function drawSections(){sections.replaceChildren(...layout.map((key,index)=>{const check=input('document_section_'+key,'1','checkbox',{checked:enabled.has(key)});check.addEventListener('change',()=>{check.checked?enabled.add(key):enabled.delete(key);schedule();});return el('li',{'data-section':key},el('label',{},check,el('span',{class:'aerp-document-block-icon'},icon(({indicators:'reports',chart:'reports',table:'orders',method:'settings'})[key])),el('strong',{},sectionNames[key])),el('div',{},button('↑',()=>{if(index===0)return;[layout[index-1],layout[index]]=[layout[index],layout[index-1]];drawSections();schedule();},'is-small',{'aria-label':'Mover '+sectionNames[key]+' para cima',disabled:index===0}),button('↓',()=>{if(index===layout.length-1)return;[layout[index],layout[index+1]]=[layout[index+1],layout[index]];drawSections();schedule();},'is-small',{'aria-label':'Mover '+sectionNames[key]+' para baixo',disabled:index===layout.length-1})))}));}
        drawSections();
        const companyChanged=()=>String(company)!==companyPicker.value;
        const scopedCenters=[...postingReports.map(([id])=>id),'finance_general_statement','finance_dre','finance_ebit','finance_ebitda','finance_dfc','finance_income','finance_expense','finance_movements','finance_cash','finance_operation_spending'];
        function controls(){
            savePreset.disabled=companyChanged();
            keep.disabled=companyChanged()||scope.value==='organization';
            if(keep.disabled)keep.checked=false;
            if(companyChanged()){savePreset.checked=false;compare.value='';}
            compare.closest('.aerp-field').hidden=companyChanged()||!history.some(row=>row.type===typeSelect.value);
            name.closest('.aerp-field').hidden=!savePreset.checked&&!keep.checked;const type=typeSelect.value;accountField.hidden=!postingType(type)&&!['finance_statement','finance_bank','finance_general_statement'].includes(type);centerField.hidden=!scopedCenters.includes(type);operationField.hidden=type!=='finance_operation_spending'&&!specificOperation(type);scopeField.hidden=!['finance_dre','finance_dfc','finance_ebit','finance_ebitda'].includes(type);methodFields.hidden=!['inventory_valuation','inventory_weighted'].includes(type);method.closest('.aerp-field').hidden=type==='inventory_weighted';method.disabled=type!=='inventory_valuation';productField.hidden=type!=='inventory_cost_card'&&!productStatement(type)&&!titleHistory(type);productField.querySelector('.aerp-field-label').textContent=titleHistory(type)?'Título':'Produto';productSearch.setAttribute('aria-label',titleHistory(type)?'Título':'Produto');productSearch.placeholder=titleHistory(type)?'Número, descrição ou documento':'SKU ou nome do produto';dateFields.hidden=catalogPosition(type)||['inventory','finance_aging','inventory_valuation','inventory_weighted','finance_operation_plan','finance_portfolio','finance_credit_schedule'].includes(type);from.disabled=to.disabled=dateFields.hidden;at.disabled=methodFields.hidden;orientation.closest('.aerp-field').hidden=format.value!=='pdf';}
        const content=el('div',{class:'aerp-document-dialog'},el('div',{class:'aerp-document-options'},custom?field('Modelo de dados',typeSelect):el('div',{hidden:true},typeSelect),companyField,dateFields,methodFields,productField,operationField,accountField,scopeField,centerField,field('Comparar com um relatório guardado',compare),el('details',{class:'aerp-document-options-details'},el('summary',{},'Colunas do relatório'),columnChoices),field('Nome',name),el('label',{class:'aerp-document-check'},savePreset,'Salvar como meu modelo'),el('label',{class:'aerp-document-check'},keep,'Guardar esta fotografia no histórico'),el('div',{class:'aerp-document-dates'},field('Arquivo',format),field('Página do PDF',orientation))),el('div',{class:'aerp-document-paper'},el('div',{class:'aerp-document-paper-head'},icon('reports'),el('span',{},'Seu documento')),sections,preview),status);
        function modelFilters(){const f=Object.fromEntries(new URLSearchParams(query));['sections','chart','indicators','hidden_columns','compare_archive','company_id'].forEach(key=>delete f[key]);return {...f,group:entries.find(item=>item.type===typeSelect.value).group,...(f.from?{days:'custom'}:{})};}
        const downloadButton=button([icon('download'),'Baixar relatório'],async()=>{if(!response||!query||busy)return;busy=true;popup.dialog.dataset.busy='1';downloadButton.disabled=true;const source=response,q=query,expected=company;try{if(savePreset.checked){if(!name.value.trim())throw new Error('Informe um nome para o modelo.');await api('report-presets','POST',{name:name.value.trim(),filters:modelFilters(),hidden:[...hidden],layout:layout.filter(key=>enabled.has(key))});savePreset.checked=false;}if(keep.checked){if(!name.value.trim())throw new Error('Informe um nome para guardar o relatório.');if(compare.value)throw new Error('Remova a comparação para guardar a fotografia principal.');await api('report-history','POST',{name:name.value.trim(),query:Object.fromEntries(new URLSearchParams(q)),snapshot:source.snapshot});keep.checked=false;}const blob=await api('report-export?'+q+'&format='+format.value+'&orientation='+orientation.value+'&snapshot='+source.snapshot,'GET',undefined,true);if(!valid()||expected!==state.session?.company?.id)return;fileDownload(blob,'avante-'+source.type+'-'+source.period.from+'-'+source.period.to+'.'+(format.value==='evidence'?'json':format.value));toast('Relatório gerado.');}catch(error){if(valid())status.textContent=errorMessage(error);}finally{busy=false;popup.dialog.dataset.busy='0';if(valid())downloadButton.disabled=!response;}},'is-primary');
        const analysisButton=button('Abrir análise',()=>{if(busy)return;popup.close();appliedPreset={...preset,filters:modelFilters(),hidden:[...hidden],layout:layout.filter(key=>enabled.has(key))};Object.assign(filters,appliedPreset.filters);return ui.navigate('report_analysis');});analysisButton.disabled=true;
        const footer=el('div',{class:'aerp-document-actions'},analysisButton,downloadButton);content.append(footer);
        const popup=ui.modal(custom?'Criar relatório personalizado':entries.find(item=>item.type===reportType)?.title||'Preparar relatório',content,true);popup.dialog.classList.add('aerp-report-document-modal');downloadButton.disabled=true;
        popup.dialog.addEventListener('close',()=>{clearTimeout(timer);read?.abort();},{once:true});
        function schedule(){
            clearTimeout(timer);
            if(!valid()||busy||!optionsReady)return;
            read?.abort();
            ++sequence;
            response=null;
            query=null;
            preview.replaceChildren();
            downloadButton.disabled=analysisButton.disabled=true;
            status.textContent='Preparando prévia…';
            timer=setTimeout(load,250);
        }
        function sourceFilters(type){const f=type===initial.type&&!companyChanged()?initial:defaults;if(['finance_dre','finance_ebit','finance_ebitda','finance_dfc'].includes(type))return {scope:scope.value,...(['finance_ebit','finance_ebitda'].includes(type)?{comparison:f.comparison||'none',...(f.comparison==='custom'?{compare_from:f.compare_from,compare_to:f.compare_to}:{})}:{})};if(type==='inventory_cost_card'||productStatement(type)||titleHistory(type))return {search:productSearch.value.trim()};if(type==='finance_operation_spending'||specificOperation(type))return {category_id:operation.value};if(type==='finance_movements')return {account_id:f.account_id,category_id:f.category_id,cost_center_id:f.cost_center_id,include_transfers:f.include_transfers,view:f.view,group_by:f.group_by};if(type==='finance_cash')return {account_id:f.account_id,category_id:f.category_id,cost_center_id:f.cost_center_id,direction:f.direction};if(['finance_income','finance_expense'].includes(type))return {basis:f.basis||'due',status:f.status||'open',category_id:f.category_id,cost_center_id:f.cost_center_id,...(f.basis==='posted'?{account_id:f.account_id}:{}),...(f.search?{search:f.search}:{})};if(['finance_categories','finance_centers'].includes(type))return {basis:f.basis||'posted'};if(type==='purchased_products')return {vendor_id:f.vendor_id,product_category:f.product_category,product_type:f.product_type,purchase_source:f.purchase_source,...(f.search?{search:f.search}:{})};if(type==='finance_vendor_spending')return {vendor_id:f.vendor_id};if(['inventory','inventory_health'].includes(type)&&f.search)return {search:f.search};if(type==='inventory_valuation'&&f.product_id)return {product_id:f.product_id};return {};}
        async function load(){if(!valid()||busy)return;controls();read?.abort();read=new AbortController();const seq=++sequence,type=typeSelect.value,chosen=layout.filter(key=>enabled.has(key));if(!chosen.length){status.textContent='Escolha ao menos uma seção.';return;}if(!dateFields.hidden&&(!from.value||!to.value||from.value>to.value)){status.textContent='Confira as datas do período.';return;}if(specificOperation(type)&&operation.value==='0'){preview.replaceChildren();status.textContent='Selecione a operação financeira.';return;}if(!accountField.hidden&&!postingType(type)&&type!=='finance_general_statement'&&account.value==='0'){status.textContent='Selecione a conta do extrato.';return;}if(sourceFilters(type).scope==='organization'&&center.value==='0'){status.textContent='Selecione o centro de custo consolidado.';return;}
            const q=new URLSearchParams({type,company_id:companyPicker.value,...sourceFilters(type),...(['inventory_valuation','inventory_weighted'].includes(type)?{at:at.value,...(type==='inventory_valuation'?{method:method.value}:{})}:(catalogPosition(type)||['inventory','finance_aging','finance_operation_plan','finance_portfolio','finance_credit_schedule'].includes(type))?{days:'1'}:{from:from.value,to:to.value}),...(!accountField.hidden?{account_id:account.value}:{}),...(scopedCenters.includes(type)?{cost_center_id:center.value}:{}),sections:chosen.join(','),chart:enabled.has('chart')?'1':'0',indicators:enabled.has('indicators')?'1':'0',...(compare.value?{compare_archive:compare.value}:{})});const hiddenColumns=[...hidden].filter(key=>/^col_[0-9]+$/.test(key)).map(key=>key.slice(4));if(hiddenColumns.length)q.set('hidden_columns',hiddenColumns.join(','));
            try{const data=await api('report-data?'+q,'GET',undefined,false,{signal:read.signal});if(!valid()||seq!==sequence)return;response=data;query=q.toString();reportCurrency=data.company.currency;moneyFormat=new Intl.NumberFormat('pt-BR',{style:'currency',currency:reportCurrency});status.textContent=data.total+' registros · prévia pronta'+(data.evidence?' · conferência '+data.evidence.report_id.slice(0,12):'');downloadButton.disabled=false;analysisButton.disabled=companyChanged();
                columnChoices.replaceChildren(...data.columns.map(([label],i)=>{const check=input('document_col_'+i,'1','checkbox',{checked:!hidden.has('col_'+i)});check.addEventListener('change',()=>{check.checked?hidden.delete('col_'+i):hidden.add('col_'+i);schedule();});return el('label',{},check,label);}));
                const sampleColumns=data.visible_columns||data.columns.map((_,index)=>index);
                const sample=postingType(data.type)&&enabled.has('table')&&data.rows.length
                    ?el('div',{class:'aerp-report-posting-preview'},
                        table(sampleColumns.map(index=>data.columns[index][0]),data.rows.slice(0,3).map(row=>sampleColumns.map(index=>
                            data.columns[index][0]==='Data'?dateLabel(row[index]):display(row[index],data.columns[index][1])))),
                        data.total>3?el('p',{},'Prévia de 3 de '+number(data.total)+' registros'):null)
                    :null;
                preview.replaceChildren(...[el('strong',{},data.company.name),el('h3',{},data.title),el('p',{},dateLabel(data.period.from)+' — '+dateLabel(data.period.to)),el('div',{class:'aerp-document-mini-metrics'},(data.analysis?.metrics||[]).slice(0,4).map(item=>el('div',{},el('span',{},item.label),el('strong',{},display(item.value,item.kind))))),(data.management_bridge?.length||data.cash_activities?.length)?el('div',{class:'aerp-dre-bridge'},(data.management_bridge?.length?data.management_bridge:data.cash_activities).map(item=>el('div',{class:'is-'+item.kind},el('span',{},item.label),el('strong',{},display(item.value_cents,'money'))))):null,data.archived_comparison?el('div',{class:'aerp-document-comparison'},el('strong',{},data.archived_comparison.name),...(data.archived_comparison.metrics||[]).slice(0,4).map(item=>el('p',{},item.label+' · anterior '+display(item.value,item.kind)+' · variação '+display(item.delta,item.kind)))):null,sample].filter(Boolean));
            }catch(error){if(valid()&&seq===sequence&&error.name!=='AbortError'){status.textContent=errorMessage(error);response=null;downloadButton.disabled=true;analysisButton.disabled=true;}}
        }
        [savePreset,keep].forEach(node=>node.addEventListener('change',controls));
        productSearch.addEventListener('input',schedule);
        [from,to,at,method,account,center,operation,compare,scope].forEach(node=>node.addEventListener('change',schedule));
        format.addEventListener('change',controls);
        let optionSequence=0,optionsReady=false;
        async function loadOptions(restore=false){
            clearTimeout(timer);
            read?.abort();
            ++sequence;
            optionsReady=false;
            response=null;
            query=null;
            preview.replaceChildren();
            downloadButton.disabled=analysisButton.disabled=true;
            const ticket=++optionSequence,type=typeSelect.value,target=companyPicker.value;
            account.disabled=center.disabled=operation.disabled=true;
            documentAccounts=[];account.replaceChildren(el('option',{value:0},'Carregando contas…'));account.dispatchEvent(new Event('aerp-bank-identity'));
            center.replaceChildren(el('option',{value:0},'Carregando centros…'));
            status.textContent='Carregando filtros…';
            try{
                const options=await api('report-options?'+new URLSearchParams({type,company_id:target}));
                if(!valid()||ticket!==optionSequence)return;
                companyPicker.replaceChildren(...options.companies.map(item=>el('option',{value:item.id},item.name)));
                companyPicker.value=target;
                documentAccounts=(options.accounts||[]).filter(item=>type!=='finance_bank_history'||item.kind==='bank');
                account.replaceChildren(el('option',{value:0},(type==='finance_general_statement'||postingType(type))?'Todas as contas':'Selecione uma conta'),...documentAccounts.filter(item=>type!=='finance_bank'||item.kind==='bank').map(item=>el('option',{value:item.id},item.name)));
                center.replaceChildren(el('option',{value:0},'Todos os centros'),...(options.centers||[]).map(item=>el('option',{value:item.id},item.name)));
                operation.replaceChildren(el('option',{value:0},specificOperation(type)?'Selecione uma operação':'Todas as despesas'),
                    ...(options.operations||[]).map(item=>el('option',{value:item.id},item.name+(specificOperation(type)?' · '+(item.direction==='income'?'Receita':'Despesa'):''))));
                if(restore){account.value=initial.account_id||'0';center.value=initial.cost_center_id||'0';operation.value=initial.category_id||'0';}
                if(!operation.value)operation.value='0';
                if(!account.value)account.value='0';
                account.dispatchEvent(new Event('aerp-bank-identity'));
                if(!center.value)center.value='0';
                account.disabled=center.disabled=operation.disabled=false;
                optionsReady=true;
                compare.replaceChildren(el('option',{value:''},'Sem comparação'),...history.filter(item=>item.type===type).map(item=>el('option',{value:item.id},item.name+' · '+dateLabel(item.period.from))));
                schedule();
            }catch(error){if(valid()&&ticket===optionSequence)status.textContent=errorMessage(error);}
        }
        companyPicker.addEventListener('change',()=>{controls();loadOptions();});
        typeSelect.addEventListener('change',()=>{hidden.clear();scope.value='company';companyPicker.value=String(company);loadOptions();});
        controls();
        const historyRequest=api('report-history').catch(()=>({items:[]}));
        const initialOptions=loadOptions(true);
        history=(await historyRequest).items||[];
        await initialOptions;
        if(valid()){
            compare.replaceChildren(el('option',{value:''},'Sem comparação'),...history.filter(item=>item.type===typeSelect.value).map(item=>el('option',{value:item.id},item.name+' · '+dateLabel(item.period.from))));
            controls();
        }
    }
    async function historyModal(){
        const company=state.session?.company?.id,generation=epoch,body=el('div',{class:'aerp-report-history'}),popup=ui.modal('Relatórios guardados',body,true);body.append(skeleton('reports'));try{const result=await api('report-history');if(company!==state.session?.company?.id||generation!==epoch||!popup.dialog.isConnected)return;const rows=result.items||[];body.replaceChildren(el('p',{class:'aerp-report-storage'},number(Math.ceil(result.used_bytes/1024))+' KB utilizados · '+rows.length+' de '+result.limit+' relatórios'),...rows.map(item=>el('article',{class:'aerp-report-history-row'},el('div',{},el('strong',{},item.name),el('p',{},dateLabel(item.period.from)+' — '+dateLabel(item.period.to))),...['pdf','xlsx','csv'].map(format=>button(format.toUpperCase(),async()=>{const blob=await api('report-history/'+item.id+'/export?format='+format,'GET',undefined,true);if(company===state.session?.company?.id&&popup.dialog.isConnected)fileDownload(blob,'avante-guardado-'+item.id+'.'+format);},'is-small')),button('Remover',()=>formModal('Remover relatório guardado',[el('p',{},'O arquivo guardado será removido. Os lançamentos permanecem no ERP.')],()=>api('report-history/'+item.id,'DELETE'),{refresh:false,onSuccess:()=>{popup.close();historyModal();}}),'is-small is-danger'))));if(!rows.length)body.append(empty('Nenhum relatório guardado','Marque Guardar esta fotografia ao preparar um relatório.'));}catch(error){body.replaceChildren(empty('Histórico indisponível',errorMessage(error)));}
    }
    function composition(entries,preset=null){
        const startEpoch=epoch,company=state.session.company.id,today=ui.today();
        const blocks=preset?.blocks?structuredClone(preset.blocks):[];
        const output=el('div',{class:'aerp-composer-paper'});
        const contents=el('div',{class:'aerp-composer-contents'});
        const status=el('p',{class:'aerp-document-status',role:'status'});
        const name=input('composition_title',preset?.name||'Relatório personalizado','text',{maxlength:100,placeholder:'Ex.: Fechamento de novembro'});
        const orientation=select('orientation',[['portrait','Vertical'],['landscape','Horizontal']],preset?.orientation||'portrait');
        const format=select('format',[['pdf','PDF'],['xlsx','Excel · uma aba por bloco'],['csv','CSV · um arquivo por bloco (ZIP)'],['evidence','Ficha de conferência (.json)']]);
        const sourceSearch=input('report_source_search','','search',{placeholder:'Buscar elementos do relatório','aria-label':'Buscar elementos do relatório',maxlength:100});
        const sourceArea=select('report_source_area',[['all','Todas as áreas'],...Array.from(new Map(entries.map(item=>[item.group,item.label])).entries())]);
        const previewRows=select('preview_rows',[[3,'3 linhas por bloco'],[10,'10 linhas por bloco'],[25,'25 linhas por bloco']]);
        const sectionSelect=select('section',[['table','Tabela'],['indicators','Indicadores'],['chart','Gráfico'],['method','Critérios']]);
        let last=null,previews=[],busy=false,controller=null,saved=preset,previewTimer=null,revision=0,selectedBlock=0,dragCleanup=null;
        let accounts=[],centers=[],operations=[],supportLoaded=false,support=null;
        const valid=()=>startEpoch===epoch&&company===state.session?.company?.id&&popup.dialog.open;
        const palette=el('div',{class:'aerp-composer-palette'}),paletteStatus=el('small',{class:'aerp-palette-count',role:'status'});
        const inspector=el('details',{class:'aerp-sheet-inspector'},el('summary',{},icon('edit'),el('span',{},'Ajustes do bloco selecionado')),contents);
        const page=el('div',{class:'aerp-report-page'},el('div',{class:'aerp-sheet-title'},icon('reports'),field('Título do relatório',name)),inspector,output);
        const shell=el('div',{class:'aerp-composer aerp-composer-100'},el('aside',{class:'aerp-composer-controls'},el('header',{class:'aerp-palette-title'},icon('layers'),el('h3',{},'Elementos')),
            sourceSearch,sourceArea,field('Adicionar como',sectionSelect),button([icon('plus'),'Texto livre'],()=>{if(!capacity())return;blocks.push({kind:'text',title:'',text:''});selectedBlock=blocks.length-1;changed(true);inspector.open=true;contents.querySelector('textarea')?.focus();},'aerp-palette-note'),palette,paletteStatus),
            el('div',{class:'aerp-composer-canvas'},el('div',{class:'aerp-sheet-toolbar'},button([icon('plus'),'Elementos'],()=>sourceSearch.focus(),'aerp-sheet-add'),el('div',{},field('Arquivo',format),field('Página',orientation)),el('div',{},field('Amostra na prévia',previewRows))),page),status);
        const popup=ui.modal('Montar relatório',shell,true);
        popup.dialog.classList.add('aerp-composition-dialog');
        const footer=el('div',{class:'aerp-composer-footer'});
        const previewButton=button('Conferir dados',()=>generate('preview'));
        const downloadButton=button([icon('download'),'Baixar relatório'],()=>download(),'is-primary');
        const saveButton=button('Salvar como modelo',()=>persist());
        footer.append(previewButton,saveButton,downloadButton);
        if(preset)footer.append(button('Remover modelo',()=>ui.formModal('Remover modelo',[el('p',{class:'aerp-wide'},'O modelo salvo será removido.')],()=>api('report-presets/'+preset.id,'DELETE',{version:preset.version}),{refresh:false,onSuccess:()=>{popup.close();ui.renderView();}}),'is-small'));
        shell.append(footer);
        popup.dialog.addEventListener('close',()=>{clearTimeout(previewTimer);controller?.abort();dragCleanup?.();++revision;},{once:true});
        function capacity(){if(blocks.length<10)return true;status.textContent='A folha comporta até dez blocos.';return false;}
        function dataQuery(type,section){
            const common={type,sections:section,chart:section==='chart'?'1':'0',indicators:section==='indicators'?'1':'0'};
            if(['inventory_valuation','inventory_weighted'].includes(type))return {...common,at:today,...(type==='inventory_valuation'?{method:'weighted_moving'}:{})};
            if((catalogPosition(type)||['inventory','finance_aging','finance_operation_plan','finance_portfolio','finance_credit_schedule'].includes(type)))return {...common,days:'1'};
            return {...common,from:today.slice(0,8)+'01',to:today,...(['finance_statement','finance_bank'].includes(type)?{account_id:'0'}:{})};
        }
        function addData(type,section){
            if(!capacity())return;
            if(blocks.filter(block=>block.kind==='data').length>=4){status.textContent='A folha comporta até quatro fontes de dados.';return;}
            blocks.push({kind:'data',title:'',query:dataQuery(type,section)});selectedBlock=blocks.length-1;changed(true);inspector.open=false;
        }
        function changed(redraw=false,keepColumns=false){
            clearTimeout(previewTimer);controller?.abort();++revision;last=null;output.removeAttribute('aria-busy');status.textContent='';
            if(!keepColumns)previews=[];
            if(redraw)draw();
            paper();downloadButton.disabled=false;
            if(blocks.length||name.value.trim())popup.dialog.dataset.dirty='1';
            if(blocks.length&&!busy){status.textContent='Preparando prévia…';previewTimer=setTimeout(autoPreview,650);}
        }
        function order(index,direction){
            const next=index+direction;if(next<0||next>=blocks.length)return;
            [blocks[index],blocks[next]]=[blocks[next],blocks[index]];selectedBlock=next;
            changed(true);
        }
        function loadSupport(){
            if(support||supportLoaded||!feature('finance')||!can('finance_read'))return;
            const expenses=entries.some(item=>item.type==='finance_operation_spending'||specificOperation(item.type))
                ?api('finance/categories?active=0&per_page=100'):Promise.resolve({items:[]});
            support=Promise.all([api('finance/accounts?options=1&per_page=100'),api('finance/centers?active=0&per_page=100'),expenses]).then(([a,c,o])=>{
                if(!valid())return;
                accounts=a.items||[];centers=c.items||[];operations=o.items||[];supportLoaded=true;draw();
            }).catch(error=>{if(valid())status.textContent=errorMessage(error);}).finally(()=>{support=null;});
        }
        function blockSettings(block,index){
            const title=input('block_title',block.title,'text',{maxlength:100,placeholder:'Título opcional'});
            title.addEventListener('input',()=>{block.title=title.value;changed(false,true);});
            if(block.kind==='text'){
                const text=el('textarea',{rows:4,maxlength:1200,placeholder:'Escreva a nota que entrará no documento.'});
                text.value=block.text;text.addEventListener('input',()=>{block.text=text.value;changed();});
                return el('div',{class:'aerp-composer-fields'},field('Título do bloco',title),field('Texto',text));
            }
            const q=block.query,template=entries.find(item=>item.type===q.type);
            const node=el('div',{class:'aerp-composer-fields'},field('Título do bloco',title));
            const filters=el('details',{class:'aerp-composer-filters',open:true},el('summary',{},'Filtros e campos'));
            function attach(label,control,key){
                control.addEventListener('change',()=>{q[key]=control.value;changed(false,true);});
                filters.append(field(label,control));
            }
            if(q.from){
                attach('De',input('from',q.from,'date',{required:true}),'from');
                attach('Até',input('to',q.to,'date',{required:true}),'to');
            }
            if(q.at){
                attach('Posição em',input('at',q.at,'date',{required:true,max:today}),'at');
                if(q.type==='inventory_valuation')attach('Método',select('method',[['weighted_moving','Custo médio móvel'],['weighted_periodic','Média ponderada acumulada'],['fifo','PEPS / FIFO'],['lifo','UEPS / LIFO · simulação']],q.method),'method');
            }
            if(['finance_statement','finance_bank'].includes(q.type)){
                attach('Conta',select('account_id',[['0','Selecione uma conta'],...accounts.map(a=>[a.id,a.name])],q.account_id||'0'),'account_id');
                if(!supportLoaded)filters.open=true;
                loadSupport();
            }
            if(specificOperation(q.type)){
                const picker=remotePicker('finance/categories','active=0','category_id',operations,'Selecione uma operação',q.category_id,item=>item.name+' · '+(item.direction==='income'?'Receita':'Despesa'));
                filters.append(field('Operação financeira',picker.node));
                picker.select.addEventListener('change',()=>{q.category_id=picker.select.value;changed();});
            }
            if(postingType(q.type)){
                const bankOnly=q.type==='finance_bank_history';
                const picker=remotePicker('finance/accounts',bankOnly?'options=1&kind=bank':'options=1','account_id',
                    accounts.filter(item=>!bankOnly||item.kind==='bank'),'Todas as contas',q.account_id);
                filters.append(field('Conta',picker.node));
                picker.select.addEventListener('change',()=>{q.account_id=picker.select.value;changed();});
            }
            if(productStatement(q.type)||titleHistory(q.type)||q.type==='inventory_cost_card'){
                const product=input('product_search',q.search||'','search',{maxlength:100,placeholder:titleHistory(q.type)?'Número, descrição ou documento':'Nome ou SKU'});
                filters.append(field(titleHistory(q.type)?'Título':'Produto',product));
                product.addEventListener('change',()=>{q.search=product.value.trim();changed();});
            }
            if(q.type==='finance_operation_spending'){
                const picker=remotePicker('finance/categories','active=0&direction=expense','category_id',operations.filter(item=>item.direction==='expense'),'Todas as despesas',q.category_id);
                picker.select.addEventListener('change',()=>{q.category_id=picker.select.value;changed(false,true);});
                filters.append(field('Operação de despesa',picker.node));
            }
            if(postingType(q.type)||['finance_dre','finance_dfc','finance_ebit','finance_ebitda','finance_income','finance_expense','finance_cash','finance_movements','finance_operation_spending'].includes(q.type)){
                attach('Centro de custo',select('cost_center_id',[['0','Todos os centros'],...centers.map(c=>[c.id,c.name])],q.cost_center_id||'0'),'cost_center_id');
                loadSupport();
            }
            if(['finance_income','finance_expense','finance_categories','finance_centers'].includes(q.type))attach('Base da consulta',select('basis',[['posted','Baixas'],['due','Vencimentos'],['competence','Competência']],q.basis||'posted'),'basis');
            if(['inventory','inventory_health','purchased_products','finance_income','finance_expense'].includes(q.type))attach('Buscar',input('search',q.search||'','search',{maxlength:100}),'search');
            const sample=previews[index];
            if(q.sections==='table'&&sample?.kind==='data'){
                const names=sample.columns.map(([label],i)=>[i,label]);
                let order=sample.visible_columns||sample.columns.map((_,i)=>i),dragColumn=null;
                const parsed=q.columns?.split(',').map(Number);
                if(parsed)order=parsed;
                const columns=el('ol',{class:'aerp-composer-columns'});
                function saveOrder(next){if(!next.length){status.textContent='Mantenha uma coluna na tabela.';renderColumns();return;}q.columns=next.join(',');order=next;changed(false,true);renderColumns();}
                function renderColumns(){
                    const sorted=[...order,...names.map(([i])=>i).filter(i=>!order.includes(i))];
                    columns.replaceChildren(...sorted.map(i=>{
                        const at=order.indexOf(i),included=at>=0,choice=input('column_'+i,'1','checkbox',{checked:included});
                        choice.addEventListener('change',()=>saveOrder(choice.checked?[...order,i]:order.filter(j=>j!==i)));
                        const row=el('li',{},el('label',{},choice,names[i][1]),included?button('↑',()=>{const next=[...order];[next[at-1],next[at]]=[next[at],next[at-1]];saveOrder(next);},'is-small',{'aria-label':'Subir '+names[i][1],disabled:at===0}):null,included?button('↓',()=>{const next=[...order];[next[at+1],next[at]]=[next[at],next[at+1]];saveOrder(next);},'is-small',{'aria-label':'Descer '+names[i][1],disabled:at===order.length-1}):null);
                        if(included){
                            const grip=button('⠿',()=>{},'aerp-composer-grip',{'aria-label':'Arrastar coluna '+names[i][1],draggable:'true'});
                            grip.addEventListener('dragstart',e=>{if(busy){e.preventDefault();return;}dragColumn=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));});
                            row.addEventListener('dragover',e=>{if(dragColumn===null)return;e.preventDefault();e.dataTransfer.dropEffect='move';});
                            row.addEventListener('drop',e=>{if(dragColumn===null)return;e.preventDefault();if(dragColumn===i){dragColumn=null;return;}const next=order.filter(j=>j!==dragColumn),rect=row.getBoundingClientRect(),at=next.indexOf(i)+(e.clientY>rect.top+rect.height/2?1:0);next.splice(at,0,dragColumn);dragColumn=null;saveOrder(next);});
                            grip.addEventListener('dragend',()=>{dragColumn=null;});row.prepend(grip);
                        }return row;
                    }));
                }
                renderColumns();filters.append(el('h4',{},'Colunas e ordem'),columns);
            }else if(q.sections==='table')filters.append(el('p',{},'Gere uma prévia para selecionar e ordenar as colunas.'));
            node.append(el('span',{class:'aerp-composer-block-type'},(sectionNames[q.sections]||'Dados')+' · '+(template?.title||'')),filters);
            return node;
        }
        // Pointer-driven reorder uses local indexes only. No transferred HTML, URLs or scripts.
        function dragHandle(label,begin){
            const handle=button('⠿',()=>{},'aerp-composer-grip',{'aria-label':label,title:label});
            handle.addEventListener('pointerdown',event=>{
                if(event.button!==0||busy||event.isPrimary===false)return;
                clearTimeout(previewTimer);controller?.abort();++revision;
                const origin={x:event.clientX,y:event.clientY},id=event.pointerId;
                let ghost=null,drop=null,frame=0,x=origin.x,y=origin.y;
                event.preventDefault();handle.setPointerCapture(id);
                const paint=()=>{frame=0;if(!ghost)return;ghost.style.transform=`translate3d(${x+12}px,${y+12}px,0)`;
                    output.querySelectorAll('[data-drop-before]').forEach(node=>node.removeAttribute('data-drop-before'));
                    const box=output.getBoundingClientRect();drop=null;
                    if(x>=box.left-20&&x<=box.right+20&&y>=box.top-20&&y<=box.bottom+20){
                        const sections=[...output.querySelectorAll(':scope > section')];
                        const at=sections.findIndex(node=>y<node.getBoundingClientRect().top+node.getBoundingClientRect().height/2);
                        drop=at<0?blocks.length:at;
                        (sections[drop]||output).setAttribute('data-drop-before','1');
                    }
                    const scroller=popup.dialog.querySelector('.aerp-dialog-body')||popup.dialog;
                    const r=scroller.getBoundingClientRect();if(y<r.top+55)scroller.scrollBy(0,-18);else if(y>r.bottom-55)scroller.scrollBy(0,18);
                };
                const move=e=>{if(e.pointerId!==id)return;x=e.clientX;y=e.clientY;
                    if(!ghost&&Math.hypot(x-origin.x,y-origin.y)>5){ghost=el('div',{class:'aerp-composer-drag-ghost','aria-hidden':'true'},icon('reports'),label);popup.dialog.append(ghost);}
                    if(!frame)frame=requestAnimationFrame(paint);
                };
                const finish=e=>{if(e.pointerId!==id)return;const accepted=e.type==='pointerup'&&ghost&&drop!==null;
                    cancelAnimationFrame(frame);ghost?.remove();output.querySelectorAll('[data-drop-before]').forEach(n=>n.removeAttribute('data-drop-before'));output.removeAttribute('data-drop-before');
                    handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',finish);handle.removeEventListener('lostpointercapture',finish);
                    dragCleanup=null;if(accepted)begin(drop);else if(valid()&&!last&&blocks.length&&!busy)previewTimer=setTimeout(autoPreview,100);
                };
                handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);handle.addEventListener('lostpointercapture',finish);
                dragCleanup=()=>finish({pointerId:id,type:'pointercancel'});
            });return handle;
        }
        function paletteItem(item){
            const add=()=>addData(item.type,sectionSelect.value);
            return el('div',{class:'aerp-composer-palette-item','data-source':item.type},dragHandle('Adicionar '+item.title,at=>{
                const before=blocks.length;add();if(blocks.length===before)return;
                const block=blocks.pop();blocks.splice(at,0,block);selectedBlock=at;changed(true);
            }),button([el('span',{class:'aerp-source-cue cue-'+item.group},icon(({sales:'orders',inventory:'stock',finance:'bank',registry:'customers',fiscal:'receipt',buying:'vendors'})[item.group]||'reports')),el('span',{},el('strong',{},item.title),el('small',{},item.label)),icon('plus')],add,'aerp-composer-palette-add'));
        }
        function draw(){
            selectedBlock=Math.min(selectedBlock,blocks.length-1);
            const block=blocks[selectedBlock];
            inspector.hidden=!block;inspector.querySelector('summary span').textContent=block?'Ajustar '+(block.title||entries.find(item=>item.type===block.query?.type)?.title||'texto'):'Ajustes do bloco';
            contents.replaceChildren(block?blockSettings(block,selectedBlock):el('p',{},'Escolha um elemento para começar.'));
        }
        function paper(){
            output.replaceChildren();
            if(!blocks.length)output.append(el('div',{class:'aerp-composer-blank'},el('span',{class:'aerp-sheet-empty-mark'},icon('reports'),el('i')),el('h3',{},'Seu relatório começa aqui'),el('p',{},'Arraste elementos para esta folha ou toque em um item da paleta.'),button([icon('plus'),'Escolher elementos'],()=>sourceSearch.focus(),'is-small'),el('div',{class:'aerp-sheet-empty-lines','aria-hidden':'true'},el('i'),el('i'),el('i'))));
            for(const [i,block] of blocks.entries()){
                const preview=previews[i];
                const label=block.title||preview?.title||entries.find(item=>item.type===block.query?.type)?.title||'Nota';
                const selectBlock=()=>{selectedBlock=i;draw();paper();inspector.open=true;if(matchMedia('(max-width:900px)').matches)inspector.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});};
                const remove=()=>{blocks.splice(i,1);selectedBlock=Math.max(0,i-1);changed(true);};
                const section=el('section',{'data-block-index':i,'data-selected':String(i===selectedBlock)},
                    el('div',{class:'aerp-composer-sheet-tools'},dragHandle('Mover '+label,at=>{
                        const [moving]=blocks.splice(i,1);const target=at>i?at-1:at;blocks.splice(target,0,moving);selectedBlock=target;changed(true);
                    }),button(label,selectBlock,'aerp-composer-sheet-title',{'aria-label':'Editar '+label}),
                    button('↑',()=>order(i,-1),'is-small',{disabled:i===0,'aria-label':'Mover bloco para cima'}),
                    button('↓',()=>order(i,1),'is-small',{disabled:i===blocks.length-1,'aria-label':'Mover bloco para baixo'}),
                    button(icon('close'),remove,'is-small',{'aria-label':'Remover '+label})));
                if(block.kind==='text')section.append(el('p',{},block.text));
                else if(preview&&last) {
                    section.append(el('p',{class:'aerp-composer-sample-label'},preview.total+' registros · prévia de até '+(preview.sample_limit||3)+' linhas; arquivo completo no filtro'));
                    if(block.query.sections==='table')section.append(table(preview.visible_columns.map(j=>preview.columns[j][0]),preview.rows.map(row=>row.map((value,j)=>display(value,preview.columns[preview.visible_columns[j]][1])))));
                    if(block.query.sections==='chart'){
                        if(!preview.charts?.length)section.append(el('p',{},'Esta fonte não tem gráfico para os dados selecionados.'));
                        for(const chart of preview.charts||[]){
                            const max=Math.max(1,...chart.items.map(item=>Math.abs(item.value)));
                            section.append(el('div',{class:'aerp-composer-chart'},el('strong',{},chart.title),...chart.items.map(item=>
                                el('div',{},el('span',{},el('span',{},item.label),el('strong',{},display(item.value,chart.unit))),
                                    el('progress',{max,value:Math.abs(item.value),class:item.value<0?'is-negative':'','aria-label':item.label}))
                            )));
                        }
                    }
                    if(preview.metrics?.length)section.append(el('div',{class:'aerp-document-mini-metrics'},...preview.metrics.map(item=>el('div',{},el('span',{},item.label),el('strong',{},display(item.value,item.kind))))));
                    if(preview.notes)section.append(el('p',{},preview.notes));
                }else section.append(el('p',{class:'aerp-composer-pending'},'Ajuste os filtros; a prévia aparece automaticamente.'));
                if(preview?.evidence&&last)section.append(el('small',{class:'aerp-composer-evidence'},'Conferência '+preview.evidence.report_id.slice(0,12)+' · Avante '+preview.evidence.erp_version));
                output.append(section);
            }
        }
        function payload(){
            if(!name.value.trim())throw new Error('Dê um título ao relatório.');
            if(!blocks.length)throw new Error('Adicione pelo menos um bloco.');
            return {name:name.value.trim(),blocks:structuredClone(blocks),orientation:orientation.value};
        }
        async function locked(task){
            if(busy||!valid())return;
            clearTimeout(previewTimer);controller?.abort();++revision;busy=true;popup.dialog.dataset.busy='1';status.textContent='Preparando o relatório…';
            const controls=[...shell.querySelectorAll('button,input,textarea,select')];
            const disabled=controls.map(control=>control.disabled);controls.forEach(control=>{control.disabled=true;});
            try{await task();}catch(error){if(valid())status.textContent=errorMessage(error);}
            finally{busy=false;popup.dialog.dataset.busy='0';controls.forEach((control,i)=>{control.disabled=disabled[i];});}
        }
        async function fetchPreview(state,ticket=revision){
            controller?.abort();controller=new AbortController();
            const data=await api('report-composition','POST',{...state,format:'preview',preview_rows:Number(previewRows.value)},false,{signal:controller.signal});
            if(!valid()||ticket!==revision)return null;
            last=data.snapshot;previews=data.blocks;paper();
            return data;
        }
        async function autoPreview(){
            if(!valid()||busy||!blocks.length)return;
            if(blocks.some(block=>block.kind==='text'&&!block.text.trim())){status.textContent='Escreva a nota para incluir este bloco.';return;}
            if(blocks.some(block=>block.kind==='data'&&(['finance_statement','finance_bank'].includes(block.query.type)&&!(Number(block.query.account_id)>0)||specificOperation(block.query.type)&&!(Number(block.query.category_id)>0)))){status.textContent='Selecione os filtros do bloco para preparar a prévia.';return;}
            const ticket=revision;output.setAttribute('aria-busy','true');
            try{if(await fetchPreview(payload(),ticket)){status.textContent='Prévia pronta · dados conferidos no servidor.';if(!contents.contains(document.activeElement))draw();}}
            catch(error){if(valid()&&ticket===revision&&error.name!=='AbortError'){status.textContent=errorMessage(error);last=null;}}
            finally{if(valid()&&ticket===revision)output.removeAttribute('aria-busy');}
        }
        function generate(){
            return locked(async()=>{
                if(await fetchPreview(payload())){status.textContent='Prévia pronta. Você pode ajustar os blocos ou baixar.';draw();}
            });
        }
        function download(){
            return locked(async()=>{
                const state=payload(),kind=format.value;
                if(!last&&!(await fetchPreview(state)))return;
                const blob=await api('report-composition','POST',{...state,format:kind,snapshot:last},true);
                if(!valid())return;fileDownload(blob,'avante-relatorio.'+(kind==='csv'?'zip':kind==='evidence'?'json':kind));status.textContent='Relatório gerado.';
            });
        }
        function persist(){
            return locked(async()=>{
                const state=payload();
                if(!last&&!(await fetchPreview(state)))return;
                const result=await api('report-presets','POST',{...state,...(saved?{id:saved.id,version:saved.version}:{})});
                if(!valid())return;saved=result;popup.dialog.dataset.dirty='0';status.textContent='Modelo salvo nesta empresa.';
            });
        }
        name.addEventListener('input',()=>changed(false,true));orientation.addEventListener('change',()=>changed(false,true));
        previewRows.addEventListener('change',()=>changed(false,true));
        let paletteLimit=6;function drawPalette(){const term=sourceSearch.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),rows=entries.filter(item=>(sourceArea.value==='all'||item.group===sourceArea.value)&&(!term||(item.title+' '+item.label).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term)));palette.replaceChildren(...rows.slice(0,paletteLimit).map(paletteItem));if(rows.length>paletteLimit)palette.append(button('Carregar mais',()=>{paletteLimit+=6;drawPalette();},'is-small aerp-palette-more'));paletteStatus.textContent=rows.length+' elementos disponíveis';}for(const node of [sourceSearch,sourceArea])node.addEventListener(node===sourceSearch?'input':'change',()=>{paletteLimit=6;drawPalette();});drawPalette();
        draw();paper();if(blocks.length)previewTimer=setTimeout(autoPreview,100);
        return popup;
    }

    async function library(){
        ensureCompany();const current=epoch,company=state.session?.company?.id,groups=reportGroups();if(!groups.length)return empty('Nenhum relatório disponível para este acesso');
        const valid=()=>current===epoch&&company===state.session?.company?.id;
        let favoriteTypes=new Set(),favoriteVersion=0,favoriteOnly=true,favoriteBusy=false,favoriteAvailable=true,savedEntries=[];
        try{const prefs=await api('report-favorites');if(!valid())return el('div');favoriteTypes=new Set(prefs.types);favoriteVersion=prefs.version;}
        catch(error){if(!valid())return el('div');favoriteAvailable=false;favoriteOnly=false;}
        const search=input('report_search','','search',{maxlength:100,placeholder:'Buscar DRE, extrato, fornecedor…','aria-label':'Buscar relatório'});
        let selectedArea='all',areaChosen=false;
        const areas=el('div',{class:'aerp-report-areas',role:'group','aria-label':'Área do relatório'});
        const cards=el('div',{class:'aerp-report-library-results'}),saved=el('section',{class:'aerp-report-saved',hidden:true}),status=el('div',{class:'aerp-report-library-count',role:'status'});
        const entries=groups.flatMap(([group,label,types])=>types.map(([type,title])=>({group,label,type,title,note:reportDescriptions[type]||''})));
        const normal=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
        const areaCue={
            all:['layers','neutral'],sales:['orders','brand'],inventory:['stock','catalog'],buying:['vendors','buying'],
            operation:['clock','neutral'],registry:['customers','people'],fiscal:['receipt','fiscal'],finance:['reports','insight']
        };
        const areaMark=id=>ui.cue(...(areaCue[id]||areaCue.all));
        const viewLabel=el('h2',{},'Todos os relatórios');
        const views=el('div',{class:'aerp-report-favorite-views'},viewLabel);
        const showView=only=>choose(only?'favorites':'all');
        async function toggleFavorite(item){
            if(favoriteBusy||!favoriteAvailable||!valid())return;
            favoriteBusy=true;draw();
            try{const prefs=await api('report-favorites','PUT',{type:item.type,favorite:!favoriteTypes.has(item.type),version:favoriteVersion});if(!valid())return;favoriteTypes=new Set(prefs.types);favoriteVersion=prefs.version;}
            catch(error){if(!valid())return;toast(errorMessage(error));if(error.status===409){try{const prefs=await api('report-favorites');if(valid()){favoriteTypes=new Set(prefs.types);favoriteVersion=prefs.version;}}catch(_){favoriteAvailable=false;}}}
            finally{favoriteBusy=false;if(valid())draw();}
        }
        const choose=id=>{
            areaChosen=true;selectedArea=id;favoriteOnly=id==='favorites';
            draw();
        };
        for(const [id,label] of [['favorites','Favoritos'],['all','Todas as áreas'],...groups]){
            areas.append(button([id==='favorites'?el('span',{class:'aerp-report-favorite-mark','aria-hidden':'true'},'★'):areaMark(id),el('span',{},label)],()=>choose(id),'aerp-report-area',{'data-area':id,'aria-pressed':String(id==='all')}));
        }
        selectedArea=favoriteOnly?'favorites':'all';
        function draw(){
            const hasFavorites=favoriteAvailable&&(entries.some(item=>favoriteTypes.has(item.type))||savedEntries.some(item=>favoriteTypes.has('preset_'+item.id)));
            if(selectedArea==='favorites'&&!hasFavorites)selectedArea='all';
            favoriteOnly=selectedArea==='favorites';viewLabel.textContent=favoriteOnly?'Seus favoritos':'Todos os relatórios';
            areas.querySelectorAll('button').forEach(node=>{node.hidden=node.dataset.area==='favorites'&&!hasFavorites;node.setAttribute('aria-pressed',String(node.dataset.area===selectedArea));});
            const query=normal(search.value.trim());
            const rows=entries.filter(item=>(!favoriteOnly||favoriteTypes.has(item.type))&&(['all','favorites'].includes(selectedArea)||selectedArea===item.group)&&(!query||normal(item.title+' '+item.note+' '+item.label).includes(query)));
            const grid=el('div',{class:'aerp-report-library-grid'},rows.map(item=>el('article',{class:'aerp-report-favorite-card'},button([
                el('span',{class:'aerp-report-card-head'},areaMark(item.group),el('span',{},item.label),icon('next')),
                el('strong',{},item.title),el('span',{class:'aerp-report-card-note'},item.note||(item.group==='registry'?'Consulta dos cadastros da empresa.':''))
            ],()=>documentModal(item.group,item.type),'aerp-report-template',{'data-report-type':item.type}),button(favoriteTypes.has(item.type)?'★':'☆',()=>toggleFavorite(item),'aerp-report-favorite-toggle',{'aria-label':(favoriteTypes.has(item.type)?'Remover dos favoritos: ':'Favoritar: ')+item.title,'aria-pressed':String(favoriteTypes.has(item.type)),disabled:favoriteBusy||!favoriteAvailable}))));
            const noItems=favoriteOnly?el('div',{class:'aerp-report-favorite-empty'},el('span',{'aria-hidden':'true'},'☆'),el('h2',{},favoriteTypes.size?'Nenhum favorito neste filtro':'Seus relatórios, ao seu alcance'),el('p',{},favoriteTypes.size?'Selecione outra área ou ajuste a busca.':'Escolha seus relatórios em Todos os relatórios e marque a estrela.'),button('Ver todos os relatórios',()=>showView(false),'is-primary')):empty('Nenhum relatório encontrado');
            cards.replaceChildren(rows.length?(rows.length<=12?grid:ui.progressiveList(grid,{initial:12,step:8,label:'relatórios'})):noItems);
            status.textContent=(favoriteAvailable?'':'Favoritos indisponíveis. ')+(rows.length===1?'1 relatório':rows.length+' relatórios')+(favoriteOnly?' favorito'+(rows.length===1?'':'s'):'');
            window.AERP_MOTION?.stagger(grid.querySelectorAll(':scope > article:not([hidden])'),{step:30,duration:175});
            drawSaved();
        }
        function drawSaved(){
            const permitted=savedEntries.filter(item=>!favoriteOnly||favoriteTypes.has('preset_'+item.id));
            saved.hidden=!permitted.length;
            if(!permitted.length)return;
            saved.replaceChildren(el('h2',{},favoriteOnly?'Meus modelos favoritos':'Meus modelos'),el('div',{class:'aerp-report-saved-grid'},permitted.map(item=>el('article',{class:'aerp-report-favorite-card is-saved'},
                button([icon('reports'),el('strong',{},item.name),icon('arrow')],()=>item.blocks?composition(entries,item):documentModal(item.filters.group,item.filters.type,item),'aerp-report-saved-item'),
                button(favoriteTypes.has('preset_'+item.id)?'★':'☆',()=>toggleFavorite({type:'preset_'+item.id}),'aerp-report-favorite-toggle',{'aria-label':(favoriteTypes.has('preset_'+item.id)?'Remover dos favoritos: ':'Favoritar: ')+item.name,'aria-pressed':String(favoriteTypes.has('preset_'+item.id)),disabled:favoriteBusy||!favoriteAvailable})))));
        }
        search.addEventListener('input',draw);draw();
        ui.getActions?.().append(button([icon('plus'),'Criar relatório'],()=>composition(entries),'is-primary'),button([icon('reports'),'Histórico'],historyModal),button('Análises e gráficos',()=>ui.navigate('report_analysis')));
        // Catalog does not execute report queries or hydrate financial filter lists.
        const box=el('div',{class:'aerp-report-library'},views,el('div',{class:'aerp-report-library-tools'},el('div',{class:'aerp-library-search'},icon('search'),search),areas),saved,status,cards);
        api('report-presets').then(data=>{
            if(current!==epoch||filterCompany!==state.session?.company?.id)return;
            savedEntries=(data.items||[]).filter(item=>Array.isArray(item.blocks)||entries.some(e=>e.type===item.filters?.type&&e.group===item.filters?.group));draw();
            if(!areaChosen&&savedEntries.some(item=>favoriteTypes.has('preset_'+item.id))){selectedArea='favorites';draw();}
        }).catch(()=>{if(current===epoch){saved.hidden=false;saved.replaceChildren(el('p',{role:'status'},'Modelos salvos indisponíveis. Os relatórios abaixo continuam disponíveis.'));}});
        return box;
    }
    async function analysis(){
        if(filterCompany!==state.session?.company?.id){appliedPreset=null;Object.assign(filters,defaults);filterCompany=state.session?.company?.id;}
        const current=epoch;let sequence=0,data=null,loadedQuery=null,reportPref=null;const result=el('div',{class:'aerp-async-result'}),meta=el('div',{class:'aerp-report-meta'}),downloads=el('div',{class:'aerp-report-downloads'}),status=el('p',{class:'aerp-report-status',role:'status'});
        const groups=reportGroups();
        if(!groups.length)return empty('Nenhum relatório disponível para este acesso');
        if(filters.group==='sales'&&!groups.some(group=>group[0]==='sales')&&groups.some(group=>group[0]==='finance'))filters.group='finance';
        const preferences=new Map();
        let savedViews;try{savedViews=await api('report-presets');}catch(error){if([401,403,409].includes(error.status))throw error;savedViews={items:[],unavailable:true};}if(current!==epoch)return el('div');
        const savedSelect=select('report_preset',[['','Escolher relatório salvo'],...(savedViews.items||[]).map(item=>[item.id,item.name])],appliedPreset?.id||'');savedSelect.setAttribute('aria-label','Seus relatórios salvos nesta empresa');savedSelect.disabled=Boolean(savedViews.unavailable);if(savedViews.unavailable)savedSelect.firstElementChild.textContent='Modelos salvos indisponíveis';
        savedSelect.addEventListener('change',()=>{const found=savedViews.items.find(item=>String(item.id)===savedSelect.value);if(!found)return;appliedPreset=found;Object.assign(filters,defaults,found.filters);refresh();});
        const presetBar=el('div',{class:'aerp-report-presets'},el('div',{},el('strong',{},'Meus relatórios'),el('small',{},savedViews.unavailable?'Você pode gerar os relatórios abaixo':'Salvos para você nesta empresa')),savedSelect,
            button(el('span',{class:'aerp-button-content'},icon('plus'),'Salvar este modelo'),()=>{
                if(!data||!reportPref){toast('Gere o relatório antes de salvar o modelo.',true);return;}
                const snapshot={...filters},hidden=[...reportPref.hidden];if(snapshot.type!=='inventory_valuation'){delete snapshot.at;delete snapshot.method;}
                formModal('Salvar modelo de relatório',[field('Nome do modelo',input('name','','text',{required:true,maxlength:100,placeholder:'Ex.: DRE mensal por área'}),true),el('p',{class:'aerp-wide aerp-muted'},'Salva filtros e colunas. Os valores são consultados novamente ao abrir.')],async values=>{await api('report-presets','POST',{name:values.name.trim(),filters:snapshot,hidden,layout:appliedPreset?.layout||baseLayout});},{refresh:false,submitLabel:'Salvar modelo',success:'Modelo de relatório salvo.',onSuccess:()=>refresh()});
            },'is-small'),appliedPreset?.id?button('Remover modelo salvo',()=>formModal('Remover modelo',[el('p',{},'As movimentações e os relatórios já gerados serão preservados.')],()=>api('report-presets/'+appliedPreset.id,'DELETE',{version:appliedPreset.version}),{refresh:false,onSuccess:()=>{appliedPreset=null;refresh();}}),'is-small is-danger'):null);
        const saveModel=presetBar.querySelector('button');saveModel.disabled=true;
        if(!groups.some(g=>g[0]===filters.group))filters.group=groups[0][0];let group=groups.find(g=>g[0]===filters.group);if(!group[2].some(t=>t[0]===filters.type))filters.type=group[2][0][0];
        const financialAllowed=feature('finance')&&can('finance_read'),financeLoaded=financialAllowed&&filters.group==='finance';
        const [accountData,categoryData,centerData]=financeLoaded?await Promise.all([api('finance/accounts?options=1&per_page=100'),api('finance/categories?active=0&per_page=100'),api('finance/centers?active=0&per_page=100')]):[{items:[]},{items:[]},{items:[]}];
        if(current!==epoch)return el('div');
        const purchaseLoaded=filters.group==='buying',purchaseData=purchaseLoaded?await Promise.all([feature('vendors')&&can('vendor_read')?api('contacts?kind=vendor&per_page=100'):{items:[]},feature('catalog')&&can('product_read')?api('catalog/categories'):{items:[]}]):[{items:[]},{items:[]}];if(current!==epoch)return el('div');
        const supplierPicker=remotePicker('contacts','kind=vendor','vendor_id',purchaseData[0].items||[],'Todos os fornecedores',filters.vendor_id),purchaseCategory=select('product_category',[['','Todas as categorias'],...(purchaseData[1].items||[]).map(row=>[row.category,row.category])],filters.product_category),purchaseType=select('product_type',[['all','Todos os tipos'],['simple','Produto principal'],['variation','Variação']],filters.product_type),purchaseSource=select('purchase_source',[['all','Todas as origens'],['xml','XML NF-e'],['purchase_order','Pedido de compra'],['manual','Entrada manual']],filters.purchase_source);
        const purchaseFields=el('div',{class:'aerp-report-purchase-fields'},field('Fornecedor',supplierPicker.node),field('Categoria do produto',purchaseCategory),field('Tipo de produto',purchaseType),field('Origem da entrada',purchaseSource));
        const accountPicker=remotePicker('finance/accounts','options=1','account_id',accountData.items||[],'Todas as contas',filters.account_id);
        const historyAccountPicker=remotePicker('finance/accounts','options=1&kind=bank','history_account_id',
            (accountData.items||[]).filter(item=>item.kind==='bank'),'Todas as contas bancárias',filters.account_id);
        const activeAccountPicker=()=>type.value==='finance_bank_history'?historyAccountPicker:accountPicker;
        const categoryPicker=remotePicker('finance/categories','active=0','category_id',categoryData.items||[],'Todas as operações',filters.category_id,item=>item.name+' · '+(item.direction==='income'?'Receita':'Despesa'));
        const expensePicker=remotePicker('finance/categories','active=0&direction=expense','expense_category_id',
            (categoryData.items||[]).filter(item=>item.direction==='expense'),'Todas as despesas',filters.category_id);
        const expenseField=field('Operação de despesa',expensePicker.node);
        const centerPicker=remotePicker('finance/centers','active=0','cost_center_id',centerData.items||[],'Todos os centros',filters.cost_center_id);
        accountPicker.select.setAttribute('aria-label','Conta');categoryPicker.select.setAttribute('aria-label','Operação financeira');centerPicker.select.setAttribute('aria-label','Centro de custo');
        const accountSearch=accountPicker.node.querySelector('.aerp-picker-search');if(accountSearch)accountSearch.setAttribute('aria-label','Pesquisar conta financeira');
        const accountField=field('Conta',accountPicker.node,false,{tooltip:'Escolha uma conta para o extrato. Na movimentação, você pode consultar todas as contas ou selecionar uma.'}),accountSlot=el('div',{class:'aerp-report-account'});
        const historyAccountField=field('Conta bancária',historyAccountPicker.node);
        const presentation=select('view',[['detail','Detalhada'],['summary','Resumida']],filters.view),grouping=select('group_by',[['category','Categoria'],['center','Centro de custo'],['history','Histórico']],filters.group_by);
        const presentationField=field('Como mostrar',presentation,false,{tooltip:'Detalhada mostra cada movimento. Resumida soma os mesmos movimentos por um agrupamento.'}),groupingField=field('Agrupar por',grouping,false,{tooltip:'Reúne as entradas e saídas por categoria, centro de custo ou histórico, sem alterar os valores.'});
        const transfers=input('include_transfers','1','checkbox',{checked:filters.include_transfers==='1','aria-label':'Incluir transferências internas'});
        const centerField=field('Centro de custo',centerPicker.node,false,{tooltip:'Limita aos movimentos de títulos vinculados a esse centro.'});
        const extraBody=el('div',{class:'aerp-report-extra-fields'},field('Operação financeira',categoryPicker.node,false,{tooltip:'Limita aos movimentos vinculados a essa categoria da empresa.'}),historyAccountField,centerField,field('Incluir transferências internas',transfers,false,{tooltip:'Inclui as duas pontas de transferências próprias. Ao filtrar uma conta, pode aparecer apenas uma das pontas.'}));
        const extraSummary=el('summary',{},'Mais filtros'),extraFilters=el('details',{class:'aerp-report-extra'},extraSummary,extraBody);
        const titleReport=()=>['finance_income','finance_expense'].includes(type.value);
        const titleStatus=select('status',[['all','Todas'],['active','Todas ativas'],['open','Pendentes'],['overdue','Vencidas'],['partial','Parciais'],['paid','Quitadas'],['cancelled','Canceladas']],filters.status),movementType=select('direction',[['all','Entradas e saídas'],['income','Só entradas'],['expense','Só saídas']],filters.direction);
        const titleStatusField=field('Situação',titleStatus),movementTypeField=field('Tipo',movementType);
        const setupLedgerControls=()=>{
            const spending=type.value==='finance_operation_spending',posting=postingType(type.value);
            expenseField.hidden=!spending;
            comparisonField.hidden=!['finance_ebit','finance_ebitda'].includes(type.value);const statement=['finance_statement','finance_bank'].includes(type.value),movement=type.value==='finance_movements',cash=type.value==='finance_cash',titles=titleReport(),management=['finance_dre','finance_dfc','finance_ebit','finance_ebitda'].includes(type.value),general=type.value==='finance_general_statement';categoryPicker.node.closest('.aerp-field').hidden=management||(posting&&!specificOperation(type.value));accountField.hidden=management;accountSlot.hidden=!statement&&!management&&!spending&&!general;extraFilters.hidden=!movement&&!cash&&!titles&&!posting;if(management||spending){accountSlot.append(centerField);}else if(centerField.parentNode!==extraBody)extraBody.insertBefore(centerField,transfers.closest('.aerp-field'));titleStatusField.hidden=!titles;titleStatus.disabled=!titles||basis.value==='posted';if(titles&&basis.value==='posted')titleStatus.value='all';movementTypeField.hidden=!cash;historyAccountField.hidden=type.value!=='finance_bank_history';accountField.hidden=management||!historyAccountField.hidden||(titles&&basis.value!=='posted');if(specificOperation(type.value)&&categoryPicker.select.value==='0')extraFilters.open=true;transfers.closest('.aerp-field').hidden=!movement;presentationField.hidden=!movement;groupingField.hidden=!movement||presentation.value!=='summary';const allOption=accountPicker.select.options[0];if(allOption){allOption.disabled=statement;allOption.hidden=statement&&Boolean(accountData.items?.length);allOption.textContent=statement&&!accountData.items?.length?'Nenhuma conta cadastrada':'Todas as contas';}if(general)accountSlot.append(accountField,centerField);if(statement){if(accountField.parentNode!==accountSlot)accountSlot.append(accountField);if(accountPicker.select.value==='0'&&accountData.items?.length)accountPicker.select.value=String(accountData.items[0].id);}else if((movement||cash||titles||posting)&&accountField.parentNode!==extraBody)extraBody.prepend(accountField);};
        const type=select('type',group[2],filters.type),period=select('period',[['1','Hoje'],['7','Últimos 7 dias'],['30','Últimos 30 dias'],['90','Últimos 90 dias'],['month','Este mês'],['next30','Próximos 30 dias'],['next90','Próximos 90 dias'],['custom','Personalizado']],filters.days),basis=select('basis',[['posted','Recebimentos e pagamentos'],['due','Vencimento das parcelas'],['competence','Data de competência']],filters.basis),basisField=field('Organizar pela data de',basis,false,{tooltip:'Escolha entre valores já registrados, parcelas que vencem no período ou o valor nominal atribuído à competência.'}),today=ui.today?.()||new Date().toISOString().slice(0,10);
        const dreScope=select('scope',[['company','Empresa ativa'],['organization','Centro de custo · empresas da organização']],filters.scope);
        const dreScopeField=field('Apuração da DRE',dreScope,true);
        const comparison=select('comparison',[['none','Sem comparação'],['previous','Período anterior'],['year','Mesmo período do ano anterior'],['custom','Escolher outro período']],filters.comparison);
        const compareFrom=input('compare_from',filters.compare_from||today,'date'),compareTo=input('compare_to',filters.compare_to||today,'date');
        const comparisonDates=el('div',{class:'aerp-fields',hidden:comparison.value!=='custom'},field('Comparar de',compareFrom),field('Comparar até',compareTo));
        const comparisonField=el('div',{class:'aerp-report-comparison',hidden:!['finance_ebit','finance_ebitda'].includes(filters.type)},field('Comparar resultado',comparison),comparisonDates);
        comparison.addEventListener('change',()=>{comparisonDates.hidden=comparison.value!=='custom';changed();load();});[compareFrom,compareTo].forEach(node=>node.addEventListener('change',()=>{changed();load();}));
        const valuationDate=input('at',filters.at||today,'date',{max:today,required:true}),valuationMethod=select('method',[['weighted_moving','Custo médio móvel'],['weighted_periodic','Média ponderada'],['fifo','PEPS / FIFO'],['lifo','UEPS / LIFO · simulação']],filters.method||'weighted_moving'),valuationFields=el('div',{class:'aerp-report-valuation'},field('Posição em',valuationDate),field('Avaliação de estoque',valuationMethod));
        const from=input('from',filters.from||today,'date',{required:true}),to=input('to',filters.to||today,'date',{required:true}),dateFields=el('div',{class:'aerp-report-dates'},field('De',from,false,{tooltip:'Primeiro dia incluído na análise.'}),field('Até',to,false,{tooltip:'Último dia incluído na análise.'}));
        const search=input('search',filters.search,'search',{maxlength:100,placeholder:'Nome ou SKU','aria-label':'Filtrar produtos'});
        const tabs=el('div',{class:'aerp-report-tabs',role:'tablist','aria-label':'Área do relatório'}),panel=el('section',{class:'aerp-reports-screen',id:'aerp-report-panel',role:'tabpanel','aria-label':'Relatórios de '+group[1]});
        const questions=el('div',{class:'aerp-report-questions',role:'group','aria-label':'Perguntas frequentes'});
        const questionSets={buying:[['purchased_products','O que compramos de cada fornecedor?']],sales:[['sales_trend','Como evoluíram as vendas?'],['products','O que vendeu mais?'],['sales_origin','Quanto vendi pelo ERP e pelo PDV?'],['sales_hour','Quais horários vendem mais?']],inventory:[['inventory_health','O que precisa de reposição?'],['deliveries','O que falta entregar?']],operation:[['cash','Como fecharam os caixas?'],['cash_movements','O que entrou e saiu da gaveta?'],['expenses','Quais despesas avulsas foram registradas?']],finance:[['finance_cash','O que entrou e saiu?'],['finance_flow','O que vai vencer?'],['finance_aging','O que está atrasado?'],['finance_statement','Como está uma conta?']]};
        const drawQuestions=()=>questions.replaceChildren(...(questionSets[group[0]]||[]).filter(([id])=>group[2].some(item=>item[0]===id)).map(([id,label])=>button(label,()=>{type.value=id;if(id==='finance_flow')period.value='next30';if(titleReport())basis.value='due';changed();return load();},'aerp-report-question'+(type.value===id?' is-active':''),{'aria-pressed':String(type.value===id)})));
        const contextHint=el('p',{class:'aerp-report-context',role:'status'});
        const position=()=>catalogPosition(type.value)||['inventory','inventory_valuation','inventory_weighted','finance_aging','finance_operation_plan','finance_portfolio','finance_credit_schedule'].includes(type.value),stock=()=>productStatement(type.value)||['inventory','inventory_cost_card','inventory_health'].includes(type.value);
        let rememberedPeriod=period.value==='current'?'30':period.value;
        const controls=()=>{period.closest('.aerp-field').hidden=position();valuationFields.hidden=!['inventory_valuation','inventory_weighted'].includes(type.value);valuationDate.disabled=valuationFields.hidden;valuationMethod.closest('.aerp-field').hidden=type.value==='inventory_weighted';valuationMethod.disabled=type.value!=='inventory_valuation';dreScopeField.hidden=!['finance_dre','finance_ebit','finance_ebitda','finance_dfc'].includes(type.value);setupLedgerControls();const count=[(accountField.parentNode===extraBody||!historyAccountField.hidden)&&activeAccountPicker().select.value!=='0',!categoryPicker.node.closest('.aerp-field').hidden&&categoryPicker.select.value!=='0',centerField.parentNode===extraBody&&centerPicker.select.value!=='0',!transfers.closest('.aerp-field').hidden&&transfers.checked].filter(Boolean).length;extraSummary.textContent=count?'Mais filtros · '+count+' aplicado'+(count>1?'s':''):'Mais filtros';if(count)extraFilters.open=true;contextHint.textContent=({finance_dre:dreScope.value==='organization'?'Selecione um centro com código de consolidação. A consulta inclui as empresas autorizadas que usam esse código.':'Competência · receitas e despesas da empresa ativa. O centro de custo é opcional.',finance_dfc:'Recebimentos e pagamentos registrados no período. O centro de custo é opcional.',finance_statement:'Escolha a conta para consultar saldo anterior, movimentos e saldo acumulado.',finance_bank:'Escolha a conta para conferir o extrato importado e sua conciliação.',finance_aging:'Posição atual dos valores ainda em aberto, agrupados por atraso.'})[type.value]||'';contextHint.hidden=!contextHint.textContent;purchaseFields.hidden=!['purchased_products','finance_vendor_spending'].includes(type.value);
            [purchaseCategory,purchaseType,purchaseSource].forEach(node=>node.closest('.aerp-field').hidden=type.value!=='purchased_products');if(position()){if(period.value!=='current')rememberedPeriod=period.value;if(!period.querySelector('[value="current"]'))period.append(el('option',{value:'current'},'Posição atual'));period.value='current';}else if(period.querySelector('[value="current"]')){period.querySelector('[value="current"]').remove();period.value=rememberedPeriod;}const grouped=['finance_categories','finance_centers'].includes(type.value)||titleReport(),future=['finance_flow','finance_receivables_due','finance_receivables_customer'].includes(type.value)||(grouped&&basis.value!=='posted');for(const value of ['next30','next90']){const option=period.querySelector('[value="'+value+'"]');option.disabled=!future;option.hidden=!future;}if(!future&&['next30','next90'].includes(period.value))period.value='30';period.disabled=position();dateFields.hidden=position()||period.value!=='custom';search.hidden=!stock()&&!titleReport()&&!titleHistory(type.value)&&type.value!=='purchased_products';search.disabled=search.hidden;search.placeholder=titleHistory(type.value)?'Número, descrição ou documento':titleReport()?'Descrição ou documento':'Nome ou SKU';search.setAttribute('aria-label',titleHistory(type.value)||titleReport()?'Filtrar títulos':'Filtrar produtos');basisField.hidden=!grouped;basis.disabled=basisField.hidden;[from,to].forEach(n=>{n.disabled=dateFields.hidden;if(future)n.removeAttribute('max');else n.max=today;});};
        function changed(){drawQuestions();++sequence;pendingRead?.abort();clearCharts();data=null;loadedQuery=null;saveModel.disabled=true;downloads.replaceChildren();result.replaceChildren();meta.replaceChildren();status.textContent='Aplicando filtros…';result.removeAttribute('aria-busy');controls();}
        const selectGroup=id=>{filters.group=id;if((id==='finance'&&!financeLoaded)||(id==='buying'&&!purchaseLoaded))return refresh();group=groups.find(g=>g[0]===id);panel.setAttribute('aria-label','Relatórios de '+group[1]);type.replaceChildren(...group[2].map(([value,label])=>el('option',{value},label)));type.value=group[2][0][0];filters.type=type.value;if(titleReport())basis.value='due';tabs.querySelectorAll('[role="tab"]').forEach(n=>{n.setAttribute('aria-selected',String(n.dataset.group===id));n.tabIndex=n.dataset.group===id?0:-1;});changed();return load();};
        groups.forEach(([id,label])=>tabs.append(button(label,()=>selectGroup(id),'aerp-report-tab',{role:'tab','data-group':id,'aria-selected':String(id===filters.group),'aria-controls':'aerp-report-panel',tabindex:id===filters.group?'0':'-1'})));
        tabs.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const list=[...tabs.querySelectorAll('[role="tab"]')],index=list.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?list.length-1:(index+(event.key==='ArrowRight'?1:-1)+list.length)%list.length;list[next].focus();list[next].click();});
        type.addEventListener('input',()=>{if(titleReport()){basis.value='due';titleStatus.value='all';}});
        [dreScope,supplierPicker.select,purchaseCategory,purchaseType,purchaseSource,type,period,basis,titleStatus,movementType,from,to,search,presentation,grouping,accountPicker.select,historyAccountPicker.select,categoryPicker.select,expensePicker.select,centerPicker.select,transfers].forEach(node=>node.addEventListener('input',changed));
        [dreScope,supplierPicker.select,purchaseCategory,purchaseType,purchaseSource,type,period,basis,titleStatus,movementType,presentation,grouping,accountPicker.select,historyAccountPicker.select,categoryPicker.select,expensePicker.select,centerPicker.select,transfers].forEach(node=>node.addEventListener('change',()=>{schedule();}));
        [valuationDate,valuationMethod].forEach(node=>node.addEventListener('change',()=>{changed();schedule();}));
        [from,to,search].forEach(node=>node.addEventListener('input',()=>schedule(node===search?450:300)));
        function schedule(delay=180){clearTimeout(autoTimer);autoTimer=setTimeout(()=>{if(current!==epoch||!panel.isConnected)return;if(!form.checkValidity()||(!dateFields.hidden&&from.value>to.value)){status.textContent='Confira as datas do período.';return;}load();},delay);}
        const openDay=value=>{type.value='sales';period.value='custom';from.value=to.value=String(value).slice(0,10);changed();load();};
        const tableView=(target,page=1)=>{
            if(!data)return;const source=data.type==='sales_trend'?[...data.rows].reverse():data.rows;const rows=source.slice((page-1)*50,page*50).map(row=>(data.visible_columns||data.columns.map((_,i)=>i)).map(i=>{const value=row[i];
                if(i===0&&data.type==='sales_trend')return button(dateLabel(value),()=>openDay(value),'is-small aerp-report-drill',{'aria-label':'Ver vendas de '+dateLabel(value)});
                if(i===1&&data.type==='finance_bank'&&value&&openBank)return button('#'+value,()=>openBank({id:value,action:'allocation',accountId:data.selection.account_id,from:data.period.from,to:data.period.to}),'is-small aerp-report-drill',{'aria-label':'Abrir rateio do movimento '+value});
                if(i===1&&data.type==='returns'&&showOrder)return button('#'+value,()=>showOrder(value),'is-small aerp-report-drill');if(i===0&&['sales','deliveries'].includes(data.type)&&showOrder)return button('#'+value,()=>showOrder(value),'is-small aerp-report-drill',{'aria-label':'Ver venda '+value});
                if(i===0&&['finance_income','finance_expense'].includes(data.type)&&showFinanceTitle)return button('#'+value,()=>showFinanceTitle(value),'is-small aerp-report-drill');
                if(i===1&&data.type==='finance_aging'&&showFinanceTitle)return button('#'+value,()=>showFinanceTitle(value),'is-small aerp-report-drill',{'aria-label':'Ver parcelas do título '+value});
                const [label,kind]=data.columns[i];
                if(label==='Conciliação'&&value==='Conciliado')return el('span',{class:'aerp-pill is-success'},value);
                const bankAccountId=Number(data.selection?.account_id??data.financial?.selection?.account_id);
                if(label==='Linha do banco'&&value&&openBank&&bankAccountId>0){
                    const posted=row[i+1];
                    return button('#'+value,()=>openBank({id:value,action:'detail',accountId:bankAccountId,from:posted,to:posted}),
                        'is-small aerp-report-drill',{'aria-label':'Abrir linha bancária '+value});
                }
                if(label==='Situação')return ({completed:'Concluída',refunded:'Estornada',open:data.type==='cash'?'Aberto':'Em aberto',closed:'Fechado',active:'Válida',voided:'Anulada',cancelled:'Cancelada',partial:'Parcial',paid:'Quitada'})[String(value)]||value;
                if(value&&kind==='text'&&/^(Data|Data do banco|Data BRT|Abertura BRT|Fechamento BRT|Vencimento UTC|Competência UTC|Vencimento|Competência|Pagamento|Recebimento)$/.test(label))return dateLabel(value)+(String(value).length>10&&!['finance_statement','finance_movements'].includes(data.type)&&/^(Data BRT|Abertura BRT|Fechamento BRT)$/.test(label)?' '+String(value).slice(11,16):'');
                if(kind==='percent')return el('span',{class:'aerp-report-number'},display(value,'percent'));if(label==='Classe ABC')return el('span',{class:'aerp-pill'},value);return display(value,kind);
            }));target.replaceChildren(table((data.visible_columns||data.columns.map((_,i)=>i)).map(i=>data.columns[i][0]),rows,{groups:data.column_groups?(data.visible_columns||data.columns.map((_,i)=>i)).map(i=>data.column_groups[i]):undefined}),paging({total:data.total,page,per_page:50},page=>tableView(target,page)));
        };
        const draw=()=>{
            const detail=el('div'),analysis=data.analysis||{},dayClick=data.type==='sales_trend'?value=>{type.value='sales';period.value='custom';from.value=to.value=String(value).slice(0,10);changed();load();}:null;
            const bankAccount=(accountData.items||[]).find(account=>account.id===Number(filters.account_id))||accountPicker.item?.();
            const action=openBank&&['finance_bank','finance_statement'].includes(data.type)&&bankAccount?.kind==='bank'?button('Conferir e ratear extrato',()=>openBank({accountId:bankAccount.id,from:data.period.from,to:data.period.to}),'is-small'):stock()&&can('product_read')?pageLink('Conferir estoque','products'):data.type==='finance_aging'?el('div',{class:'aerp-finance-shortcuts'},pageLink('Contas a receber','receivables'),pageLink('Contas a pagar','payables')):null;
            const basis=['sales_trend','sales_origin','sales_hour','products','product_abc','sales_categories'].includes(data.type)?'Vendas concluídas, após descontos e devoluções. Venda registrada não significa dinheiro recebido. Margem antes de despesas, taxas e tributos.':data.type==='inventory_health'?'Saldo de hoje comparado às vendas do período. A cobertura é uma estimativa.':null;
            const short=explanation(data);
            const title=el('div',{class:'aerp-report-section-head'},el('div',{},el('h2',{class:'aerp-report-title','aria-label':data.title},data.title,helpIcon(data.title,data.notes)),el('div',{class:'aerp-report-period-line'},el('p',{class:'aerp-section-hint'},position()?'Posição atual na geração':dateLabel(data.period.from)+' a '+dateLabel(data.period.to)),downloads),['finance_categories','finance_centers'].includes(data.type)?el('p',{class:'aerp-analysis-method'},'Base: '+({posted:'Recebimentos e pagamentos',due:'Vencimento das parcelas',competence:'Data de competência'})[data.basis]):null,short?el('p',{class:'aerp-report-explainer'},short):null,(data.financial||data.filter_labels)?el('div',{class:'aerp-report-filter-summary'},(data.financial?.filters||data.filter_labels).map(value=>el('span',{},value))):null,basis?el('p',{class:'aerp-analysis-method'},basis):null),action);
            const methodology=el('details',{class:'aerp-report-methodology'},el('summary',{},'Como calculamos'),el('p',{},data.notes),el('p',{},analysis.coverage||''));if(data.comparison)methodology.append(el('p',{},'Comparação: '+dateLabel(data.comparison.from)+' a '+dateLabel(data.comparison.to)+(['finance_ebit','finance_ebitda'].includes(data.type)?', mesmas classificações.':', mesma duração.')));
            const detailPanel=data.type==='sales_hour'?el('details',{class:'aerp-card aerp-report-detail aerp-hourly-detail'},el('summary',{},el('strong',{},'Detalhamento por horário'),el('span',{},number(data.total)+' faixas · mostrar tabela')),detail):el('section',{class:'aerp-card aerp-report-detail'},el('div',{class:'aerp-report-section-head'},el('h2',{},'Detalhamento'),muted(number(data.total)+(data.total===1?' linha':' linhas')+' · 50 por página'+(data.type==='sales_trend'?' · mais recentes primeiro':''))),detail);
            const bridge=Array.isArray(data.management_bridge)?el('section',{class:'aerp-card aerp-dre-bridge'},data.management_bridge.map(item=>el('div',{class:'is-'+item.kind},el('span',{},item.label),el('strong',{},display(item.value_cents,'money'))))):null;
            clearCharts();result.replaceChildren(title,el('div',{class:'aerp-metrics aerp-report-metrics'},(data.show_indicators===false?[]:analysis.metrics||[]).map(metric)),...(analysis.signals||[]).map(signal=>el('p',{class:'aerp-report-signal is-'+signal.tone},signal.text)),el('div',{class:'aerp-analysis-charts'},(reportPref?.hidden.includes('charts')?[]:analysis.charts||[]).map(model=>chart(model,dayClick))),...(bridge?[bridge]:[]),detailPanel,methodology);tableView(detail);
        };
        const customize=()=>{
            if(!data||!reportPref)return;const source=data,pref=reportPref;
            const choices=el('div',{class:'aerp-report-customize'},el('h3',{},'Resumo'),...['indicators','charts'].map(key=>el('label',{class:'aerp-screen-choice'},input('visible_'+key,'1','checkbox',{checked:!pref.hidden.includes(key)}),key==='indicators'?'Indicadores':'Gráficos')),el('h3',{},'Colunas no relatório e no arquivo'),...source.columns.map(([label],i)=>el('label',{class:'aerp-screen-choice'},input('visible_col_'+i,'1','checkbox',{checked:!pref.hidden.includes('col_'+i)}),label)));
            formModal('Personalizar relatório',[choices,el('p',{class:'aerp-wide aerp-muted'},'Preferência salva para você nesta empresa. Indicadores sempre usam todos os registros do filtro.')],async values=>{
                if(source!==data||current!==epoch)throw new Error('O relatório mudou. Abra a personalização novamente.');
                const hidden=['indicators','charts',...source.columns.map((_,i)=>'col_'+i)].filter(key=>!values['visible_'+key]);
                if(source.columns.every((_,i)=>hidden.includes('col_'+i)))throw new Error('Mantenha pelo menos uma coluna visível.');
                await api('screen-options','POST',{screen:pref.screen,hidden,per_page:pref.per_page});if(appliedPreset?.filters.type===source.type)appliedPreset={...appliedPreset,hidden};preferences.set(source.type,{...pref,hidden});await load();
            },{refresh:false,submitLabel:'Salvar visualização',success:'Relatório personalizado.'});
        };
        const orientation=select('report_orientation',[['landscape','Horizontal'],['portrait','Vertical']]);orientation.setAttribute('aria-label','Orientação do PDF');
        const download=async format=>{
            if(!loadedQuery||!data)return;const query=loadedQuery,snapshot=data,expectedCompany=state.session?.company?.id;
            try{const blob=await api('report-export?'+query+'&format='+format+'&orientation='+orientation.value+'&snapshot='+encodeURIComponent(snapshot.snapshot),'GET',undefined,true);if(current!==epoch||expectedCompany!==state.session?.company?.id||query!==loadedQuery||snapshot!==data)return;
                const url=URL.createObjectURL(blob),link=el('a',{href:url,download:'erp-pdv-'+snapshot.type+(snapshot.basis?'-'+snapshot.basis:'')+'-'+snapshot.period.from+'-'+snapshot.period.to+'.'+(format==='evidence'?'json':format)});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);toast('Arquivo gerado com os mesmos dados da análise.');
            }catch(error){if(current!==epoch)return;if(error.code==='aerp_report_changed'){changed();status.textContent=error.message;}throw error;}
        };
        const load=async()=>{
            clearTimeout(autoTimer);pendingRead?.abort();const read=new AbortController();pendingRead=read;
            const seq=++sequence;Object.assign(filters,{type:type.value,days:period.value,from:from.value,to:to.value,search:search.value.trim(),basis:basis.value,status:titleStatus.value,direction:movementType.value,account_id:activeAccountPicker().select.value||'0',category_id:(type.value==='finance_operation_spending'?expensePicker.select.value:categoryPicker.select.value)||'0',cost_center_id:centerPicker.select.value,scope:dreScope.value,include_transfers:transfers.checked?'1':'0',view:presentation.value,group_by:grouping.value,vendor_id:supplierPicker.select.value,product_category:purchaseCategory.value,product_type:purchaseType.value,purchase_source:purchaseSource.value});const dates=['inventory_valuation','inventory_weighted'].includes(type.value)?{at:valuationDate.value,...(type.value==='inventory_valuation'?{method:valuationMethod.value}:{})}:position()?{days:1}:filters.days==='month'?{from:today.slice(0,8)+'01',to:(titleReport()&&basis.value!=='posted')?new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7)),0)).toISOString().slice(0,10):today}:filters.days==='next30'||filters.days==='next90'?{from:today,to:new Date(Date.parse(today+'T00:00:00Z')+(Number(filters.days.slice(4))-1)*86400000).toISOString().slice(0,10)}:filters.days==='custom'?{from:filters.from,to:filters.to}:{days:filters.days};
            if(['finance_statement','finance_bank'].includes(filters.type)&&(!filters.account_id||filters.account_id==='0')){data=null;loadedQuery=null;downloads.replaceChildren();meta.replaceChildren();status.textContent='';result.replaceChildren(empty('Adicione uma conta para consultar o extrato','O extrato usa o saldo inicial e os movimentos registrados na conta.',can('finance_manage')?pageLink('Adicionar conta ou caixa','financial_accounts'):null));return;}
            if(['finance_dre','finance_ebit','finance_ebitda','finance_dfc'].includes(filters.type)&&filters.scope==='organization'&&Number(filters.cost_center_id)===0){
                read?.abort();clearCharts();data=null;loadedQuery=null;downloads.replaceChildren();meta.replaceChildren();status.textContent='';result.removeAttribute('aria-busy');
                result.replaceChildren(empty('Selecione o centro de custo','Use um centro com o mesmo código de consolidação nas empresas que devem entrar na DRE.'));
                return;
            }
            if(specificOperation(filters.type)&&filters.category_id==='0'){
                result.replaceChildren(empty('Selecione uma operação financeira','Use Mais filtros para escolher a operação.'));
                result.removeAttribute('aria-busy');
                status.textContent='';
                return;
            }
            Object.assign(filters,{at:valuationDate.value,method:valuationMethod.value,comparison:comparison.value,compare_from:compareFrom.value,compare_to:compareTo.value});
            const ledgerFilters=postingType(filters.type)?postingFilters(filters.type,filters):['finance_dre','finance_dfc','finance_ebit','finance_ebitda'].includes(filters.type)?{cost_center_id:filters.cost_center_id,...(['finance_dre','finance_ebit','finance_ebitda','finance_dfc'].includes(filters.type)?{scope:filters.scope}:{})}:filters.type==='finance_operation_spending'?{category_id:filters.category_id,cost_center_id:filters.cost_center_id}:filters.type==='finance_general_statement'?{account_id:filters.account_id,cost_center_id:filters.cost_center_id}:['finance_statement','finance_bank'].includes(filters.type)?{account_id:filters.account_id}:filters.type==='finance_movements'?{account_id:filters.account_id,category_id:filters.category_id,cost_center_id:filters.cost_center_id,include_transfers:filters.include_transfers,view:filters.view,group_by:filters.group_by}:filters.type==='finance_cash'?{account_id:filters.account_id,category_id:filters.category_id,cost_center_id:filters.cost_center_id,direction:filters.direction}:titleReport()?{category_id:filters.category_id,cost_center_id:filters.cost_center_id,status:filters.status,...(filters.basis==='posted'?{account_id:filters.account_id}:{})}:{};
            const query=new URLSearchParams({type:filters.type,...dates,...ledgerFilters,...(['finance_ebit','finance_ebitda'].includes(filters.type)?{comparison:filters.comparison,...(filters.comparison==='custom'?{compare_from:filters.compare_from,compare_to:filters.compare_to}:{})}:{}),...(filters.type==='purchased_products'?{vendor_id:filters.vendor_id,product_category:filters.product_category,product_type:filters.product_type,purchase_source:filters.purchase_source}:{}),...(filters.type==='finance_vendor_spending'?{vendor_id:filters.vendor_id}:{}),...((stock()||titleReport()||titleHistory(type.value)||type.value==='purchased_products')&&filters.search?{search:filters.search}:{}),...((['finance_categories','finance_centers'].includes(filters.type)||titleReport())?{basis:filters.basis}:{})}).toString();clearCharts();saveModel.disabled=true;data=null;loadedQuery=null;downloads.replaceChildren();result.replaceChildren(skeleton('reports'));meta.replaceChildren();status.textContent='';result.setAttribute('aria-busy','true');
            try{
                reportPref=preferences.get(filters.type)||await screens.get('report_'+filters.type,{signal:read.signal});if(appliedPreset?.filters.type===filters.type)reportPref={...reportPref,hidden:[...appliedPreset.hidden]};preferences.set(filters.type,reportPref);if(seq!==sequence||current!==epoch)return;
                const hidden=reportPref.hidden.filter(key=>/^col_[0-9]+$/.test(key)).map(key=>key.slice(4));
                const viewQuery=new URLSearchParams(query);if(hidden.length)viewQuery.set('hidden_columns',hidden.join(','));if(reportPref.hidden.includes('indicators'))viewQuery.set('indicators','0');
                const response=await api('report-data?'+viewQuery,'GET',undefined,false,{signal:read.signal});if(seq!==sequence||current!==epoch)return;data=response;reportCurrency=data.company.currency;moneyFormat=new Intl.NumberFormat('pt-BR',{style:'currency',currency:reportCurrency});loadedQuery=viewQuery.toString();status.textContent='';meta.replaceChildren(el('span',{},data.company.name),muted('Atualizado em '+(ui.date?.(data.generated_at)||dateLabel(data.generated_at))+' BRT · '+data.company.currency));downloads.replaceChildren(button([icon('download'),'Preparar arquivo'],()=>documentModal(filters.group,filters.type,{filters:{...filters},hidden:reportPref.hidden,layout:appliedPreset?.layout||baseLayout}),'is-primary'),button([icon('settings'),'Colunas'],customize),button([icon('audit'),'Conferência'],()=>download('evidence')));saveModel.disabled=false;draw();
            }catch(error){if(seq===sequence&&current===epoch&&error.name!=='AbortError'){data=null;loadedQuery=null;status.textContent='';result.replaceChildren(empty('Análise indisponível',errorMessage(error),button('Tentar novamente',load),error.code==='aerp_report_filters'&&reportPref?button('Repor visualização',async()=>{await api('screen-options','POST',{screen:reportPref.screen,hidden:[],per_page:25});preferences.delete(filters.type);load();},'is-small'):null));}}
            finally{if(seq===sequence){result.removeAttribute('aria-busy');if(pendingRead===read)pendingRead=null;}}
        };
        const form=el('form',{class:'aerp-report-filters'},field('O que analisar',type,false,{tooltip:'Escolha a pergunta que o relatório deve responder.'}),field('Período',period,false,{tooltip:'Limita as datas usadas no relatório. Alguns relatórios mostram a posição atual e dispensam período.'}),valuationFields,dreScopeField,comparisonField,basisField,titleStatusField,movementTypeField,expenseField,accountSlot,presentationField,groupingField,dateFields,search,purchaseFields,extraFilters);form.addEventListener('submit',event=>{event.preventDefault();load();});controls();drawQuestions();const shortcuts=el('details',{class:'aerp-report-shortcuts'},el('summary',{},'Acessos rápidos por pergunta'),questions);panel.classList.add('aerp-reports-059');const changeReport=el('details',{class:'aerp-report-model-switch'},el('summary',{},'Trocar modelo ou área'),tabs,presetBar);panel.append(el('div',{class:'aerp-report-heading'},pageLink('Todos os relatórios','reports'),changeReport),el('div',{class:'aerp-report-builder'},form,contextHint),status,meta,result);load();return panel;
    }
    function chooseFinance(type){if(filterCompany!==state.session?.company?.id){appliedPreset=null;Object.assign(filters,defaults);filterCompany=state.session?.company?.id;}filters.group='finance';filters.type=type;}
    function showCategories(basis='posted'){chooseFinance('finance_categories');filters.basis=basis;}
    function showStatement(accountId){chooseFinance('finance_statement');filters.account_id=String(accountId);}
    function showFinance(type,query={}){chooseFinance(type);filters.scope='company';const allowed=['basis','status','search','account_id','category_id','cost_center_id','direction','scope','vendor_id'];for(const key of allowed)if(query[key]!==undefined)filters[key]=String(query[key]);if(query.from&&query.to)Object.assign(filters,{days:'custom',from:query.from,to:query.to});else filters.days=query.days?String(query.days):'month';if(['finance_income','finance_expense'].includes(type)&&!query.basis)filters.basis='due';}
    function showSalesType(type,period){if(filterCompany!==state.session?.company?.id){appliedPreset=null;Object.assign(filters,defaults);filterCompany=state.session?.company?.id;}Object.assign(filters,{group:'sales',type,days:'custom',from:period.from,to:period.to});}
    function showSalesPeriod(period){if(filterCompany!==state.session?.company?.id){appliedPreset=null;Object.assign(filters,defaults);filterCompany=state.session?.company?.id;}Object.assign(filters,{group:'sales',type:'sales_trend',days:'custom',from:period.from,to:period.to});}
    function fromAssistant({type,from,to}){
        appliedPreset=null;
        Object.assign(filters,defaults);
        if(type==='sales')showSalesType(type,{from,to});
        else showFinance(type,{from,to});
    }
    return {render:()=>state.view==='report_analysis'?analysis():library(),dispose,reset,showCategories,showStatement,showFinance,showSalesPeriod,showSalesType,fromAssistant};
};
