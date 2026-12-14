/* ERP-PDV dashboard. Layout, colors and component motion adapted from BrikPanel 3.3.24, Brksoft, GPL-2.0+. */
window.AERP_DASHBOARD = function (ui) {
    'use strict';
    const { cfg, state, api, el, button, input, field, select, money, number, date, cents, can, feature, muted, toast, empty, modal, listView, formModal, confirmCommand, exportCsv, navigate, renderView, showOrder, getActions,openPeriodReport,icon,screens,pageLink,skeleton } = ui;
    const table=(headers,rows)=>ui.table(headers,rows,{preview:true});
    let generation = 0, cleanups = [], currentData = null, pendingRead = null,stopAuto=()=>{};
    let period = { days: 30 };
    let salesMetric='revenue';
    const assets = new Map();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const countryNames = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
    const country = code => code ? countryNames.of(code) || code : 'Não informado';
    const brazilDay=ui.today||(value=>(value||new Date()).toISOString().slice(0,10));
    const calendarDay = value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}/.test(value)?value.slice(0,10).split('-').reverse().join('/'):'—';
    const compositionCharts=window.AERP_FINANCE_CHARTS?.({el,button,money,number});
    function clearVisuals() { compositionCharts?.dispose();cleanups.splice(0).forEach(clean => clean()); }
    function dispose() { ++generation;stopAuto();stopAuto=()=>{}; pendingRead?.abort(); pendingRead = null; clearVisuals(); currentData = null; }
    function asset(file, css = false) {
        if (assets.has(file)) return assets.get(file);
        const promise = new Promise((resolve, reject) => {
            const url = new URL(file, cfg.assets);
            if (url.origin !== location.origin) { reject(new Error('Asset fora da origem do ERP.')); return; }
            url.searchParams.set('ver', cfg.version);
            const node = el(css ? 'link' : 'script', css ? { rel: 'stylesheet', href: url.href } : { src: url.href });
            node.addEventListener('load', resolve, { once: true });
            node.addEventListener('error', () => { assets.delete(file); node.remove(); reject(new Error('Não foi possível carregar a visualização.')); }, { once: true });
            const theme=css?document.getElementById('aerp-design'):null;
            document.head.insertBefore(node,theme);
        });
        assets.set(file, promise); return promise;
    }
    const bp = suffix => 'aerp-bp-dash-' + suffix;
    const row = (wide, ...nodes) => el('div', { class: bp('row') + ' ' + bp(wide ? 'row-2-1' : 'row-1-1'),'data-screen-row':'' }, nodes);
    function panel(label, content, extra = null, help = '') {
        const keys={'Vendas ao longo do tempo':['sales','reports'],'Operadores ativos':['operators','team'],'Localização das vendas':['locations','dashboard'],'Situação das vendas':['rates','orders'],'Despesas avulsas':['expenses','cash'],'Produtos mais vendidos':['products','products'],'Pedidos recentes':['orders','orders'],'Categorias mais vendidas':['categories','products'],'Clientes novos e recorrentes':['customers','customers'],'Segmentos de clientes':['segments','customers'],'Estoque baixo':['inventory','products'],'Valor histórico por cliente':['lifetime','customers'],'Operação da empresa':['operations','pdv'],'Plano e recursos':['resources','settings'],'Atividade recente':['activity','audit']};
        keys['Origem das vendas']=['sources','orders'];keys['Contas bancárias']=['bank_accounts','financial_accounts'];
        keys['Devoluções de itens']=['returns','orders'];keys['Vencimentos financeiros']=['agenda','finance_overview'];
        const definition=keys[label];
        const hint=help ? el('details',{class:'aerp-insights-hint'},el('summary',{'aria-label':'Entender '+label},icon('info')),el('p',{},help)) : null;
        return el('section', { class: bp('panel'),'data-screen-section':definition?.[0] }, el('div', { class: bp('panel-head') }, el('div',{class:'aerp-insights-heading'},el('h2', {},label),hint), extra), content);
    }
    function metric(label, value, previous, format = money, breakdown = []) {
        const change=value-previous;
        const delta = previous === 0 ? (value === 0 ? 'Sem variação' : 'Sem base anterior') : (change>0?'↑ ':change<0?'↓ ':'') + (Math.abs(change) / Math.abs(previous) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
        const inverse=['Custo estimado dos itens','Despesas avulsas','Pedidos estornados'].includes(label);
        const deltaClass=bp('card-delta') + (previous!==0&&change!==0 ? ((change>0)!==inverse?' positive':' negative') : ' neutral');
        const metricKeys={'Receita líquida':'metric_revenue','Custo estimado dos itens':'metric_cost','Despesas avulsas':'metric_expenses','Resultado operacional':'metric_profit','Vendas concluídas':'metric_orders','Quantidade comercial':'metric_units','Ticket médio':'metric_ticket','Clientes com vendas':'metric_customers','Pedidos estornados':'metric_refunds'};
        const card = el('article', { class: bp('card'),'data-screen-section':metricKeys[label] });
        card.dataset.metricLabel=label;
        const head = el('div', { class: bp('card-head') }, el('span', { class: bp('card-label') }, label));
        if (breakdown.length) {
            const inner = el('div', { class: bp('bd-inner') }, el('div', { class: bp('bd-list') }, breakdown.map(([key, item]) => el('div', { class: bp('bd-row') }, el('span', {}, key), el('strong', {}, item)))));
            const collapse = el('div', { class: bp('bd-collapse'), inert: '' }, inner);
            const toggle = button('⌄', () => {
                const open = card.classList.toggle('is-bd-open'); toggle.setAttribute('aria-expanded', String(open)); collapse.inert = !open;
            }, 'aerp-insights-chevron', { 'aria-label': 'Detalhar ' + label, 'aria-expanded': 'false' });
            head.append(toggle); card.append(head, el('strong', { class: bp('card-value') }, format(value)), el('span', { class: deltaClass,title:'Anterior: '+format(previous) }, delta), collapse);
        } else card.append(head, el('strong', { class: bp('card-value') }, format(value)), el('span', { class: deltaClass,title:'Anterior: '+format(previous) }, delta));
        return card;
    }
    function sparkline(values){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('aerp-dashboard-spark');svg.setAttribute('viewBox','0 0 90 34');svg.setAttribute('aria-hidden','true');const high=Math.max(1,...values),line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',values.map((v,i)=>`${3+i*84/Math.max(1,values.length-1)},${29-v/high*24}`).join(' '));svg.append(line);return svg;
    }
    function rank(items,label,amount,format=money){
        if(!items.length)return el('p',{class:'aerp-insights-empty'},'Sem vendas neste período.');
        const highest=Math.max(1,...items.map(amount));
        const list=el('ol',{class:'aerp-dashboard-ranking'},items.map((item,index)=>{
            const value=amount(item);
            const bar=el('span',{class:'aerp-insights-rank-fill','aria-hidden':'true'});bar.style.width=(Math.max(0,value)/highest*100)+'%';
            return el('li',{},el('span',{class:'aerp-dashboard-rank-position','aria-hidden':'true'},index+1),
                el('div',{class:'aerp-dashboard-rank-main'},el('div',{class:'aerp-insights-rank-top'},label(item),el('strong',{},format(value))),
                    el('div',{class:'aerp-insights-rank-track','aria-hidden':'true'},bar)));
        }));
        return ui.progressiveList(list,{label:'resultados'});
    }
    function proportions(groups,square=false){const node=compositionCharts.donut({title:square?'Situação das vendas':'Clientes novos e recorrentes',items:groups.map(group=>({label:group.label,value:group.value})),compact:true,format:number});node._createChart=()=>compositionCharts.motion(node);return node;}
    function chart(type, labels, values, label, extra = null) {
        let instance=null;
        const canvas = el('canvas', { role: 'img', 'aria-label': label + ': ' + labels.map((name, i) => name + ' ' + values[i]).join('; ') });
        const wrap = el('div', { class: bp('chart-wrap') + (type === 'line' ? '' : ' ' + bp('chart-short')) }, canvas);
        if(type==='doughnut'&&values.every(value=>value===0)){
            wrap.replaceChildren(el('p',{class:'aerp-insights-chart-empty'},label==='Situação das vendas'?'Nenhum pedido neste período.':'Nenhum cliente identificado nas vendas.'));
            wrap._createChart=()=>{};return wrap;
        }
        wrap._createChart = () => {
            const palette = ['#0861df', '#159574', '#d59535', '#8a63c6', '#d46f70'];
            const datasets = [{ label, data: values, borderColor: '#0861df', backgroundColor: type === 'doughnut' ? palette : type === 'line' ? 'rgba(8,97,223,.07)' : '#0861df', borderWidth: type === 'doughnut' ? 0 : 2, tension: .25, fill: type === 'line', pointRadius: values.length > 31 ? 0 : 2 }];
            if (extra) datasets.push({ label: 'Período anterior', data: extra, borderColor: '#9b9b9b', backgroundColor: 'transparent', borderDash: [4, 4], tension: .25, pointRadius: 0, borderWidth: 1.5 });
            instance = new window.Chart(canvas, { type, data: { labels, datasets }, options: {
                responsive: true, maintainAspectRatio: false, animation: reduced.matches ? false : { duration: 850, easing:'easeOutQuart',delay:ctx=>ctx.type==='data'?Math.min(ctx.dataIndex*18,220):0 }, normalized: true,
                plugins: { legend: { display: type === 'doughnut' || Boolean(extra), position: type==='line'?'top':'bottom',align:type==='line'?'end':'center', labels: { boxWidth: 10, font: { size: 11 } } } },
                ...(type === 'doughnut' ? { cutout: '72%' } : { scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8, font: { size: 10 } } }, y: { beginAtZero: true, ticks: { maxTicksLimit: 5, font: { size: 10 } }, grid: { color: '#ededed' }, border: { display: false } } } }),
            } });
            cleanups.push(() => instance.destroy());
        };
        wrap._setSeries=(next,comparison,title)=>{values=next;extra=comparison;label=title;canvas.setAttribute('aria-label',title+': '+labels.map((name,i)=>name+' '+values[i]).join('; '));if(instance){instance.data.datasets[0].data=values;instance.data.datasets[0].label=label;if(instance.data.datasets[1])instance.data.datasets[1].data=extra;instance.update(reduced.matches?'none':undefined);}};
        return wrap;
    }
    function expenseForm() {
        return formModal('Registrar despesa', [field('Descrição', input('label', '', 'text', { required: true, maxlength: 190 }), true),
            field('Categoria', select('category', [['operations', 'Operação'], ['ads', 'Publicidade'], ['fees', 'Taxas'], ['other', 'Outras']])),
            field('Valor', input('amount', '', 'text', { required: true, inputmode: 'decimal' })),
            field('Data', input('occurred_on', brazilDay(), 'date', { required: true, max: brazilDay() }), true),
            el('p', { class: 'aerp-wide aerp-muted' }, 'Registre custos já ocorridos. Compras e custo do estoque são tratados em Compras; não os duplique aqui.')], values => api('expenses', 'POST', { label: values.label.trim(), category: values.category, amount_cents: cents(values.amount), occurred_on: values.occurred_on }), { success: 'Despesa registrada.' });
    }
    function expenseRows(data) {
        const categories = { operations: 'Operação', ads: 'Publicidade', fees: 'Taxas', other: 'Outras' };
        return table(['Despesa', 'Data', 'Valor', ''], data.expenses.map(expense => [el('div', {}, expense.label, el('small', { class: 'aerp-cell-note' }, categories[expense.category] || 'Outras')), calendarDay(expense.occurred_on), money(expense.amount_cents),
            can('expense_manage') ? button('Anular', () => confirmCommand('Anular despesa', 'Informe o motivo. O registro permanecerá no histórico como anulado.', reason => api('expenses/' + expense.id + '/void', 'POST', { reason }), 'Despesa anulada.'), 'is-small') : null]));
    }
    async function expenseHistory() {
        const content = await listView('expenses','',items=>table(['Descrição','Data','Valor','Situação','Motivo de anulação'],items.map(expense=>[expense.label,calendarDay(expense.occurred_on),money(expense.amount_cents),expense.status==='voided'?'Anulada':'Ativa',expense.void_reason||'—'])),null,'status=all');
        modal('Histórico de despesas',el('div',{class:'aerp-order-detail'},content),true);
    }
    function exportSummary(data) {
        const m = data.metrics;
        exportCsv('erp-pdv-resumo-' + data.period.from + '-' + data.period.to, ['Indicador', 'Valor', 'Unidade'], [
            ['Receita líquida de descontos', m.sales_cents / 100, state.session.company.currency], ['Custo estimado dos itens', m.cost_cents / 100, state.session.company.currency], ['Despesas', m.expenses_cents / 100, state.session.company.currency], ['Resultado operacional', m.operating_cents / 100, state.session.company.currency], ['Vendas concluídas', m.completed, 'pedidos'], ['Quantidade comercial', m.units, 'unidades'], ['Fuso', data.period.timezone || 'BRT', '']]);
    }
    function periodControls(reload) {
        const today=brazilDay();
        const presets=[['1','Hoje'],['7','7 dias'],['30','30 dias'],['90','90 dias']];
        const active=()=>presets.some(([value])=>value===String(period.days))?String(period.days):'custom';
        const controls=ui.segmented(presets,active(),value=>reload({days:Number(value)}),
            'Período do painel','aerp-insights-periods aerp-period-presets');
        const custom=button('Personalizar período', () => formModal('Selecionar período', [field('Início', input('from', currentData?.period.from || period.from || brazilDay(new Date(Date.now()-((period.days || 30)-1)*86400000)), 'date', { required:true, max:today })), field('Fim', input('to', currentData?.period.to || period.to || today, 'date', { required:true, max:today }))], async values => {
            await reload({from:values.from,to:values.to},true);
        }, { submitLabel:'Aplicar', success:'Período atualizado.',refresh:false }), 'is-small',{'aria-pressed':'false'});
        const update=()=>{
            const value=active();
            controls.setValue(value);
            custom.setAttribute('aria-pressed',String(value==='custom'));
        };
        update();return {node:controls,update,custom};
    }
    function globe(data) {
        const wrap = el('div', { class: bp('globe-wrap') + ' aerp-insights-globe' });
        const list = el('div'); let mode = 'orders', dark = document.documentElement.dataset.avanteTheme==='dark';
        const canvas = el('canvas', { role: 'img', tabindex: '0', 'aria-label': 'Globo de vendas por país. Arraste ou use as setas para girar. Os marcadores são centros aproximados dos países.' });
        const note = el('p', { class: 'aerp-insights-help' }, 'Vendas agrupadas pelo país informado no cadastro do cliente. Os pontos representam países, não endereços.');
        const fallback = el('div', { class: 'aerp-insights-globe-fallback', hidden: true }, el('span', {}, '◎'), el('p', {}, 'A visualização 3D está indisponível. Os dados continuam na tabela.'));
        wrap.append(canvas, fallback);
        const tabs = el('div', { class: 'aerp-bp-loc-tabs', role: 'group', 'aria-label': 'Localizações de vendas ou clientes' });
        const buttons = [];
        const theme = button('◐', () => { dark = !dark; theme.setAttribute('aria-pressed', String(dark)); rebuild(); }, 'aerp-insights-theme', { 'aria-label': 'Alternar aparência do globo', 'aria-pressed': String(dark) });
        let instance = null, frame = null, visible = true, phi = 0, theta = .12, last = 0, dragging = false, x = 0, arcTime = 0, connections = [];
        function destroy() { if (frame) cancelAnimationFrame(frame); frame=null; instance?.destroy(); instance=null; }
        const entries = () => data.countries.filter(item => cfg.countries[item.country_code] && (mode === 'orders' ? item.orders_count : item.customers)>0)
            .sort((a,b)=>amount(b)-amount(a)||country(a.country_code).localeCompare(country(b.country_code),'pt-BR'));
        const amount = item => mode === 'orders' ? item.orders_count : item.customers;
        function drawList() {
            const known = entries();
            const highest=Math.max(1,...known.map(amount));
            const countries=known.slice(0,8).map(item=>el('div',{class:'aerp-insights-country'},el('div',{class:'aerp-insights-rank-top'},el('span',{},country(item.country_code)),el('strong',{},mode==='orders'?money(item.total_cents):number(item.customers))),el('div',{class:'aerp-insights-rank-track','aria-hidden':'true'},el('span',{class:'aerp-insights-rank-fill',style:'width:'+amount(item)/highest*100+'%'})),el('small',{class:'aerp-cell-note'},number(amount(item))+(mode==='orders'?' vendas':' clientes'))));
            list.replaceChildren(el('h2', {}, mode === 'orders' ? 'Vendas por país' : 'Clientes com vendas por país'),...(countries.length?countries:[el('p',{class:'aerp-insights-empty'},'Sem país informado neste período.')]),el('h2', { class: 'aerp-insights-subtitle' }, 'Vendas por cidade'),table(['#','Cidade','Vendas'],data.cities.map((item,index)=>[number(index+1),el('span',{},item.city,el('small',{class:'aerp-cell-note'},country(item.country_code))),number(item.orders_count)])));
            const missing = data.countries.find(item => !item.country_code)?.orders_count || 0;
            if (missing) list.append(el('p', { class: 'aerp-insights-help' }, number(missing) + ' venda(s) sem país informado.'));
        }
        function animate(time) {
            frame=null;
            if (!instance || !visible || document.hidden || !canvas.isConnected) return;
            if (time-last < 32) { frame=requestAnimationFrame(animate); return; }
            const elapsed = Math.min((time-last)/1000, .1); last=time;
            if (!dragging) phi += elapsed * .18;
            arcTime += elapsed;
            // BrikPanel's 1.2s rise/hold/fade pulse, with a bounded set of visible connections.
            const cycle = (connections.length || 1) * 1.2;
            const arcs = connections.map((arc,index)=>{
                let local = (arcTime % cycle) - index*1.2; if(local<0)local+=cycle;
                let brightness=.08;
                if(local<1.2){const progress=local/1.2;brightness=progress<.3?.08+.52*(progress/.3):progress<.5?.6:Math.max(.08,.6*(1-(progress-.5)/.5));}
                return {...arc,color:[brightness,brightness,brightness]};
            });
            instance.update({phi,theta,arcs});
            if (!reduced.matches) frame=requestAnimationFrame(animate);
        }
        function wake() { if (instance && visible && !document.hidden && !reduced.matches && !frame) { last=performance.now(); frame=requestAnimationFrame(animate); } }
        function rebuild() {
            destroy(); if (!canvas.isConnected || !window.COBE?.default) return;
            const countries=entries(), max=Math.max(1,...countries.map(amount));
            const size=Math.min(420,wrap.clientWidth || 320), dpr=Math.min(devicePixelRatio || 1,1.5);
            const markers=countries.map(item=>({location:cfg.countries[item.country_code],size:.035+.045*Math.sqrt(amount(item)/max)}));
            const arcs=markers.length>1?markers.slice(1,13).map(marker=>({from:markers[0].location,to:marker.location})):[];
            connections=arcs;
            try {
                instance=window.COBE.default(canvas,{width:Math.round(size*dpr),height:Math.round(size*dpr),devicePixelRatio:dpr,phi,theta,dark:dark?1:0,diffuse:1.2,mapSamples:wrap.clientWidth<500?6000:12000,mapBrightness:6,baseColor:dark?[.4,.4,.4]:[1,1,1],markerColor:dark?[1,1,1]:[.1,.1,.1],glowColor:dark?[.12,.12,.12]:[1,1,1],arcColor:dark?[.8,.8,.8]:[.3,.3,.3],arcWidth:.4,arcHeight:.3,markerElevation:.02,markers,arcs});
                const start=performance.now();
                instance.update({phi,theta});
                if(performance.now()-start>250){destroy();throw new Error('Rendering budget exceeded');}
                canvas.hidden=false; fallback.hidden=true; wake();
            } catch (_) {destroy();canvas.hidden=true;fallback.hidden=false;}
        }
        ['orders','customers'].forEach((value,i)=>{const item=button(i?'Clientes com vendas':'Vendas',()=>{mode=value;buttons.forEach((node,index)=>{node.classList.toggle('aerp-bp-loc-tab--active',index===i);node.setAttribute('aria-pressed',String(index===i));});drawList();rebuild();},'aerp-bp-loc-tab'+(i?'':' aerp-bp-loc-tab--active'),{'aria-pressed':String(i===0)});buttons.push(item);tabs.append(item);});
        const globePanel=panel('Localização das vendas',wrap,el('div',{class:'aerp-insights-globe-tools'},tabs,theme),note.textContent);
        const pointerDown=event=>{dragging=true;x=event.clientX;canvas.setPointerCapture(event.pointerId);};
        const pointerMove=event=>{if(!dragging)return;phi+=(event.clientX-x)*.005;x=event.clientX;instance?.update({phi,theta});};
        const pointerUp=()=>{dragging=false;wake();};
        const key=event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();if(event.key==='ArrowLeft')phi-=.12;if(event.key==='ArrowRight')phi+=.12;if(event.key==='ArrowUp')theta=Math.min(1.4,theta+.08);if(event.key==='ArrowDown')theta=Math.max(-1.4,theta-.08);instance?.update({phi,theta});};
        canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);canvas.addEventListener('keydown',key);
        const visibility=()=>{if(document.hidden && frame){cancelAnimationFrame(frame);frame=null;}else wake();};document.addEventListener('visibilitychange',visibility);
        let observer=null,resize=null;
        globePanel._createGlobe=()=>{
            if(window.IntersectionObserver){observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(!visible && frame){cancelAnimationFrame(frame);frame=null;}else wake();},{threshold:.1});observer.observe(canvas);}
            if(window.ResizeObserver){let width=0;resize=new ResizeObserver(([entry])=>{if(Math.abs(entry.contentRect.width-width)>8){width=entry.contentRect.width;rebuild();}});resize.observe(wrap);}
            drawList();rebuild();
        };
        cleanups.push(()=>{destroy();observer?.disconnect();resize?.disconnect();document.removeEventListener('visibilitychange',visibility);});
        return {node:row(true,globePanel,el('section',{class:bp('panel')},list)),mount:()=>globePanel._createGlobe()};
    }
    function compose(data,pref,valid,detailOnly=false) {
        const m=data.metrics,p=data.previous;
        const page=el('div',{class:'aerp-insights-data aerp-dashboard-content aerp-dashboard-sales-062'});
        const expenseAction=el('div',{class:'aerp-row-actions'},pageLink('Ver despesas','expenses','is-small'),can('expense_manage')?button('Registrar despesa',expenseForm,'is-small'):null);
        const resultCard=metric('Resultado operacional',m.operating_cents,p.operating_cents,money,[['Margem bruta',money(m.margin_cents)],['Despesas',money(m.expenses_cents)],['Tributos e tarifas não registrados','Não incluídos']]);
        resultCard.dataset.metric='profit_net';resultCard.classList.add(m.operating_cents<0?'is-loss':'is-profit');
        const profit=el('div',{class:bp('cards')+' '+bp('cards-profit')+' bp-profit-cols-4','data-screen-section':'profit'},
            metric('Receita líquida',m.sales_cents,p.sales_cents,money,[['Vendas antes do desconto',money(m.gross_cents)],['Descontos',money(m.discount_cents)],['Vendas estornadas deste período',money(m.refunds_cents)]]),
            metric('Custo estimado dos itens',m.cost_cents,p.cost_cents),metric('Despesas avulsas',m.expenses_cents,p.expenses_cents),
            resultCard);
        const secondary=el('details',{class:'aerp-dashboard-secondary','data-screen-section':'kpis'},
            el('summary',{},el('strong',{},'Indicadores de vendas'),el('span',{},number(m.completed)+(m.completed===1?' venda':' vendas')+' · Ticket médio '+money(m.average_ticket_cents)),icon('chevron')),
            el('div',{class:bp('cards')},metric('Vendas concluídas',m.completed,p.completed,number),metric('Quantidade comercial',m.units,p.units,number),metric('Ticket médio',m.average_ticket_cents,p.average_ticket_cents),metric('Clientes com vendas',m.customers,p.customers,number),metric('Pedidos estornados',m.refunded,p.refunded,number)));
        const stock=el('article',{class:'aerp-dashboard-stock-focus','data-screen-section':'inventory'},
            el('span',{},'Alertas de estoque'),
            el('strong',{},number(data.inventory.low_stock_count)),
            muted(data.inventory.low_stock_count===1?'Item abaixo do mínimo':'Itens abaixo do mínimo'),
            pageLink('Ver produtos','products','is-small'));
        const indicators=el('section',{class:'aerp-dashboard-indicators'},
            el('h2',{},'Indicadores principais'),el('div',{class:'aerp-dashboard-indicator-grid','data-screen-row':''},profit.firstElementChild,stock));
        const result=el('section',{class:'aerp-dashboard-result'},
            el('h2',{},'Resultado do período'),profit);
        page.append(indicators,secondary);
        const seriesMap=new Map(data.series.map(point=>[point.date,point.total_cents/100]));
        const priorMap=new Map(data.previous_series.map(point=>[point.date,point.total_cents/100]));
        const start=Date.parse(data.period.from+'T00:00:00Z');const labels=[],values=[],prior=[];
        for(let i=0;i<data.period.days;i++){const day=new Date(start+i*86400000).toISOString().slice(0,10);labels.push(day.slice(8)+'/'+day.slice(5,7));values.push(seriesMap.get(day)||0);const prev=new Date(start-(data.period.days-i)*86400000).toISOString().slice(0,10);prior.push(priorMap.get(prev)||0);}
        const salesChart=chart('line',labels,values,'Receita ('+state.session.company.currency+')',prior);
        const measure=point=>salesMetric==='orders'?point.orders_count:salesMetric==='ticket'?(point.orders_count?point.total_cents/point.orders_count/100:0):point.total_cents/100;
        const metricTabs=el('div',{class:'aerp-insights-metric-tabs',role:'group','aria-label':'Indicador do gráfico'},[['revenue','Receita'],['orders','Vendas'],['ticket','Ticket médio']].map(([key,label])=>button(label,()=>{salesMetric=key;updateMetric();},'',{'data-sales-metric':key,'aria-pressed':key===salesMetric})));
        function updateMetric(){
            const now=new Map(data.series.map(p=>[p.date,measure(p)])),before=new Map(data.previous_series.map(p=>[p.date,measure(p)]));const a=[],b=[];
            for(let i=0;i<data.period.days;i++){const day=new Date(start+i*86400000).toISOString().slice(0,10),previous=new Date(start-(data.period.days-i)*86400000).toISOString().slice(0,10);a.push(now.get(day)||0);b.push(before.get(previous)||0);}
            salesChart._setSeries(a,b,({revenue:'Receita ('+state.session.company.currency+')',orders:'Quantidade de vendas',ticket:'Ticket médio ('+state.session.company.currency+')'})[salesMetric]);
            metricTabs.querySelectorAll('button').forEach(node=>{const chosen=node.dataset.salesMetric===salesMetric;node.classList.toggle('is-active',chosen);node.setAttribute('aria-pressed',String(chosen));});
        }
        updateMetric();
        const operatorRows=items=>items.length?items.map(operator=>el('div',{class:bp('live-item')},el('span',{class:'aerp-insights-live-dot','aria-hidden':'true'}),el('div',{class:bp('live-info')},el('strong',{},operator.name),muted(({owner:'Responsável',manager:'Gerência',cashier:'Caixa'})[operator.role]||'Operador')))):[el('p',{class:'aerp-insights-empty'},'Nenhum operador ativo.')];
        const operators=el('div',{class:bp('live-list')},operatorRows(data.operators));
        const operatorsCount=el('strong',{class:bp('live-count')},number(data.operators_count));
        const salesPanel=panel('Vendas ao longo do tempo',salesChart,el('div',{class:'aerp-dashboard-chart-tools'},metricTabs,button(el('span',{class:'aerp-button-content'},icon('reports'),'Abrir relatório',icon('arrow')),()=>openPeriodReport(data.period),'is-small')), 'Vendas concluídas por dia, descontadas as devoluções. Comparação com o período anterior.');
        const operatorsPanel=panel('Operadores ativos',operators,operatorsCount,'Pessoas que usaram o sistema nos últimos três minutos.');
        let liveBusy=false;
        const liveTimer=setInterval(async()=>{
            if(liveBusy||document.hidden||!valid()||!page.isConnected||!operators.isConnected||operators.closest('[hidden], details:not([open])'))return;
            liveBusy=true;
            try{const live=await api('dashboard-live');if(!valid()||!page.isConnected)return;operators.replaceChildren(...operatorRows(live.items));operatorsCount.textContent=number(live.total);}
            catch(_){if(valid()&&page.isConnected){operatorsCount.textContent='—';operators.replaceChildren(el('p',{class:'aerp-insights-empty'},'Não foi possível atualizar a atividade.'));}}
            finally{liveBusy=false;}
        },30000);
        cleanups.push(()=>clearInterval(liveTimer));
        const ratesChart=proportions([{label:'Concluídas',value:m.completed,color:'#303030'},{label:'Estornadas',value:m.refunded,color:'#b8b8b8'}],true);
        const activityRow=row(false,panel('Situação das vendas',ratesChart,null,'Pedidos registrados no período; estornos são excluídos da receita.'),panel('Despesas avulsas',expenseRows(data),expenseAction,'Registros avulsos, separados das contas a pagar. Confira a origem para evitar lançar a mesma despesa duas vezes.'));
        const ranking=el('div'),rankingTabs=el('div',{class:'aerp-insights-metric-tabs',role:'group','aria-label':'Ordenar produtos mais vendidos'});
        let rankValue=false;
        const rankTabs=[button('Quantidade',()=>{rankValue=false;drawRanking();}),button('Receita',()=>{rankValue=true;drawRanking();})];
        rankingTabs.append(...rankTabs);
        function drawRanking(){
            rankTabs.forEach((node,index)=>{const selected=index===Number(rankValue);node.setAttribute('aria-pressed',String(selected));node.classList.toggle('is-active',selected);});
            const items=rankValue?data.top_products_revenue:data.top_products;
            ranking.replaceChildren(rank(items,item=>el('span',{},item.name,item.sku?el('small',{class:'aerp-cell-note'},item.sku):null),
                item=>rankValue?item.total_cents:item.quantity,rankValue?money:value=>number(value)+' un.'));
        }
        drawRanking();
        page.append(row(true,salesPanel,panel('Produtos mais vendidos',ranking,rankingTabs)));
        const recentPanel=panel('Pedidos recentes',table(['Pedido','Cliente','Situação','Total'],data.recent_orders.map(order=>[el('div',{},button('#'+order.id,()=>showOrder(order.id),'is-link'),el('small',{class:'aerp-cell-note'},calendarDay(order.created_at))),order.customer_name || (order.customer_id>0?'Cliente indisponível':'Não identificado'),el('span',{class:'aerp-pill '+(order.status==='refunded'?'is-danger':order.workflow_status==='processing'?'is-warning':order.workflow_status==='ready'?'is-info':'is-success')},order.status==='refunded'?'Estornado':order.workflow_status==='processing'?'Processando':order.workflow_status==='ready'?'Pronta para entrega':'Concluído'),el('div',{},money(order.total_cents),el('small',{class:'aerp-cell-note'},number(order.items_count)+(order.items_count===1?' item':' itens')))])),pageLink('Ver pedidos','orders','is-small'));
        const sources=compositionCharts.donut({title:'Receita por origem',compact:true,items:data.sources.map(item=>({label:item.source==='erp'?'Venda manual (ERP)':item.source==='pos'?'PDV':'Outra origem',value:item.total_cents})),format:money});
        const accounts=data.bank_accounts?.map(account=>{
            const code=String(account.bank_code||'');
            const identity=/^\d{3}$/.test(code)?el('img',{src:ui.bankLogo(code),alt:'',width:34,height:34,loading:'lazy',decoding:'async'}):icon('bank');
            return button([identity,el('span',{},account.name),el('strong',{},money(account.balance_cents)),icon('arrow')],
                ()=>ui.openStatement(account.id),'aerp-dashboard-bank-account'+(account.balance_cents<0?' is-negative':''),{'aria-label':'Extrato de '+account.name+': '+money(account.balance_cents)});
        });
        page.append(row(false,panel('Origem das vendas',sources),!detailOnly&&accounts?panel('Contas bancárias',accounts.length?ui.progressiveList(el('div',{class:'aerp-dashboard-bank-list'},accounts),{label:'contas'}):muted('Nenhuma conta bancária ativa.'),pageLink('Ver contas e bancos','financial_accounts','is-small')):null));
        page.append(row(false,recentPanel));
        const globeSlot=el('div',{'data-screen-section':'locations'});
        const showLocations=button([icon('company'),'Abrir mapa das vendas'],async()=>{
            showLocations.disabled=true;
            try{
                await asset('vendor/cobe.js');
                if(!valid()||!globeSlot.isConnected)return;
                const globeWidget=globe(data);globeSlot.replaceChildren(globeWidget.node);globeWidget.mount();
            }catch(error){showLocations.disabled=false;throw error;}
        },'is-small');
        globeSlot.append(panel('Localização das vendas',null,showLocations));
        const customerChart=proportions([{label:'Novos clientes',value:data.customer_types.new_count,color:'#303030'},{label:'Clientes recorrentes',value:data.customer_types.returning_count,color:'#aaa'}]);
        page.append(row(false,panel('Categorias mais vendidas',rank(data.categories,item=>item.category||'Sem categoria',item=>item.total_cents),pageLink('Analisar vendas','reports'),'Usa a categoria atual do produto.'),panel('Clientes novos e recorrentes',customerChart,null,'Novos: primeira venda no período. Consumidores não identificados são excluídos.')));
        const segmentNames={frequent:'Frequentes',returning:'Recorrentes',new:'Novos',at_risk:'Em risco',inactive:'Inativos'};
        page.append(panel('Segmentos de clientes',el('div',{class:'aerp-insights-segments'},data.segments.length?data.segments.map(item=>el('article',{},el('span',{},segmentNames[item.segment]||item.segment),el('strong',{},number(item.customers_count)))):el('p',{class:'aerp-insights-empty'},'Ainda não há clientes identificados com vendas.')),null,'Histórico até hoje: frequentes ≥ 5 vendas e atividade em 30 dias; em risco após 30 dias; inativos após 90 dias. Indicador gerencial.'));
        const inventory=data.inventory,value=data.customer_value;
        const stockContent=el('div',{},el('p',{class:'aerp-insights-summary'},number(inventory.low_stock_count)+' em estoque baixo · '+number(inventory.products_count)+(inventory.products_count===1?' produto ativo · ':' produtos ativos · ')+number(inventory.stock_units_count)+' unidades'),table(['Produto','SKU','Restante'],data.low_stock.map(item=>[item.name,item.sku || '—',el('span',{class:'aerp-insights-stock '+(item.quantity===0?'is-zero':'')},number(item.quantity))])));
        const lifetimeContent=el('div',{},el('div',{class:'aerp-insights-customer-value'},el('strong',{},value.customers_count ? money(value.average_cents) : '—'),el('span',{},'Receita média por cliente')),table(['Indicador','Valor'],[['Clientes com compras',number(value.customers_count)],['Clientes recorrentes',number(value.recurring_count)+(value.customers_count?' ('+(value.recurring_count/value.customers_count*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%)':'')],['Receita acumulada',money(value.lifetime_cents)],['Maior receita por cliente',value.customers_count?money(value.highest_cents):'—']]),el('details',{class:'aerp-insights-customer-ranking'},el('summary',{},'Clientes com maior receita'),table(['Cliente','Vendas','Receita'],data.top_customers.map(item=>[item.name,number(item.frequency_count),money(item.lifetime_cents)]))));
        page.append(row(false,panel('Estoque baixo',stockContent,pageLink('Ver produtos','products','is-small'),'Saldo atual no mínimo definido ou abaixo dele. A lista mostra até oito produtos.'),panel('Valor histórico por cliente',lifetimeContent,pageLink('Ver clientes','customers','is-small'),'Vendas concluídas de clientes identificados em todo o histórico. Não é previsão de compras futuras; vendas estornadas são excluídas.')));
        const returns=panel('Devoluções de itens',el('div',{},el('div',{class:'aerp-insights-return-summary'},el('div',{},muted('Devoluções'),el('strong',{},number(data.returns.returns_count))),el('div',{},muted('Valor devolvido'),el('strong',{},money(data.returns.total_cents)))),data.recent_returns.length?table(['Venda','Data','Devolvido'],data.recent_returns.map(r=>[button('#'+r.order_id,()=>showOrder(r.order_id),'is-link'),calendarDay(r.created_at),money(r.total_cents)])):el('p',{class:'aerp-insights-empty'},'Nenhuma devolução de itens registrada neste período.')),pageLink('Ver vendas','orders','is-small'),'Devoluções de itens pela data da devolução. Estornos integrais estão no indicador Pedidos estornados; não são somados aqui. Até oito registros recentes.');
        if(data.due_agenda){
            const byDirection=new Map(data.due_agenda.map(item=>[item.direction,item]));
            const dueCell=(label,amount,count)=>el('div',{class:'aerp-dashboard-retail-due-cell'},
                el('span',{},label),el('strong',{},money(amount??0)),
                el('small',{},number(count??0)+(count===1?' parcela':' parcelas')));
            const due=el('section',{class:'aerp-dashboard-agenda aerp-dashboard-retail-due'},
                el('h2',{},'Vencimentos financeiros'),
                el('div',{class:'aerp-dashboard-agenda-grid'},
                    ...[['income','A receber','receivables'],['expense','A pagar','payables']].map(([direction,label,view])=>{
                        const item=byDirection.get(direction)||{};
                        return el('article',{class:'aerp-dashboard-due is-'+direction},
                            el('header',{},pageLink(label,view,'is-small')),
                            el('div',{class:'aerp-dashboard-retail-due-amounts'},
                                dueCell('Vencidos',item.overdue_cents,item.overdue_count),
                                dueCell('Hoje e próximos 7 dias',item.upcoming_cents,item.upcoming_count)));
                    })));
            indicators.after(due);
        }
        page.append(row(false,returns));
        const actions=el('div',{class:'aerp-insights-shortcuts'},feature('pos')&&can('cash.read')?pageLink('Conferir caixas','cash'):null,feature('finance')&&can('finance_read')?pageLink('Ver financeiro','finance_overview'):null,feature('purchases')&&can('purchase_manage')&&data.inventory.low_stock_count>0?pageLink('Repor produtos','replenishment'):null);
        const operation = el('div', { class: 'aerp-insights-operation' },
            el('div', {}, muted('Caixas abertos'), el('strong', {}, number(data.cash.open_count))),
            el('div', {}, muted('Dinheiro esperado'), el('strong', {}, money(data.cash.expected_cents))),
            el('div', {}, muted('Valor do estoque'), el('strong', {}, money(data.inventory.value_cents))),
            el('div', {}, muted('Carrinhos em espera'), el('strong', {}, number(data.held.carts_count))));
        page.append(el('details',{class:'aerp-dashboard-deeper aerp-dashboard-operations'},
            el('summary',{},'Caixa, operadores e despesas',icon('chevron')),
            row(false,panel('Operação da empresa',el('div',{},operation,actions)),operatorsPanel)));
        page.append(activityRow);
        if(data.activity)page.append(panel('Atividade recente',table(['Data','Operação','Registro','Operador'],data.activity.map(item=>[date(item.created_at),({'order.complete':'Venda concluída','order.refund':'Venda estornada','product.create':'Produto criado','product.update':'Produto alterado','stock.adjust':'Ajuste de estoque','cash.open':'Caixa aberto','cash.close':'Caixa fechado','purchase.receive':'Compra recebida','expense.create':'Despesa registrada','expense.void':'Despesa anulada'})[item.action]||item.action,item.object_id?'#'+item.object_id:'—','#'+item.user_id])),pageLink('Ver histórico','audit','is-small')));
        page.append(result,globeSlot);
        if(feature('reports')&&can('reports.read'))page.append(el('div',{class:'aerp-dashboard-analysis-link'},
            el('span',{},'Explore os gráficos e compare períodos.'),pageLink('Abrir análises','report_analysis')));
        const sparkFields={'Vendas concluídas':p=>p.orders_count,'Ticket médio':p=>p.orders_count?p.total_cents/p.orders_count:0,'Receita líquida':p=>p.total_cents};
        if(data.series.length>1)page.querySelectorAll('[data-metric-label]').forEach(card=>{const read=sparkFields[card.dataset.metricLabel];if(read)card.append(sparkline(data.series.map(read)));});
        if(detailOnly){
            const sections=['sources','categories','customers','segments','lifetime','returns'].map(key=>page.querySelector('[data-screen-section='+key+']')).filter(Boolean);
            page.replaceChildren(...sections);page.className='aerp-sales-detail-grid';
        }
        screens.apply(page,pref);
        requestAnimationFrame(async()=>{
            if(!valid()||!page.isConnected)return;
            cleanups.push(window.AERP_MOTION?.reveal(page)||(()=>{}));
            const chartNodes=[salesChart,ratesChart,customerChart].filter(node=>node.isConnected&&!node.closest('[hidden]'));
            try{if(chartNodes.includes(salesChart))await asset('vendor/chart.js');if(!valid()||!page.isConnected)return;
                chartNodes.forEach(node=>node._createChart());if(!sources.closest('[hidden]'))compositionCharts.motion(sources);
            }catch(_){if(page.isConnected)toast('Uma visualização não carregou. Seus dados seguem disponíveis nas tabelas.',true);}
        });
        return page;
    }
    function homeSection(title, body, context=null, key=null) {
        return el('section',{class:'aerp-painel-section','data-screen-section':key,'data-avante-enter':''},
            el('header',{class:'aerp-painel-section-head'},el('h2',{},title),context),body);
    }
    function homeCard(title, symbol, content, action=null, tone='', css='') {
        return el('article',{class:'aerp-painel-card '+tone+' '+css,'data-avante-enter':''},
            el('header',{},el('h3',{},title),icon(symbol)),content,action);
    }
    function homeKpi(title,symbol,body,view,tone='') {
        const tile=pageLink('',view);
        tile.className='aerp-painel-card aerp-painel-kpi '+tone;
        tile.replaceChildren(el('span',{class:'aerp-painel-kpi-top'},el('strong',{},title),icon(symbol)),body);
        tile.setAttribute('data-avante-enter','');
        return tile;
    }
    function homeMetric(label,value) {
        return el('div',{class:'aerp-painel-stat'},el('span',{},label),el('strong',{},value));
    }
    function composeHome(data,pref,valid,recent,periodLabel) {
        const m=data.metrics, inventory=data.inventory;
        const finance=Array.isArray(data.due_agenda);
        const byDirection=new Map((data.due_agenda||[]).map(item=>[item.direction,item]));
        const income=byDirection.get('income')||{}, expense=byDirection.get('expense')||{};
        const todayCount=(income.today_count||0)+(expense.today_count||0);
        const quoteCount=data.open_quote_count||0;
        const accounts=data.bank_accounts||[];
        const noBank=finance&&!accounts.length;
        const pending=Number(noBank)+todayCount+quoteCount+inventory.low_stock_count;
        const bankLink=pageLink('Ver contas bancárias','financial_accounts','is-small');
        const stockLink=()=>pageLink('Ver produtos','products','is-small');
        const salesLink=()=>pageLink('Ver vendas','orders','is-small');
        const dueLinks=()=>el('div',{class:'aerp-painel-links'},pageLink('A pagar','payables','is-small'),pageLink('A receber','receivables','is-small'));
        const dueKpi=(label,view,item,symbol)=>homeKpi(label+' · hoje e 7 dias',symbol,el('div',{},
            el('p',{class:'aerp-painel-value'},money(item.upcoming_cents??0)),
            el('div',{class:'aerp-painel-split'},homeMetric('Vencidos',money(item.overdue_cents??0)),homeMetric('Parcelas',number(item.upcoming_count??0)))),
            view);
        const kpis=homeSection('Indicadores principais',el('div',{class:'aerp-painel-kpis','data-screen-row':''},
            homeKpi('Vendas','orders',el('div',{},el('p',{class:'aerp-painel-value'},money(m.sales_cents)),
                el('div',{class:'aerp-painel-kpi-meta'},el('span',{},el('b',{},number(m.completed)),m.completed===1?' venda':' vendas'),el('span',{},'Ticket médio ',el('b',{},money(m.average_ticket_cents))))),'orders','is-brand'),
            finance?dueKpi('Contas a receber','receivables',income,'cash'):null,
            finance?dueKpi('Contas a pagar','payables',expense,'receipt'):null,
            homeKpi('Alertas de estoque','products',el('div',{},
                el('p',{class:'aerp-painel-value'},number(inventory.low_stock_count),' ',el('span',{class:'aerp-painel-kpi-unit'},'abaixo do mínimo')),
                el('div',{class:'aerp-painel-kpi-meta'},el('span',{},el('b',{},number(inventory.products_count)),' ativos'),
                    el('span',{},el('b',{},number(inventory.stock_units_count)),' unidades em estoque'))),
                'products','is-ink aerp-dashboard-stock-focus')),
            muted(periodLabel),'kpis');
        const smallList=(rows,emptyText)=>rows.length
            ?el('ul',{class:'aerp-painel-lines'},...rows)
            :el('div',{class:'aerp-painel-empty'},el('span',{'aria-hidden':'true'},icon('check')),el('strong',{},emptyText));
        const extras=el('div',{class:'aerp-painel-attention-grid'},
            finance?homeCard('Vencimentos de hoje','clock',todayCount?el('p',{},number(todayCount)+(todayCount===1?' parcela a conferir.':' parcelas a conferir.')):smallList([],'Nada vence hoje.'),dueLinks()):null,
            Array.isArray(data.open_quotes)?homeCard('Orçamentos em aberto','receipt',
                smallList(data.open_quotes.map(quote=>el('li',{},icon('receipt'),el('span',{},el('strong',{},quote.label),
                    el('small',{},'#'+number(quote.id)+' · '+calendarDay(quote.created_at))))),'Nenhum orçamento em aberto.'),
                pageLink('Ver orçamentos','quotes','is-small')):null,
            homeCard('Reposição de estoque','stock',
                smallList(data.low_stock.map(item=>el('li',{},icon('products'),el('span',{},el('strong',{},item.name),
                    el('small',{},number(item.quantity)+' un.')))),'Nenhum item abaixo do mínimo.'),
                stockLink()),
            recent);
        const attention=homeSection('Pendências e atenção',el('div',{class:'aerp-painel-attention'},
            noBank?el('div',{class:'aerp-painel-alert'},icon('bank'),el('div',{},el('strong',{},'Nenhuma conta bancária ativa'),el('p',{},'Cadastre uma conta para acompanhar saldos e conciliação.')),bankLink):null,
            extras),el('span',{class:'aerp-painel-count'},number(pending)));
        const entries=data.cash_series||[];
        const inflow=entries.reduce((total,day)=>total+day.income_cents,0),outflow=entries.reduce((total,day)=>total+day.expense_cents,0);
        const position=data.cash_position;
        const safeMoney=value=>Number.isSafeInteger(value)?money(value):'—';
        const flow=homeSection('Visão conectada',el('div',{class:'aerp-painel-flow'},
            el('div',{class:'aerp-painel-connected','data-screen-row':''},
                homeCard('Vendas','orders',el('div',{class:'aerp-painel-result'},
                    homeMetric('Receita líquida',money(m.sales_cents)),homeMetric('Vendas',number(m.completed)),
                    homeMetric('Ticket médio',money(m.average_ticket_cents))),salesLink(),'is-flow-sale'),
                homeCard('Estoque','products',el('div',{class:'aerp-painel-result'},
                    homeMetric('Itens vendidos',number(m.units)),homeMetric('Itens ativos',number(inventory.products_count)),
                    homeMetric('Unidades em estoque',number(inventory.stock_units_count))),stockLink(),'is-flow-stock'),
                finance&&position?homeCard('Financeiro','bank',el('div',{class:'aerp-painel-result'},
                    homeMetric('Entradas',safeMoney(inflow)),homeMetric('Saídas',safeMoney(outflow)),
                    homeMetric('Saldo ao final',money(position.balance_cents)),
                    position.opening_adjustment_cents?muted('Saldos iniciais no período: '+money(position.opening_adjustment_cents)):null),
                    pageLink('Ver movimentações','financial_activity','is-small'),'is-flow-finance'):null),
            el('div',{class:'aerp-painel-composition'},
                finance&&position?homeCashChart(entries,data.period):null,
                homeCard('Resultado do período','reports',el('div',{class:'aerp-painel-result'},
                    homeMetric('Receita líquida',money(m.sales_cents)),
                    homeMetric('Custo estimado dos itens',money(m.cost_cents)),
                    homeMetric('Despesas avulsas',money(m.expenses_cents)),
                    homeMetric('Resultado operacional',money(m.operating_cents))),
                    button([icon('download'),'Exportar resumo CSV'],()=>{if(valid())exportSummary(data);},'is-small'),'','aerp-painel-result-card'))));
        const bankRows=accounts.map(account=>{
            const identity=el('span',{class:'aerp-painel-bank-logo'},icon('bank'));
            const code=String(account.bank_code||'');
            if(/^\d{3}$/.test(code)){
                const logo=el('img',{src:ui.bankLogo(code),alt:'',width:34,height:34,loading:'lazy',decoding:'async'});
                logo.addEventListener('error',()=>identity.replaceChildren(icon('bank')),{once:true});
                identity.replaceChildren(logo);
            }
            return button([identity,el('span',{class:'aerp-dashboard-bank-description'},el('strong',{},account.name),el('small',{},'Saldo registrado')),el('strong',{class:'aerp-dashboard-bank-value'},money(account.balance_cents)),icon('next')],
                ()=>ui.openStatement(account.id),'aerp-dashboard-bank-account'+(account.balance_cents<0?' is-negative':''),{'aria-label':'Extrato de '+account.name+': '+money(account.balance_cents)});
        });
        const banks=finance&&bankRows.length?homeSection('Contas bancárias',
            el('div',{class:'aerp-painel-bank-grid'},el('div',{class:'aerp-bank-section-caption'},el('span',{},'Saldos registrados no ERP'),el('small',{},number(accounts.length)+' contas')),ui.progressiveList(el('div',{class:'aerp-dashboard-bank-list'},bankRows),{label:'contas'})),
            bankLink,'bank_accounts'):null;
        const geography=homeLocations(data,valid);
        const advanced=el('details',{class:'aerp-dashboard-deeper aerp-painel-advanced'},
            el('summary',{},'Análises detalhadas de vendas',icon('chevron')));
        const more=el('div',{class:'aerp-painel-more'},
            el('span',{},'Origem das vendas, produtos mais vendidos, clientes e devoluções.'),
            pageLink('Abrir relatórios e análises','report_analysis','is-small'));
        const extra=el('div',{class:'aerp-insights-data'});
        advanced.append(extra);
        let loaded=false;
        const read=async()=>{
            const request=new AbortController();
            cleanups.push(()=>request.abort());
            extra.replaceChildren(skeleton('reports'));
            try{
                const analytics=await api('dashboard-data?'+new URLSearchParams(period),'GET',undefined,false,{signal:request.signal});
                if(!valid()||!extra.isConnected||Number(analytics.company_id)!==Number(data.company_id))return;
                extra.replaceChildren(compose(analytics,pref,valid,true));loaded=true;
            }catch(error){if(valid()&&extra.isConnected&&error.name!=='AbortError')extra.replaceChildren(empty('Análises indisponíveis',error.message,button('Tentar novamente',read)));}
        };
        advanced.addEventListener('toggle',()=>{if(advanced.open&&!extra.childElementCount&&!loaded)void read();});
        const page=el('div',{class:'aerp-insights-data aerp-painel-view'},kpis,attention,flow,banks,geography,more,advanced);
        screens.apply(page,pref);
        return {page};
    }
    function homeCashChart(rows, dates) {
        const chart=compositionCharts.trend({premium:true,title:'Entradas e saídas por dia',rows,period:dates,series:[
            {key:'income_cents',label:'Entradas',tone:'income'},{key:'expense_cents',label:'Saídas',tone:'expense'}
        ],note:'Movimentos registrados · BRT',columns:true});
        chart.classList.add('aerp-painel-cash-chart');
        chart.setAttribute('data-avante-enter','');
        return chart;
    }
    function homeLocations(data,valid) {
        const geography=el('div',{class:'aerp-painel-location'});
        const placeholder=el('div',{class:'aerp-painel-orbit','aria-hidden':'true'},icon('company'));
        const opener=button('Abrir globo',()=>mount(),'is-small');
        const title=el('div',{class:'aerp-painel-map-placeholder'},placeholder,el('div',{},el('h3',{},'Localização das vendas'),opener));
        const places=data.countries.filter(item=>item.country_code).slice(0,8);
        const list=el('div',{class:'aerp-painel-map-data'},el('h3',{},'Vendas por país'),
            places.length?el('ul',{class:'aerp-painel-lines'},...places.map(item=>el('li',{},country(item.country_code),el('strong',{},number(item.orders_count))))):muted('Sem país informado neste período.'),
            el('h3',{},'Vendas por cidade'),
            data.cities.length?table(['Cidade','Vendas'],data.cities.map(item=>[item.city,number(item.orders_count)])):muted('Sem cidade informada neste período.'));
        geography.append(title,list);
        let started=false;
        async function mount(){
            if(started||!valid()||!geography.isConnected)return;
            started=true;
            opener.disabled=true;
            try {
                await asset('vendor/cobe.js');
                if(!valid()||!geography.isConnected)return;
                const widget=globe(data);
                geography.replaceChildren(widget.node);widget.mount();
            }catch(_){started=false;opener.disabled=false;}
        }
        if(window.IntersectionObserver&&!reduced.matches){
            const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting&&!geography.closest('[hidden]')&&!document.hidden){observer.disconnect();void mount();}},{threshold:.2});
            observer.observe(geography);cleanups.push(()=>observer.disconnect());
        }
        return homeSection('Onde você vende',geography,muted('Localização no período'),'locations');
    }
    function render(calendar=null) {
        if (!can('reports.read')) return empty('Atendimento', '', feature('pos') ? pageLink('Abrir PDV','pdv','is-primary') : null);
        const epoch=++generation;
        let sequence=0,pref=null;
        const body=el('div',{class:'aerp-async-result'},skeleton('dashboard')),indicators=el('div',{class:'aerp-home-indicator-slot'});
        const label=el('span',{class:'aerp-insights-period-label'});
        const status=el('span',{class:'aerp-insights-update',role:'status'});
        const meta=el('span',{class:'aerp-painel-period-meta'},label,' · ',status);
        const summary=el('div',{class:'aerp-painel-summary',hidden:true});
        const recent=el('article',{class:'aerp-painel-card aerp-painel-recent','data-home-recent':'','data-avante-enter':''});
        const page=el('div',{class:'aerp-insights aerp-bp-dashboard'},el('div',{class:'aerp-insights-toolbar'}),
            el('div',{hidden:true},meta),summary,el('div',{'data-home-routines':''}),el('div',{hidden:true},recent),indicators,calendar,body);
        const safeToReplace=()=>!document.querySelector('dialog[open]')&&!body.contains(document.activeElement)&&!body.matches(':hover')&&!body.querySelector('details[open]');
        const options=el('span',{class:'aerp-insights-options'});
        const periods=periodControls((next,propagate)=>load(next,propagate));
        page.querySelector('.aerp-insights-toolbar').append(periods.node);
        page.openPeriodReport=()=>{
            if(epoch!==generation||!page.isConnected)return;
            if(!currentData){toast('Aguarde o período carregar.');return;}
            return openPeriodReport(currentData.period);
        };
        const describe=()=>{
            const end=period.to || brazilDay();
            const start=period.from || new Date(Date.parse(end+'T00:00:00Z')-((period.days || 30)-1)*86400000).toISOString().slice(0,10);
            label.textContent=calendarDay(start)+' — '+calendarDay(end)+' · BRT';
        };
        async function load(next=period,propagate=false,background=false) {
            if(epoch!==generation)return;
            const seq=++sequence;
            pendingRead?.abort(); const request=new AbortController();pendingRead=request;
            period={...next};periods.update();describe();
            if(!background){currentData=null;clearVisuals();body.replaceChildren(skeleton('dashboard'));body.setAttribute('aria-busy','true');status.textContent='Atualizando…';}
            const valid=()=>epoch===generation&&seq===sequence;
            try {
                const [data,preferences]=await Promise.all([api('dashboard-data?'+new URLSearchParams({...period,layout:'home'}),'GET',undefined,false,{signal:request.signal}),pref ? Promise.resolve(pref) : screens.get('dashboard',{signal:request.signal}),Promise.all([asset('dashboard.css',true),asset('dashboard-overrides.css',true)])]);
                if(!valid())return;
                if(Number(data.company_id)!==Number(state.session?.company?.id))throw new Error('A empresa ativa mudou. Atualize seu acesso.');
                if(background&&!safeToReplace())return;
                if(background&&currentData&&JSON.stringify({...data,generated_at:null})===JSON.stringify({...currentData,generated_at:null}))return;
                clearVisuals();
                pref=preferences;currentData=data;
                options.replaceChildren(periods.custom,screens.control(pref,()=>load()));
                label.textContent=calendarDay(data.period.from)+' — '+calendarDay(data.period.to)+' · BRT';
                const built=composeHome(data,pref,valid,recent,label.textContent);
                const overdue=(data.due_agenda||[]).filter(item=>item.overdue_cents>0);
                summary.dataset.homeMood=overdue.length?'overdue':data.metrics.operating_cents>0?'ahead':'neutral';
                summary.hidden=!overdue.length;
                summary.replaceChildren(...overdue.map(item=>{
                    const income=item.direction==='income';
                    const link=pageLink((income?'Recebimentos vencidos':'Pagamentos vencidos')+' · '+money(item.overdue_cents),income?'receivables':'payables','is-small');
                    link.addEventListener('click',()=>ui.showOverdue(item.direction),{capture:true});
                    return link;
                }));
                summary.dispatchEvent(new CustomEvent('aerp-home-finance',{bubbles:true,detail:summary.dataset.homeMood}));
                const kpis=built.page.querySelector('[data-screen-section=kpis]');
                if(!kpis.hidden)kpis.querySelector('.aerp-painel-section-head').append(options);
                indicators.replaceChildren(...(kpis.hidden?[options,kpis]:[kpis]));
                body.replaceChildren(built.page);
                window.AERP_MOTION?.stagger(indicators.querySelectorAll('.aerp-painel-kpis > *'),{step:68,duration:330});
                status.textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'Etc/GMT+3'});
            } catch(error) {
                if(!valid()||error.name==='AbortError')return;
                status.textContent='Atualização indisponível';
                const reason=['TypeError','ReferenceError','SyntaxError'].includes(error.name)?'Atualize a página para carregar o painel.':error.message;
                body.replaceChildren(empty('Não foi possível atualizar',reason,button('Tentar novamente',()=>load())));
                if(propagate||background)throw error;
            } finally {
                if(valid()){body.removeAttribute('aria-busy');if(pendingRead===request)pendingRead=null;}
            }
        }
        stopAuto=ui.autoRead?.(()=>load(period,false,true),{interval:120000,changes:true,valid:()=>epoch===generation,ready:()=>page.isConnected&&!pendingRead&&safeToReplace()})||(()=>{});
        describe();load();return page;
    }
    return { render, dispose, expenseForm };
};
