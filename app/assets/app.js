/* ERP-PDV / Algorithmus. Visual reference: BrikPanel 3.3.24 (Brksoft, GPL-2.0+).
 * Business authority and tenant permissions are enforced by the server. */
(() => {
    'use strict';
    const cfg = window.AERP || {};
    const root = document.getElementById('aerp-app');
    if (!root) return;
    const themeRoot=document.documentElement;
    const themeKey='avante-theme';
    if(!themeRoot.dataset.avanteTheme){
        try{themeRoot.dataset.avanteTheme=localStorage.getItem(themeKey)==='dark'?'dark':'light';}
        catch(_){themeRoot.dataset.avanteTheme='light';}
    }
    const syncVisibility=()=>root.classList.toggle('is-document-hidden',document.hidden);
    document.addEventListener('visibilitychange',syncVisibility);syncVisibility();
    const canonicalView = id => id === 'stock' || id === 'inventory' ? 'products' : id;
    const allowedViews = ['connectors','extensions','radar','automations','production','my_account','payroll','contracts','stock_losses','properties','investments','consortia','card_terminals','company_cards','carriers','media','loans','bank_reconciliation','dashboard','quotes', 'products', 'recipes', 'stock_valuation', 'customers', 'vendors', 'purchases', 'purchase_orders', 'replenishment', 'expenses', 'stock_counts', 'orders', 'cash', 'pdv','team','finance_overview','financial_activity','receivables','payables','financial_accounts','financial_categories','financial_centers','finance_flow','categories','reports','report_analysis', 'audit','settings','onboarding'];
    const initialView = canonicalView(cfg.view);
    const state = { session: null, view: allowedViews.includes(initialView) ? initialView : 'dashboard', cart: [], customer: 0, held: null, cash: null,discount:0, busy: false, token: 0 };
    const workspaceState=window.AERP_WORKSPACE_STATE?.(()=>state.session);
    let renderedView=null;
    const workspace = cfg.view === 'pdv' ? 'pdv' : 'erp';
    const narrowNavigation = matchMedia('(max-width: 1023px)');
    const navigationExpanded = () => root.classList.contains('is-nav-open') === narrowNavigation.matches;
    function syncNavigationAria(){
        root.querySelector('[aria-controls="aerp-navigation"]')?.setAttribute('aria-expanded',String(navigationExpanded()));
        if(!navigationExpanded())closeFinanceNavigation();
    }
    narrowNavigation.addEventListener('change',()=>{
        root.classList.remove('is-nav-open');
        syncNavigationAria();
    });
    const attempts = new Map();
    const pendingReads = new Set();
    let contextGeneration = 0, pendingWrites = 0, companyChanging = false, starting = false;
    let pdv = null, groupsModule=null, groupAssistant=null;
    let dashboard = null;
    let commerceModule=null;
    let workflowModule=null;let notificationsModule=null, quickCreateModule=null;
    let recipesModule=null,catalogReview=null;
    let operationsModule=null, catalogModule = null, reportsModule = null, screens=null, productEditor=null, teamModule=null,financeModule=null,settingsModule=null,accountModule=null,myAccountModule=null,keys=null,salesModule=null,onboardingModule=null,guide=null,assistantModule=null,printingModule=null;
    const transition=window.AERP_TRANSITION?.(workspace);let allowLeave=false;const expandedNav=new Set();
    let main, title, actions, sidebar, toastBox, lastFocus, motionCleanup;
    function closeFinanceNavigation(restoreFocus=false){
        const panel=sidebar?.querySelector('.aerp-nav-flyout');
        if(!panel||panel.hidden)return;
        panel.hidden=true;
        const trigger=sidebar.querySelector('.aerp-nav-more');
        trigger.setAttribute('aria-expanded','false');
        if(restoreFocus)trigger.focus();
    }
    function navigationGroupActive(group){
        const selector='[data-view="'+state.view+'"]';
        return Boolean(group.querySelector(selector)||group.dataset.navGroup==='finances'&&sidebar.querySelector('.aerp-nav-flyout '+selector));
    }
    root.addEventListener('click',event=>{
        if(sidebar&&!sidebar.contains(event.target))closeFinanceNavigation();
    });
    const displayNumber=value=>value!==null&&value!==undefined&&value!==''&&((typeof value==='number')||(typeof value==='string'&&/^-?\d+$/.test(value)))&&Number.isFinite(Number(value));
    let moneyCurrency='',moneyFormatter;const numberFormatter=new Intl.NumberFormat('pt-BR');
    const money = value => {if(!displayNumber(value))return '—';const currency=state.session?.company?.currency||cfg.company?.currency||'BRL';if(currency!==moneyCurrency){moneyFormatter=new Intl.NumberFormat('pt-BR',{style:'currency',currency});moneyCurrency=currency;}return moneyFormatter.format(Number(value)/100);};
    const number = value => !displayNumber(value)?'—':numberFormatter.format(Number(value));
    const brazilTimeZone='Etc/GMT+3';
    const brazilDate=new Intl.DateTimeFormat('en-CA',{timeZone:brazilTimeZone,year:'numeric',month:'2-digit',day:'2-digit'});
    const today=(value=new Date())=>{const parts=Object.fromEntries(brazilDate.formatToParts(value).map(({type,value:part})=>[type,part]));return parts.year+'-'+parts.month+'-'+parts.day;};
    const date = value => {
        if(!value)return '—';
        if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value.split('-').reverse().join('/');
        const iso=String(value).replace(' ','T'),parsed=new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(iso)?iso:iso+'Z');
        return Number.isNaN(parsed.getTime())?'—':parsed.toLocaleString('pt-BR',{timeZone:brazilTimeZone});
    };
    const cents = value => {
        let raw = String(value ?? '').trim().replace(/^R\$\s*/, '').trim();
        if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw)) raw=raw.replaceAll('.', '').replace(',', '.');
        else if (/^\d{1,10}(?:,\d{1,2})?$/.test(raw)) raw=raw.replace(',', '.');
        if (!/^\d{1,10}(\.\d{1,2})?$/.test(raw)) throw new Error('Informe um valor positivo com até duas casas decimais.');
        const [whole, fraction = ''] = raw.split('.');
        const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
        if (amount > 2147483647) throw new Error('O valor excede o limite permitido.');
        return amount;
    };
    const integer = (value, min = 1) => {
        const raw = String(value).trim();
        if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < min) throw new Error('Informe uma quantidade inteira válida.');
        return Number(raw);
    };
    const has = (collection, key) => Array.isArray(collection) ? collection.includes(key) : Boolean(collection?.[key]);
    const permissionNames = { 'catalog.read': 'product_read', 'catalog.write': 'product_manage', 'contacts.read': 'contact_read', 'contacts.write': 'contact_manage', 'inventory.read': 'product_read', 'inventory.write': 'stock_manage', 'cash.read': 'cash_read', 'cash.manage': 'cash_manage', 'cash.operate': 'cash_manage', 'sales.read': 'order_read', 'sales.create': 'sale_create', 'sales.refund': 'sale_refund', 'sales.discount': 'sale_discount', 'purchases.read': 'purchase_manage', 'purchases.write': 'purchase_manage', 'reports.read': 'report_read', 'reports.export': 'report_read', 'audit.read': 'audit_read' };
    const can = key => has(state.session?.permissions, permissionNames[key] || key);
    const feature = key => has(state.session?.features, key === 'contacts' ? 'customers' : key);
    const workProfile=()=>state.session?.role==='controller'?'control':state.session?.workspace?.profile||state.session?.workspace?.usage?.profile||'complete';
    const profileTerm=(key,fallback)=>({retail:{financial_area:'Dinheiro da empresa',dashboard:'Visão da loja',finance_overview:'Como está o dinheiro',financial_activity:'O que entrou e saiu',receivables:'Valores a receber',payables:'Contas a pagar',finance_flow:'Entradas e saídas por dia',quick_realized:'Já recebi ou paguei',quick_pending:'Ainda vou receber ou pagar',entry_income:'Registrar entrada',entry_expense:'Registrar saída',new_income:'Adicionar valor a receber',new_expense:'Adicionar conta a pagar',position_title:'O que falta receber e pagar',position_note:'Valores ainda em aberto hoje. O período escolhido abaixo vale para o gráfico.',period_title:'Dinheiro movimentado no período',income_realized:'Quanto entrou',expense_realized:'Quanto saiu',net_change:'Entrou menos saiu',net_change_note:'Entradas menos saídas, sem contar transferências entre suas contas.',aging_title:'Contas por prazo',centers_title:'Entradas e saídas por área',manual_sale:'Registrar venda',quote_name:'Nome do orçamento',quotes:'Orçamentos',sales_total:'Total vendido'},control:{financial_area:'Controladoria',dashboard:'Painel financeiro',finance_overview:'Posição financeira',financial_activity:'Movimentação financeira',receivables:'Títulos a receber',payables:'Títulos a pagar',financial_categories:'Operações financeiras',reports:'Relatórios gerenciais',quick_realized:'Recebimentos e pagamentos',quick_pending:'Obrigações e direitos a liquidar',entry_income:'Registrar recebimento',entry_expense:'Registrar pagamento',new_income:'Registrar título a receber',new_expense:'Registrar título a pagar',settlement_income:'Valor líquido do recebimento',settlement_expense:'Valor líquido do pagamento'},services:{quotes:'Propostas comerciais'},wholesale:{orders:'Pedidos de venda',people:'Carteira de clientes'}}[workProfile()]?.[key]||fallback);
    const industryCopy={
        fashion:{variation:'Variação de cor ou tamanho',variation_plural:'Cores e tamanhos',variation_hint:'Cadastre cada combinação vendida com SKU e estoque próprios. Exemplo: azul · tamanho M.'},
        grocery:{variation:'Variação de apresentação',variation_plural:'Apresentações e embalagens',variation_hint:'Use uma variação por apresentação vendida, como embalagem de 500 g ou 1 kg. Cada uma tem SKU e saldo próprios.'},
        food:{variation:'Variação de tamanho',variation_plural:'Tamanhos e apresentações',variation_hint:'Cadastre cada tamanho vendido com preço e SKU próprios. Ingredientes e fichas técnicas não são geridos por esta variação.'},
        construction:{variation:'Variação de medida ou acabamento',variation_plural:'Medidas e acabamentos',variation_hint:'Separe medidas, voltagens ou acabamentos em itens com SKU e saldo próprios.'},
        wholesale:{variation:'Variação de embalagem',variation_plural:'Embalagens e unidades de venda',variation_hint:'Cadastre cada unidade de venda com SKU próprio. A variação não converte automaticamente caixas em unidades.'},
        services:{variation:'Modalidade do serviço',variation_plural:'Modalidades do serviço',variation_hint:'Use um cadastro por modalidade comercial. Confira se o controle de quantidade é necessário para esse serviço.'},
        beauty:{variation:'Modalidade ou apresentação',variation_plural:'Modalidades e apresentações',variation_hint:'Separe as modalidades de atendimento ou apresentações vendidas. Cada cadastro mantém preço e código próprios.'}
    };
    const term=(key,fallback)=>{const industry=state.session?.workspace?.usage?.industry;return profileTerm(key,industryCopy[industry]?.[key]||fallback);};
    const financialHome=()=>feature('finance')&&can('finance_read')&&(workProfile()==='control'||!['sales','catalog','inventory','customers','pos'].every(feature)||!can('order_all')||!can('product_cost_read'));
    function el(tag, props = {}, ...children) {
        const node = document.createElement(tag);
        Object.entries(props).forEach(([key, value]) => {
            if (value === undefined || value === null || value === false) return;
            if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
            else if (key === 'class') node.className = value;
            else if (key === 'text') node.textContent = value;
            else if (['value', 'checked', 'disabled', 'hidden'].includes(key)) node[key] = value;
            else node.setAttribute(key, value === true ? '' : String(value));
        });
        children.flat(Infinity).forEach(child => {
            if (child !== null && child !== undefined && child !== false) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
        });
        return node;
    }
    const button = (text, click, variant = '', props = {}) => {
        const node = el('button', { type: 'button', class: 'aerp-button ' + variant, ...props }, text);
        node.addEventListener('click', event => {
            if (node.disabled) return;
            let result;
            try{result=click?.(event);}catch(error){toast(error.message,true);return;}
            if (result?.then) { node.disabled = true;node.classList.add('is-pending');node.setAttribute('aria-busy','true'); result.catch(error => { if (error.name !== 'AbortError') toast(error.message, true); }).finally(() => { if (node.isConnected) {node.disabled = false;node.classList.remove('is-pending');node.removeAttribute('aria-busy');} }); }
        });
        return node;
    };
    const muted = text => el('span', { class: 'aerp-muted' }, text);
    const pill = (text, color = '') => el('span', { class: 'aerp-pill ' + color }, text);
    const formatMoneyInput=value=>(value/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
    // Group reais as the operator types; preserve the fraction, selection and invalid input.
    function groupMoneyInput(node,event,previous){
        if(event.isComposing||node.selectionStart===null)return;
        const raw=node.value;
        const sign=raw.startsWith('-')?'-':'';
        if(['insertFromPaste','insertFromDrop','insertReplacementText'].includes(event.inputType)){
            try{node.value=sign+formatMoneyInput(cents(sign?raw.slice(1):raw));}catch(_){}
            return;
        }
        let value=raw.slice(sign.length);
        if(/^[,.]\d{0,2}$/.test(value))value='0,'+value.slice(1);
        let decimal=value.indexOf(',');
        if(decimal<0&&event.data==='.'&&value.endsWith('.'))decimal=value.length-1;
        if(decimal<0&&!previous.includes('.')&&/^\d+\.\d{1,2}$/.test(value))decimal=value.indexOf('.');
        const whole=decimal<0?value:value.slice(0,decimal);
        const fraction=decimal<0?'':value.slice(decimal+1);
        if(!/^\d[\d.]*$/.test(whole)||!/^\d{0,2}$/.test(fraction)||(!event.inputType?.startsWith('delete')&&!/^\d+$/.test(whole)&&!previous.includes('.')&&!/^\d{1,3}(?:\.\d{3})+$/.test(whole)))return;
        const digits=whole.replaceAll('.','');
        const next=sign+digits.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(decimal<0?'':','+fraction);
        if(next===raw)return;
        const caret=node.selectionStart;
        const fromRight=raw.slice(caret).replace(/\./g,'').length;
        node.value=next;
        let offset=next.length,remaining=fromRight;
        while(offset>0&&remaining>0){if(next[--offset]!=='.')remaining--;}
        node.setSelectionRange(offset,offset);
    }
    const input = (name, value = '', type = 'text', props = {}) => {
        const node=el('input', { name, value, type, ...props });
        if(props.inputmode==='decimal'&&type==='text'){
            const isMoney=!/^(?:quantity(?:\[\])?|qty|rate|cet|indexer_rate|markup(?:_preview|_bps)?|margin(?:_bps)?|(?:credit|debit)_fee|pct|percent|loss(?:_.*)?)$/.test(name)&&props['data-unit']!=='percent';
            let touched=false,previous='';
            const normalize=()=>{
                const raw=node.value.trim(),sign=raw.startsWith('-')?'-':'';
                if(raw&&raw!=='-')try{node.value=sign+formatMoneyInput(cents(sign?raw.slice(1):raw));}catch(_){}
                previous=node.value;
            };
            const check=()=>{
                let message='';
                if(node.value.trim()!=='')try{
                    const negative=node.value.trim().startsWith('-'),signed=['opening','expected_closing','markup','markup_bps','markup_preview'].includes(name);
                    if(negative&&!signed)throw Error();
                    const amount=cents(negative?node.value.trim().slice(1):node.value);
                    if(props.min!==undefined&&amount<cents(props.min))throw Error();
                }catch(_){message='Confira o valor e use até duas casas decimais, como 1.250,50.';}
                node.setCustomValidity(message);
                if(touched){node.setAttribute('aria-invalid',String(Boolean(message)));let hint=node.parentElement?.querySelector('.aerp-input-error');if(!hint&&message){hint=el('span',{class:'aerp-input-error',role:'status'});node.after(hint);}if(hint){hint.textContent=message;hint.hidden=!message;}}
                return !message;
            };
            if(isMoney)normalize();
            node.addEventListener('input',event=>{
                if(event.isComposing)return;
                if(isMoney)groupMoneyInput(node,event,previous);
                previous=node.value;check();
            });
            node.addEventListener('blur',()=>{touched=true;if(/^[+-]?[\d.]+,$/.test(node.value))node.value=node.value.slice(0,-1);if(check())normalize();});
            node.addEventListener('invalid',()=>{touched=true;check();});
        }
        return node;
    };
    const helpIcon = (label, explanation) => el('span', { class: 'aerp-help', tabindex: '0', role: 'note', title: explanation, 'data-help': explanation, 'aria-label': label + ': ' + explanation }, '?');
    const fieldIcon=label=>{
        const name=String(label).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const rules=[[/data|prazo|vencimento|competencia|dia/,'clock'],[/valor|preco|saldo|custo|juros|multa|desconto/,'cash'],[/banco|conta|instituicao/,'bank'],[/cliente|fornecedor|pessoa|nome|responsavel|cargo/,'customers'],[/quantidade|estoque|produto|sku|barras/,'products'],[/email|e-mail/,'mail'],[/endereco|cep|cidade|pais/,'company'],[/observacao|descricao|motivo|nota/,'note'],[/senha|acesso|permissao|confirm/,'lock'],[/centro|categoria|operacao/,'company']];
        return rules.find(([pattern])=>pattern.test(name))?.[1]||'edit';
    };
    const field = (label, control, wide = false, help = '') => {
        const tooltip = help && typeof help === 'object' ? help.tooltip : '';
        if (control.matches('input, select, textarea')) {
            if (!control.hasAttribute('aria-label')) control.setAttribute('aria-label', label);
            if (tooltip) control.setAttribute('aria-description', tooltip);
        }
        const native=control.matches('input,select,textarea');
        if(!native){const inputs=control.querySelectorAll('input:not([type=hidden]),select,textarea');if(inputs.length===1&&!inputs[0].hasAttribute('aria-label'))inputs[0].setAttribute('aria-label',label);}
        return el(native?'label':'div', { class: 'aerp-field' + (wide ? ' aerp-wide' : ''),...(!native?{role:'group','aria-label':label}:{}) }, el('span', { class: 'aerp-field-label' }, label, tooltip ? helpIcon(label, tooltip) : null), control, typeof help === 'string' && help ? el('small', {}, help) : null);
    };
    const select = (name, options, selected = '') => {
        const node = el('select', { name }, options.map(([value, label]) => el('option', { value }, label)));
        // Keep the native first choice when no empty option or selection was supplied.
        if (selected !== '' || options.some(([value]) => String(value) === '')) node.value = String(selected ?? '');
        return node;
    };
    function icon(name) {
        const paths = {
            pause:['M8 5v14','M16 5v14'],play:['M7 4l13 8-13 8z'],
            copy:['M9 9h12v12H9z','M5 15H3V3h12v2'],
            recipes:['M5 3h14v18H5z','M9 7h6','M9 11h6','M9 15h3','M3 7h3','M3 11h3','M3 15h3'],
            bell:['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9','M10 21h4'],
            chat:['M21 11a8 8 0 0 1-8 8H7l-4 3V11a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z','M8 10h8','M8 14h5'],
            eye:['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z','M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'],
            dashboard: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h7v7h-7z'],
            products: ['M21 8l-9 5-9-5', 'M3 8l9-5 9 5v10l-9 5-9-5z', 'M12 13v10'],
            moneyIn:['M4 14h16v7H4z','M12 3v8','M8 7l4 4 4-4'],
            moneyOut:['M4 14h16v7H4z','M12 11V3','M8 7l4-4 4 4'],
            split:['M12 20v-7','M12 13c0-4-4-6-8-6','M12 13c0-4 4-6 8-6','M7 4L4 7l3 3','M17 4l3 3-3 3'],
            layers:['M12 3 2 8l10 5 10-5-10-5z','M2 12l10 5 10-5','M2 16l10 5 10-5'],
            customers: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'M22 21v-2a4 4 0 0 0-3-3.87'],
            purchases: ['M3 7h18v14H3z', 'M8 7V3h8v4', 'M3 12h18'],
            companyBuilding:['M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z','M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01'],
            moon:['M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z'],
            sun:['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z','M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19'],
            company:['M4 21V3h12v18','M16 9h4v12','M2 21h20','M8 7h4','M8 11h4','M8 15h4'],bank:['M3 9l9-6 9 6H3z','M5 10v8','M10 10v8','M15 10v8','M20 10v8','M2 21h20'],card:['M3 5h18v14H3z','M3 10h18','M6 15h4'],
            stock: ['M3 12h18', 'M3 5h18v14H3z', 'M8 8h1', 'M8 15h1'],
            orders: ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6', 'M9 12h6'],
            cash: ['M3 5h18v14H3z', 'M3 9h18', 'M16 14h2'],
            pdv: ['M3 3h18v12H3z', 'M7 21h10', 'M12 15v6'],
            reports: ['M4 20V10', 'M10 20V4', 'M16 20v-8', 'M22 20H2'],
            audit: ['M12 3l8 4v6c0 5-8 8-8 8s-8-3-8-8V7z', 'M9 12l2 2 4-4'],
            menu: ['M3 6h18', 'M3 12h18', 'M3 18h18'],
            info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18','M12 11v6','M12 7h.01'],
            undo:['M8 4L3 9l5 5','M3 9h11a7 7 0 0 1 0 14'],archive:['M3 4h18v5H3z','M5 9v12h14V9','M10 13h4'],refresh: ['M20 7v5h-5','M4 17v-5h5','M5 8a7 7 0 0 1 12-3l3 7','M19 16a7 7 0 0 1-12 3l-3-7'],
            close: ['M6 6l12 12', 'M18 6L6 18'],
            download:['M12 3v12','M7 10l5 5 5-5','M4 17v4h16v-4'],plus: ['M12 5v14', 'M5 12h14'],arrow:['M5 12h13','M14 8l4 4-4 4'],chevron:['M7.5 10l4.5 4.5 4.5-4.5'],next:['M10 7.5l4.5 4.5-4.5 4.5'],edit:['M4 7h16','M4 17h16','M8 4v6','M16 14v6'],pencil:['M14 5l5 5','M4 20l5-1L20 8a2 2 0 0 0-4-4L5 15z'],more:['M4 11h1v2H4z','M11 11h1v2h-1z','M18 11h1v2h-1z'],
            link:['M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 1 0-5.7-5.6L12 6','M14 11a4 4 0 0 0-6-.5l-4 4a4 4 0 1 0 5.7 5.6L12 18'],lock:['M5 10h14v11H5z','M8 10V6a4 4 0 0 1 8 0v4'],note:['M4 4h16v12H9l-5 4z','M8 8h8','M8 12h6'],check:['M5 12l4 4L19 6'],clock:['M12 8v4l3 2','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18'],trash:['M4 7h16','M9 7V4h6v3','M6 7l1 13h10l1-13','M10 11v5','M14 11v5'],archive:['M3 4h18v4H3z','M5 8v12h14V8','M9 12h6'],settings:['M4 7h16','M4 17h16','M8 4v6','M16 14v6'],vendors:['M3 7h12v12H3z','M15 11h4l3 4v4h-7','M7 19a2 2 0 1 0 0 4 2 2 0 0 0 0-4','M18 19a2 2 0 1 0 0 4 2 2 0 0 0 0-4'],team:['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2','M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8','M20 8v6','M17 11h6'],pdv_panel:['M3 3h7v7H3z','M14 3h7v7h-7z','M3 14h7v7H3z','M14 14h7v7h-7z'],
            mail:['M3 5h18v14H3z','M3 5l9 7 9-7'],radar:['M12 3a9 9 0 1 0 9 9','M12 7a5 5 0 1 0 5 5','M12 12l8-8','M12 12h.01'],search:['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14','M15 15l6 6'],barcode:['M3 4v4','M3 16v4h4','M17 20h4v-4','M17 4h4v4','M7 8v8','M10 8v8','M14 8v8','M17 8v8'],expand:['M3 9V3h6','M15 3h6v6','M21 15v6h-6','M9 21H3v-6'],wifi:['M3 8a15 15 0 0 1 18 0','M6 12a10 10 0 0 1 12 0','M9 16a5 5 0 0 1 6 0','M12 20h.01'],keyboard:['M2 5h20v14H2z','M6 9h.01','M10 9h.01','M14 9h.01','M18 9h.01','M6 13h.01','M10 13h.01','M14 13h.01','M18 13h.01','M8 16h8'],receipt:['M6 3h12v18l-3-2-3 2-3-2-3 2z','M9 8h6','M9 12h6'],save:['M4 3h13l4 4v14H3V3z','M7 3v6h10V3','M7 21v-8h10v8'],
        };
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', 'data-icon':name }).forEach(([k, v]) => svg.setAttribute(k, v));
        (paths[name] || paths.dashboard).forEach(d => { const path = document.createElementNS(svg.namespaceURI, 'path'); path.setAttribute('d', d); svg.append(path); });
        return svg;
    }
    const cueTones=new Set(['brand','catalog','people','buying','income','outgoing','bank','fiscal','insight','neutral']);
    function cue(symbol,tone='brand'){
        return el('span',{class:'aerp-cue','data-tone':cueTones.has(tone)?tone:'neutral','aria-hidden':'true'},icon(symbol));
    }
    const viewCues={
        dashboard:['dashboard','brand'],orders:['orders','brand'],quotes:['receipt','brand'],customers:['customers','people'],
        products:['products','catalog'],categories:['layers','catalog'],recipes:['recipes','catalog'],stock_losses:['stock','catalog'],stock_counts:['stock','catalog'],
        replenishment:['stock','buying'],vendors:['vendors','buying'],carriers:['vendors','buying'],purchase_orders:['purchases','buying'],purchases:['purchases','buying'],
        payables:['moneyOut','outgoing'],receivables:['moneyIn','income'],financial_activity:['cash','bank'],bank_reconciliation:['link','bank'],
        financial_accounts:['bank','bank'],card_terminals:['card','bank'],company_cards:['card','bank'],finance_overview:['dashboard','bank'],finance_flow:['reports','bank'],
        reports:['reports','insight'],report_analysis:['reports','insight'],financial_categories:['layers','bank'],financial_centers:['split','bank'],
        payroll:['team','people'],team:['team','people'],loans:['bank','bank'],investments:['reports','income'],consortia:['company','bank'],
        properties:['company','catalog'],contracts:['receipt','fiscal'],cash:['cash','income'],pdv:['pdv','brand'],settings:['settings','neutral']
    };
    const viewCue=id=>cue(...(Object.hasOwn(viewCues,id)?viewCues[id]:['search','neutral']));
    function requestKey() {
        if (crypto.randomUUID) return crypto.randomUUID();
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    }
    function choices(name,options,selected){
        const hidden=input(name,selected,'hidden'),group=el('div',{class:'aerp-choice-group',role:'radiogroup','aria-label':({availability:'Disponibilidade',track_stock:'Controle de estoque',status:'Publicação'})[name] || name},hidden);
        options.forEach(([value,label,iconId,color])=>{const node=button(el('span',{class:'aerp-button-content'},icon(iconId),label),()=>{hidden.value=String(value);sync();group.dispatchEvent(new Event('change',{bubbles:true}));},'aerp-choice is-'+(color || 'neutral'),{role:'radio','data-value':value});group.append(node);});
        const sync=()=>group.querySelectorAll('[role="radio"]').forEach(node=>{const active=node.dataset.value===hidden.value;node.classList.toggle('is-selected',active);node.setAttribute('aria-checked',String(active));node.tabIndex=active ? 0 : -1;});
        Object.defineProperty(group,'value',{get:()=>hidden.value,set:value=>{hidden.value=String(value ?? '');sync();}});
        group.addEventListener('keydown',event=>{if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(event.key))return;event.preventDefault();const nodes=[...group.querySelectorAll('[role="radio"]')];let next=(nodes.indexOf(document.activeElement)+(event.key==='ArrowRight' || event.key==='ArrowDown' ? 1 : -1)+nodes.length)%nodes.length;nodes[next].click();nodes[next].focus();});sync();return group;
    }
    // Presentation only: every read and write still revalidates access on the server.
    function segmented(options,value,onChange,label,extraClass='') {
        const group=el('div',{class:'aerp-segmented '+extraClass,role:'group','aria-label':label},el('span',{class:'aerp-segmented-thumb','aria-hidden':'true'}));
        group.style.setProperty('--segments',String(options.length));
        let selected=String(value),drag=null,suppress=false;
        const sync=()=>{
            const index=options.findIndex(([id])=>String(id)===selected);
            group.style.setProperty('--selected',String(Math.max(0,index)));
            group.querySelectorAll('button').forEach((node,position)=>{
                const active=position===index;
                node.setAttribute('aria-pressed',String(active));
                node.tabIndex=position===Math.max(0,index)?0:-1;
            });
        };
        const choose=next=>{next=String(next);if(next===selected||!options.some(([id])=>String(id)===next))return;selected=next;sync();return onChange(next);};
        // Reads can be cancelled by a newer choice; keep focus and navigation available while loading.
        for(const [id,text] of options)group.append(button(text,()=>{const result=choose(id);if(result?.then)result.catch(error=>{if(error.name!=='AbortError')toast(error.message,true);});},'aerp-segmented-option',{'data-value':String(id)}));
        group.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const index=options.findIndex(([id])=>String(id)===selected),next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowRight'?1:-1)+options.length)%options.length;group.querySelectorAll('button')[next].focus();group.querySelectorAll('button')[next].click();});
        group.addEventListener('pointerdown',event=>{if(event.button===0&&event.isPrimary)drag={id:event.pointerId,x:event.clientX,y:event.clientY,active:false};});
        group.addEventListener('pointermove',event=>{if(drag?.id!==event.pointerId)return;const dx=Math.abs(event.clientX-drag.x),dy=Math.abs(event.clientY-drag.y);if(dy>dx&&!drag.active){drag=null;return;}if(dx>12){drag.active=true;group.setPointerCapture(event.pointerId);}});
        group.addEventListener('pointerup',event=>{if(drag?.id!==event.pointerId)return;const moved=drag.active;drag=null;if(!moved)return;suppress=true;setTimeout(()=>suppress=false,0);const rect=group.getBoundingClientRect(),index=Math.max(0,Math.min(options.length-1,Math.floor((event.clientX-rect.left)/rect.width*options.length)));group.querySelectorAll('button')[index].click();});
        group.addEventListener('pointercancel',()=>drag=null);group.addEventListener('lostpointercapture',()=>drag=null);
        group.addEventListener('click',event=>{if(suppress&&event.isTrusted){event.preventDefault();event.stopImmediatePropagation();}},true);
        group.setValue=next=>{selected=String(next);sync();};sync();return group;
    }
    async function api(path, method = 'GET', payload, file = false, options = {}) {
        if (companyChanging && !['session/company','session','companies'].includes(path)) throw new DOMException('Empresa em alteração.', 'AbortError');
        const url = new URL(String(cfg.root), location.href);
        if (url.origin !== location.origin) throw new Error('Não foi possível conectar ao painel.');
        const queryAt = path.indexOf('?'); const resource = (queryAt < 0 ? path : path.slice(0, queryAt)).replace(/^\/+/, '');
        if (url.searchParams.has('rest_route')) url.searchParams.set('rest_route', url.searchParams.get('rest_route').replace(/\/+$/, '') + '/' + resource);
        else url.pathname = url.pathname.replace(/\/+$/, '') + '/' + resource;
        if (queryAt >= 0) new URLSearchParams(path.slice(queryAt + 1)).forEach((value, key) => url.searchParams.set(key, value));
        const headers = { 'X-WP-Nonce': cfg.nonce, Accept: 'application/json' };
        const companyId = state.session?.company?.id || cfg.company?.id;
        if (companyId) headers['X-AERP-Company'] = String(companyId);
        // Only assistant confirmation commits. Fixed POST previews keep their
        // context and proposed data out of the mutation retry map.
        const sensitive=false;
        const mutation = method !== 'GET' && !sensitive && !(method === 'POST' && ['me/release','report-composition','shipping/quote','contacts/company-lookup','quick-records','quotes/preview','sales/preview','products/suggestions','contacts/suggestions','contacts/lookup','company/lookup','assistant/diagnostic','assistant/health','assistant/context','assistant/products','assistant/propose','assistant/message','assistant/research','assistant/history','assistant/threads','assistant/ncm','assistant/ncm-lookup'].includes(resource));
        const sendsBody = method !== 'GET';
        const requestContext = contextGeneration;
        // Cancellation is for reads only: a write may have committed on the server.
        const controller = mutation || sensitive ? null : new AbortController();
        const abort = () => controller?.abort();
        if (controller) {
            pendingReads.add(controller);
            if (options.signal?.aborted) controller.abort();
            else options.signal?.addEventListener('abort', abort, { once: true });
        }
        const checkContext = () => {
            if (requestContext !== contextGeneration || controller?.signal.aborted) {
                const error = new DOMException('Carregamento cancelado.', 'AbortError');
                if (mutation) error.retryable = true;
                throw error;
            }
        };
        const serialized = payload === undefined ? '' : JSON.stringify(payload);
        // Large upload/XML bodies need a small retry-map key, not retained copies of the file in RAM.
        const attemptPayload=mutation&&(serialized.length>65536||resource==='payments/pix')&&crypto.subtle ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(serialized))),byte=>byte.toString(16).padStart(2,'0')).join('') : serialized;
        checkContext();
        const attempt = mutation ? method + ':' + path + ':' + attemptPayload : '';
        if (mutation) {
            if (options.idempotencyKey && !/^[A-Za-z0-9][A-Za-z0-9._:-]{15,63}$/.test(options.idempotencyKey)) throw new Error('Chave de envio inválida.');
            if (!options.idempotencyKey && !attempts.has(attempt)) attempts.set(attempt, requestKey());
            headers['Idempotency-Key'] = options.idempotencyKey || attempts.get(attempt);
        }
        if (sendsBody) headers['Content-Type'] = 'application/json';
        if (mutation) ++pendingWrites;
        try {
        let response;
        try { response = await fetch(url.href, { method, headers, credentials: 'same-origin', cache: 'no-store', signal: controller?.signal, body: sendsBody && payload !== undefined ? serialized : undefined }); }
        catch (error) { checkContext(); if (error.name === 'AbortError') throw error; window.dispatchEvent(new CustomEvent('aerp:connection',{detail:{connected:false}})); const failure = new Error(mutation ? 'A conexão falhou. Tente confirmar o envio novamente.' : 'A conexão falhou. Tente carregar novamente.'); failure.retryable = mutation; failure.network = true; throw failure; }
        checkContext();
        window.dispatchEvent(new CustomEvent('aerp:connection',{detail:{connected:true}}));
        let data;
        if (file && response.ok) { const blob = await response.blob(); checkContext(); return blob; }
        try { data = await response.json(); } catch (_) { checkContext(); const failure = new Error(mutation ? 'A resposta não pôde ser confirmada. Tente novamente com o mesmo envio.' : 'Não foi possível ler a resposta. Tente carregar novamente.'); failure.retryable = mutation; throw failure; }
        checkContext();
        if (!response.ok) {
            const assistantFailure=resource.startsWith('assistant/')&&/^aerp_(?:assistant_provider_(?:unconfigured|busy|unavailable|timeout|invalid|endpoint|authorization|bindings|protocol|model)|ncm_reference|assistant_ncm|assistant_unavailable|assistant_storage|budget_unavailable|ncm_budget)$/.test(String(data.code))&&typeof data.message==='string'&&data.message.length<=400;
            const commerceFailure=data.code==='aerp_commerce_unavailable'&&(['orders','orders/summary','quotes/preview','quotes'].includes(resource)||/^quotes\/[0-9]+$/.test(resource));
            const assistantOperation=/^assistant\/(?:status|message|research|ncm|ncm-lookup|diagnostic|health|threads|history|context|products|propose|confirm)$/.test(resource);
            const publicMessage=response.status>=500?(assistantFailure?data.message:assistantOperation?'Não foi possível concluir esta etapa da Hera. Verifique o diagnóstico da conexão.':(resource==='quotes/preview'?'Não foi possível conferir os preços. Tente atualizar a prévia.':mutation?'Não foi possível confirmar a operação. Tente novamente com o mesmo envio.':'Não foi possível carregar os dados. Tente novamente.')):(typeof data.message==='string'&&data.message.length<=400?data.message:'Não foi possível concluir esta operação.');
            const error = new Error(publicMessage);
            error.code = data.code; error.status = response.status;
            if(resource.startsWith('assistant/')&&/^HERA-[A-Z-]{2,30}$/.test(data.data?.diagnostic_code||''))error.diagnosticCode=data.data.diagnostic_code;
            if(assistantOperation&&response.status>=500){
                error.diagnosticCode=error.diagnosticCode||'HERA-HTTP';
                const version=/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(cfg.version)?cfg.version:'indisponível';
                // Fixed operation/status/reference only. No body, identity, URL,
                // cookie, prompt or response text is retained for support.
                error.assistantContext='Avante ERP '+version+' · '+resource+' · HTTP '+response.status+' · '+error.diagnosticCode;
            }
            const retryAfter=response.headers.get('Retry-After');
            if(retryAfter){const seconds=/^\d+$/.test(retryAfter)?Number(retryAfter):Math.ceil((Date.parse(retryAfter)-Date.now())/1000);if(Number.isFinite(seconds)&&seconds>0)error.retryAfter=Math.min(3600000,seconds*1000);}
            if ((data.code === 'aerp_onboarding_load'||commerceFailure) && /^[A-F0-9]{12}$/.test(data.data?.support_reference || '')) {
                error.supportReference = data.data.support_reference;
                error.supportRecorded = typeof data.data.support_recorded === 'boolean' ? data.data.support_recorded : null;
            }
            error.retryable = mutation && response.status >= 500;
            if (mutation && response.status < 500) attempts.delete(attempt);
            if (response.status === 401 || response.status === 403 || (response.status === 409 && /company|context/.test(String(data.code)))) {
                clearSensitiveState();
                if (response.status === 401 || response.status === 403 || /company|context/.test(String(data.code))) {
                    workspaceState?.clear();state.session = null; ++state.token;
                    root.querySelectorAll('dialog').forEach(dialog => { dialog.close(); dialog.remove(); });
                    main?.replaceChildren(empty('Confira seu acesso', data.message || 'A sessão ou empresa ativa mudou.', button('Atualizar acesso', () => location.reload())));
                    sidebar?.replaceChildren(); actions?.replaceChildren();
                }
            }
            throw error;
        }
        if (mutation) {attempts.delete(attempt);if(resource!=='notifications/read')queueMicrotask(()=>window.dispatchEvent(new Event('aerp:changed')));}
        return data;
        } finally {
            if (mutation) --pendingWrites;
            if (controller) pendingReads.delete(controller);
            options.signal?.removeEventListener('abort', abort);
        }
    }
    function clearSensitiveState() { groupAssistant?.dispose();groupAssistant=null;groupsModule?.dispose(); renderedView=null; settingsModule?.dispose();workflowModule?.dispose(); main?.querySelectorAll('.aerp-home-calendar,.aerp-stock-cmp').forEach(widget=>widget.dispose());quickCreateModule?.invalidate();quickCreateModule?.dispose();recipesModule?.dispose();notificationsModule?.dispose(); window.AERP_MOTION?.stop();assistantModule?.dispose();guide?.dispose();catalogReview?.dispose();onboardingModule?.dispose();commerceModule?.dispose();++contextGeneration; pendingReads.forEach(controller => controller.abort()); pendingReads.clear(); dashboard?.dispose(); pdv?.dispose(); catalogModule?.dispose();salesModule?.dispose(); reportsModule?.reset?.();financeModule?.reset();operationsModule?.dispose();pdv?.clearDrafts?.(); state.cart = []; state.customer = 0; state.cash = null; state.held = null; }
    // Schedules reads only. The caller owns the fixed endpoint and its rendering guard.
    // One request at a time; nothing survives a session/company generation change.
    function autoRead(task,{valid=()=>true,ready=()=>true,interval=60000,changes=false}={}){
        const generation=contextGeneration,company=state.session?.company?.id;
        let timer=null,stopped=false,running=false,failures=0,due=Date.now()+interval;
        const active=()=>!stopped&&generation===contextGeneration&&company===state.session?.company?.id&&valid();
        const schedule=(delay)=>{clearTimeout(timer);if(active())timer=setTimeout(tick,Math.max(1000,delay));else stop();};
        async function tick(){
            if(!active()){stop();return;}
            if(running)return;
            if(document.hidden||navigator.onLine===false){clearTimeout(timer);timer=null;return;}
            if(pendingWrites||state.busy||!ready()){schedule(10000);return;}
            if(Date.now()<due){schedule(due-Date.now());return;}
            running=true;
            try{await task();failures=0;due=Date.now()+interval+Math.random()*interval*.1;}
            catch(error){if([401,403].includes(error.status)||error.name==='AbortError'){stop();return;}failures=Math.min(failures+1,5);due=Date.now()+Math.max(error.retryAfter||0,Math.min(600000,interval*2**failures));}
            finally{running=false;if(active())schedule(due-Date.now());}
        }
        const wake=()=>{if(!active()){stop();return;}if(document.hidden||navigator.onLine===false){clearTimeout(timer);timer=null;return;}if(!running)schedule(Math.max(1000,due-Date.now()));};
        const changed=()=>{if(failures||running)return;due=Math.min(due,Date.now()+2000);wake();};
        function stop(){if(stopped)return;stopped=true;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);window.removeEventListener('focus',wake);window.removeEventListener('aerp:changed',changed);}
        document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);window.addEventListener('focus',wake);if(changes)window.addEventListener('aerp:changed',changed);
        schedule(interval);return stop;
    }
    const displayError=error=>['TypeError','ReferenceError','SyntaxError'].includes(error?.name)?'Não foi possível apresentar os dados. Atualize a consulta.':(error?.message||'Não foi possível concluir a operação.');
    function toast(message, danger = false) {
        const node = el('div', { class: 'aerp-toast' + (danger ? ' is-error' : ''), role: danger ? 'alert' : 'status' }, message);
        toastBox.append(node); requestAnimationFrame(() => node.classList.add('is-visible'));
        setTimeout(() => { node.classList.remove('is-visible'); setTimeout(() => node.remove(), 300); }, 6500);
    }
    function empty(text, detail = '', action = null) {
        const symbol=({customers:'customers',vendors:'vendors',carriers:'vendors',orders:'orders',quotes:'receipt',contracts:'receipt',payroll:'customers',properties:'company',loans:'bank',financial_accounts:'bank',company_cards:'card',card_terminals:'card',stock_losses:'stock'})[state.view]||'products';
        return el('div', { class: 'aerp-empty','data-symbol':symbol }, el('div', { class: 'aerp-empty-icon' }, icon(symbol)), el('h2', {}, text), detail ? el('p', {}, detail) : null, action);
    }
    function card(label, value, detail = '') { return el('article', { class: 'aerp-card aerp-metric' }, el('span', { class: 'aerp-metric-label' }, label), el('strong', {}, value), detail ? muted(detail) : null); }
    function panel(label, ...children) { return el('section', { class: 'aerp-card aerp-panel' }, label ? el('h2', {}, label) : null, ...children); }
    let previewSequence=0;
    // Presentation only: never fetch, persist, change totals, or hide editable controls.
    function progressiveList(node, { selector=':scope > *', initial=5, step=5, label='registros nesta página' }={}) {
        const items=[...node.querySelectorAll(selector)].filter(item=>!item.hidden);
        if(items.length<=initial||node.querySelector('input,select,textarea,[contenteditable=true],tfoot'))return node;
        const id='aerp-preview-'+(++previewSequence);node.id=node.id||id;
        let visible=initial;
        const counter=el('span',{class:'aerp-preview-count',role:'status','aria-live':'polite','aria-atomic':'true'});
        const more=button('Carregar mais',()=>expand(false),'aerp-preview-more',{'aria-controls':node.id});
        const all=button('Mostrar todos',()=>expand(true),'aerp-preview-all',{'aria-controls':node.id});
        const footer=el('div',{class:'aerp-preview-footer'},el('div',{class:'aerp-preview-actions'},more,all),counter);
        const box=el('div',{class:'aerp-list-preview'},node,footer);
        function update(){
            items.forEach((item,index)=>{const folded=index>=visible;item.hidden=folded;if(folded)item.dataset.previewHidden='1';else delete item.dataset.previewHidden;});
            const complete=visible>=items.length;box.classList.toggle('is-expanded',complete);
            more.hidden=all.hidden=complete;
            counter.textContent=Math.min(visible,items.length)+' de '+items.length+' '+label;
        }
        function expand(everything){
            const before=visible;visible=everything?items.length:Math.min(items.length,visible+step);update();
            // Keep keyboard users at the start of the revealed group; no smooth scroll.
            const first=items[before];if(first){const focus=first.matches('button,a[href]')?first:first.querySelector('button,a[href]');
                if(focus)focus.focus({preventScroll:true});else{first.tabIndex=-1;first.focus({preventScroll:true});}
                items.slice(before,visible).slice(0,5).forEach((item,index)=>window.AERP_MOTION?.appear(item,index*20));
            }
        }
        update();return box;
    }
    function table(headers, rows, options={}) {
        const node=el('div', { class: 'aerp-table-wrap' }, el('table', {role:'table'}, el('thead', {}, el('tr', {role:'row'}, headers.map(label => el('th', { scope: 'col',role:'columnheader' }, label)))), el('tbody', {}, rows.length ? rows.map(row => el('tr', {role:'row'}, row.map((cell,index) => el('td', {role:'cell','data-label':typeof headers[index]==='string'?(headers[index]||'Ações'):''}, cell)))) : el('tr', {}, el('td', { colspan: headers.length, class: 'aerp-table-empty' }, 'Nenhum registro encontrado.')))));
        if(options.groups?.length===headers.length){
            const groups=[];
            for(const label of options.groups){
                const last=groups.at(-1);
                if(last?.label===label)last.length++;
                else groups.push({label,length:1});
            }
            node.classList.add('aerp-kardex-table');
            node.tabIndex=0;
            node.setAttribute('aria-label','Ficha Kardex com rolagem horizontal');
            node.querySelector('thead').prepend(el('tr',{},groups.map(item=>
                el('th',{scope:'colgroup',colspan:item.length,'data-kardex-group':item.label},item.label))));
        }
        if(options.preview)node.classList.add('is-responsive-list');
        node.querySelectorAll('tbody td').forEach(cell=>{if(!cell.children.length&&/^(?:-?R\$\s*[\d.,]+|\d{2}\/\d{2}\/\d{4}(?:,.*)?)$/.test(cell.textContent.trim()))cell.classList.add('aerp-cell-figure');});
        return options.preview?progressiveList(node,{selector:'tbody > tr'}):node;
    }
    function skeleton(kind = 'table', columns = 5, rows = 6) {
        const line = size => el('span', { class: 'aerp-skeleton-line is-' + size });
        const metric = () => el('div', { class: 'aerp-card aerp-skeleton-metric' }, line('label'), line('value'), line('note'));
        const grid = count => el('div', { class: 'aerp-skeleton-metrics has-' + count }, Array.from({ length: count }, metric));
        const plot = () => el('div', { class: 'aerp-card aerp-skeleton-panel' }, line('label'), el('div', { class: 'aerp-skeleton-plot' }));
        const list = () => el('div', { class: 'aerp-skeleton-table' }, Array.from({ length: rows }, () => el('div', { class: 'aerp-skeleton-row', style: 'grid-template-columns: minmax(120px,2fr) repeat(' + Math.max(0, columns - 1) + ',minmax(50px,1fr))' }, Array.from({ length: columns }, () => line('cell')))));
        const content = el('div', { class: 'aerp-skeleton-visual', 'aria-hidden': 'true' });
        if (kind === 'dashboard') content.append(grid(4), grid(5), el('div', { class: 'aerp-skeleton-panels' }, plot(), plot()), el('div', { class: 'aerp-skeleton-panels is-equal' }, list(), list()));
        else if (kind === 'reports') content.append(grid(4), plot(), list());
        else if (kind === 'tiles') content.append(el('div', { class: 'aerp-skeleton-tiles' }, Array.from({ length: 8 }, () => el('div', { class: 'aerp-card aerp-skeleton-tile' }, line('image'), line('label'), line('note'), line('value')))));
        else if (kind === 'pdv') content.append(el('div', { class: 'aerp-skeleton-pos' }, skeleton('tiles'), plot()));
        else content.append(list());
        return el('div', { class: 'aerp-skeleton aerp-skeleton-' + kind, role: 'status', 'aria-label': 'Carregando dados' }, el('span', { class: 'aerp-sr-only' }, 'Carregando dados…'), content);
    }
    function exportCsv(filename, headers, rows) {
        const safe = value => {
            let text = String(value ?? '');
            if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
            return '"' + text.replace(/"/g, '""') + '"';
        };
        const content = '\uFEFF' + [headers, ...rows].map(row => row.map(safe).join(';')).join('\r\n');
        const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
        const link = el('a', { href: url, download: filename + '.csv' }); document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    function modal(label, content, wide = false, anchor = null, sheet = false, variant = '') {
        const focusBefore = document.activeElement;
        const handle={beforeClose:null};
        const dialog = el('dialog', { class: 'aerp-dialog' + (wide ? ' is-wide' : '') + (anchor ? ' aerp-quick-dialog' : sheet ? ' is-avante-sheet' : '') + (variant?' '+variant:''), 'aria-label': label });
        const close = async () => {
            if(handle.beforeClose){
                if(dialog.dataset.closeRequested==='1')return;
                dialog.dataset.closeRequested='1';
                try{if(!await handle.beforeClose())return;}finally{delete dialog.dataset.closeRequested;}
            }
            if (dialog.dataset.busy === '1' || dialog.dataset.pending === '1' || dialog.dataset.closing === '1') return;
            if(dialog.dataset.dirty==='1') {
                let warning=dialog.querySelector('.aerp-unsaved-warning');
                if(!warning){warning=el('div',{class:'aerp-unsaved-warning',role:'status'},el('strong',{},'Há alterações não salvas.'),el('div',{class:'aerp-empty-actions'},button('Continuar editando',()=>{warning.remove();dialog.querySelector('form input,form select,form textarea')?.focus();}),button('Descartar e fechar',()=>{dialog.dataset.dirty='0';close();},'is-danger')));(dialog.querySelector('.aerp-editor-main')||dialog).append(warning);window.AERP_MOTION?.appear(warning);}
                warning.querySelector('button')?.focus();return;
            }
            const finish=()=>{dialog.close();dialog.remove();if(focusBefore?.isConnected)focusBefore.focus();};
            if(window.AERP_MOTION)window.AERP_MOTION.closeDialog(dialog,finish);else finish();
        };
        dialog.append(el('div', { class: 'aerp-dialog-head' }, el('h2', {}, label), button(icon('close'), close, 'aerp-icon-button', { 'aria-label': 'Fechar' })), content);
        dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
        dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close(); } });
        root.append(dialog); dialog.showModal();window.AERP_MOTION?.appear(dialog);
        if (anchor) {
            handle.reposition=()=>{
                if(!dialog.open||!anchor.isConnected)return;
                const r=anchor.getBoundingClientRect(),d=dialog.getBoundingClientRect();
                const {clientWidth,clientHeight}=document.documentElement;
                dialog.style.left=Math.max(10,Math.min(r.left,clientWidth-d.width-10))+'px';
                dialog.style.top=Math.max(10,Math.min(r.bottom+8,clientHeight-d.height-10))+'px';
            };
            handle.reposition();
        }
        return Object.assign(handle,{dialog,close});
    }
    function fileDrop(picker,label,maxBytes) {
        const status=el('small',{role:'status'},'ou arraste o arquivo'),choose=button([icon('plus'),label],()=>picker.click(),'aerp-file-drop-button');
        const zone=el('div',{class:'aerp-file-drop'},choose,picker,status);
        picker.hidden=true;
        const validate=file=>file&&file.size>0&&file.size<=maxBytes;
        picker.addEventListener('change',()=>{
            const file=picker.files?.[0];
            if(file&&!validate(file)){picker.value='';status.textContent='Escolha um arquivo dentro do limite.';return;}
            status.textContent=file?file.name:'ou arraste o arquivo';
        });
        zone.addEventListener('dragover',event=>{
            if(![...event.dataTransfer.types].includes('Files'))return;
            event.preventDefault();event.dataTransfer.dropEffect=picker.disabled?'none':'copy';
            if(!picker.disabled)zone.classList.add('is-dragover');
        });
        zone.addEventListener('dragleave',event=>{if(!zone.contains(event.relatedTarget))zone.classList.remove('is-dragover');});
        zone.addEventListener('drop',event=>{
            event.preventDefault();zone.classList.remove('is-dragover');
            if(picker.disabled)return;
            const files=event.dataTransfer.files;
            if(files.length!==1||!validate(files[0])){status.textContent='Arraste um arquivo dentro do limite.';return;}
            try{
                const transfer=new DataTransfer();transfer.items.add(files[0]);picker.files=transfer.files;
                picker.dispatchEvent(new Event('change',{bubbles:true}));
            }catch(_){status.textContent='Use o botão para escolher o arquivo.';}
        });
        return zone;
    }
    function formModal(label, fields, submit, options = {}) {
        const error = el('p', { class: 'aerp-form-error', role: 'alert', hidden: true });
        const submitButton = el('button', { type: 'submit', class: 'aerp-button is-primary' }, options.submitLabel || 'Salvar');
        const form = el('form', { class: 'aerp-form' }, el('div', { class: 'aerp-fields' }, fields), error, el('div', { class: 'aerp-form-actions' }, submitButton));
        const popup = modal(label, form, options.wide, options.anchor, options.sheet);
        // Ephemeral dirtiness only: no personal data or form bodies in browser storage.
        const formState=()=>JSON.stringify({named:[...new FormData(form)].map(([key,value])=>[key,value instanceof File?[value.name,value.size,value.lastModified]:value]),local:[...form.elements].filter(control=>!control.name&&control.matches('input,select,textarea')).map(control=>[control.type,['checkbox','radio'].includes(control.type)?control.checked:control.type==='file'?[...control.files].map(file=>[file.name,file.size,file.lastModified]):control.value])});
        const initialValues=formState();
        const dirty=()=>{popup.dialog.dataset.dirty=formState()===initialValues?'0':'1';};
        form.addEventListener('input',dirty);form.addEventListener('change',dirty);
        form.querySelector('.aerp-form-actions').prepend(button('Cancelar',popup.close));
        let pendingValues = null;
        form.addEventListener('input',()=>{if(!pendingValues)error.hidden=true;});
        form.addEventListener('submit', async event => {
            event.preventDefault(); if (popup.dialog.dataset.busy === '1') return;
            error.hidden = true; const values = pendingValues || Object.fromEntries(new FormData(form));
            const controls = [...form.querySelectorAll('input, select, textarea, button')],disabledBefore=new Map(controls.map(node=>[node,node.disabled]));
            controls.forEach(node => node.disabled = true); popup.dialog.dataset.busy = '1'; submitButton.textContent = options.pendingLabel || 'Salvando…';
            try { const result=await submit(values); pendingValues = null; popup.dialog.dataset.dirty='0'; popup.dialog.dataset.pending = '0'; popup.dialog.dataset.busy = '0'; popup.close(); if(options.success!==false)toast(options.success || 'Registro salvo.'); if (options.refresh !== false) renderView(); try { await options.onSuccess?.(result); } catch (_) { toast('Registro salvo. Atualize a tela para conferir.'); } }
            catch (failure) { pendingValues = failure.retryable ? values : null; popup.dialog.dataset.pending = pendingValues ? '1' : '0'; error.textContent = failure.message+(failure.supportReference?' Referência: '+failure.supportReference+'.':''); error.hidden = false; options.onError?.(failure); }
            finally { popup.dialog.dataset.busy = '0'; controls.forEach(node => node.disabled = pendingValues ? node !== submitButton : disabledBefore.get(node)); submitButton.textContent = pendingValues ? 'Tentar confirmar' : options.submitLabel || 'Salvar'; }
        });
        return popup;
    }
    async function confirmCommand(label, message, submit, success = 'Operação concluída.') {
        const explanation = el('p', {}, message);
        return formModal(label, [el('div', { class: 'aerp-wide' }, explanation), field('Motivo', input('reason', '', 'text', { required: true, maxlength: 200 }), true)], values => submit(values.reason), { submitLabel: 'Confirmar', success });
    }
    function viewUrl(id) {
        id = canonicalView(id);
        const url = new URL(cfg.dashboard || location.href, location.href);
        const pos = workspace === 'pdv' || id === 'pdv';
        url.pathname = url.pathname.replace(/\/+$/, '') + (pos ? '/pdv' : ''); url.hash = id === 'pdv' ? '' : id;
        if(id==='onboarding'){url.pathname=url.pathname.replace(/\/+$/,'')+'/onboarding';url.hash='';}
        return url.href;
    }
    function navigate(id, updateUrl = true) {
        id = canonicalView(id);
        if(id==='team'&&!state.session?.company){state.view=id;if(updateUrl)history.pushState(null,'',viewUrl(id));main.replaceChildren(teamInvitationView());return;}
        if(state.session?.workspace?.setup_required&&id!=='onboarding'){toast('Conclua a configuração inicial para abrir seu espaço de trabalho.');return;}
        if(state.session?.role==='cashier'&&!['radar','pdv','cash','orders','customers','my_account','team'].includes(id)){toast('Seu acesso está no ponto de venda.');return;}
        if(state.session?.company&&!routeVisible(id)&&!(workspace==='erp'&&['pdv','cash'].includes(id)&&feature('pos')&&can('sale_create'))){
            toast('Esta função está indisponível na empresa ativa.');return;
        }
        if(onboardingModule?.hasDrafts() && id!==state.view && !confirm('Sair sem salvar as alterações desta etapa?')){if(!updateUrl)history.replaceState(null,'',viewUrl(state.view));return;}
        if(pdv?.isScanning?.()){if(!updateUrl)history.replaceState(null,'',viewUrl(state.view));toast('Aguarde a leitura dos códigos.');return;}
        if (state.busy || root.querySelector('dialog[data-busy="1"],dialog[data-pending="1"]')) {if(!updateUrl)history.replaceState(null,'',viewUrl(state.view)); toast('Aguarde a confirmação do envio.'); return; }
        if(root.querySelector('dialog[open][data-dirty="1"]')){root.querySelector('dialog[open][data-dirty="1"] .aerp-dialog-head button')?.click();if(!updateUrl)history.replaceState(null,'',viewUrl(state.view));return;}
        if ((id === 'pdv' || id === 'cash') && workspace === 'erp') { const url=new URL(viewUrl('pdv'));if(id==='cash')url.hash='cash';return switchWorkspace(url.href,'pdv'); }
        root.querySelectorAll('dialog').forEach(dialog=>{dialog.close();dialog.remove();});state.view = id; if (updateUrl) history.pushState(null, '', viewUrl(id));
        closeFinanceNavigation();
        root.classList.remove('is-nav-open'); syncNavigationAria();return renderView();
    }
    function pageLink(label,id,variant=''){
        const link=el('a',{href:viewUrl(id),class:'aerp-page-link '+variant},variant==='aerp-function-link'?viewCue(id):null,el('span',{},label),icon('next'));
        link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey)return;event.preventDefault();navigate(id);});return link;
    }
    async function switchWorkspace(url,target){
        if(pdv?.isScanning?.()){toast('Aguarde a leitura dos códigos.');return;}
        if(state.busy||companyChanging||pendingWrites||root.querySelector('dialog[data-pending="1"],dialog[data-busy="1"]')){toast('Aguarde a confirmação do envio.');return;}
        if((pdv?.hasDrafts?.()||state.cart.length) && !window.confirm('Há vendas em andamento que ainda não foram guardadas. Sair?'))return;
        state.busy=true;
        allowLeave=true;
        try{
            if(transition)await transition.leave(url,target);
            else location.assign(url);
        }catch(error){
            state.busy=false;
            allowLeave=false;
            toast(error.message,true);
        }
    }
    async function categoriesView(){
        const data=await api('catalog/categories');if(!data.items.length)return empty('Organize seu catálogo por categorias','As categorias aparecem ao cadastrar seus produtos.',can('catalog.write')?button([icon('plus'),'Cadastrar produto'],()=>productForm(),'is-primary'):null);return table(['Categoria','Produtos',''],(data.items || []).map(item=>[item.category,number(item.products_count),button(el('span',{class:'aerp-button-content'},'Ver produtos',icon('arrow')),()=>{catalogModule.chooseCategory(item.category);navigate('products');},'aerp-page-link')]));
    }
    let viewEntries=new Map();
    const routeVisible=id=>id==='radar'||(id==='automations'&&can('company_settings'))||(id==='production'&&feature('sales')&&can('quote_read')&&state.session?.experience?.work_orders_enabled===true)||viewEntries.has(id)||id==='team'||id==='my_account'||(id==='onboarding'&&can('company_settings'));
    function findFunction(){
        const search=input('function','','search',{placeholder:'Busque clientes, produtos, pedidos ou telas','aria-label':'Buscar funções e cadastros',autocomplete:'off',maxlength:80});
        const functions=el('div',{class:'aerp-function-results'}),records=el('div',{class:'aerp-function-results','aria-live':'polite'});
        const aliases={recipes:'receita insumo produção ficha técnica',stock_losses:'perda perdas percas avaria quebra vencimento refugo fabricação',carriers:'frete logística entregas melhor envio loggi correios jadlog',payroll:'rh folha funcionário colaborador salário pessoal admissão',consortia:'consórcio carta de crédito grupo cota',fixed_assets:'patrimônio máquina equipamento depreciação bem ativo imobilizado',properties:'patrimônio imóvel veículo iptu ipva',contracts:'contrato documentos vigência',card_terminals:'maquininha repasses adquirente',company_cards:'cartão fatura crédito',investments:'aplicação financeira investimento resgate aporte',financial_categories:'categoria operação financeira plano de contas',financial_centers:'centro de custo rateio',finance_flow:'fluxo caixa previsão',financial_activity:'movimentações entradas saídas transferências',vendors:'fornecedor fornecedores compras parceiros cnpj',purchase_orders:'pedido encomenda compra',orders:'pedido venda vendas',quotes:'orçamento proposta pedido',products:'estoque sku preço código de barras',payables:'contas pagar boleto fornecedor',receivables:'contas receber cobrança',loans:'empréstimo financiamento cédula contrato',bank_reconciliation:'extrato banco conciliação rateio ofx csv',financial_accounts:'banco saldo conta',reports:'dre dfc exportar pdf extrato'};
        const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const labels={purchase_orders:'Pedido de compra',quotes:'Orçamento',orders:'Venda',products:'Produto ou serviço',customers:'Cliente',vendors:'Fornecedor'};
        let timer,read,sequence=0;
        const stop=()=>{clearTimeout(timer);read?.abort();sequence++;};
        const generation=contextGeneration, companyId=state.session?.company?.id;
        const validContext=()=>generation===contextGeneration&&companyId===state.session?.company?.id;
        const popup=modal('Buscar no ERP',el('div',{class:'aerp-function-search'},
            el('div',{class:'aerp-palette-input'},icon('search'),search,el('kbd',{'aria-hidden':'true'},'Esc')),functions,records),false,null,false,'aerp-command-palette');
        const openRecord=async record=>{
            if(!validContext()||!viewEntries.has(record.view))return;
            popup.close();
            try{
                if(state.view!==record.view)await navigate(record.view);
                if(!validContext()||state.view!==record.view)return;
                if(record.view==='purchase_orders')await operationsModule.purchaseDetail(record.id);
                else if(record.view==='quotes')await commerceModule.quoteDetail(record.id);
                else if(record.view==='orders')await showOrder(record.id);
                else if(record.view==='vendors')await vendorDetails(record.id);
                else if(record.view==='products'){
                    const product=await api('products/'+record.id);
                    if(can('product_manage'))await productForm(product);
                    else modal('Catálogo',panel(product.name,el('div',{},el('span',{},product.sku),el('strong',{},money(product.sale_price_cents??product.price_cents)))));
                }else if(record.view==='customers'){
                    if(feature('sales')&&can('order_read'))await catalogReview.history(record.id);
                    else{const result=await api('contacts/lookup','POST',{id:record.id});const selected=result.items?.[0];if(validContext()&&selected)modal('Cliente',el('div',{class:'aerp-order-detail'},el('h3',{},selected.name),muted('O histórico de compras exige acesso às vendas.')));}
                }
            }catch(error){if(error.name!=='AbortError')toast(displayError(error),true);}
        };
        function draw(){
            stop();records.replaceChildren();
            const value=search.value.trim(),terms=normalize(value).split(/\s+/);
            const links=[...viewEntries];
            const matches=links.filter(([id,label])=>terms.every(term=>normalize(label+' '+(aliases[id]||'')).includes(term))).slice(0,value?12:6);
            functions.classList.toggle('aerp-function-shortcuts',!value);
            const quick=[['dashboard','Painel'],['radar','Radar'],['orders','Vendas realizadas'],['quotes','Orçamentos'],['production','Ordens de produção'],['customers','Clientes']].filter(([id])=>routeVisible(id));
            functions.replaceChildren(...(value?[el('strong',{},'Funções'),...matches.map(([id,label])=>pageLink(label,id,'aerp-function-link'))]:quick.map(([id,label])=>pageLink(label,id,'aerp-function-link'))));
            if(!matches.length)functions.append(muted('Nenhuma função encontrada.'));
            if(!links.some(([id])=>Object.hasOwn(labels,id))||(!/^#?[1-9][0-9]{0,17}$/.test(value)&&value.length<2))return;
            const ticket=sequence;
            timer=setTimeout(async()=>{
                if(!popup.dialog.open||!validContext())return;
                read=new AbortController();records.replaceChildren(muted('Buscando cadastros…'));
                try{
                    const data=await api('quick-records','POST',{search:value},false,{signal:read.signal});
                    if(ticket!==sequence||!popup.dialog.open||!validContext())return;
                    records.replaceChildren(el('strong',{},'Cadastros e pedidos'),...data.items.filter(row=>Object.hasOwn(labels,row.view)&&viewEntries.has(row.view)&&Number.isSafeInteger(row.id)&&row.id>0).map(row=>button([viewCue(row.view),el('span',{},row.label,el('small',{class:'aerp-cell-note'},labels[row.view]+(['products','customers','vendors'].includes(row.view)?'':' · #'+row.id))),icon('next')],()=>openRecord(row),'aerp-function-link')));
                    if(records.childElementCount===1)records.append(muted('Nenhum registro encontrado nesta busca.'));
                }catch(error){if(ticket===sequence&&popup.dialog.open&&error.name!=='AbortError')records.replaceChildren(muted(displayError(error)));}
            },240);
        }
        popup.dialog.addEventListener('close',stop,{once:true});
        search.addEventListener('input',draw);
        popup.dialog.addEventListener('keydown',event=>{
            if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
            const matches=[...functions.querySelectorAll('a'),...records.querySelectorAll('button')];
            if(event.key==='Enter'&&document.activeElement===search){
                event.preventDefault();(records.querySelector('button')||matches[0])?.click();return;
            }
            if(!['ArrowDown','ArrowUp'].includes(event.key)||!matches.length)return;
            event.preventDefault();
            const index=matches.indexOf(document.activeElement);
            const next=index<0?(event.key==='ArrowDown'?0:matches.length-1):index+(event.key==='ArrowDown'?1:-1);
            (matches[next]||search).focus();
        });
        draw();search.focus();return popup;
    }
    function shell() {
        quickCreateModule?.dispose();
        notificationsModule?.dispose();
        motionCleanup?.();
        root.replaceChildren();
        viewEntries=new Map();
        motionCleanup=window.AERP_MOTION?.observe(root);
        const menuButton = button(icon('menu'), () => { root.classList.toggle('is-nav-open');syncNavigationAria(); }, 'aerp-icon-button', { 'aria-label': 'Alternar menu', 'aria-controls': 'aerp-navigation', 'aria-expanded': String(navigationExpanded()) });
        root.dataset.workspace = workspace;
        root.dataset.catalogPalette=['blue_violet','teal_purple','neutral'].includes(state.session?.experience?.catalog_palette)?state.session.experience.catalog_palette:'blue_violet';
        const brand = el('a', { class: 'aerp-brand aerp-v3-wordmark', href: workspace === 'pdv' ? viewUrl('pdv') : cfg.dashboard || '#' },
            el('img',{class:'aerp-v3-brand-mark',src:cfg.assets+'brand/avante-v3-mark.svg',width:34,height:27,alt:''}),
            el('strong',{},'vante'),el('small',{},workspace==='pdv'?'PDV':'ERP'));
        brand.setAttribute('aria-label',workspace==='pdv'?'Avante · Ponto de venda':'Avante · Abrir painel');
        const userName=state.session?.user?.account_name || cfg.currentAccountName || state.session?.preferences?.profile?.name || state.session?.user?.name || cfg.userName || 'Usuário';
        const userMenu=el('details',{class:'aerp-user-menu'},el('summary',{'aria-label':'Abrir menu da sua conta'},el('span',{class:'aerp-avatar','aria-hidden':true},userName.slice(0,1)),el('span',{class:'aerp-user-name'},userName),icon('chevron')));
        const themeToggle=button('',()=>{
            const next=themeRoot.dataset.avanteTheme==='dark'?'light':'dark';
            themeRoot.dataset.avanteTheme=next;
            try{localStorage.setItem(themeKey,next);}catch(_){}
            drawThemeToggle();
        },'aerp-account-action aerp-theme-toggle');
        const drawThemeToggle=()=>{
            const dark=themeRoot.dataset.avanteTheme==='dark';
            themeToggle.replaceChildren(el('span',{class:'aerp-button-content'},icon(dark?'sun':'moon'),dark?'Usar modo claro':'Usar modo escuro'));
        };
        drawThemeToggle();
        const accountAction=(label,section,iconId)=>button(el('span',{class:'aerp-button-content'},icon(iconId),label),()=>{userMenu.open=false;return section==='printing'&&printingModule&&feature('pos')?printingModule.open():accountModule.open(section);},'aerp-account-action');
        userMenu.append(el('div',{class:'aerp-account-dropdown'},el('strong',{class:'aerp-user-menu-name'},userName),state.session?.company?button(el('span',{class:'aerp-button-content'},icon('info'),'Primeiros passos'),()=>{userMenu.open=false;guide?.open();},'aerp-account-action'):null,button([icon('team'),'Equipe e convites'],()=>{userMenu.open=false;return navigate('team');},'aerp-account-action'),button(el('span',{class:'aerp-button-content'},icon('customers'),'Minha conta'),()=>{userMenu.open=false;return state.session?.company?navigate('my_account'):openPersonalAccount();},'aerp-account-action'),themeToggle,state.session?.company?accountAction('Perfil nesta empresa','profile','customers'):null,state.session?.company&&feature('finance')&&can('finance_read')?accountAction('Resumo diário por e-mail','digest','reports'):null,state.session?.company&&feature('finance')&&can('finance_read')?accountAction('Resumo ao entrar','alerts','bell'):null,state.session?.company?accountAction('Atalhos do teclado','keyboard','keyboard'):null,state.session?.company&&feature('pos')?accountAction('Impressão','printing','receipt'):null,state.session?.company&&can('company_settings')?button(el('span',{class:'aerp-button-content'},icon('settings'),'Configurações da empresa'),()=>{userMenu.open=false;if(workspace==='pdv')return switchWorkspace(new URL('#settings',cfg.dashboard).href,'erp');return navigate('settings');},'aerp-account-action'):null,el('a',{class:'aerp-signout',href:cfg.logout || '#'},icon('arrow'),'Sair')));
        const user=el('div',{class:'aerp-user'},userMenu);
        const companyNode = state.session?.company ? companyControl() : null;
        sidebar = el('nav', { id: 'aerp-navigation', class: workspace === 'pdv' ? 'aerp-pos-navigation' : 'aerp-sidebar', 'aria-label': workspace === 'pdv' ? 'Áreas do ponto de venda' : 'Navegação principal' });
        const navItems=workspace==='erp'?el('div',{class:'aerp-sidebar-scroll'}):sidebar;
        if(workspace==='erp'){
            sidebar.append(el('div',{class:'aerp-sidebar-panel'},companyNode,navItems));
            sidebar.addEventListener('click',event=>{
                const summary=event.target.closest('summary');
                if(!summary||narrowNavigation.matches||navigationExpanded())return;
                root.classList.remove('is-nav-open');
                syncNavigationAria();
                if(summary.parentElement.matches('.aerp-nav-group')){
                    event.preventDefault();
                    summary.parentElement.open=true;
                }
            });
            sidebar.addEventListener('keydown',event=>{
                if(event.key!=='Escape'||event.defaultPrevented)return;
                if(sidebar.querySelector('.aerp-nav-flyout:not([hidden])')){
                    event.preventDefault();
                    closeFinanceNavigation(true);
                    return;
                }
                if(!narrowNavigation.matches||!navigationExpanded())return;
                event.preventDefault();
                root.classList.remove('is-nav-open');
                syncNavigationAria();
                menuButton.focus();
            });
        }
        const assistantButton=assistantModule?.available()&&!state.session?.workspace?.setup_required?button(el('span',{class:'aerp-button-content'},el('img',{class:'hera-trigger-mark',src:cfg.assets+'brand/hera-orbit.svg',width:23,height:23,alt:'',decoding:'async'}),el('span',{},'Hera')),assistantModule.open,'aerp-assistant-trigger',{'aria-label':'Abrir Hera','aria-haspopup':'dialog'}):null;
        const utilities = el('div', { class: 'aerp-topbar-utilities' }, assistantButton,workspace==='pdv'?companyNode:null,user);
        const topbar = el('header', { class: 'aerp-topbar' }, el('div', { class: 'aerp-topbar-left' }, workspace === 'erp' ? menuButton : null, brand), workspace === 'pdv' ? sidebar : state.session?.company ? button(el('span',{class:'aerp-button-content'},icon('search'),el('span',{class:'aerp-topbar-search-text'},'Clientes, produtos, pedidos ou telas…'),el('kbd',{},'Ctrl K')),findFunction,'aerp-function-trigger',{'aria-label':'Buscar no ERP',title:'Buscar no ERP · Ctrl K'}) : null, utilities);
        brand.addEventListener('click', event => { if(workspace !== 'pdv' || event.ctrlKey || event.metaKey || event.shiftKey)return;event.preventDefault();if(state.view !== 'pdv')navigate('pdv'); });
        user.querySelector('.aerp-signout').addEventListener('click',async event=>{event.preventDefault();if(pdv?.isScanning?.()){toast('Aguarde a leitura dos códigos.');return;}if(state.busy || root.querySelector('dialog[data-pending="1"],dialog[data-busy="1"]')){toast('Aguarde a confirmação do envio.');return;}if(pdv?.hasDrafts?.()&&!window.confirm('Sair e descartar as vendas ainda não guardadas?'))return;try{await pdv?.clearOffline?.();}catch(_){toast('Não foi possível apagar os rascunhos locais. Eles permanecem cifrados.',true);}workspaceState?.clear();allowLeave=true;location.assign(cfg.logout);});
        const backdrop = button('', () => { root.classList.remove('is-nav-open'); syncNavigationAria(); menuButton.focus(); }, 'aerp-backdrop', { 'aria-label': 'Fechar menu', tabindex: '-1' });
        title = el('h1', {}, 'Painel'); actions = el('div', { class: 'aerp-page-actions' }); main = el('div', { class: 'aerp-view', 'aria-live': 'polite' });
        toastBox = el('div', { class: 'aerp-toasts' });
        root.append(...[topbar, workspace === 'erp' ? sidebar : null, workspace === 'erp' ? backdrop : null, el('main', { class: 'aerp-main', id: 'aerp-main', tabindex: '-1' }, el('div', { class: 'aerp-page-head' }, title, actions), main), toastBox].filter(Boolean));
        if (!state.session?.company) return;
        if(Array.isArray(state.session.account_ids)&&can('finance_read')&&['dashboard',...['finance_overview','payables','receivables','finance_flow','card_terminals','company_cards','loans','investments','consortia','properties','contracts','payroll']].includes(state.view)){state.view='bank_reconciliation';history.replaceState(null,'',viewUrl(state.view));}
        notificationsModule?.attach(utilities);
        if(workspace==='erp'&&!state.session?.workspace?.setup_required&&['product_read','stock_manage','finance_read','product_manage','contact_manage','vendor_manage','quote_manage','sale_manual','finance_manage','purchase_manage'].some(can))quickCreateModule?.attach(utilities);
        const entries={radar:['Radar',null,null],automations:['Automações',null,'company_settings'],production:['Ordens de produção','sales','quote_read'],
            replenishment:['Reposição de estoque','purchases','purchase_manage'],expenses:['Despesas avulsas','reports','reports.read'],
            media:['Arquivos da empresa',null,null],dashboard:['Painel','reports','reports.read'],products:['Produtos e serviços','catalog','catalog.read'],categories:['Categorias','catalog','catalog.read'],customers:['Clientes','contacts','contacts.read'],carriers:['Transportadoras','vendors','vendor_read'],vendors:['Fornecedores','vendors','vendor_read'],purchase_orders:['Pedidos de compra','purchases','purchase_manage'],stock_counts:['Contagens de estoque','inventory','stock_count'],purchases:['Recebimentos de compras','purchases','purchases.read'],quotes:['Orçamentos','sales','quote_read'],orders:['Vendas realizadas','sales','sales.read'],cash:['Meu caixa','pos','cash.read'],pdv:['Atendimento','pos','sales.create'],bank_reconciliation:['Conciliação bancária','finance','finance_read'],finance_overview:['Resumo financeiro','finance','finance_read'],financial_activity:['Entradas e saídas','finance','finance_read'],receivables:['Contas a receber','finance','finance_read'],payables:['Contas a pagar','finance','finance_read'],financial_accounts:['Contas e bancos','finance','finance_read'],financial_categories:['Operações financeiras','finance','finance_read'],financial_centers:['Centros de custo','finance','finance_read'],finance_flow:['Fluxo de caixa','finance','finance_read'],reports:['Biblioteca de relatórios','reports','reports.read'],report_analysis:['Análises e gráficos','reports','reports.read'],team:['Equipe',null,'team_manage'],audit:['Histórico de alterações','audit','audit.read'],connectors:['Conectores',null,'company_settings'],extensions:['Extensões',null,'company_settings'],settings:['Configurações',null,'company_settings']
        };
        entries.card_terminals=['Maquininhas e repasses','finance','finance_read'];entries.company_cards=['Cartões da empresa','finance','finance_read'];entries.loans=['Empréstimos','finance','finance_read'];
        entries.recipes=['Receitas','inventory','stock_manage'];
        entries.stock_valuation=['Estoque por custo médio','inventory','product_cost_read'];
        const allowed=id=>{const item=entries[id];return item && (!Array.isArray(state.session?.account_ids)||!['finance_overview','payables','receivables','finance_flow','card_terminals','company_cards','loans','investments','consortia','properties','contracts','payroll'].includes(id)) && (id!=='production'||state.session?.experience?.work_orders_enabled===true) && (id!=='consortia'||state.session?.consortia_available===true) && (!['payroll','contracts'].includes(id)||can('finance_read')) && (id!=='media'||feature('catalog')&&can('product_read')||feature('sales')&&(can('quote_read')||can('order_read'))) && (id!=='recipes'||state.session?.experience?.production_enabled===true&&feature('catalog')&&can('product_read')) && (id!=='stock_losses'||feature('catalog')&&can('product_read')) && (id!=='stock_valuation'||feature('reports')&&can('report_read')&&can('product_read')) && (id!=='expenses'||feature('sales')) && (id!=='dashboard'||financialHome()||['sales','catalog','inventory','customers','pos'].every(feature)&&can('order_all')&&can('product_manage')&&can('cash_all')) && (!item[1]||feature(item[1]))&&(!item[2]||can(item[2]))&&(id!=='pdv'||Boolean(pdv));};
        const navLink=id=>{const link=el('a',{href:viewUrl(id),class:'aerp-nav-link','data-view':id,'data-label-default':entries[id][0]},el('span',{},entries[id][0]));link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey)return;event.preventDefault();navigate(id);});return link;};
        Object.keys(entries).forEach(key=>entries[key][0]=term(key,entries[key][0]));
        entries.contracts=['Contratos','finance','contracts_read'];entries.payroll=['Funcionários e salários','finance','payroll_read'];entries.properties=['Imóveis e veículos','finance','finance_read'];entries.stock_losses=['Registro de percas','inventory','stock_manage'];
        entries.investments=['Aplicações financeiras','finance','finance_read'];entries.consortia=['Consórcios','finance','finance_read'];
        entries.financial_activity[0]=term('financial_activity','Movimentações financeiras');entries.expenses[0]='Despesas avulsas';
        if(financialHome())entries.dashboard=['Painel financeiro','finance','finance_read'];
        const financeSections=[
            ['', ['finance_overview']],
            ['Dia a dia', ['payables','receivables','financial_activity','finance_flow','expenses']],
            ['Bancos e meios', ['financial_accounts','bank_reconciliation','card_terminals','company_cards']],
            ['Patrimônio', ['loans','investments','consortia','properties','contracts']],
            ['Cadastros', ['financial_categories','financial_centers']]
        ];
        const originalGroups=workspace==='pdv' ? [['sale','pdv','Atendimento',['pdv']],['sales','receipt','Vendas',['orders','quotes']],['drawer','cash','Meu caixa',['cash']],['people','customers','Clientes',['customers']]] : [['home','dashboard','Painel',['dashboard','radar']],['sales','orders','Vendas',['orders','quotes','production']],['people','customers','Clientes',['customers']],['catalog','products','Catálogo',['products','recipes','stock_losses','stock_valuation','stock_counts','replenishment','categories']],['vendors','vendors','Fornecedores e frete',['vendors','carriers']],['buying','purchases','Compras',['purchase_orders','purchases']],['finances','bank','Financeiro',financeSections.flatMap(([,items])=>items)],['analysis','reports','Relatórios',['reports','report_analysis']],['users','team','Equipe e controle',['team','payroll','audit']],['company','settings','Configurações',['settings','connectors','extensions','automations','media']]];
        const menu=workspace==='erp'&&Array.isArray(state.session.company_menu)?state.session.company_menu:[];
        const custom=new Map(menu.map(group=>[group.id,group]));
        const sorted=[...new Set([...custom.keys(),...originalGroups.map(([id])=>id)])];
        const groups=sorted.flatMap(key=>{
            const base=originalGroups.find(([id])=>id===key),setting=custom.get(key);
            if(!base||setting?.visible===false)return [];
            const children=new Map((setting?.children||[]).map(item=>[item.id,item]));
            return [[...base.slice(0,3),base[3].filter(id=>children.get(id)?.visible!==false)]];
        });
        for(const [key,,,ids] of groups)for(const id of ids.filter(allowed)){
            const label=custom.get(key)?.children?.find(item=>item.id===id)?.label;
            if(label)entries[id][0]=label;
            viewEntries.set(id,entries[id][0]);
        }
        for(const [key,iconId,originalLabel,ids] of groups){
            const customLabel=custom.get(key)?.label;
            const label=customLabel||(key==='finances'?term('financial_area',originalLabel):key==='home'&&financialHome()?'Painel financeiro':term(key,originalLabel));
            const visible=ids.filter(allowed);if(!visible.length)continue;
            if(visible.length===1 && !['catalog','finances','buying'].includes(key)){
                const id=visible[0],link=navLink(id);
                const display=customLabel||custom.get(key)?.children?.find(item=>item.id===id)?.label||(key==='users'?entries[id][0]:label);
                link.prepend(icon(iconId));link.dataset.labelDefault=display;
                link.querySelector('span').textContent=display;navItems.append(link);continue;
            }
            const open=expandedNav.has(key)||visible.includes(state.view);const summary=el('summary',{},icon(iconId),el('span',{},label),icon('chevron'));const children=el('div',{class:'aerp-nav-children'});
            if(key==='finances'){
                const daily=new Set(['finance_overview','payables','receivables','financial_activity','expenses','financial_accounts']);
                children.append(...visible.filter(id=>daily.has(id)).map(navLink));
                const more=visible.filter(id=>!daily.has(id));
                if(more.length){
                    const panel=el('div',{class:'aerp-nav-flyout',id:'aerp-finance-navigation',hidden:true,'aria-labelledby':'aerp-finance-navigation-title'});
                    const close=button(icon('close'),()=>closeFinanceNavigation(true),'aerp-nav-flyout-close',{'aria-label':'Fechar opções do financeiro'});
                    panel.append(el('header',{},el('div',{},el('small',{},label),el('h2',{id:'aerp-finance-navigation-title'},'Mais do financeiro')),close));
                    const secondary=[['Consultas',['finance_flow','bank_reconciliation']],['Meios de pagamento',['card_terminals','company_cards']],...financeSections.slice(3)];
                    for(const [heading,items] of secondary){
                        const links=items.filter(id=>more.includes(id));
                        if(links.length)panel.append(el('p',{class:'aerp-nav-section'},heading),...links.map(navLink));
                    }
                    const trigger=button([icon('dashboard'),el('span',{},'Mais do financeiro'),icon('arrow')],()=>{
                        if(!panel.hidden){closeFinanceNavigation(true);return;}
                        panel.hidden=false;
                        trigger.setAttribute('aria-expanded','true');
                        (panel.querySelector('[aria-current=page]')||panel.querySelector('[data-view]')||close).focus();
                    },'aerp-nav-more',{'aria-controls':panel.id,'aria-expanded':'false'});
                    children.append(trigger);
                    sidebar.append(panel);
                }
            }else children.append(...visible.map(navLink));
            const group=el('details',{class:'aerp-nav-group',open,'data-nav-group':key},summary,children);
            group.addEventListener('toggle',()=>{
                if(group.open){
                    expandedNav.add(key);
                    if(root.hasAttribute('data-reference-v15')&&workspace==='erp'){
                        for(const other of sidebar.querySelectorAll('.aerp-nav-group[open]'))if(other!==group){other.open=false;expandedNav.delete(other.dataset.navGroup);}
                    }
                }
                else{
                    expandedNav.delete(key);
                    if(key==='finances'&&group.isConnected)closeFinanceNavigation();
                }
            });
            navItems.append(group);
        }
        if(workspace==='erp'){
            for(const [key,,,ids] of groups){for(const node of navItems.children){if(node.dataset.navGroup===key||ids.includes(node.dataset.view))node.dataset.profileGroup=key;}}
        }
        const switchUrl=new URL(cfg.dashboard || location.href);if(workspace==='erp')switchUrl.pathname=switchUrl.pathname.replace(/\/+$/,'')+'/pdv';
        const switchLink=el('a',{class:'aerp-workspace-switch is-to-'+(workspace==='pdv'?'erp':'pdv'),href:switchUrl.href,'data-module-shortcut':workspace==='erp'?'pos':null,title:workspace==='pdv'?'Abrir ERP':'Abrir PDV','aria-label':workspace==='pdv'?'Abrir ERP':'Abrir PDV'},icon(workspace==='pdv'?'dashboard':'pdv'),el('span',{},workspace==='pdv'?'Abrir ERP':'Abrir PDV'),icon('arrow'));
        switchLink.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey)return;event.preventDefault();switchWorkspace(switchUrl.href,workspace==='pdv'?'erp':'pdv');});
        if(workspace==='pdv'&&state.session.role!=='cashier')utilities.prepend(switchLink);
        else sidebar.append(el('div',{class:'aerp-sidebar-foot'},workspace==='erp'?button(el('span',{class:'aerp-button-content'},icon('eye'),el('span',{'data-nav-label':''},'Mostrar tudo')),toggleNavigationProfile,'aerp-nav-show-all',{'aria-pressed':'false'}):null,feature('pos')&&can('sales.create')&&cfg.pdvEnabled?switchLink:null));
        applyNavigationProfile();

    }
    function applyNavigationProfile(){
        if(workspace!=='erp'||!sidebar)return;
        root.dataset.profile=workProfile();
        const custom=state.session?.company_menu||[];
        sidebar.querySelectorAll('[data-label-default]').forEach(link=>{
            const group=custom.find(entry=>entry.id===link.dataset.profileGroup);
            const customLabel=(!link.closest('[data-nav-group]')&&group?.label)||group?.children?.find(item=>item.id===link.dataset.view)?.label;
            link.querySelector('span').textContent=customLabel||term(link.dataset.view,link.dataset.labelDefault);
        });
        const financeHeading=sidebar.querySelector('[data-nav-group=finances]>summary>span');
        if(financeHeading)financeHeading.textContent=custom.find(entry=>entry.id==='finances')?.label||term('financial_area','Financeiro');
        const usage=state.session?.workspace?.usage,all=state.session?.navigation?.hidden?.includes('personalized')||!usage;
        const customizable=['sales','people','catalog','buying','finances','analysis'];let omitted=0;
        sidebar.querySelectorAll('[data-profile-group]').forEach(node=>{
            const selected=!usage||!customizable.includes(node.dataset.profileGroup)||usage.modules.includes(node.dataset.profileGroup);
            if(!selected)omitted++;
            const active=node.dataset.view===state.view||navigationGroupActive(node);
            const show=selected||all||active;
            const target=window.AERP_MOTION?.targetVisible?.(node)??!node.hidden;
            if(target!==show){if(window.AERP_MOTION)window.AERP_MOTION.visible(node,show);else node.hidden=!show;}
            if(active&&node.tagName==='DETAILS')node.open=true;
        });
        const posShortcut=sidebar.querySelector('[data-module-shortcut=pos]');
        if(posShortcut){const omittedPos=workProfile()==='control';if(omittedPos)omitted++;posShortcut.hidden=omittedPos&&!all;}
        const control=sidebar.querySelector('.aerp-nav-show-all');
        if(control){control.hidden=!omitted;control.setAttribute('aria-pressed',String(Boolean(all)));control.title=all?'Voltar ao menu escolhido para sua empresa':'Exibir todas as funções disponíveis no seu acesso';control.querySelector('[data-nav-label]').textContent=all?'Mostrar minhas rotinas':'Mostrar tudo';}
    }
    async function toggleNavigationProfile(){
        if(state.busy||root.querySelector('dialog[data-pending="1"],dialog[data-busy="1"]')){toast('Aguarde a confirmação do envio.');return;}
        const all=!state.session.navigation?.hidden?.includes('personalized');state.busy=true;
        const control=sidebar.querySelector('.aerp-nav-show-all');control.disabled=true;
        try{const result=await api('screen-options','POST',{screen:'navigation',hidden:all?['personalized']:[],per_page:25});state.session.navigation=result;applyNavigationProfile();}
        catch(error){toast(error.message,true);}finally{state.busy=false;if(control.isConnected)control.disabled=false;}
    }
    function teamInvitationView(){return el('section',{class:'aerp-empty aerp-personal-team'},icon('team'),el('h2',{},'Equipe e convites'),muted('Confira a empresa e os acessos antes de aceitar um convite para sua conta.'),el('div',{class:'aerp-empty-actions'},button([icon('mail'),'Aceitar convite'],()=>myAccountModule.acceptInvitation(),'is-primary'),!state.session?.company?button('Voltar às empresas',()=>{history.replaceState(null,'',cfg.dashboard);init();},'is-small'):null));}
    async function openPersonalAccount(){const content=await myAccountModule.render();return modal('Minha conta',content,true);}
    const names = {connectors:'Conectores',extensions:'Extensões',stock_losses:'Registro de percas',radar:'Radar da empresa',automations:'Automações',production:'Ordens de produção', my_account:'Minha conta',payroll:'Funcionários e salários',contracts:'Contratos',properties:'Imóveis e veículos',investments:'Aplicações financeiras',consortia:'Consórcios',card_terminals:'Maquininhas e repasses',company_cards:'Cartões da empresa',carriers:'Transportadoras',loans:'Empréstimos',media:'Arquivos da empresa',replenishment:'Reposição de estoque',expenses:'Despesas avulsas',dashboard: 'Painel', products: 'Produtos e serviços', recipes:'Receitas', stock_valuation:'Estoque por custo médio', customers: 'Clientes', vendors: 'Fornecedores', purchase_orders:'Pedidos de compra',stock_counts:'Contagens de estoque',purchases: 'Recebimentos de compras', quotes:'Orçamentos',orders: 'Vendas realizadas', cash: 'Meu caixa', pdv: 'Atendimento',team:'Equipe',bank_reconciliation:'Conciliação bancária',finance_overview:'Resumo financeiro',financial_activity:'Movimentações financeiras',receivables:'Contas a receber',payables:'Contas a pagar',financial_accounts:'Contas e bancos',financial_categories:'Operações financeiras',financial_centers:'Centros de custo',finance_flow:'Fluxo de caixa',categories:'Categorias', reports: 'Biblioteca de relatórios',report_analysis:'Análises e gráficos', audit: 'Histórico de alterações',settings:'Configurações da empresa',onboarding:'Configurar empresa' };
    async function pdvView(){
        if(!pdv)return empty('PDV indisponível','Peça ao responsável para habilitar o ponto de venda.');
        const content=await pdv.render();
        const catalog=content.querySelector('.aerp-pos-catalog');
        const search=catalog?.querySelector('.aerp-pos-search input[type=search]');
        const cart=content.querySelector('.aerp-cart');
        if(!search||!cart)return content;
        const go=target=>{
            if(pdv.isScanning?.()||state.busy){toast('Aguarde a operação em andamento.');return;}
            target.scrollIntoView({block:'start'});
            const focus=target===catalog?search:cart.querySelector('h2');
            if(focus&&target===cart)focus.tabIndex=-1;
            focus?.focus({preventScroll:true});
        };
        catalog.querySelector('.aerp-pos-catalog-filters')?.after(button(
            el('span',{class:'aerp-button-content'},icon('receipt'),'Ver venda atual'),()=>go(cart),
            'aerp-pos-jump aerp-action-soft',{'data-tone':'bank'}
        ));
        cart.before(el('div',{class:'aerp-pos-mobile-return'},button(
            el('span',{class:'aerp-button-content'},icon('search'),'Voltar aos produtos'),()=>go(catalog),
            'aerp-pos-jump aerp-action-soft',{'data-tone':'catalog'}
        )));
        return content;
    }
    async function renderView() {
        if(renderedView&&main?.isConnected)workspaceState?.set(renderedView,{scroll:window.scrollY});
        applyNavigationProfile();
        quickCreateModule?.clearHome();
        main?.querySelectorAll('.aerp-home-calendar,.aerp-stock-cmp').forEach(widget=>widget.dispose());
        catalogReview?.dispose();onboardingModule?.dispose();commerceModule?.dispose();workflowModule?.dispose();
        dashboard?.dispose();
        pdv?.dispose();
        myAccountModule?.dispose();recipesModule?.dispose();catalogModule?.dispose(); salesModule?.dispose(); reportsModule?.dispose();financeModule?.dispose();operationsModule?.dispose();
        if (!state.session?.company) return;
        if(Array.isArray(state.session.account_ids)&&can('finance_read')&&['dashboard',...['finance_overview','payables','receivables','finance_flow','card_terminals','company_cards','loans','investments','consortia','properties','contracts','payroll']].includes(state.view)){state.view='bank_reconciliation';history.replaceState(null,'',viewUrl(state.view));}
        notificationsModule?.resume(root.querySelector('.aerp-topbar-utilities'));
        root.classList.toggle('is-onboarding',state.view==='onboarding');root.classList.toggle('is-eye-comfort',state.session?.experience?.eye_comfort===true);
        const token = ++state.token;
        main.dataset.previousPage=main.dataset.motionPage||'';
        main.dataset.motionPage=state.view;
        settingsModule?.dispose();window.AERP_MOTION?.cancelTree(main);
        title.textContent = state.session.company_menu?.flatMap(group=>group.children).find(item=>item.id===state.view)?.label||
            term(state.view, names[state.view]) || 'Painel'; actions.replaceChildren();
        document.title=(workspace==='pdv'?'Avante PDV':'Avante')+' · '+title.textContent;
        sidebar.querySelectorAll('[data-nav-group]').forEach(group => {
            const active=navigationGroupActive(group);group.classList.toggle('has-active',active);
            if(state.view!=='dashboard'&&workspace==='erp'&&!active){group.open=false;expandedNav.delete(group.dataset.navGroup);}
        });
        const more=sidebar.querySelector('.aerp-nav-more');
        if(more)more.classList.toggle('has-active',Boolean(sidebar.querySelector('.aerp-nav-flyout [data-view="'+state.view+'"]')));
        sidebar.querySelectorAll('[data-view]').forEach(link => { const active = link.dataset.view === state.view; link.classList.toggle('is-active', active);if(active){const setup=link.closest('.aerp-nav-config');if(setup)setup.open=true;const group=link.closest('[data-nav-group]');if(group){group.open=true;expandedNav.add(group.dataset.navGroup);}} if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
        main.replaceChildren(skeleton(state.view === 'dashboard' ? 'dashboard' : ['reports','report_analysis'].includes(state.view) ? 'reports' : state.view === 'pdv' ? 'pdv' : 'table'));
        const views = {stock_losses:()=>catalogReview.losses(),radar:()=>workflowModule.radar(),automations:()=>workflowModule.automations(),production:()=>workflowModule.production(),my_account:()=>myAccountModule.render(),payroll:()=>financeModule.render(),contracts:()=>financeModule.render(),fixed_assets:()=>financeModule.render(),properties:()=>financeModule.render(),investments:()=>financeModule.render(),consortia:()=>financeModule.render(),media:()=>commerceModule.media(),quotes:()=>commerceModule.quotes(),onboarding:()=>onboardingModule.render(),replenishment:()=>operationsModule.renderReplenishment(),expenses:()=>operationsModule.renderExpenses(),dashboard:async()=>{const [banner,content]=await Promise.all([settingsModule?.onboarding(),dashboardView()]);return el('div',{},banner,content);},connectors:()=>settingsModule.connectors(),extensions:()=>settingsModule.extensions(),settings:()=>settingsModule.render(),purchase_orders:()=>operationsModule.renderPurchaseOrders(),stock_counts:()=>operationsModule.renderCounts(),card_terminals:()=>financeModule.render(),company_cards:()=>financeModule.render(),bank_reconciliation:()=>financeModule.render(),loans:()=>financeModule.render(),finance_overview:()=>financeModule.render(),financial_activity:()=>financeModule.render(),receivables:()=>financeModule.render(),payables:()=>financeModule.render(),financial_accounts:()=>financeModule.render(),financial_categories:()=>financeModule.render(),financial_centers:()=>financeModule.render(),finance_flow:()=>financeModule.render(),categories:categoriesView,team:()=>can('team_manage')?teamModule?.render():teamInvitationView(), recipes:()=>recipesModule.render(), stock_valuation:stockValuationView, products: productsView, customers: () => contactsView('customer'), carriers:()=>contactsView('carrier'),vendors: () => contactsView('vendor'), purchases: purchasesView, orders: ordersView, cash: cashView, pdv: pdvView, reports: reportsView,report_analysis: reportsView, audit: auditView };
        try {
            const content=await (views[state.view]||dashboardView)();
            if(token!==state.token)return;
            main.replaceChildren(content);renderedView=state.view;
            const restore=workspaceState?.get(state.view)?.scroll;
            if(Number.isFinite(restore))requestAnimationFrame(()=>{if(token===state.token)window.scrollTo({top:restore,behavior:'instant'});});
            main.querySelector('.aerp-home-calendar')?.loadMonth();
            main.querySelector('.aerp-stock-cmp')?.loadPosition();
            window.AERP_MOTION?.page(main);
            notificationsModule?.presentWelcome(true);
            guide?.auto();
        }
        catch (error) {
            if (token !== state.token) return;
            if (state.view === 'onboarding') {
                main.replaceChildren(empty('Configuração temporariamente indisponível', 'Não foi possível abrir esta etapa. Tente novamente. Se continuar, informe a referência ao administrador.',
                    el('div',{},error.supportReference ? el('p', {class:'aerp-muted'}, 'Referência: ',el('strong',{},error.supportReference)) : null,
                    error.supportRecorded === false ? el('p',{class:'aerp-muted'},'Não foi possível confirmar o registro do diagnóstico. Informe esta referência ao administrador para consulta na hospedagem.') : null,
                    el('div',{class:'aerp-empty-actions'},button('Tentar novamente',renderView,'is-primary'),button('Atualizar acesso',()=>location.reload()),cfg.logout?el('a',{class:'aerp-button',href:cfg.logout},'Sair'):null))));
            } else main.replaceChildren(empty('Não foi possível carregar', displayError(error), button('Tentar novamente', renderView)));
        }
    }
    function paging(data, load) {
        return el('div', { class: 'aerp-pagination' }, muted(number(data.total || 0) + (Number(data.total)===1?' registro':' registros')), el('div', {}, button('Anterior', () => load(Number(data.page || 1) - 1), '', { disabled: Number(data.page || 1) <= 1 }), el('span', {}, 'Página ' + (data.page || 1)), button('Próxima', () => load(Number(data.page || 1) + 1), '', { disabled: Number(data.page || 1) * Number(data.per_page || 20) >= Number(data.total || 0) })));
    }
    function listView(path, placeholder, build, extra = null, query = '', blank = null) {
        const box = el('div', { class: 'aerp-list-view' }); const results = el('div', { class: 'aerp-async-result' });
        const remembered=workspaceState?.get(state.view)||{};
        const search = input('search', remembered.search||'', 'search', { placeholder, 'aria-label': placeholder, maxlength: 120 });
        const searchable = ['products', 'contacts','purchase-orders'].includes(path);
        const form = el('form', { class: 'aerp-search-row' }, search, el('button', { type: 'submit', class: 'aerp-button' }, 'Buscar'), extra);
        let seq = 0, read = null;
        const viewToken = state.token;
        const load = async (page = 1) => {
            read?.abort(); read = new AbortController();
            workspaceState?.set(state.view,{page,search:search.value});
            const thisSeq = ++seq; results.setAttribute('aria-busy', 'true'); results.replaceChildren(skeleton('table'));
            const params = { page, per_page: 20 }; if (searchable) params.search = search.value.trim();
            try { const data = await api(path + '?' + new URLSearchParams(params) + (query ? '&' + query : ''), 'GET', undefined, false, { signal: read.signal }); if (seq !== thisSeq || viewToken !== state.token) return; const content=blank&&!(data.items||[]).length?empty(blank.title,search.value.trim()?'Nenhum resultado para esta busca.':blank.detail,blank.action):build(data.items || []);if(content.matches?.('.aerp-table-wrap'))content.classList.add('is-responsive-list');results.replaceChildren(content.matches?.('.aerp-table-wrap')?progressiveList(content,{selector:'tbody > tr'}):content, paging(data, load)); }
            catch (error) { if (seq === thisSeq && viewToken === state.token && error.name !== 'AbortError') results.replaceChildren(empty('A consulta falhou', error.message, button('Tentar novamente', () => load(page)))); }
            finally { if (seq === thisSeq) results.removeAttribute('aria-busy'); }
        };
        form.addEventListener('submit', event => { event.preventDefault(); load(); }); if (searchable) box.append(form); box.append(results); return load(remembered.page||1).then(() => box);
    }
    let pickerSequence=0;
    function presetChoice(picker,initialKey='',changed=()=>{}) {
        const choice=select(null,[['','Sem adicional']]);choice.setAttribute('aria-label','Adicional do produto');
        const status=el('p',{class:'aerp-preset-note',role:'status'}),node=el('div',{class:'aerp-preset-choice',hidden:true},field('Adicional e observação',choice),status);
        const generation=contextGeneration;let sequence=0,read=null,waiting=false,failed=false,disposed=false,first=true,options=[];
        const value=()=>{if(waiting||failed)throw new Error('Aguarde a conferência dos adicionais deste produto.');return choice.value?{preset_key:choice.value}:{};};
        const update=async()=>{read?.abort();const seq=++sequence,key=first?initialKey:'';first=false;waiting=false;failed=false;options=[];choice.replaceChildren(el('option',{value:''},'Sem adicional'));node.hidden=true;status.textContent='';const id=Number(picker.value);changed();if(!id)return;waiting=true;read=new AbortController();
            try{const product=await api('products/'+id,'GET',undefined,false,{signal:read.signal});if(disposed||seq!==sequence||generation!==contextGeneration||!node.isConnected)return;options=product.order_presets||[];choice.append(...options.map(p=>el('option',{value:p.key},p.label+' · +'+money(p.amount_cents)+' / un.')));if(key&&!options.some(p=>p.key===key)){failed=true;node.hidden=false;status.textContent='O modelo anterior mudou. Selecione o adicional novamente.';}else{choice.value=key;node.hidden=!options.length;}waiting=false;if(!failed)describe();changed();}
            catch(error){if(disposed||seq!==sequence||generation!==contextGeneration||error.name==='AbortError')return;waiting=false;failed=true;node.hidden=false;status.textContent='Não foi possível conferir os adicionais. Selecione o produto novamente.';changed();}
        };
        function describe(){failed=false;status.textContent=options.find(p=>p.key===choice.value)?.note||'';}
        choice.addEventListener('change',()=>{describe();changed();});picker.addEventListener('change',update);
        const dispose=()=>{disposed=true;++sequence;read?.abort();picker.removeEventListener('change',update);};
        requestAnimationFrame(()=>{if(node.isConnected&&!disposed)update();});return {node,value,dispose};
    }
    function searchPicker(path, query, name, initial, zeroLabel, selected, formatLabel, request=api) {
        const filters=new URLSearchParams(query),kind=filters.get('kind')||'customer',isProduct=path==='products',itemKind=isProduct&&['product','service'].includes(kind)?kind:'all';
        const usage=filters.get('usage'),productScope=isProduct&&['sale','stock_receipt'].includes(usage)?{usage}:{};
        const label=isProduct?'produto':kind==='vendor'?'fornecedor':'cliente',uid='aerp-lookup-'+(++pickerSequence);
        const format=formatLabel||(item=>item.name+(item.sku?' · '+item.sku:''));
        const entries=new Map(initial.map(item=>[String(item.id),item]));
        const missingSelection=Number(selected)>0&&!entries.has(String(selected));
        if(missingSelection)initial=[...initial,{id:Number(selected),name:'Carregando seleção…'}];
        const picker=select(name,[...(zeroLabel?[[0,zeroLabel]]:[]),...initial.map(item=>[item.id,format(item)])],selected||(zeroLabel?0:initial[0]?.id||''));
        picker.hidden=true;picker.tabIndex=-1;picker.setAttribute('aria-hidden','true');
        const search=input(null,'','search',{id:uid,placeholder:isProduct?'Buscar nome, SKU ou código de barras':'Buscar '+label+' por nome, documento ou e-mail',maxlength:100,autocomplete:'off',role:'combobox','aria-label':'Buscar '+label,'aria-autocomplete':'list','aria-expanded':'true','aria-controls':uid+'-list','aria-haspopup':'listbox'});
        const title=el('small',{class:'aerp-suggestion-heading'},'Sugestões recentes'),list=el('div',{id:uid+'-list',class:'aerp-suggestion-list',role:'listbox','aria-label':'Sugestões de '+label}),status=el('small',{class:'aerp-suggestion-status',role:'status','aria-live':'polite'});
        const more=button('Pesquisar nos próximos cadastros',()=>load(true),'aerp-picker-next is-small',{hidden:true});
        const clear=button(icon('close'),()=>{picker.value='0';picker.dispatchEvent(new Event('change'));search.focus();load();},'aerp-icon-button',{'aria-label':'Limpar '+label,hidden:true});
        const panel=el('div',{class:'aerp-suggestions'},title,list,status,more),node=el('div',{class:'aerp-search-picker'},picker,el('div',{class:'aerp-search-picker-control'},icon('search'),search,clear),panel);
        let sequence=0,read=null,timer=null,mountObserver=null,items=[...initial].filter(item=>entries.has(String(item.id))).sort((a,b)=>Number(b.id)-Number(a.id)).slice(0,3),cursor=null,active=-1,disposed=false,knownValue='';
        const token=state.token,generation=contextGeneration;
        const valid=()=>!disposed&&node.isConnected&&token===state.token&&generation===contextGeneration;
        function open(show){panel.hidden=!show;search.setAttribute('aria-expanded',String(show));if(!show){active=-1;search.removeAttribute('aria-activedescendant');}}
        function sync(){const item=entries.get(picker.value);search.value=item?format(item):'';knownValue=search.value;clear.hidden=!item;search.setCustomValidity('');search.removeAttribute('aria-invalid');open(false);}
        function choose(item){if(picker.disabled||search.disabled)return;entries.set(String(item.id),item);if(![...picker.options].some(option=>option.value===String(item.id)))picker.append(el('option',{value:item.id},format(item)));picker.value=String(item.id);picker.dispatchEvent(new Event('change'));search.focus();open(false);}
        function highlight(index){active=index;list.querySelectorAll('[role=option]').forEach((option,i)=>{option.setAttribute('aria-selected',String(i===active));option.classList.toggle('is-active',i===active);});const option=list.children[active];if(option){search.setAttribute('aria-activedescendant',option.id);option.scrollIntoView({block:'nearest'});}}
        function draw(){list.replaceChildren(...items.map((item,i)=>button([el('span',{class:'aerp-suggestion-icon','aria-hidden':'true'},icon(isProduct?'products':kind==='vendor'?'vendors':'customers')),el('span',{class:'aerp-suggestion-content'},el('span',{class:'aerp-suggestion-name'},item.name),item.sku?el('small',{},'SKU '+item.sku):null,item.similar?el('small',{class:'aerp-similar-label'},'Nome semelhante'):null),el('span',{class:'aerp-suggestion-select','aria-hidden':'true'},el('span',{},'Selecionar'),icon('arrow'))],()=>choose(item),'aerp-suggestion',{id:uid+'-option-'+i,role:'option','aria-selected':'false',tabindex:'-1'})));active=-1;search.removeAttribute('aria-activedescendant');}
        async function load(next=false){
            clearTimeout(timer);read?.abort();const seq=++sequence,term=search.value===knownValue&&picker.value!=='0'?'':search.value.trim();
            if(term&&term.length<2){items=[];draw();more.hidden=true;status.textContent='Digite pelo menos dois caracteres.';open(true);return;}
            read=new AbortController();list.setAttribute('aria-busy','true');more.hidden=true;status.textContent='Buscando…';open(true);
            const body={search:term,...productScope,...(!isProduct?{kind}:itemKind!=='all'?{item_kind:itemKind}:{}),...(next&&cursor?{cursor}:{})};
            try{const data=await request(path+'/suggestions','POST',body,false,{signal:read.signal});if(seq!==sequence||!valid())return;
                for(const item of data.items||[])entries.set(String(item.id),item);
                const found=data.items||[];items=next?[...new Map([...items,...found].map(item=>[item.id,item])).values()].slice(-32):found;cursor=data.next_cursor;
                title.textContent=data.mode==='recent'?'Sugestões recentes':'Sugestões para sua busca';draw();more.hidden=!data.has_more;
                status.textContent=items.length?'':data.has_more?'Nenhum resultado neste grupo. Continue a pesquisa.':term?'Nenhum resultado. Confira o nome ou use o código exato.':'Nenhum '+label+' cadastrado.';
            }catch(error){if(seq!==sequence||!valid()||error.name==='AbortError')return;status.textContent=error.message;list.replaceChildren();items=[];more.hidden=false;more.textContent='Tentar novamente';cursor=null;}
            finally{if(seq===sequence){list.removeAttribute('aria-busy');if(cursor)more.textContent='Pesquisar nos próximos cadastros';}}
        }
        search.addEventListener('input',()=>{clearTimeout(timer);++sequence;read?.abort();items=[];draw();more.hidden=true;cursor=null;clear.hidden=!search.value;picker.value='0';search.setCustomValidity(search.value?'Selecione um resultado da pesquisa.':'');search.setAttribute('aria-invalid',String(Boolean(search.value)));status.textContent='Buscando…';open(true);timer=setTimeout(()=>{if(valid())load();},280);picker.dispatchEvent(new Event('change'));});
        // Input changes invalidate the selection without replacing what is being typed.
        picker.addEventListener('change',()=>{if(document.activeElement!==search||entries.has(picker.value))sync();});
        search.addEventListener('focus',()=>{if(!picker.disabled){if(missingSelection&&!entries.has(String(selected))){hydrate();return;}open(true);if(!items.length)load();}});
        search.addEventListener('keydown',event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();open(true);if(items.length)highlight(active<0?(event.key==='ArrowDown'?0:items.length-1):(active+(event.key==='ArrowDown'?1:-1)+items.length)%items.length);}
            else if(event.key==='Enter'&&!panel.hidden){event.preventDefault();if(active>=0&&items[active])choose(items[active]);else if(items.length===1)choose(items[0]);else load();}
            else if(event.key==='Escape'&&!panel.hidden){event.preventDefault();event.stopPropagation();open(false);}
        });
        node.addEventListener('focusout',event=>{if(!node.contains(event.relatedTarget))open(false);});
        const dispose=()=>{disposed=true;++sequence;clearTimeout(timer);read?.abort();mountObserver?.disconnect();entries.clear();items=[];};
        async function hydrate(){const seq=++sequence;read=new AbortController();search.readOnly=true;status.textContent='Conferindo seleção…';try{const data=await request(path+'/suggestions','POST',{selected_id:Number(selected),...productScope,...(!isProduct?{kind}:itemKind!=='all'?{item_kind:itemKind}:{})},false,{signal:read.signal});if(seq!==sequence||!valid())return;const item=data.items?.[0];if(!item||String(item.id)!==String(selected))throw new Error('Seleção indisponível. Escolha novamente.');entries.set(String(item.id),item);picker.options[picker.selectedIndex].textContent=format(item);sync();status.textContent='';}catch(error){if(valid()&&error.name!=='AbortError'){picker.value='0';sync();open(true);status.textContent=error.message;}}finally{search.readOnly=false;}}
        function mounted(){if(disposed||token!==state.token||generation!==contextGeneration){mountObserver?.disconnect();return;}if(!node.isConnected)return;mountObserver?.disconnect();node.closest('dialog')?.addEventListener('close',dispose,{once:true});if(missingSelection)hydrate();else if(document.activeElement===search&&!picker.disabled&&!search.disabled&&!items.length&&!entries.has(picker.value))load();}
        draw();sync();queueMicrotask(()=>{if(node.isConnected)mounted();else{mountObserver=new MutationObserver(mounted);mountObserver.observe(root,{childList:true,subtree:true});}});
        return {select:picker,node,focus:()=>search.focus(),item:()=>entries.get(picker.value),set:item=>{if(valid()&&Number.isSafeInteger(item?.id)&&typeof item.name==='string')choose(item);},dispose};
    }
    function bankSelect(control, code){
        const brand=el('span',{class:'aerp-bank-select-mark','aria-hidden':'true'});
        const draw=()=>{
            const value=code(control.value);
            if(!/^\d{3}$/.test(value||'')){brand.replaceChildren(icon('bank'));return;}
            const logo=el('img',{src:cfg.assets+'banks/'+value+'.png',alt:'',width:28,height:28,decoding:'async'});
            logo.addEventListener('error',()=>{if(brand.contains(logo))brand.replaceChildren(icon('bank'));},{once:true});
            brand.replaceChildren(logo);
        };
        control.addEventListener('change',draw);control.addEventListener('aerp-bank-identity',draw);draw();
        return el('div',{class:'aerp-bank-select'},brand,control);
    }
    function accountSelect(name,accounts,selected='',extra=[]){
        const control=select(name,[...extra,...accounts.map(item=>[item.id,item.name])],selected||extra[0]?.[0]||accounts[0]?.id);
        return bankSelect(control,id=>accounts.find(item=>String(item.id)===id)?.bank_code);
    }
    function remotePicker(path, query, name, initial, zeroLabel = '', selected = '', formatLabel = null, request=api) {
        if(path==='products'||path==='contacts')return searchPicker(path,query,name,initial,zeroLabel,selected,formatLabel,request);
        const choices = new Map();
        const bankCodes=new Map();
        if(path==='finance/accounts')initial.forEach(item=>bankCodes.set(String(item.id),item.bank_code));
        const label = formatLabel || (item => item.name + (item.sku ? ' · ' + item.sku : ''));
        initial.forEach(item => choices.set(String(item.id), label(item)));
        const picker = select(name, [...(zeroLabel ? [[0, zeroLabel]] : []), ...choices], selected || (zeroLabel ? 0 : initial[0]?.id || ''));
        const pickerLabel=path==='products'?'Produto':path==='contacts'?(query.includes('kind=vendor')?'Fornecedor':'Cliente'):path==='finance/accounts'?'Conta':path==='finance/categories'?'Categoria':path==='finance/centers'?'Centro de custo':path==='recipes'?'Receita':'Cadastro';
        picker.setAttribute('aria-label',pickerLabel);
        const search = input(null, '', 'search', { placeholder: path === 'contacts' ? 'E-mail ou documento exato' : (path.startsWith('finance/')||path==='recipes') ? 'Buscar por nome' : 'Nome, SKU ou código de barras', 'aria-label': 'Buscar opção', maxlength: 100 });
        let page = 1; let previousSearch = ''; let loading = false;
        const load = async (next = false) => {
            if (loading) return; loading = true;
            const previous = picker.value; page = next && search.value === previousSearch ? page + 1 : 1; previousSearch = search.value;
            try {
                const data = await request(path + '?' + new URLSearchParams({ page, per_page: path==='recipes'?25:100, search: search.value.trim() }) + (query ? '&' + query : ''));
                if (!next) { const preserved = choices.get(previous); choices.clear(); if (preserved && previous !== '0') choices.set(previous, preserved); }
                (data.items || []).forEach(item => choices.set(String(item.id), label(item)));
                if(path==='finance/accounts'){
                    const previousCode=bankCodes.get(previous);
                    if(!next)bankCodes.clear();
                    if(previousCode)bankCodes.set(previous,previousCode);
                    (data.items||[]).forEach(item=>bankCodes.set(String(item.id),item.bank_code));
                }
                picker.replaceChildren(...[...(zeroLabel ? [[0, zeroLabel]] : []), ...choices].map(([id, text]) => el('option', { value: id }, text)));
                if ([...picker.options].some(option => option.value === previous)) picker.value = previous;
                if(path==='finance/accounts')picker.dispatchEvent(new Event('aerp-bank-identity'));
                more.disabled = Number(data.page) * Number(data.per_page) >= Number(data.total);
                if (!data.items?.length) toast('Nenhum cadastro encontrado nesta consulta.');
            } finally { loading = false; }
        };
        const find = button('Buscar', () => load()); const more = button('Mais', () => load(true), '', { 'aria-label': 'Carregar mais opções', disabled:path==='recipes' });
        search.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); find.click(); } });
        search.setAttribute('aria-label','Buscar '+pickerLabel.toLowerCase());
        const visual=path==='finance/accounts'?bankSelect(picker,id=>bankCodes.get(id)):picker;
        return { select: picker, node: el('div', { class: 'aerp-picker' }, visual,el('details',{class:'aerp-picker-more'},el('summary',{},'Buscar '+pickerLabel.toLowerCase()), el('div', { class: 'aerp-picker-search' }, search, find, more))) };
    }
    function homeCalendar(valid) {
        const current=today();
        let month=current.slice(0,7),monthRead,dayRead,hoverTimer,frame=0,active=null,point;
        const cache=new Map();
        const asDate=value=>new Date(value+'T12:00:00Z');
        const format=new Intl.DateTimeFormat('pt-BR',{dateStyle:'full',timeZone:'UTC'});
        const monthFormat=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
        const grid=el('div',{class:'aerp-calendar-grid','aria-label':'Dias do mês'});
        const preview=el('div',{class:'aerp-calendar-preview',id:'aerp-calendar-hover',role:'tooltip',hidden:true});
        if(typeof preview.showPopover==='function')preview.setAttribute('popover','manual');
        const monthLabel=el('strong',{'aria-live':'polite'});
        const monthStart=()=>asDate(month+'-01');
        const shift=step=>{
            const date=monthStart();
            date.setUTCMonth(date.getUTCMonth()+step);
            if(date.getUTCFullYear()<2000||date.getUTCFullYear()>2099)return;
            month=date.toISOString().slice(0,7);
            return load();
        };
        const previous=button(icon('next'),()=>shift(-1),'is-small',{'aria-label':'Mês anterior'});
        const next=button(icon('next'),()=>shift(1),'is-small',{'aria-label':'Próximo mês'});
        const node=el('section',{class:'aerp-home-calendar','data-avante-enter':''},
            el('header',{},el('div',{class:'aerp-calendar-title'},el('span',{'aria-hidden':'true'},icon('clock')),
                el('div',{},el('h2',{},'Calendário financeiro'),el('p',{},'Vencimentos e movimentos de caixa'))),
                el('div',{class:'aerp-calendar-month'},previous,monthLabel,next)),grid,preview,
            el('footer',{class:'aerp-calendar-legend'},...[
                ['income','Mais entradas'],['expense','Mais saídas'],['mixed','Valores iguais']
            ].map(([tone,label])=>el('span',{'data-tone':tone},el('i',{'aria-hidden':'true'}),label))));
        const query=(day,page,limit,summary=false)=>'finance/calendar?'+new URLSearchParams({
            month:day.slice(0,7),day,page,per_page:limit,...(summary?{summary:1}:{})
        });
        const isId=id=>Number.isSafeInteger(id)&&id>0;
        const destination=row=>Number(row.pending)===1?(row.direction==='income'?'receivables':'payables'):'financial_activity';
        async function openEntry(row,day){
            if(!valid())return;
            const route=destination(row),company=state.session.company.id,pending=Number(row.pending)===1;
            if(!routeVisible(route)||!isId(row.id)||(pending&&!isId(row.title_id)))return;
            if(!pending)return financeModule.openActivity(day,row.id);
            const transition=navigate(route);
            if(!transition)return;
            const target=state.token;
            await transition;
            if(target===state.token&&company===state.session?.company?.id&&state.view===route){
                await financeModule.titleDetail(row.title_id,row.id);
            }
        }
        function lines(data,day,actionable=false){
            if(!data.items.length)return muted('Sem lançamentos nesta data.');
            return el('ul',{class:'aerp-calendar-lines'},data.items.map(row=>{
                const incoming=row.direction==='income',pending=Number(row.pending)===1;
                const label=pending?(incoming?'A receber':'A pagar'):(incoming?'Entrada realizada':'Saída realizada');
                const text=el('span',{class:'aerp-calendar-line-name'},el('strong',{},row.label),
                    el('small',{},label,row.account_name?' · '+row.account_name:''));
                const value=el('b',{},money(row.amount_cents));
                const canOpen=actionable&&isId(row.id)&&(!pending||isId(row.title_id))&&routeVisible(destination(row));
                return el('li',{'data-direction':incoming?'income':'expense'},canOpen?
                    button([text,value,icon('next')],()=>openEntry(row,day),'aerp-calendar-line-link'):
                    el('div',{class:'aerp-calendar-line-static'},text,value));
            }));
        }
        function position(){
            if(frame||preview.hidden||!point)return;
            frame=requestAnimationFrame(()=>{
                frame=0;
                if(preview.hidden||!point)return;
                const {width,height}=preview.getBoundingClientRect();
                const margin=8,offset=15;
                const x=point.x+offset+width<=innerWidth-margin?point.x+offset:point.x-offset-width;
                const y=point.y+offset+height<=innerHeight-margin?point.y+offset:point.y-offset-height;
                preview.style.transform='translate('+Math.max(margin,Math.min(x,innerWidth-width-margin))+
                    'px,'+Math.max(margin,Math.min(y,innerHeight-height-margin))+'px)';
            });
        }
        function dismiss(){
            clearTimeout(hoverTimer);cancelAnimationFrame(frame);frame=0;
            dayRead?.abort();dayRead=null;
            active?.pill.removeAttribute('aria-describedby');active=null;
            if(preview.hasAttribute('popover')&&!preview.hidden)preview.hidePopover();
            preview.hidden=true;preview.replaceChildren();point=null;
        }
        async function previewDay(day,pill){
            if(!valid()||active?.pill!==pill||!node.isConnected)return;
            const paint=data=>{
                preview.replaceChildren(el('h3',{},format.format(asDate(day))),lines(data,day));
                if(data.total>data.items.length)preview.append(muted('Mais '+number(data.total-data.items.length)+' neste dia. Clique para abrir.'));
                position();
            };
            preview.replaceChildren(el('h3',{},format.format(asDate(day))),muted('Consultando o dia…'));
            preview.hidden=false;
            if(preview.hasAttribute('popover'))preview.showPopover();
            pill.setAttribute('aria-describedby',preview.id);
            position();
            const saved=cache.get(day);
            if(saved&&performance.now()-saved.at<20000){paint(saved.data);return;}
            const request=dayRead=new AbortController();
            try{
                const data=await api(query(day,1,4),'GET',undefined,false,{signal:request.signal});
                if(!valid()||request!==dayRead||active?.pill!==pill||!node.isConnected)return;
                cache.set(day,{at:performance.now(),data});paint(data);
            }catch(error){
                if(valid()&&request===dayRead&&active?.pill===pill&&error.name!=='AbortError'){
                    preview.replaceChildren(el('h3',{},format.format(asDate(day))),muted('Clique para consultar este dia.'));
                    position();
                }
            }
        }
        function openDay(day){
            dismiss();
            const body=el('div',{class:'aerp-calendar-dialog'});
            const popup=modal(format.format(asDate(day)),body);
            let read,totals;
            popup.dialog.addEventListener('close',()=>read?.abort(),{once:true});
            function summary(data){
                if(!data)return null;
                const card=(label,value,tone)=>el('div',{'data-tone':tone},el('dt',{},label),
                    el('dd',{},Number.isSafeInteger(value)?money(value):'Indisponível'));
                const hasResult=Object.hasOwn(data,'result_cents');
                return el('section',{class:'aerp-calendar-closing','aria-label':'Resumo do dia'},
                    el('dl',{class:'aerp-calendar-closing-values'},
                        card('Recebimentos',data.received_cents,'income'),
                        card('Pagamentos',data.paid_cents,'expense'),
                        hasResult?card(data.result_cents>0?'Lucro gerencial':data.result_cents<0?'Prejuízo gerencial':'Resultado gerencial',
                            data.result_cents,data.result_cents>0?'income':data.result_cents<0?'expense':'neutral'):null),
                    hasResult&&data.result_cents!==null
                        ?muted(data.classified?'Resultado conforme a DRE do dia, por competência.':'Resultado da DRE por competência. Há valores sem classificação.')
                        :null);
            }
            async function draw(page=1){
                read?.abort();
                const request=read=new AbortController();
                body.replaceChildren(muted('Consultando o dia…'));
                try{
                    const wantsSummary=totals===undefined;
                    const data=await api(query(day,page,20,wantsSummary),'GET',undefined,false,{signal:request.signal});
                    if(valid()&&popup.dialog.open&&read===request){
                        if(wantsSummary)totals=data.summary??null;
                        body.replaceChildren(...[summary(totals),lines(data,day,true)].filter(Boolean));
                        if(data.total>20)body.append(paging(data,draw));
                        window.AERP_MOTION?.appear(body);
                    }
                }catch(error){if(valid()&&popup.dialog.open&&read===request&&error.name!=='AbortError'){
                    body.replaceChildren(muted('Agenda deste dia indisponível.'),button('Tentar novamente',()=>draw(page),'is-small'));
                }}
            }
            void draw();
        }
        async function load(){
            dismiss();cache.clear();monthRead?.abort();
            const request=monthRead=new AbortController();
            monthLabel.textContent=monthFormat.format(monthStart());
            previous.disabled=month==='2000-01';next.disabled=month==='2099-12';
            grid.replaceChildren(muted('Carregando mês…'));
            grid.setAttribute('aria-busy','true');
            try{
                const data=await api('finance/calendar?'+new URLSearchParams({month}),'GET',undefined,false,{signal:request.signal});
                if(!valid()||request!==monthRead||!node.isConnected)return;
                const days=new Map();
                for(const [kind,entries] of [['forecast',data.forecast],['realized',data.realized]]){
                    for(const entry of entries){
                        if(!['income','expense'].includes(entry.direction)||!Number.isSafeInteger(entry.amount_cents)||entry.amount_cents<0)continue;
                        if(!days.has(entry.day))days.set(entry.day,{income:0n,expense:0n,markers:[]});
                        const totals=days.get(entry.day);
                        totals[entry.direction]+=BigInt(entry.amount_cents);
                        totals.markers.push([entry.direction,kind]);
                    }
                }
                const magnitude=totals=>totals.income>totals.expense?totals.income:totals.expense;
                let peak=0n;
                for(const totals of days.values())if(magnitude(totals)>peak)peak=magnitude(totals);
                const start=monthStart(),length=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
                grid.replaceChildren(...['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(name=>el('span',{class:'aerp-calendar-weekday'},name)),
                    ...Array.from({length:start.getUTCDay()},()=>el('span',{'aria-hidden':'true'})));
                for(let i=1;i<=length;i++){
                    const day=month+'-'+String(i).padStart(2,'0'),totals=days.get(day);
                    const tone=!totals?'quiet':totals.income>totals.expense?'income':totals.expense>totals.income?'expense':'mixed';
                    const level=totals&&peak>0n?(magnitude(totals)*3n>=peak*2n?3:magnitude(totals)*3n>=peak?2:1):0;
                    const summary={income:'Mais entradas',expense:'Mais saídas',mixed:'Valores iguais',quiet:'Sem lançamentos'}[tone];
                    const pill=button([el('span',{},i),el('span',{class:'aerp-calendar-dots','aria-hidden':'true'},
                        totals?.markers.map(([direction,kind])=>el('i',{'data-direction':direction,'data-state':kind})))],
                        ()=>openDay(day),'aerp-calendar-day',{'aria-label':format.format(asDate(day))+' · '+summary,
                            'aria-current':day===current?'date':null,'data-tone':tone,'data-intensity':level});
                    const inspect=positionAt=>{
                        dismiss();point=positionAt;active={pill};
                        hoverTimer=setTimeout(()=>void previewDay(day,pill),165);
                    };
                    pill.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')inspect({x:event.clientX,y:event.clientY});});
                    pill.addEventListener('pointermove',event=>{
                        if(event.pointerType==='mouse'&&active?.pill===pill){
                            point={x:event.clientX,y:event.clientY};position();
                        }
                    });
                    pill.addEventListener('pointerleave',()=>{if(active?.pill===pill)dismiss();});
                    pill.addEventListener('focus',()=>{
                        if(!pill.matches(':focus-visible'))return;
                        const rect=pill.getBoundingClientRect();
                        inspect({x:rect.right,y:rect.top});
                    });
                    pill.addEventListener('blur',()=>{if(active?.pill===pill)dismiss();});
                    grid.append(pill);
                }
                window.AERP_MOTION?.stagger(grid.querySelectorAll('.aerp-calendar-day'),{step:9,duration:280});
            }catch(error){if(valid()&&request===monthRead&&node.isConnected&&error.name!=='AbortError'){
                grid.replaceChildren(muted('Calendário indisponível.'),button('Tentar novamente',load,'is-small'));
            }}finally{if(request===monthRead)grid.removeAttribute('aria-busy');}
        }
        const listeners=new AbortController();
        node.loadMonth=()=>{
            if(listeners.signal.aborted)return;
            window.addEventListener('resize',dismiss,{signal:listeners.signal});
            document.addEventListener('scroll',dismiss,{capture:true,passive:true,signal:listeners.signal});
            document.addEventListener('keydown',event=>{if(event.key==='Escape')dismiss();},{signal:listeners.signal});
            void load();
        };
        node.dispose=()=>{listeners.abort();dismiss();cache.clear();monthRead?.abort();};
        return node;
    }
    const greetingSlotKey='avante.dashboard.last-greeting-slot';
    let lastGreetingSlot=-1;
    async function dashboardView() {
        const ticket=state.token,companyId=state.session?.company?.id;
        const valid=()=>ticket===state.token&&companyId===state.session?.company?.id;
        const calendar=feature('finance')&&can('finance_read')?homeCalendar(valid):null;
        const content=await (financialHome()?financeModule.render(calendar):dashboard?dashboard.render(calendar):empty('Painel indisponível','Atualize a página para carregar o painel.'));
        if(calendar&&!content.contains(calendar))content.append(calendar);
        if(ticket!==state.token||companyId!==state.session?.company?.id)return content;
        const label=value=>typeof value==='string'&&!/^(?:null|undefined)?$/i.test(value.trim())?value.trim():'';
        const user=label(state.session?.user?.account_name)||label(cfg.currentAccountName)||label(state.session?.user?.name)||'Responsável';
        const company=label(state.session?.company?.name);
        const handoff=content.classList.contains('aerp-bp-dashboard')||Boolean(content.querySelector('.aerp-finance-home'));
        const firstName=user.split(/\s+/)[0];
        const words=el('span',{'aria-hidden':'true',class:'aerp-greeting-words'});
        const greetingTitle=el('h2',{class:'aerp-greeting-title'},words);
        const intro=el('div',{},greetingTitle,el('p',{class:'aerp-painel-greet'},company));
        let animated=false;
        function greet(mood,animate){
            if(animated||!valid())return;
            const options={
                overdue:['Olá, '+firstName+'. Há pendências a revisar.','Boas-vindas, '+firstName+'. Confira os vencimentos.','Olá, '+firstName+'. Veja as prioridades de hoje.'],
                ahead:['Olá, '+firstName+'. Acompanhe os resultados do período.','Boas-vindas, '+firstName+'. Confira o desempenho da empresa.','Olá, '+firstName+'. Veja a evolução do seu caixa.'],
                neutral:['Olá, '+firstName+'. Seu painel está pronto.','Boas-vindas, '+firstName+'. Confira a agenda de hoje.','Olá, '+firstName+'. Acompanhe a operação da sua empresa.']
            }[mood];
            let previous=lastGreetingSlot;
            try{
                const stored=sessionStorage.getItem(greetingSlotKey);
                if(/^[0-2]$/.test(stored??''))previous=Number(stored);
            }catch(_){}
            const slots=options.map((_,index)=>index).filter(index=>index!==previous);
            const slot=slots[Math.floor(Math.random()*slots.length)],message=options[slot];
            greetingTitle.setAttribute('aria-label',message);
            words.classList.toggle('is-animated',animate);
            words.replaceChildren(...message.split(/\s+/).flatMap((word,index)=>[index?' ':null,el('span',{},word)].filter(Boolean)));
            if(animate){
                animated=true;lastGreetingSlot=slot;
                // Save just the random position. Company, person and financial state stay out of storage.
                try{sessionStorage.setItem(greetingSlotKey,String(slot));}catch(_){}
            }
        }
        if(feature('finance')&&can('finance_read')){
            greet('neutral',false);
            content.querySelector('.aerp-painel-summary')?.addEventListener('aerp-home-finance',event=>greet(event.detail,true),{once:true});
            setTimeout(()=>{
                const mood=content.querySelector('[data-home-mood]')?.dataset.homeMood;
                greet(['overdue','ahead'].includes(mood)?mood:'neutral',true);
            },900);
        }else greet('neutral',true);
        const date=content.querySelector('.aerp-painel-period-meta');
        if(date)intro.lastElementChild.append(company?' · ':'',date);
        const hero=el('section',{class:'aerp-home-hero','aria-label':'Resumo do dia','data-avante-enter':''},
            el('div',{class:'aerp-home-intro'},intro),
            el('div',{class:'aerp-home-hero-actions'},content.querySelector('.aerp-insights-toolbar')));
        const heading=content.querySelector('.aerp-painel-summary');
        const wrap=el('div',{class:'aerp-home aerp-home-062'+(handoff?' aerp-home-handoff':'')},hero,content);
        const slot=wrap.querySelector('[data-home-routines]');
        const report=content.openPeriodReport||content.querySelector('.aerp-finance-home')?.openPeriodReport;
        const shortcuts=slot&&quickCreateModule?.home(wrap.querySelector('[data-home-recent]'),
            typeof report==='function'&&routeVisible('report_analysis')?()=>{if(valid()&&routeVisible('report_analysis'))return report();}:null);
        if(shortcuts)slot.append(shortcuts);
        if(heading){
            heading.classList.add('aerp-home-status-strip');
            intro.append(heading);
        }
        return wrap;
    }
    function stockValuationView(){
        const ticket=state.token,company=state.session.company.id;
        const day=today();
        const at=input('at',day,'date',{required:true,max:day});
        const from=input('from',day.slice(0,8)+'01','date',{required:true,max:day});
        const to=input('to',day,'date',{required:true,max:day});
        const product=remotePicker('products','kind=product','product_id',[],'Todos os produtos');
        const result=el('div',{class:'aerp-async-result','aria-live':'polite'}),container=el('div',{class:'aerp-stock-cmp'});
        const position=field('Posição em',at),start=field('De',from),end=field('Até',to);
        const form=el('form',{class:'aerp-stock-cmp-filters'},field('Produto',product.node),position,start,end);
        const submit=el('button',{type:'submit',class:'aerp-button is-primary'},'Consultar posição');
        let mode='position',read,loaded;
        const exportPdf=button([icon('download'),'Baixar PDF'],async()=>{
            if(!loaded||!valid())return;
            const query=loaded;
            const blob=await api('report-export?'+query+'&format=pdf','GET',undefined,true);
            if(!valid()||query!==loaded)return;
            const url=URL.createObjectURL(blob),link=el('a',{href:url,download:mode==='card'?'ficha-mpm.pdf':'estoque-custo-medio.pdf'});
            document.body.append(link);link.click();link.remove();
            setTimeout(()=>URL.revokeObjectURL(url),3000);
        },'is-small',{disabled:true});
        const valid=()=>container.isConnected&&ticket===state.token&&company===state.session?.company?.id;
        function clear(){read?.abort();read=null;loaded='';exportPdf.disabled=true;}
        function updateMode(){
            const card=mode==='card';
            position.hidden=at.disabled=card;
            start.hidden=end.hidden=from.disabled=to.disabled=!card;
            submit.textContent=card?'Consultar ficha':'Consultar posição';
            submit.disabled=card&&!product.item();
        }
        async function load(){
            clear();
            if(mode==='card'&&!product.item()){
                result.replaceChildren(empty('Selecione um produto','A ficha mostra cada entrada, saída e saldo do período.'));
                return;
            }
            if(!form.reportValidity())return;
            const request=read=new AbortController();
            const query=new URLSearchParams(mode==='card'?{type:'inventory_cost_card',from:from.value,to:to.value,product_id:product.select.value}:
                {type:'inventory_weighted',at:at.value,product_id:product.select.value||'0'});
            result.replaceChildren(skeleton('table'));
            try{
                const data=await api('report-data?'+query,'GET',undefined,false,{signal:request.signal});
                if(!valid()||request!==read)return;
                const columns=data.visible_columns||data.columns.map((_,index)=>index);
                const rows=data.rows.map(row=>columns.map(index=>{
                    const cell=row[index];
                    if(cell===null)return '—';
                    if(data.columns[index][1]==='money')return money(cell);
                    if(data.columns[index][0]==='Data BRT')return cell.split('-').reverse().join('/');
                    return cell;
                }));
                const card=mode==='card';
                result.replaceChildren(...(card?[el('h3',{},data.title)]:[]),rows.length?progressiveList(table(columns.map(index=>data.columns[index][0]),rows,{groups:data.column_groups?columns.map(index=>data.column_groups[index]):undefined}),{selector:'tbody > tr'}):empty('Nenhum registro no período'),muted(data.notes));
                if(data.snapshot)query.set('snapshot',data.snapshot);
                loaded=query.toString();exportPdf.disabled=false;
            }catch(error){if(valid()&&request===read&&error.name!=='AbortError')result.replaceChildren(empty('Posição indisponível',error.message));}
        }
        const tabs=segmented([['position','Posição de estoque'],['card','Ficha MPM']],mode,next=>{mode=next;updateMode();return load();},'Custo médio ponderado');
        form.append(submit,exportPdf);
        for(const control of [at,from,to])control.addEventListener('change',()=>{clear();result.replaceChildren();});
        product.select.addEventListener('change',()=>{clear();result.replaceChildren();updateMode();if(mode==='card'&&product.item())void load();});
        form.addEventListener('submit',event=>{event.preventDefault();void load();});
        updateMode();
        container.append(el('section',{class:'aerp-mpm-controls'},tabs,form),result);
        container.loadPosition=load;
        container.dispose=()=>{clear();product.dispose();};
        return container;
    }
    function productForm(product = null, parent = null, kind = 'product') {
        if(productEditor)return productEditor.open(product,parent,kind);
        const current = product || { name: parent ? (parent.name+' · variante').slice(0,190) : '', sku: '', barcode: '', category: parent?.category || '', price_cents: parent?.price_cents || 0, sale_price_cents:parent?.sale_price_cents ?? null, cost_cents: parent?.cost_cents || 0, track_stock: 1, status: 'active' };
        const fields = [field('Nome', input('name', current.name, 'text', { required: true, maxlength: 190 }), true), field('SKU', input('sku', current.sku, 'text', { required: true, maxlength: 100 })), field('Código de barras', input('barcode', current.barcode || '', 'text', { maxlength: 100 })), field('Categoria', input('category', current.category || '', 'text', { maxlength: 100 })), field('Status', select('status', [['active', 'Ativo'], ['archived', 'Arquivado']], current.status)), field('Preço regular', input('price', (current.price_cents / 100).toFixed(2), 'text', { required: true, inputmode: 'decimal' })), field('Promoção',input('sale',current.sale_price_cents==null ? '' : (current.sale_price_cents/100).toFixed(2),'text',{inputmode:'decimal'}),false,'Vazio remove a promoção.'), field('Custo', input('cost', (current.cost_cents / 100).toFixed(2), 'text', { required: true, inputmode: 'decimal' })), field('Controle de estoque', select('track_stock', [['1', 'Controlar estoque'], ['0', 'Não controlar']], current.track_stock)),field('Disponibilidade',select('availability',[['in_stock','Em estoque'],['out_of_stock','Fora de estoque']],current.availability || 'in_stock'))];
        if(parent)fields.unshift(el('p',{class:'aerp-wide aerp-muted'},'Produto base: '+parent.name+' · #'+parent.id+'. SKU, preço e estoque da variante são independentes.'));
        return formModal(product ? 'Editar produto' : parent ? 'Nova variante' : 'Novo produto', fields, async values => {
            const payload = { name: values.name.trim(), sku: values.sku.trim(), barcode: values.barcode.trim(), category: values.category.trim(), price_cents: cents(values.price), sale_price_cents:values.sale.trim()==='' ? null : cents(values.sale), cost_cents: cents(values.cost), track_stock: Number(values.track_stock), availability:values.availability, status: values.status };
            if (product) payload.version = Number(product.version);
            if(parent && !product)payload.parent_id=Number(parent.id);
            await api(product ? 'products/' + product.id : 'products', product ? 'PUT' : 'POST', payload);
        });
    }
    async function productsView() {
        if (catalogModule) return catalogModule.render();
        if (can('catalog.write')) actions.append(button('Novo produto', () => productForm(), 'is-primary'));
        return listView('products', 'Buscar nome, SKU ou código de barras', items => table(['Produto', 'SKU', 'Preço', 'Estoque', 'Status', ''], items.map(product => [el('div', {}, el('strong', {}, product.name), el('small', { class: 'aerp-cell-note' }, product.category || '')), product.sku, money(product.price_cents), product.track_stock ? number(product.stock) : 'Sem controle', pill(product.status === 'active' ? 'Ativo' : 'Arquivado', product.status === 'active' ? 'is-success' : ''), can('catalog.write') ? button('Editar', () => productForm(product), 'is-small') : null])), null, 'status=all');
    }
    const carrierBrands={loggi:'Loggi',correios:'Correios',jadlog:'Jadlog'};
    const partnerMark=(record,carrier=false)=>{
        const brand=record?.carrier_brand;
        return el('span',{class:'aerp-partner-mark'+(Object.hasOwn(carrierBrands,brand)?' is-'+brand:'')},
            carrier&&Object.hasOwn(carrierBrands,brand)?
                el('img',{src:cfg.assets+'carriers/'+brand+'.png',alt:carrierBrands[brand],width:54,height:34,loading:'lazy',decoding:'async'}):
                icon(carrier?'vendors':'purchases'));
    };
    function contactForm(kind, contact=null, onSaved=null, seed=null, carrier=false) {
        const current=contact||seed||{},vendor=kind==='vendor';
        const countries=new Intl.DisplayNames(['pt-BR'],{type:'region'});
        const countryChoices=Object.keys(cfg.countries||{}).map(code=>[code,countries.of(code)||code]).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
        const fieldText=(label,key,limit,wide=false,props={})=>field(label,input(key,current[key]||'','text',{maxlength:limit,...props}),wide);
        const name=fieldText(carrier?'Nome da transportadora':vendor?'Nome do fornecedor':'Nome','name',190,true,{required:true});
        const documentField=fieldText('CPF/CNPJ','document',30,false,{autocomplete:'off'});
        const lookupStatus=el('p',{class:'aerp-wide aerp-muted',role:'status',hidden:true});
        const documentInput=documentField.querySelector('input');
        const cnpj=()=>documentInput.value.trim().toUpperCase().replace(/[.\/-]/g,'');
        let timer, request, previous=cnpj(), lastAttempt='';
        const autofilled=new Map(), edited=new WeakSet();
        documentInput.addEventListener('input',()=>{
            const form=documentInput.form, value=cnpj();
            if(!form||value===previous)return;
            previous=value;
            clearTimeout(timer);
            request?.abort();
            for(const [node,old] of autofilled){
                if(node.value===old)node.value='';
            }
            autofilled.clear();
            lookupStatus.hidden=true;
            if(!/^[A-Z0-9]{12}[0-9]{2}$/.test(value))return;
            timer=setTimeout(async ()=>{
                if(!form.isConnected||!form.closest('dialog')?.open||value===lastAttempt)return;
                lastAttempt=value;
                const active=new AbortController();
                request=active;
                const fresh=()=>!active.signal.aborted&&form.isConnected&&form.closest('dialog')?.open&&form.closest('dialog').dataset.busy!=='1'&&cnpj()===value;
                lookupStatus.hidden=false;
                lookupStatus.textContent='Consultando cadastro público…';
                try{
                    const result=await api('contacts/company-lookup','POST',{kind,value},false,{signal:active.signal});
                    if(!fresh())return;
                    const data=result.fiscal;
                    const suggested={name:data.trade_name||data.legal_name,country_code:'BR',city:data.city,
                        address:[data.street,data.number,data.complement,data.district,data.city,data.uf,data.postal_code].filter(Boolean).join(', ')};
                    for(const [key,value] of Object.entries(suggested)){
                        const element=form.elements.namedItem(key);
                        if(element&&!edited.has(element)&&element.value===''&&typeof value==='string'&&value){
                            element.value=value;
                            autofilled.set(element,value);
                            element.addEventListener('input',()=>autofilled.delete(element),{once:true});
                        }
                    }
                    lookupStatus.textContent='Dados sugeridos pela BrasilAPI. Confira antes de salvar.';
                }catch(error){
                    if(fresh()&&error.name!=='AbortError')lookupStatus.textContent='CNPJ sem sugestão disponível. Preencha os dados manualmente.';
                }
            },550);
            lastAttempt='';
        });
        const phone=field('Telefone',input('phone',current.phone||'','tel',{maxlength:30}));
        const email=field('E-mail',input('email',current.email||'','email',{maxlength:190}));
        const address=field('Endereço',el('textarea',{name:'address',maxlength:1000,rows:2},current.address||''),true);
        const country=field('País',select('country_code',[['','Não informado'],...countryChoices],current.country_code||''));
        const city=fieldText('Cidade','city',120);
        const section=(label,...fields)=>el('section',{class:'aerp-wide aerp-partner-form-section'},el('h3',{},label),el('div',{class:'aerp-fields'},...fields));
        const carrierToggle=carrier?input('is_carrier','1','hidden'):input('is_carrier','1','checkbox',{checked:Boolean(current.is_carrier)});
        const platform=select('shipping_platform',[['manual','Cadastro manual'],['melhor_envio','Melhor Envio'],['other','Outra plataforma']],current.shipping_platform||'manual');
        const brand=select('carrier_brand',[['','Sem marca'],...Object.entries(carrierBrands)],current.carrier_brand||'');
        const operations=el('div',{class:'aerp-wide aerp-fields'},field('Marca',brand),field('Plataforma de frete',platform));
        const preview=el('span',{class:'aerp-partner-form-mark'},partnerMark(current,carrier));
        const syncCarrier=()=>{
            const shipping=carrier||carrierToggle.checked;
            operations.hidden=!shipping;
            brand.disabled=platform.disabled=!shipping;
            preview.replaceChildren(partnerMark({carrier_brand:brand.value},shipping));
        };
        carrierToggle.addEventListener('change',syncCarrier);
        brand.addEventListener('change',syncCarrier);
        syncCarrier();
        const lead=field('Prazo habitual (dias)',input('lead_days',current.lead_days??0,'number',{min:0,max:365,step:1}));
        const conditions=fieldText('Condições de pagamento','payment_terms',190);
        const partnerLabel=carrier?'transportadora':vendor?'fornecedor':'cliente';
        const fields=vendor?[
            el('div',{class:'aerp-wide aerp-partner-form-hero'},preview,el('strong',{},carrier?'Cadastro de transporte':'Cadastro de fornecimento')),
            section('Identificação',name,documentField,fieldText('Inscrição estadual','ie',20),lookupStatus),
            carrier?section('Operação de transporte',carrierToggle,operations,lead,conditions):
                section('Fornecimento',lead,conditions,el('label',{class:'aerp-wide aerp-screen-choice'},carrierToggle,'Também presta serviço de transporte'),operations),
            section('Contatos e localização',fieldText('Pessoa de contato','contact_person',100,true),phone,email,country,city,address),
            el('details',{class:'aerp-wide aerp-partner-form-section',open:Boolean(current.notes)},el('summary',{},'Observações internas'),
                field('Observações',el('textarea',{name:'notes',maxlength:1000,rows:2},current.notes||''),true))
        ]:[name,documentField,lookupStatus,phone,email,country,city,address];
        const popup=formModal(contact?'Editar '+partnerLabel:carrier?'Nova transportadora':vendor?'Novo fornecedor':'Novo cliente',fields,values=>
            api(contact?'contacts/'+contact.id:'contacts',contact?'PUT':'POST',{
                kind,name:values.name.trim(),email:values.email.trim(),phone:values.phone.trim(),document:values.document.trim(),
                address:values.address.trim(),country_code:values.country_code,city:values.city.trim(),
                ...(vendor?{is_carrier:carrier||values.is_carrier==='1',shipping_platform:values.shipping_platform||'manual',
                    carrier_brand:values.carrier_brand||'',ie:values.ie.trim(),contact_person:values.contact_person.trim(),
                    lead_days:integer(values.lead_days,0),payment_terms:values.payment_terms.trim(),notes:values.notes.trim()}: {})
            }),{sheet:vendor,refresh:!onSaved,onSuccess:onSaved?result=>onSaved(result.id):undefined});
        popup.dialog.querySelector('form').addEventListener('input',event=>{
            if(event.target!==documentInput){
                edited.add(event.target);
                autofilled.delete(event.target);
            }
        });
        popup.dialog.addEventListener('close',()=>{clearTimeout(timer);request?.abort();},{once:true});
        if(vendor)popup.dialog.classList.add('aerp-partner-dialog',carrier?'is-carrier':'is-supplier');
        return popup;
    }
    function archiveContact(kind,contact,status='archived'){
        const actual=contact.also_vendor?'vendor':kind;
        return formModal(status==='archived'?'Arquivar cadastro':'Restaurar cadastro',[el('p',{class:'aerp-wide'},contact.also_vendor?'Este cadastro é usado como cliente e fornecedor. A situação vale para os dois.':'Documentos e movimentos anteriores serão preservados.')],v=>api('contacts/'+contact.id+'/status','POST',{kind:actual,status}));
    }
    function contactStatusTabs(active,kind,carrier=false){
        if(!can(kind==='vendor'?'vendor_manage':'contact_manage'))return active;
        const viewToken=state.token,company=state.session.company.id;
        const archived=el('div',{class:'aerp-contact-archive',hidden:true});
        let read;
        const current=()=>viewToken===state.token&&company===state.session?.company?.id&&!archived.hidden;
        async function load(page=1){
            if(!current())return;
            read?.abort();
            const controller=new AbortController();
            read=controller;
            const valid=()=>current()&&!controller.signal.aborted;
            archived.replaceChildren(skeleton());
            archived.setAttribute('aria-busy','true');
            try{
                const query=new URLSearchParams({kind,status:'archived',per_page:25,page,...(carrier?{carrier:'1'}:{})});
                const data=await api('contacts?'+query,'GET',undefined,false,{signal:controller.signal});
                if(!valid())return;
                const rows=data.items.map(contact=>[contact.name,
                    can(contact.also_vendor||kind==='vendor'?'vendor_manage':'contact_manage')
                        ?button('Restaurar',()=>current()?archiveContact(kind,contact,'active'):null,'is-small')
                        :null]);
                archived.replaceChildren(rows.length?table(['Nome',''],rows):empty('Nenhum cadastro arquivado',''),paging(data,load));
            }catch(error){
                if(valid()&&error.name!=='AbortError')archived.replaceChildren(empty('A consulta falhou',displayError(error),button('Tentar novamente',()=>load(page))));
            }finally{
                if(read===controller)archived.removeAttribute('aria-busy');
            }
        }
        const tabs=segmented([['active','Ativos'],['archived','Arquivados']],'active',next=>{
            active.hidden=next!=='active';
            archived.hidden=!active.hidden;
            if(archived.hidden){read?.abort();archived.replaceChildren();return;}
            return load();
        },'Situação do cadastro','aerp-contact-tabs');
        return el('div',{class:'aerp-contact-directory'},tabs,active,archived);
    }
    async function contactsView(kind) {
        const carrier=kind==='carrier';
        if(carrier||kind==='vendor')return partnerView(carrier);
        if(can('contacts.write'))actions.append(button([icon('plus'),'Novo cliente'],()=>contactForm('customer'),'is-primary'));
        const active=await listView('contacts','Buscar CPF ou CNPJ exato',items=>table(['Cliente','CPF/CNPJ','Telefone','E-mail',''],items.map(contact=>[
            el('div',{},contact.name,contact.also_vendor?el('small',{class:'aerp-cell-note'},'Também fornecedor'):null),
            contact.document||'—',contact.phone||'—',contact.email||'—',
            el('div',{class:'aerp-row-actions'},feature('sales')&&can('order_read')?button([icon('orders'),contact.purchase_metrics?number(contact.purchase_metrics.purchases)+' compras · '+money(contact.purchase_metrics.spent_cents):'Histórico de compras'],()=>catalogReview.history(contact.id),'is-small'):null,can('contacts.write')?button('Editar',()=>contactForm('customer',contact),'is-small'):null,
                can(contact.also_vendor?'vendor_manage':'contact_manage')?button(icon('archive'),()=>archiveContact('customer',contact),'aerp-icon-button is-danger',{'aria-label':'Arquivar '+contact.name}):null)
        ])),null,'kind=customer',{title:'Seus clientes começam aqui',detail:'Cadastre o primeiro cliente para acompanhar pedidos e compras.',action:can('contacts.write')?button([icon('plus'),'Cadastrar cliente'],()=>contactForm('customer'),'is-primary'):null});
        return contactStatusTabs(active,'customer');
    }
    const oauthMessage=step=>({session:'Entre novamente e confirme a mesma empresa antes de autorizar.',state:'A tentativa expirou ou a sessão mudou. Inicie uma nova conexão.',token:'Confira o aplicativo, o ambiente, o callback cadastrado e a saída HTTPS da hospedagem.',binding:'A conta ou o ambiente diverge do vínculo existente. Solicite revisão do histórico.',storage:'Não foi possível guardar a autorização. Confira o estado da conexão antes de repetir.'})[step]||'Confira a empresa ativa e inicie uma nova conexão.';
    async function shippingConnection(){
        const content=el('div',{class:'aerp-shipping-connection'},skeleton());
        const popup=modal('Conta do Melhor Envio',content);
        const draw=async()=>{
            try{
                const info=await api('shipping/connection/status');
                if(!popup.dialog.open)return;
                const title=info.connected?'Conta conectada':info.manual?'Conta configurada pelo suporte':'Conecte sua conta';
                const label=info.environment==='sandbox'?'Ambiente de teste':info.environment==='production'?'Produção':'';
                content.replaceChildren(el('div',{class:'aerp-shipping-status'},icon('link'),el('div',{},el('strong',{},title),label?el('span',{},label):null)));
                if(info.configured)content.append(el('p',{},'Escolha a conta desta empresa no painel do Melhor Envio para autorizar as cotações.'));
                else if(!info.manual){const labels={enabled:'Liberar a integração de frete',https:'Conexão HTTPS reconhecida pelo servidor',key:'Chave privada do ERP',company:'Ambiente e contato de suporte',application:'Aplicativo Melhor Envio'};content.append(el('p',{},'Peça ao responsável pela instalação para concluir os itens pendentes.'),el('ul',{class:'aerp-connection-checks'},Object.entries(labels).map(([key,label])=>el('li',{},icon(info.checks?.[key]?'check':'clock'),label))));}
                if(info.callback_url)content.append(el('div',{class:'aerp-connection-callback'},el('small',{},'Callback exato do aplicativo Melhor Envio'),el('code',{},info.callback_url)));
                if(info.configured)content.append(button([icon('link'),info.connected?'Autorizar novamente':'Conectar no Melhor Envio'],async event=>{
                    const control=event.currentTarget;
                    control.disabled=true;
                    try{
                        const result=await api('shipping/connection/connect','POST',{});
                        const url=new URL(result.authorization_url);
                        if(!popup.dialog.open||!['https://melhorenvio.com.br','https://sandbox.melhorenvio.com.br'].includes(url.origin)||url.pathname!=='/oauth/authorize'||url.username||url.password||url.hash){
                            throw new Error('Não foi possível abrir a autorização.');
                        }
                        allowLeave=true;
                        location.assign(url.href);
                    }catch(error){if(popup.dialog.open)toast(displayError(error),true);}
                    finally{control.disabled=false;}
                },'is-primary'));
                if(info.connected)content.append(button('Desconectar',()=>formModal('Desconectar Melhor Envio',[
                    el('p',{class:'aerp-wide'},'Para revogar a autorização também no Melhor Envio, remova o Avante na lista de aplicativos autorizados.')
                ],()=>api('shipping/connection/disconnect','POST',{}),{refresh:false,submitLabel:'Confirmar desconexão',onSuccess:draw}),'is-small'));
            }catch(error){if(popup.dialog.open)content.replaceChildren(el('p',{role:'alert'},displayError(error)));}
        };
        await draw();
    }
    async function partnerView(carrier){
        if(carrier){
            const callback=new URL(location.href),result=callback.searchParams.get('shipping_result');
            if(result!==null){
                const step=callback.searchParams.get('oauth_step');callback.searchParams.delete('oauth_step');callback.searchParams.delete('shipping_result');
                history.replaceState(history.state,'',callback.href);
                if(result==='connected')toast('Conta do Melhor Envio conectada.');
                if(result==='failed')toast('Não foi possível conectar. '+oauthMessage(step),true);
            }
        }
        if(can('vendor_manage')){
            if(carrier){
                if(state.session.role==='owner'&&can('company_settings'))actions.append(button([icon('link'),'Conta Melhor Envio'],shippingConnection));
                actions.append(button([icon('vendors'),'Cotar frete'],()=>shippingQuote()));
            }
            actions.append(button([icon('plus'),carrier?'Nova transportadora':'Novo fornecedor'],()=>contactForm('vendor',null,null,null,carrier),'is-primary'));
        }
        const ticket=state.token,search=input('search','','search',{placeholder:'Nome, CPF/CNPJ ou e-mail',maxlength:100,autocomplete:'off','aria-label':carrier?'Buscar transportadora':'Buscar fornecedor'});
        const results=el('div',{class:'aerp-partner-results'});
        const searchBox=el('label',{class:'aerp-partner-search'},icon('search'),search);
        let request,timer,sequence=0;
        const open=record=>vendorDetails(record.id,carrier);
        const cardFor=record=>button(el('span',{class:'aerp-partner-row'},
            partnerMark(record,carrier||record.is_carrier),el('span',{class:'aerp-partner-row-main'},el('strong',{},record.name),
                record.contact_person?el('span',{},record.contact_person):null),
            record.lead_days?el('span',{class:'aerp-partner-row-meta'},record.lead_days+' dias'):null,
            record.shipping_platform&&carrier?el('span',{class:'aerp-partner-row-meta'},shippingLabel(record.shipping_platform)):null,
            icon('next')),()=>open(record),'aerp-partner-row-button');
        async function load(page=1,cursor=null){
            if(ticket!==state.token)return;
            request?.abort();request=new AbortController();
            const run=++sequence,query=search.value.trim(),append=cursor!==null;
            results.setAttribute('aria-busy','true');
            if(!append)results.replaceChildren(skeleton());
            try{
                const matching=query.length>=2;
                const filters={kind:'vendor',...(carrier?{carrier:true}:{})};
                const data=matching?await api('contacts/suggestions','POST',{...filters,search:query,...(cursor?{cursor}:{})},false,{signal:request.signal}):
                    await api('contacts?'+new URLSearchParams({...filters,...(carrier?{carrier:'1'}:{}),page,per_page:20}),'GET',undefined,false,{signal:request.signal});
                if(ticket!==state.token||run!==sequence)return;
                if(!append)results.replaceChildren();
                else results.querySelector('.aerp-partner-more')?.remove();
                if(data.items.length){
                    const list=el('div',{class:'aerp-partner-list'},...data.items.map(cardFor));
                    results.append(matching?list:progressiveList(list,{selector:':scope > button',label:'cadastros nesta página'}));
                }else results.append(append?muted('Nenhum outro cadastro nesta parte da pesquisa.'):empty(carrier?'Sua rede de entregas começa aqui':'Seus fornecedores, organizados',query?'Nenhum cadastro encontrado. Tente outra busca.':carrier?'Cadastre transportadoras para organizar prazos e entregas.':'Cadastre parceiros para acompanhar compras e pagamentos.',can('vendor_manage')?button([icon('plus'),carrier?'Cadastrar transportadora':'Cadastrar fornecedor'],()=>contactForm('vendor',null,null,null,carrier),'is-primary'):null));
                if(matching&&data.has_more&&data.next_cursor)results.append(button('Buscar em mais cadastros',()=>load(1,data.next_cursor),'aerp-partner-more'));
                if(!matching&&data.total>20)results.append(paging(data,load));
                window.AERP_MOTION?.enter(results);
            }catch(error){
                if(ticket===state.token&&run===sequence&&error.name!=='AbortError')results.replaceChildren(el('p',{role:'alert'},displayError(error)),button('Tentar novamente',()=>load(page,cursor)));
            }finally{
                if(run===sequence)results.removeAttribute('aria-busy');
            }
        }
        search.addEventListener('input',()=>{request?.abort();sequence++;clearTimeout(timer);timer=setTimeout(()=>load(),240);});
        await load();
        const active=el('section',{class:'aerp-partner-page '+(carrier?'is-carrier':'is-supplier')},searchBox,results);
        return contactStatusTabs(active,'vendor',carrier);
    }
    const shippingLabel=key=>({manual:'Cadastro manual',melhor_envio:'Melhor Envio',other:'Outra plataforma'})[key]||'Cadastro manual';
    function shippingStatus(order,result){
        const sandbox=result.environment==='sandbox';
        const url=sandbox?'https://sandbox.melhorenvio.com.br/':'https://melhorenvio.com.br/';
        const uncertain=result.state==='unknown';
        return modal('Envio da venda #'+order.id,el('div',{class:'aerp-form'},
            el('p',{role:'status'},uncertain
                ?'Resultado incerto. Confira no carrinho do Melhor Envio pelo identificador Avante pedido '+order.id+' antes de prosseguir.'
                :'Etiqueta adicionada ao carrinho'+(sandbox?' de teste':'')+'. Conclua a compra, gere e imprima a etiqueta no Melhor Envio.'),
            result.reference?el('p',{},'Referência da etiqueta: '+result.reference):null,
            el('a',{class:'aerp-button is-primary',href:url,target:'_blank',rel:'noopener noreferrer'},'Abrir Melhor Envio')
        ));
    }
    function shippingRecipient(order,option,ticket,postal){
        const textField=(key,label,maxlength,value='',attrs={})=>field(label,input(key,value,'text',{maxlength,required:key!=='complement',...attrs}));
        const states='AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
        const digits=(value,max)=>String(value||'').replace(/[^0-9]/g,'').slice(0,max);
        const confirm=input('confirmed','1','checkbox',{required:true});
        return formModal('Preparar etiqueta · venda #'+order.id,[
            el('p',{class:'aerp-wide aerp-loan-notice'},option.carrier+' · '+option.service+' · Cotação '+money(option.price_cents)),
            textField('name','Destinatário',120,order.customer?.name),
            textField('email','E-mail',160,order.customer?.email),
            textField('phone','Telefone com DDD',15,digits(order.customer?.phone,13),{inputmode:'tel'}),
            textField('document','CPF ou CNPJ numérico',14,
                /[A-Za-z]/.test(order.customer?.document||'')?'':digits(order.customer?.document,14),{inputmode:'numeric'}),
            textField('postal_code','CEP de destino',8,postal,{readOnly:true}),
            field('UF',select('state_abbr',[['','Selecione'],...states.map(value=>[value,value])])),
            textField('city','Cidade',100),textField('district','Bairro',100),textField('address','Endereço',150),
            textField('number','Número',24),textField('complement','Complemento',100),
            field('Chave da NF-e autorizada (55)',input('invoice_key','','text',{maxlength:44,minlength:44,inputmode:'numeric',required:true}),true),
            el('label',{class:'aerp-wide aerp-screen-choice'},confirm,'Conferi a nota, o destinatário e o serviço. Enviar dados ao Melhor Envio.')
        ],values=>{
            const {invoice_key,confirmed,...recipient}=values;
            return api('shipping/cart','POST',{order_id:order.id,service_id:option.service_id,ticket,recipient,invoice_key:invoice_key.trim(),confirmed:confirmed==='1'});
        },{wide:true,refresh:false,success:false,submitLabel:'Adicionar ao carrinho',onSuccess:result=>shippingStatus(order,result)});
    }
    function shippingQuote(order=null,origin=''){
        const company=state.session.company.id,epoch=state.token;
        const postal=(key,label,value='')=>field(label,input(key,value,'text',{required:true,maxlength:9,inputmode:'numeric',readOnly:!!value}));
        const route=el('div',{class:'aerp-wide aerp-shipping-route','aria-hidden':'true'},el('span',{class:'aerp-shipping-depot'},icon('companyBuilding')),el('div',{class:'aerp-shipping-road'},el('span',{class:'aerp-shipping-truck'},icon('vendors'))),el('span',{class:'aerp-shipping-destination'},icon('company')));
        const measurements=Object.fromEntries([['weight_grams',1000000],['width_cm',300],['height_cm',300],['length_cm',300]].map(([key,max])=>[key,input(key,'','number',{min:1,max,step:1,required:true,inputmode:'numeric'})]));
        const insurance=input('insurance',order?((Number(order.total_cents)||0)/100).toFixed(2):'0.00','text',{inputmode:'decimal',required:true});
        const status=el('p',{class:'aerp-wide aerp-shipping-measure-status',role:'status'});
        const picker=!order&&feature('catalog')&&can('product_read')?remotePicker('products','item_kind=product','shipping_product',[],'Escolher produto'):null;
        const quantity=input('shipping_quantity',1,'number',{min:1,max:10000,step:1,inputmode:'numeric'});
        let sequence=0,timer,popup;
        const valid=seq=>seq===sequence&&epoch===state.token&&company===state.session?.company?.id&&popup?.dialog.isConnected;
        const load=async()=>{
            const seq=++sequence;const selected=Number(picker?.select.value);if(!order&&!selected)return;
            status.textContent='Consultando medidas cadastradas…';
            try{
                const result=await api('shipping/package','POST',order?{order_id:order.id}:{product_id:selected,quantity:integer(quantity.value)});
                if(!valid(seq))return;
                if(result.package){for(const [key,value] of Object.entries(result.package))if(measurements[key])measurements[key].value=String(value);insurance.value=(result.insurance_cents/100).toFixed(2);}
                else for(const control of Object.values(measurements))control.value='';
                status.textContent=result.message+(result.missing_products?.length?' '+result.missing_products.join(', '):'');
            }catch(error){if(valid(seq))status.textContent=error.message;}
        };
        picker?.select.addEventListener('change',()=>{clearTimeout(timer);load();});
        quantity.addEventListener('input',()=>{clearTimeout(timer);++sequence;timer=setTimeout(load,300);});
        // A manual change cancels the pending suggestion so a late reply cannot overwrite it.
        for(const control of [...Object.values(measurements),insurance])control.addEventListener('input',()=>{++sequence;clearTimeout(timer);});
        popup=formModal('Cotar frete',[
            route,el('div',{class:'aerp-wide aerp-shipping-endpoints'},postal('from_postal_code','Origem · CEP',origin),postal('to_postal_code','Destino · CEP')),
            picker?field('Usar medidas do produto',picker.node):null,picker?field('Quantidade',quantity):null,
            status,field('Peso embalado (g)',measurements.weight_grams),field('Largura (cm)',measurements.width_cm),field('Altura (cm)',measurements.height_cm),field('Comprimento (cm)',measurements.length_cm),field('Valor segurado (R$)',insurance),
        ],async values=>{
            if(company!==state.session?.company?.id)throw new Error('A empresa ativa mudou. Reabra a cotação.');
            const payload={from_postal_code:values.from_postal_code.replace('-',''),to_postal_code:values.to_postal_code.replace('-',''),weight_grams:integer(values.weight_grams),width_cm:integer(values.width_cm),height_cm:integer(values.height_cm),length_cm:integer(values.length_cm),insurance_cents:cents(values.insurance)};
            if(order)payload.order_id=order.id;
            route.classList.add('is-quoting');
            try{const data=await api('shipping/quote','POST',payload);return {data,postal:payload.to_postal_code};}
            finally{route.classList.remove('is-quoting');}
        },{wide:true,submitLabel:'Cotar frete',pendingLabel:'Consultando transportadoras…',refresh:false,success:false,onSuccess:({data,postal})=>{
            const rows=data.items.map(option=>[option.carrier,option.service,option.delivery_days,money(option.price_cents),...(data.cart_ticket?[option.service_id?button('Preparar etiqueta',()=>{resultPopup.close();shippingRecipient(order,option,data.cart_ticket,postal);},'is-small'):null]:[])]);
            const arrived=route.cloneNode(true);arrived.classList.add('is-arrived');
            const resultPopup=modal('Opções de frete'+(data.environment==='sandbox'?' · simulação':''),el('div',{class:'aerp-shipping-results'},arrived,data.items.length?table(['Transportadora','Serviço','Prazo (dias)','Valor',...(data.cart_ticket?['Envio']:[])],rows):el('p',{role:'status'},'Nenhum serviço disponível para estas medidas e destino.')),true);
            resultPopup.dialog.classList.add('aerp-shipping-dialog');
        }});
        popup.dialog.classList.add('aerp-shipping-dialog');
        popup.dialog.addEventListener('close',()=>{++sequence;clearTimeout(timer);picker?.dispose?.();},{once:true});
        if(order&&can('product_read'))load();return popup;
    }
    async function shippingOrder(order){
        const epoch=state.token;
        const result=await api('shipping/status','POST',{order_id:order.id});
        if(epoch!==state.token)return;
        if(['cart','unknown'].includes(result.state))return shippingStatus(order,result);
        return shippingQuote(order,result.origin_postal_code||'');
    }
    async function vendorDetails(id,fromCarriers=false){
        const ticket=state.token;
        const content=el('div',{class:'aerp-partner-detail'},skeleton());
        const popup=modal(fromCarriers?'Transportadora':'Fornecedor',content,true);
        popup.dialog.classList.add('aerp-partner-dialog');
        try{
            const data=await api('vendors/'+id+'/summary');
            if(!popup.dialog.open||ticket!==state.token)return;
            const vendor=data.vendor,carrier=Boolean(vendor.is_carrier);
            popup.dialog.classList.add(carrier?'is-carrier':'is-supplier');
            const fieldPair=(label,value)=>value?el('div',{},el('dt',{},label),el('dd',{},value)):null;
            const actionBar=el('div',{class:'aerp-row-actions aerp-partner-actions'});
            if(feature('finance')&&can('finance_manage'))actionBar.append(button([icon('plus'),carrier?'Registrar despesa de frete':'Registrar conta a pagar'],()=>{
                popup.close();return financeModule.titleForm('expense',null,{contact:vendor,label:(carrier?'Frete · ':'Despesa · ')+vendor.name});
            },'is-primary'));
            if(carrier&&can('vendor_manage'))actionBar.append(button([icon('vendors'),'Cotar frete'],()=>shippingQuote()));
            if(can('vendor_manage'))actionBar.append(
                button([icon('edit'),'Editar cadastro'],()=>{popup.close();return contactForm('vendor',vendor,null,null,carrier);}),
                button(icon('archive'),()=>archiveContact('vendor',vendor),'aerp-icon-button',{'aria-label':'Arquivar '+vendor.name}));
            if(data.spending&&feature('reports')&&can('report_read'))actionBar.append(button([icon('reports'),'Relatório de pagamentos'],()=>{
                popup.close();reportsModule.showFinance('finance_vendor_spending',{vendor_id:vendor.id});return navigate('report_analysis');
            }));
            content.replaceChildren(...[
                el('header',{class:'aerp-partner-detail-hero'},partnerMark(vendor,carrier),
                    el('div',{},el('span',{},carrier?'Transportadora':'Fornecedor'),el('h2',{},vendor.name))),
                actionBar,
                data.spending?el('div',{class:'aerp-partner-spending'},card('Pago neste mês',money(data.spending.paid_month_cents)),card('Total pago',money(data.spending.paid_total_cents))):null,
                el('section',{class:'aerp-partner-detail-section'},el('h3',{},carrier?'Frete e condições':'Condições de fornecimento'),
                    el('dl',{},fieldPair('Prazo habitual',vendor.lead_days?number(vendor.lead_days)+' dias':'Não informado'),
                        fieldPair('Pagamento',vendor.payment_terms||'Não informado'),
                        carrier?fieldPair('Plataforma',shippingLabel(vendor.shipping_platform)):null)),
                el('section',{class:'aerp-partner-detail-section'},el('h3',{},'Identificação e contato'),
                    el('dl',{},fieldPair('CPF/CNPJ',vendor.document),fieldPair('Pessoa de contato',vendor.contact_person),fieldPair('Telefone',vendor.phone),
                        fieldPair('E-mail',vendor.email),fieldPair('Endereço',vendor.address),fieldPair('Observações',vendor.notes))),
                data.products?.length?panel('Produtos vinculados · '+number(data.products_total),
                    progressiveList(table(['Produto','SKU','Saldo','Mínimo'],data.products.map(product=>[
                        product.name,product.sku,number(product.stock),number(product.min_stock)
                    ])),{selector:'tbody > tr'})):null,
                data.purchases?.items?.length?panel('Compras recentes',progressiveList(table(['Compra','Data','Valor'],data.purchases.items.map(purchase=>[
                    '#'+purchase.id,date(purchase.created_at),money(purchase.total_cents)
                ])),{selector:'tbody > tr'})):null
            ].filter(Boolean));
            window.AERP_MOTION?.enter(content);
        }catch(error){
            if(popup.dialog.open&&ticket===state.token)content.replaceChildren(el('p',{role:'alert'},displayError(error)));
        }
    }
    function stockForm(product) {
        return formModal('Ajustar estoque · ' + product.name, [el('div', { class: 'aerp-wide aerp-form-context' }, 'Estoque atual: ' + number(product.stock)), field('Alteração de quantidade', input('delta', '', 'number', { required: true, step: 1 }), true, 'Use um valor negativo para reduzir o estoque.'), field('Motivo', input('reason', '', 'text', { required: true, maxlength: 200 }), true)], values => {
            const delta = integer(values.delta, -2147483647); if (!delta) throw new Error('O ajuste deve ser diferente de zero.');
            return api('products/' + product.id + '/stock', 'POST', { delta, reason: values.reason.trim(), version: Number(product.version) });
        });
    }
    async function purchaseForm() {
        const currentCompany=state.session.company.id;
        const financeAllowed=feature('finance')&&can('finance_manage');
        const [purchaseCategories,purchaseCenters]=financeAllowed?await Promise.all([api('finance/categories?direction=expense&per_page=100'),api('finance/centers?per_page=100')]):[{items:[]},{items:[]}];if(currentCompany!==state.session.company.id)return;
        const accounting=input('record_finance','1','checkbox',{checked:financeAllowed&&purchaseCategories.items.length>0&&purchaseCenters.items.length>0});
        const accountingFields=el('div',{class:'aerp-wide aerp-fields',hidden:!accounting.checked},field('Operação de despesa',select('purchase_category',purchaseCategories.items.map(c=>[c.id,c.name]))),field('Centro de custo',select('purchase_center',purchaseCenters.items.map(c=>[c.id,c.name]))),field('Competência',input('purchase_competence',today(),'date',{required:true,max:today()})),field('Vencimento',input('purchase_due',today(),'date',{required:true})));
        accounting.addEventListener('change',()=>accountingFields.hidden=!accounting.checked);
        const rows=el('div',{class:'aerp-receipt-lines'}),pickers=[];
        const vendor=remotePicker('contacts','kind=vendor','vendor_id',[],'Sem fornecedor');
        const add=()=>{
            if(rows.children.length>=100)return;
            const picker=remotePicker('products','status=active&kind=product','received_product',[],'Buscar produto ou matéria-prima');pickers.push(picker);
            const basis=select(null,[['unit','Unidades do estoque'],['package','Embalagens']]),quantity=input(null,1,'number',{min:1,max:10000,step:1,required:true}),cost=input(null,'','text',{inputmode:'decimal',required:true});
            const preview=el('output',{class:'aerp-receipt-preview',role:'status'});
            let product=null,seq=0;
            const update=()=>{
                const factor=basis.value==='package'?Number(product?.pack_size||1):1,n=Number(quantity.value),amount=n*factor;
                preview.textContent=product&&Number.isSafeInteger(amount)&&amount>0&&amount<=1000000?number(n)+(basis.value==='package'?' '+product.pack_label+'(s) × '+factor:'')+' → '+number(amount)+' '+(product.stock_unit||'UN')+' no estoque':'Escolha o produto e confira a quantidade.';
            };
            const row=el('section',{class:'aerp-receipt-line'},field('Produto ou insumo',picker.node,true),field('Receber em',basis),field('Quantidade',quantity),field('Custo por unidade / embalagem',cost),button([icon('close'),'Remover'],()=>{++seq;picker.dispose?.();row.remove();},'is-small is-danger'),preview);
            picker.select.addEventListener('change',async()=>{
                const ticket=++seq;product=null;update();const id=Number(picker.select.value);if(!id)return;
                try{const result=await api('products/'+id);if(ticket!==seq||!row.isConnected)return;product=result;basis.value='unit';cost.value=(product.cost_cents/100).toFixed(2);update();}catch(error){if(ticket===seq&&row.isConnected)preview.textContent=error.message;}
            });
            [basis,quantity,cost].forEach(control=>control.addEventListener('input',update));
            basis.addEventListener('change',()=>{if(product)cost.value=(product.cost_cents*(basis.value==='package'?product.pack_size:1)/100).toFixed(2);update();});
            row.snapshot=()=>{if(!product||product.id!==Number(picker.select.value))throw new Error('Aguarde o carregamento do produto.');return {product_id:product.id,product_version:product.version,basis:basis.value,quantity:integer(quantity.value),cost_cents:cents(cost.value)};};
            rows.append(row);update();
        };
        const popup=formModal('Receber produtos e insumos',[el('div',{class:'aerp-wide aerp-company-context'},icon('company'),state.session.company.name),field('Fornecedor',vendor.node,true),financeAllowed?field('Registrar também a conta a pagar',accounting,true):null,accountingFields,el('div',{class:'aerp-wide'},rows,button([icon('plus'),'Adicionar produto'],add,'is-positive'))],()=>{
            const receipt_lines=[...rows.children].map(row=>row.snapshot());
            if(!receipt_lines.length)throw new Error('Adicione ao menos um produto.');
            return api('purchases','POST',{vendor_id:integer(vendor.select.value,0),receipt_lines,...(financeAllowed&&accounting.checked?{finance:{category_id:integer(accountingFields.querySelector('[name=purchase_category]').value),cost_center_id:integer(accountingFields.querySelector('[name=purchase_center]').value),competence_on:accountingFields.querySelector('[name=purchase_competence]').value,due_on:accountingFields.querySelector('[name=purchase_due]').value}}:{})});
        },{wide:true,submitLabel:'Confirmar entrada de estoque',success:'Entrada registrada. Estoque atualizado.'});
        popup.dialog.addEventListener('close',()=>{vendor.dispose?.();pickers.forEach(picker=>picker.dispose?.());},{once:true});add();return popup;
    }
    async function purchasesView() {
        if(can('purchases.write')&&can('stock_manage'))actions.append(button(el('span',{class:'aerp-button-content'},icon('purchases'),'Entrada por XML'),()=>commerceModule.importXml(),'is-small'));
        if(can('purchases.write'))actions.append(button('Registrar recebimento',purchaseForm,'is-primary'));
        return listView('purchases','',items=>table(['Compra','Data','Valor',''],items.map(purchase=>['#'+purchase.id,date(purchase.created_at),money(purchase.total_cents),button('Itens e pagamento',()=>{
            const content=el('div',{class:'aerp-order-detail'},table(['Produto','Quantidade','Custo'],purchase.items.map(item=>['#'+item.product_id,number(item.quantity),money(item.cost_cents)])));let popup;
            if(feature('finance')&&can('finance_manage'))content.append(el('div',{class:'aerp-form-actions'},button(purchase.financial_title_id?'Ver conta a pagar':'Registrar conta a pagar',()=>{popup.close();return purchase.financial_title_id?financeModule.titleDetail(purchase.financial_title_id):financeModule.titleForm('expense',{type:'purchase',id:purchase.id,total:purchase.total_cents,label:'Compra #'+purchase.id});})));
            content.append(button('NF-e de entrada',()=>window.AERP_FISCAL?window.AERP_FISCAL({state,api,el,button,modal,toast}).purchase(purchase):toast('Atualize o painel para consultar a emissão fiscal.',true),'is-small'));
            popup=modal('Compra #'+purchase.id,content,true);
        },'is-small')])));
    }
    async function ordersView() {
        if(workspace==='erp'&&feature('sales')&&feature('finance')&&feature('catalog')&&can('sale_manual')&&can('finance_manage'))actions.append(button(el('span',{class:'aerp-button-content'},icon('plus'),term('manual_sale','Registrar venda')),()=>commerceModule.manualSaleForm(),'is-primary'));
        if(salesModule)return salesModule.render();
        return listView('orders', 'Buscar pedido', items => table(['Pedido', 'Data', 'Total', 'Status', ''], items.map(order => ['#' + order.id, date(order.created_at), money(order.total_cents), pill(order.status === 'refunded' ? 'Estornado' : order.returned_cents>0 ? 'Devolução parcial' : 'Concluído', order.status === 'refunded' ? '' : order.returned_cents>0 ? 'is-warning' : 'is-success'), button('Detalhes', () => showOrder(order.id), 'is-small')])));
    }
    function receiptContent(order) {
        const lines = order.items || []; const payments = order.payments || [];
        return el('div', { class: 'aerp-receipt' }, el('header',{class:'aerp-receipt-head'},el('h2', {}, state.session.company.name),muted((order.receipt_status==='pending'?'REGISTRO DE VENDA #':'RECIBO DE VENDA #') + order.id),el('p', {}, date(order.created_at))),order.customer?el('div',{class:'aerp-receipt-customer'},el('strong',{},order.customer.name),order.customer.document_masked?el('p',{},'CPF/CNPJ: '+order.customer.document_masked):null):null,table(['Descrição','Qtd. x unit.','Total'],lines.map(item=>[el('span',{},item.item_kind==='service'?'Serviço · '+item.name:item.name,el('small',{class:'aerp-cell-note'},item.sku),item.discount_cents?el('small',{class:'aerp-cell-note aerp-receipt-discount'},'Desconto neste item: '+money(item.discount_cents)):null,item.preset?el('small',{class:'aerp-cell-note'},item.preset.label+' · '+item.preset.note):null,item.pending_quantity>0?el('small',{class:'aerp-cell-note'},number(item.pending_quantity)+' pendentes'):null),number(item.quantity)+' x '+money(item.price_cents),money(item.total_cents)])),el('dl',{class:'aerp-totals'},el('dt',{},'Subtotal'),el('dd',{},money(order.subtotal_cents)),el('dt',{},'Desconto'),el('dd',{},money(order.discount_cents)),el('dt',{},'Total'),el('dd',{class:'aerp-total-strong'},money(order.total_cents)),...payments.flatMap(payment=>[el('dt',{},paymentName(payment.method)),el('dd',{},money(payment.amount_cents))]),el('dt',{},'Troco'),el('dd',{},money(order.change_cents||0))),order.status==='refunded'?pill('Venda estornada'):null,el('p',{class:'aerp-receipt-note'},'Comprovante gerencial. Sem validade fiscal.'));
    }
    const paymentName = method => ({ cash: 'Dinheiro', card: 'Cartão', pix: 'Pix', other: 'Outro',exchange_credit:'Crédito da troca' })[method] || 'Pagamento';
    function printReceipt(order,automatic=false) {
        if(order.source==='erp'||!feature('pos')||!printingModule)return browserPrintReceipt(order);
        return printingModule.print(order,automatic).catch(error=>{if(error.name!=='AbortError')toast(error.message,true);});
    }
    function browserPrintReceipt(order) {
        const win = window.open('', '_blank', 'width=500,height=720');
        if (!win) { toast('Permita a janela de impressão no navegador.', true); return; }
        win.opener = null; const documentPrint = win.document;
        documentPrint.title = 'Recibo Avante #' + order.id;
        documentPrint.body.className = 'aerp-print-receipt';
        documentPrint.body.dataset.paperWidth=String(state.session.preferences?.receipt_width||80);
        const stylesheet = documentPrint.createElement('link'); stylesheet.rel = 'stylesheet';
        const stylesheetUrl = new URL('receipt.css', cfg.assets || new URL('assets/', cfg.dashboard || location.href));
        if (stylesheetUrl.origin !== location.origin) { win.close(); toast('Não foi possível carregar o estilo do recibo.', true); return; }
        stylesheet.href = stylesheetUrl.href;
        stylesheet.addEventListener('load', () => { if (!win.closed) { win.focus(); win.print(); } }, { once: true });
        stylesheet.addEventListener('error', () => { win.close(); toast('Não foi possível carregar o recibo para impressão. Tente novamente.', true); }, { once: true });
        documentPrint.body.append(documentPrint.importNode(receiptContent(order), true)); documentPrint.head.append(stylesheet);
    }
    async function showOrder(id,autoPrint=false) {
        try {
            const data = await api('orders/' + id); const order = data.order ? { ...data.order, items: data.items || data.order.items, payments: data.payments || data.order.payments } : data;
            const content = receiptContent(order);
            const orderExtras=await commerceModule.orderPanel(order);content.append(orderExtras);
            const controls = el('div', { class: 'aerp-form-actions' }, button('Pedido de venda · A4',async()=>{const blob=await api('orders/'+order.id+'/pdf','GET',undefined,true),url=URL.createObjectURL(blob),link=el('a',{href:url,download:'pedido-venda-'+order.id+'.pdf'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);},'is-small'),button(el('span',{class:'aerp-button-content'},icon('receipt'),'Imprimir documento',keys?.badge('print_receipt')), () => printReceipt(order)));
            const mode=state.session.operation_mode;
            if(['mixed','fiscal'].includes(mode)&&window.AERP_FISCAL)controls.append(button('Documento fiscal',async()=>{const fiscal=window.AERP_FISCAL({state,api,el,button,modal,toast,browserPrint:browserPrintReceipt});if(!await fiscal.print(order))toast('A conexão fiscal desta empresa precisa ser configurada pelo responsável.',true);},'is-small'));
            if(mode==='mixed'){controls.append(button('Comprovante gerencial',()=>browserPrintReceipt(order),'is-small'));}
            const popup = modal('Venda #' + order.id, el('div', { class: 'aerp-order-detail' }, content, controls), true);
            if(workspace==='erp'&&order.status==='completed'&&feature('vendors')&&can('vendor_manage')
                &&(order.items||[]).some(item=>item.item_kind!=='service')){
                controls.append(button([icon('vendors'),'Frete e envio'],()=>shippingOrder(order),'is-small'));
            }
            const printKey=event=>{if(popup.dialog.open&&!state.busy&&keys?.matches('print_receipt',event)){event.preventDefault();printReceipt(order);}};document.addEventListener('keydown',printKey);popup.dialog.addEventListener('close',()=>document.removeEventListener('keydown',printKey),{once:true});
            if(autoPrint)printReceipt(order,true);
            const noncash=Math.max(0,(order.payments || []).filter(payment=>payment.method!=='cash').reduce((sum,payment)=>sum+Number(payment.applied_cents ?? payment.amount_cents),0)-Number(order.returned_cents||0)+(order.returns||[]).reduce((sum,row)=>sum+Number(row.cash_cents),0));
            if(workspace==='erp' && feature('finance') && can('finance_manage') && order.status==='completed' && noncash>0)controls.prepend(button(order.financial_title_id?'Ver conta financeira':'Registrar repasse',()=>{popup.close();if(order.financial_title_id)return financeModule.titleDetail(order.financial_title_id);return financeModule.titleForm('income',{type:'order',id:order.id,total:noncash,label:'Repasse da venda #'+order.id});}));
            if(workspace==='erp'&&order.source==='erp'&&order.status==='completed'&&feature('finance')&&can('sale_manual')&&can('finance_manage'))controls.append(button('Estornar venda',()=>{popup.close();return confirmCommand('Estornar venda #'+order.id,'O estorno cancela o valor a receber e devolve os itens entregues ao estoque. Se houve recebimento, estorne-o no financeiro antes de continuar.',reason=>api('sales/'+order.id+'/refund','POST',{reason}),'Venda estornada.');},'is-danger'));
            if(order.source==='erp')content.prepend(el('p',{class:'aerp-sale-origin '+(order.receipt_status==='pending'?'is-warning':'')},order.receipt_status==='pending'?'Venda registrada no ERP · Pagamento combinado a prazo. Confira o saldo atual em Ver conta financeira.':'Venda registrada no ERP · Recebimento informado manualmente. Confira eventuais estornos no financeiro.'));
            if(workspace==='erp'&&order.financial_title_id&&feature('finance')&&can('finance_read')&&!controls.textContent.includes('Ver conta financeira'))controls.prepend(button('Ver conta financeira',()=>{popup.close();return financeModule.titleDetail(order.financial_title_id);},'is-small'));
            const allocationRows=(order.items||[]).flatMap(item=>(item.operation_shares||[]).map(part=>[item.name,part.name,money(part.amount_cents)]));
            if(workspace==='erp'&&allocationRows.length)content.append(panel('Operações financeiras por item',table(['Item','Operação','Valor líquido'],allocationRows)));
            const pending=(order.items || []).filter(item=>Number(item.pending_quantity)>0);
            if(order.returned_cents>0)content.append(el('p',{class:'aerp-inline-warning'},'Devolvido: '+money(order.returned_cents)+' · Valor líquido mantido: '+money(order.total_cents-order.returned_cents)));
            if(order.returns?.length)content.append(table(['Devolução','Data','Valor','Motivo'],order.returns.map(row=>['#'+row.id,date(row.created_at),money(row.total_cents),row.reason])));
            if(order.source!=='erp'&&order.status==='completed'&&feature('pos')&&can('sales.refund')){controls.append(button('Devolver itens',()=>{popup.close();return operationsModule.returnForm(order);}));if(can('sale_create')&&feature('finance'))controls.append(button([icon('sync'),'Trocar produtos'],()=>{popup.close();return operationsModule.exchangeForm(order);},'is-positive'));}
            if(state.session?.experience?.production_enabled===true&&workspace==='erp'&&order.status==='completed'&&pending.length&&feature('inventory')&&can('order_all')&&can('stock_manage')&&productEditor){
                content.append(panel('Produção para esta venda',...pending.filter(item=>item.item_kind!=='service').map(item=>button(
                    el('span',{class:'aerp-button-content'},icon('stock'),'Produzir '+item.name),()=>{popup.close();return productEditor.produce(item.product_id,{id:order.id,pending:Number(item.pending_quantity)});},'is-small'))));
            }
            if(order.status==='completed' && pending.length && feature('inventory') && can('order_all') && can('inventory.write')) controls.prepend(button(el('span',{class:'aerp-button-content'},icon('vendors'),'Registrar entrega'),()=>{
                popup.close();formModal('Entregar encomenda · #'+order.id,[...pending.map(item=>field(item.name,input('qty_'+item.product_id,item.pending_quantity,'number',{required:true,min:0,max:item.pending_quantity,step:1}),true,'Pendente: '+number(item.pending_quantity))),field('Motivo',input('reason','Entrega de encomenda','text',{required:true,maxlength:190}),true)],values=>{
                    const items=pending.map(item=>({product_id:Number(item.product_id),quantity:integer(values['qty_'+item.product_id],0)})).filter(item=>item.quantity>0);if(!items.length)throw new Error('Informe ao menos uma quantidade para entregar.');
                    return api('orders/'+order.id+'/fulfill','POST',{items,reason:values.reason.trim()});
                },{success:'Entrega registrada. O estoque foi atualizado conforme o controle do produto.'});
            },'is-primary'));

            if (order.source!=='erp'&&order.status === 'completed' && !(order.returns||[]).length && feature('pos') && can('sales.refund')) controls.append(button('Estornar venda', async () => {
                const cash = await api('cash/session'); if (!cash.session) throw new Error('Abra seu caixa correspondente à venda para fazer o estorno.');
                popup.close(); confirmCommand('Estornar pedido #' + order.id, 'O estorno devolve os itens ao estoque e registra a reversão no seu caixa aberto correspondente à venda. Confirme o motivo.', reason => api('orders/' + order.id + '/refund', 'POST', { session_id: Number(cash.session.id), reason }), 'Venda estornada.');
            }, 'is-danger'));
        } catch (error) { toast(error.message, true); }
    }
    function openCash(registers) {
        registers = registers.filter(register => !register.occupied);
        if (!registers.length) { toast('Crie um caixa antes de abrir uma sessão.', true); return; }
        return formModal('Abrir meu turno', [field('Caixa', select('register_id', registers.map(register => [register.id, register.name])), true), field('Fundo inicial em dinheiro', input('opening', '0.00', 'text', { required: true, inputmode: 'decimal' }), true),...cashShiftFields()], values => api('cash/open', 'POST', { register_id: integer(values.register_id), opening_cents: cents(values.opening),...cashShiftPayload(values) }), { success: 'Turno aberto.', submitLabel: 'Abrir turno' });
    }
    function cashShiftFields(){return [field('Nome do turno',input('shift_name','Turno de caixa','text',{required:true,maxlength:60}),false,{tooltip:'Identifica esta abertura. Exemplo: Manhã ou Atendimento da tarde.'}),field('Duração prevista',select('shift_hours',[[8,'8 horas'],[4,'4 horas'],[6,'6 horas'],[12,'12 horas'],[24,'24 horas'],[0,'Sem horário previsto']],8),false,{tooltip:'Mostra quando conferir e fechar o turno. O sistema não fecha o caixa automaticamente.'})];}
    const cashShiftPayload=values=>({shift_name:values.shift_name.trim(),shift_hours:integer(values.shift_hours,0)});
    let preparingCashClose=false;
    async function beginCashClose(){
        if(preparingCashClose||state.busy||pdv?.isScanning?.()||root.querySelector('dialog[open]'))return;
        preparingCashClose=true;
        try{const token=state.token,data=await api('cash/session');if(token!==state.token||root.querySelector('dialog[open]'))return;
            if(!data.session){toast('Você não tem um turno aberto.');return;}
            state.cash=data.session;return operationsModule.closeCash(data.session);
        }finally{preparingCashClose=false;}
    }
    function shiftNote(session){return el('div',{},el('strong',{},session.shift_name||'Turno de caixa'),session.planned_close_at?el('small',{class:'aerp-cell-note'+(session.status==='open'&&new Date(session.planned_close_at.replace(' ','T')+'Z')<new Date()?' aerp-overdue':'')},'Término previsto: '+date(session.planned_close_at)):null);}
    function movementTable(movements){return table(['Data','Movimento','Motivo',el('span',{},'Entrada (crédito)',helpIcon('Entrada','Valor que aumenta o dinheiro da gaveta. É uma direção operacional, não um lançamento contábil.')),el('span',{},'Saída (débito)',helpIcon('Saída','Valor que reduz o dinheiro da gaveta. É uma direção operacional, não um lançamento contábil.'))],movements.map(item=>[date(item.created_at),({opening:'Fundo inicial',receipt:'Venda em dinheiro',withdrawal:'Retirada / sangria',float:'Entrada / suprimento',refund:'Devolução em dinheiro'})[item.type]||item.type,item.reason||'—',item.amount_cents>0?el('span',{class:'aerp-credit'},money(item.amount_cents)):'—',item.amount_cents<0?el('span',{class:'aerp-debit'},money(-item.amount_cents)):'—']));}
    async function editCashShift(session){
        const local=value=>{const d=new Date(value.replace(' ','T')+'Z');return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
        return formModal('Gerenciar turno',[field('Nome do turno',input('shift_name',session.shift_name||'Turno de caixa','text',{required:true,maxlength:60}),true),field('Término previsto',input('planned_close_at',session.planned_close_at?local(session.planned_close_at):'','datetime-local'),true,{tooltip:'Escolha um horário futuro nas próximas 24 horas. Deixe vazio para retirar a previsão. O turno permanece aberto até a conferência.'})],values=>api('cash/sessions/'+session.id+'/shift','PUT',{version:Number(session.shift_version),shift_name:values.shift_name.trim(),planned_close_at:values.planned_close_at?new Date(values.planned_close_at).toISOString().slice(0,19).replace('T',' '):null}),{success:'Turno atualizado.'});
    }
    async function cashView() {
        const data = await api('cash/session'); const registers = { items: data.registers || [] };
        state.cash = data.session || null; const cash = state.cash;
        if (can('cash.manage') && can('catalog.write') && state.view === 'cash') actions.append(button('Novo caixa', () => formModal('Novo caixa', [field('Nome', input('name', '', 'text', { required: true, maxlength: 100 }), true)], values => api('registers', 'POST', { name: values.name.trim() }))));
        const history = await listView('cash/sessions', '', items => table(['Turno', 'Caixa', 'Operador', 'Abertura', 'Situação', ''], items.map(session => [shiftNote(session), session.register_name || '#' + session.register_id, session.operator_name,date(session.opened_at), pill(session.status === 'closed' ? 'Encerrado' : 'Aberto', session.status === 'open' ? 'is-success' : ''), button('Resumo do turno', () => cashDetails(session.id), 'is-small')])),null,'status=all');
        if (!cash) return el('div', {}, empty('Seu caixa está fechado', 'Abra uma sessão para registrar vendas e movimentações.', can('cash.operate') ? button('Abrir caixa', () => openCash(registers.items || []), 'is-primary') : null), panel('Histórico de caixas', history));
        if (can('cash.operate') && state.view === 'cash') {
            actions.append(button('Movimentação', () => formModal('Movimentação de caixa', [field('Tipo', select('type', [['float', 'Suprimento'], ['withdrawal', 'Sangria']]), true), field('Valor', input('amount', '', 'text', { required: true, inputmode: 'decimal' }), true), field('Motivo', input('reason', '', 'text', { required: true, maxlength: 200 }), true)], values => api('cash/movement', 'POST', { session_id: Number(cash.id), type: values.type, amount_cents: cents(values.amount), reason: values.reason.trim() }))));
            actions.append(button(el('span',{class:'aerp-button-content'},icon('check'),'Fechar meu turno',keys?.badge('close_register')),beginCashClose,'is-primary'));
            if(can('cash_all'))actions.append(button('Gerenciar turno',()=>editCashShift(cash),'is-small'));
        }
        if(cash.blind_close||!can('cash_totals_read'))return el('div',{},el('div',{class:'aerp-cash-turn'},icon('clock'),shiftNote(cash)),panel('Conferência do turno',el('p',{class:'aerp-cash-blind-note'},icon('lock'),'Ao encerrar, informe a contagem física. A conferência de saldo fica com o responsável.')),panel('Turnos de caixa',history));
        const movements = cash.movements || [];
        const tenderSummary=cash.manual_tenders?.complete?el('div',{class:'aerp-cash-tenders'},cash.manual_tenders.items.filter(item=>item.amount_cents!==0).map(item=>el('div',{},muted(paymentName(item.method)),el('strong',{},money(item.amount_cents)))),cash.manual_tenders.items.every(item=>item.amount_cents===0)?muted('Nenhuma venda registrada neste turno.'):null):muted('Resumo por meio indisponível para sessões com mais de 2.000 vendas.');
        return el('div', {},el('div',{class:'aerp-cash-turn'},icon('clock'),shiftNote(cash)), el('div', { class: 'aerp-metrics' }, card('Fundo inicial', money(cash.opening_cents)),card('Entradas · crédito',money(cash.cash_flow.credit_cents)),card('Saídas · débito',money(cash.cash_flow.debit_cents)), card('Dinheiro esperado', money(cash.expected_cents))), panel('Meios de pagamento registrados',el('div',{},tenderSummary,muted('Valores líquidos das devoluções na posição atual. Cartão e Pix não comprovam liquidação.'))),panel('Movimentações do turno',movementTable(movements),cash.movements.length===100?muted('Últimos 100 movimentos. Abra o resumo do turno para consultar as outras páginas.'):null), panel('Turnos de caixa', history));
    }
    async function cashDetails(id) {
        const data = await api('cash/sessions/' + id); const session = data.session || data;const blind=session.blind_close===true||!can('cash_totals_read'); const results = el('div');
        const draw = current => {if(blind){results.replaceChildren(el('p',{class:'aerp-cash-blind-note'},icon('lock'),'Conferência de saldo disponível ao responsável.'));return;}results.replaceChildren(movementTable(current.movements||[]), paging({ total: current.movements_total, page: current.movements_page, per_page: current.movements_per_page }, load));};
        const load = async page => { results.setAttribute('aria-busy', 'true'); try { draw(await api('cash/sessions/' + id + '?page=' + page + '&per_page=25')); } catch (error) { toast(error.message, true); } finally { results.removeAttribute('aria-busy'); } };
        draw(session);
        if(session.manual_tenders?.complete)results.prepend(table(['Meio registrado','Vendas líquidas atuais'],session.manual_tenders.items.map(item=>[paymentName(item.method),money(item.amount_cents)])),muted('Posição atual das vendas desta sessão. Cartão e Pix não comprovam liquidação; dinheiro esperado vem das movimentações físicas.'));
        if(session.close_reason)results.prepend(el('p',{class:'aerp-inline-warning'},'Motivo do fechamento: '+session.close_reason));
        const controls=el('div',{class:'aerp-form-actions'});
        const popup=modal('Resumo do turno #' + id, el('div', { class: 'aerp-order-detail' },shiftNote(session), el('div', { class: 'aerp-metrics' },...(blind?[card('Dinheiro contado',session.counted_cents===null?'Em aberto':money(session.counted_cents)),card('Fechamento',date(session.closed_at))]:[card('Entradas · crédito',money(session.cash_flow.credit_cents)),card('Saídas · débito',money(session.cash_flow.debit_cents)), card('Dinheiro esperado', money(session.expected_cents)), card('Dinheiro contado', session.counted_cents === null ? 'Em aberto' : money(session.counted_cents)), card('Diferença', session.status === 'closed' ? money(session.variance_cents ?? (session.counted_cents - session.expected_cents)) : 'Em aberto'), card('Fechamento', date(session.closed_at))])), results,controls), true);
        if(session.status==='open'&&can('cash_all'))controls.append(button('Gerenciar turno',()=>{popup.close();return editCashShift(session);},'is-small'));
        if(session.status==='open' && can('cash_all'))controls.append(button('Encerrar com conferência',()=>{popup.close();formModal('Conferência gerencial do caixa',[field('Dinheiro contado',input('counted','','text',{required:true,inputmode:'decimal'}),true),field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],values=>api('cash/sessions/'+id+'/close','POST',{counted_cents:cents(values.counted),reason:values.reason.trim()}),{success:'Caixa encerrado com auditoria gerencial.'});},'is-primary'));
    }
    async function reportsView() {
        if (reportsModule) return reportsModule.render();
        const data = await api('reports?days=30'); const metrics = data.metrics || data.summary || data;
        const rows = data.products || data.top_products || [];
        const csv = rows.map(item => [item.name, item.product_id, item.quantity || 0, (Number(item.total_cents || 0) / 100).toFixed(2), (Number(item.margin_cents || 0) / 100).toFixed(2)]);
        if (can('reports.export') && state.view === 'reports') actions.append(button('Exportar CSV', () => exportCsv('erp-pdv-relatorio-produtos', ['Produto', 'Identificador', 'Quantidade', 'Receita', 'Margem bruta'], csv)));
        return el('div', {}, el('p', { class: 'aerp-period' }, 'Últimos 30 dias (UTC)'), el('div', { class: 'aerp-metrics' }, card('Receita', money(metrics.sales_cents)), card('Custo dos produtos', money(Number(metrics.sales_cents) - Number(metrics.margin_cents))), card('Margem bruta', money(metrics.margin_cents)), card('Ticket médio', money(metrics.average_ticket_cents))), panel('Produtos vendidos', table(['Produto', 'Identificador', 'Quantidade', 'Receita', 'Margem bruta'], rows.map(item => [item.name, '#' + item.product_id, number(item.quantity), money(item.total_cents), money(item.margin_cents)]))), panel('Estoque baixo', table(['Produto', 'SKU', 'Estoque'], (data.low_stock || []).map(item => [item.name, item.sku, number(item.stock)]))), data.cash ? panel('Caixas abertos', el('div', { class: 'aerp-metrics' }, card('Sessões abertas', number(data.cash.open_sessions)), card('Dinheiro esperado', money(data.cash.expected_cents)))) : null, feature('purchases') && can('purchases.read') && data.purchases_cents !== undefined ? panel('Compras no período', card('Compras recebidas', money(data.purchases_cents))) : null);
    }
    async function auditView() {
        return listView('audit', 'Buscar ação', items => table(['Data', 'Ação', 'Objeto', 'Identificador', 'Usuário'], items.map(item => [date(item.created_at), item.action, item.object_type, item.object_id ? '#' + item.object_id : '—', '#' + item.user_id])));
    }
    const companyIcons=[['auto','Automático'],['company','Edifício'],['products','Caixa de produto'],['purchases','Maleta'],['bank','Banco'],['pdv','Monitor'],['reports','Gráfico'],['customers','Pessoas'],['stock','Estoque']];
    const companyColors=[['auto','Automática'],['blue','Azul'],['teal','Verde'],['violet','Violeta'],['amber','Âmbar'],['rose','Rosa'],['slate','Cinza']];
    function companyBadge(appearance,index=0){
        const [defaultIcon]=companyIcons[1+index%(companyIcons.length-1)];
        const [defaultColor]=companyColors[1+index%(companyColors.length-1)];
        const key=companyIcons.slice(1).some(([id])=>id===appearance?.icon)?appearance.icon:defaultIcon;
        const color=companyColors.slice(1).some(([id])=>id===appearance?.color)?appearance.color:defaultColor;
        return el('span',{class:'aerp-company-card-logo','data-color':color,'aria-hidden':'true'},icon(key));
    }
    function addCompanyOrGroup(){
        const contracts=new Map((cfg.companyCreation||[]).filter(item=>item.remaining>0).map(item=>[item.id,item]));
        for(const group of cfg.groups?.creation||[])if(group.remaining>0&&!contracts.has(group.id))contracts.set(group.id,{id:group.id,name:group.name,remaining:0});
        const options=[...contracts.values()];
        if(!options.length)return;
        if(options.length===1)return createCompany(options[0]);
        const picker=modal('Adicionar empresa',el('div',{class:'aerp-group-choices'},...options.map(option=>button([icon('companyBuilding'),option.name,icon('arrow')],()=>{picker.close();return createCompany(option);},'aerp-creation-choice'))));
        return picker;
    }
    function companySelector(companies, inline = false) {
        if(!companies.length)return missingCompany();
        const error=el('p',{class:'aerp-form-error',role:'alert',hidden:true});
        const grid=el('div',{class:'aerp-company-cards'});
        for(const group of cfg.groups?.items||[]){
            const count=group.company_ids?.length||0;
            grid.append(el('article',{class:'aerp-company-card is-group-card'},button(el('span',{class:'aerp-company-card-front'},el('span',{class:'aerp-company-card-logo','data-color':'violet'},icon('team')),el('small',{class:'aerp-entity-label'},'Grupo empresarial'),el('strong',{},group.name),el('small',{},count+' '+(count===1?'cadastro vinculado':'cadastros vinculados')),el('span',{class:'aerp-company-card-enter'},'Visão do grupo',icon('arrow'))),()=>showGroup(group.id),'aerp-company-card-access')));
        }
        const current=contextGeneration;
        const open=async(company,card)=>{
            if(companyChanging)return;
            error.hidden=true;card.classList.add('is-selecting');
            grid.querySelectorAll('button').forEach(control=>control.disabled=true);
            try{await changeCompany(company.id);}
            catch(failure){error.textContent=failure.message;error.hidden=false;}
            finally{
                if(grid.isConnected&&!companyChanging){
                    grid.querySelectorAll('button').forEach(control=>control.disabled=false);
                    card.classList.remove('is-selecting');
                }
            }
        };
        companies.forEach((company,index)=>{
            let fetched=false,loading=false,hoverTimer=null;
            const details=el('span',{class:'aerp-company-card-summary','aria-live':'polite'},el('strong',{},company.name),el('small',{},'Abrir detalhes para consultar o resumo'));
            const group=cfg.groups?.items?.find(item=>item.company_ids?.includes(company.id));
            const personal=company.kind==='person';
            const front=el('span',{class:'aerp-company-card-front'},companyBadge(personal?{...company.appearance,icon:'customers'}:company.appearance,index),el('small',{class:'aerp-entity-label'},personal?'Pessoa física · CPF':'Empresa'),el('strong',{},company.name),group?el('small',{class:'aerp-company-parent-label'},icon('team'),group.name):null,el('span',{class:'aerp-company-card-enter'},'Acessar '+(personal?'cadastro':'empresa'),icon('arrow')));
            const faces=el('span',{class:'aerp-company-card-faces'},front,details);
            const card=el('article',{class:'aerp-company-card'+(group?' is-group-company':''),'data-entity-kind':personal?'person':'company'});
            card.style.setProperty('--card-index',String(Math.min(index,8)));
            const access=button(faces,()=>open(company,card),'aerp-company-card-access',{'aria-label':'Acessar '+company.name});
            const load=async()=>{
                if(loading||fetched||current!==contextGeneration||companyChanging||!card.isConnected)return;
                loading=true;details.replaceChildren(el('strong',{},company.name),el('small',{},'Consultando resumo…'));
                try{
                    const result=await api('companies/'+company.id+'/summary');
                    if(current!==contextGeneration||!card.isConnected)return;
                    details.replaceChildren(el('strong',{},company.name),el('small',{},result.role));
                    if(result.due)for(const [key,label] of [['income','A receber'],['expense','A pagar']]){
                        const amount=result.due[key]?.amount_cents;
                        if(Number.isSafeInteger(amount)&&amount>=0)details.append(el('span',{class:'aerp-company-card-figure'},label,el('b',{},money(amount))));
                    }
                    if(Number.isSafeInteger(result.low_stock)&&result.low_stock>=0)details.append(el('span',{},result.low_stock+' produto(s) no estoque mínimo'));
                    details.append(el('small',{},'Clique para acessar'));fetched=true;
                }catch(failure){if(failure.name!=='AbortError'&&current===contextGeneration&&card.isConnected)details.replaceChildren(el('strong',{},company.name),el('small',{},'Resumo indisponível. Você pode acessar a empresa.'));}
                finally{loading=false;}
            };
            const toggle=button(el('span',{class:'aerp-button-content'},icon('info'),'Resumo'),()=>{const expanded=card.classList.toggle('is-flipped');toggle.setAttribute('aria-expanded',String(expanded));if(expanded)return load();},'aerp-company-card-info',{'aria-label':'Resumo de '+company.name,'aria-expanded':'false'});
            card.append(access,toggle);grid.append(card);
            card.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')hoverTimer=setTimeout(()=>{if(!card.isConnected||companyChanging)return;card.classList.add('is-flipped');toggle.setAttribute('aria-expanded','true');load();},180);});
            card.addEventListener('pointerleave',event=>{clearTimeout(hoverTimer);if(event.pointerType==='mouse'&&!card.contains(document.activeElement)){card.classList.remove('is-flipped');toggle.setAttribute('aria-expanded','false');}});
            card.addEventListener('keydown',event=>{if(event.key==='Escape'){card.classList.remove('is-flipped');toggle.setAttribute('aria-expanded','false');access.focus();}});
        });
        const name=String(cfg.currentAccountName||'').trim().split(/\s+/)[0];
        const mark=el('div',{class:'aerp-company-welcome-mark'},el('img',{src:cfg.assets+'brand/azul-avante.svg',alt:'',width:38,height:38}),el('span',{},el('strong',{},'Avante'),el('small',{},'ERP')));
        const ambience=el('div',{class:'aerp-company-ambience','aria-hidden':'true'},el('span',{}),el('span',{}),el('span',{}));
        const content=el('section',{class:'aerp-company-welcome','aria-labelledby':'aerp-company-welcome-title'},ambience,el('header',{},mark,el('h1',{id:'aerp-company-welcome-title'},name?'Boas-vindas, '+name:'Boas-vindas'),el('p',{},'Em qual empresa você vai trabalhar?')),error,grid,pageLink('Equipe e convites','team','aerp-button is-small aerp-invitation-entry'));
        if((cfg.companyCreation||[]).some(item=>item.remaining>0)||(cfg.groups?.creation||[]).some(item=>item.remaining>0))content.append(button([icon('plus'),'Adicionar empresa'],addCompanyOrGroup,'is-primary aerp-directory-add'));
        if(inline){root.classList.add('is-choosing-company');return content;}
        return modal('Selecionar empresa',content,true);
    }
    function missingCompany(){
        return empty('Seu vínculo precisa ser conferido',cfg.currentAccountName?'Conta conectada: '+cfg.currentAccountName+'. Solicite ao administrador que confira a empresa, o plano e o vínculo ativo desta conta.':'Solicite ao administrador que confira a empresa, o plano e o vínculo ativo desta conta.',el('div',{class:'aerp-empty-actions'},button('Consultar novamente',init,'is-primary'),pageLink('Equipe e convites','team','aerp-button is-small'),cfg.logout?el('a',{class:'aerp-button',href:cfg.logout},'Sair e usar outra conta'):null));
    }
    function createCompany(option,companyOnly=false){
        const groupOption=cfg.groups?.creation?.find(item=>item.id===option.id&&item.remaining>0);
        if(!companyOnly&&groupOption){
            const picker=modal('Adicionar empresa',el('div',{class:'aerp-creation-options'},
                option.remaining>0?button([icon('companyBuilding'),el('span',{},el('strong',{},'Empresa'),el('small',{},'Cadastro próprio, financeiro e equipe')),icon('arrow')],()=>{picker.close();return createCompany(option,true);},'aerp-creation-choice'):null,
                button([icon('team'),el('span',{},el('strong',{},'Grupo empresarial'),el('small',{},'Visão conjunta dos cadastros vinculados')),icon('arrow')],()=>{picker.close();return groupsModule.create(groupOption);},'aerp-creation-choice')));return picker;
        }
        if(companyChanging||pendingWrites||state.busy||pdv?.isScanning?.()||root.querySelector('dialog[open]')){toast('Conclua a ação atual antes de adicionar uma empresa.');return;}
        if(!option.remaining){toast('Todas as vagas desta contratação já estão em uso.');return;}
        if(option.id!==state.session?.company?.id)return changeCompany(option.id,{create:true});
        if(!can('company_settings'))return;
        if((pdv?.hasDrafts?.()||state.cart.length||onboardingModule?.hasDrafts())&&!confirm('Criar e configurar outra empresa? As alterações ainda não salvas nesta tela serão descartadas ao abrir a nova empresa.'))return;
        return formModal('Adicionar empresa',[
            el('div',{class:'aerp-wide aerp-company-quota'},el('strong',{},option.name),el('span',{},option.used+' de '+option.limit+' empresas em uso · '+option.remaining+' '+(option.remaining===1?'vaga disponível':'vagas disponíveis'))),
            field('Nome da nova empresa',input('name','','text',{required:true,maxlength:190,autocomplete:'organization',placeholder:'Ex.: Loja Centro'}),true,{tooltip:'Nome exibido no seletor. Os dados fiscais e o endereço serão configurados na próxima tela.'}),
            el('p',{class:'aerp-wide aerp-muted'},'Depois de criar, você configura esta empresa. Produtos, caixa, financeiro, integrações e equipe terão cadastros próprios.')
        ],values=>api('companies','POST',{name:values.name.trim()}),{submitLabel:'Criar e configurar',refresh:false,success:'Empresa criada.',onSuccess:result=>{
            if(!Number.isSafeInteger(result.id)||result.id<1)return;
            allowLeave=true;const url=new URL(cfg.dashboard.replace(/\/?$/,'/')+'onboarding',location.href);url.searchParams.set('company',result.id);location.assign(url.href);
        }});
    }
    function companyControl(){
        const companyName=state.session?.company?.name||cfg.company?.name||'Escolher empresa';
        const menu=el('details',{class:'aerp-company-menu'});
        const summary=el('summary',{'aria-label':'Empresa ativa: '+companyName+'. Escolher empresa'},
            el('span',{class:'aerp-company-picker-icon','aria-hidden':'true','data-company-brand':''},icon('companyBuilding')),
            el('span',{class:'aerp-company-picker-copy'},el('span',{class:'aerp-company-picker-label','aria-hidden':'true'},'Empresa ativa'),
                el('strong',{},companyName)),icon('chevron'));
        const search=input('company_search','','search',{placeholder:'Buscar empresa','aria-label':'Buscar empresa',autocomplete:'off'}),items=el('div',{class:'aerp-company-list',role:'group','aria-label':'Suas empresas'});
        const contracts=el('div',{class:'aerp-company-contracts'}),groupCreation=el('div',{class:'aerp-company-contracts'});
        const panel=el('div',{class:'aerp-company-popover aerp-glass-popover'},
            el('div',{class:'aerp-company-search'},icon('search'),search),contracts,groupCreation,items);
        contracts.hidden=true;
        let companies=[],loading=false,loadedAt=0;
        const drawContracts=options=>{
            cfg.companyCreation=options;
            const available=options.some(option=>option.remaining>0)||cfg.groups?.creation?.some(option=>option.remaining>0);
            contracts.replaceChildren(...(available?[button([icon('plus'),'Adicionar empresa'],()=>{menu.open=false;return addCompanyOrGroup();},'aerp-company-add')]:[]));
            contracts.hidden=!available;
        };
        const draw=()=>{
            const normalize=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
            const matches=companies.filter(company=>normalize(company.name).includes(normalize(search.value.trim())));
            items.replaceChildren(...matches.map(company=>{
                const active=company.id===(state.session?.company?.id||cfg.company?.id);
                return button(el('span',{class:'aerp-company-option-content'},companyBadge(company.appearance,companies.indexOf(company)),el('span',{},company.name),active?icon('check'):null),()=>{if(active){menu.open=false;summary.focus();return;}return changeCompany(company.id);},'aerp-company-option'+(active?' is-active':''),{'aria-current':active?'true':null});
            }));
            const groups=(cfg.groups?.items||[]).filter(group=>normalize(group.name).includes(normalize(search.value.trim())));
            items.prepend(...groups.map(group=>button([icon('team'),el('span',{},el('strong',{},group.name),el('small',{},'Grupo empresarial')),icon('arrow')],()=>{menu.open=false;return showGroup(group.id);},'aerp-company-option is-group-option')));
            if(!matches.length)items.append(muted(search.value?'Nenhuma empresa com esse nome.':'Nenhuma empresa disponível.'));
        };
        const load=async()=>{if(loading||(companies.length&&Date.now()-loadedAt<60000))return;loading=true;const generation=contextGeneration;contracts.replaceChildren();items.replaceChildren(el('p',{role:'status'},'Carregando suas empresas…'));try{const data=await api('companies');if(!menu.isConnected||generation!==contextGeneration)return;companies=data.items||[];cfg.groups=data.groups||{items:[],creation:[]};loadedAt=Date.now();draw();drawContracts(data.creation||[]);groupCreation.replaceChildren();if(cfg.groups.archived_available)groupCreation.append(button([icon('archive'),'Grupos arquivados'],()=>{menu.open=false;return showGroup(null);},'aerp-company-add'));}catch(error){if(menu.isConnected&&generation===contextGeneration&&error.name!=='AbortError')items.replaceChildren(muted('Não foi possível consultar suas empresas.'),button('Tentar novamente',load,'is-small'));}finally{loading=false;}};
        if(cfg.groups?.items?.length)panel.append(button([icon('company'),'Voltar ao grupo'],()=>{menu.open=false;return showGroup(cfg.groups.preferred||null);},'aerp-company-add'));
        menu.append(summary,panel);menu.addEventListener('toggle',()=>{if(menu.open){root.querySelectorAll('.aerp-company-menu[open]').forEach(other=>{if(other!==menu)other.open=false;});load();}});
        search.addEventListener('input',draw);
        menu.addEventListener('keydown',event=>{
            if(event.key==='Escape'){event.preventDefault();menu.open=false;summary.focus();return;}
            if(!menu.open||!['ArrowDown','ArrowUp','Home','End'].includes(event.key)||document.activeElement===search&&['Home','End'].includes(event.key))return;
            event.preventDefault();const controls=[search,...contracts.querySelectorAll('button'),...items.querySelectorAll('button')];
            const current=controls.indexOf(document.activeElement);
            const delta=event.key==='ArrowDown'?1:-1;
            const next=event.key==='Home'?0:event.key==='End'?controls.length-1:current<0?(delta===1?0:controls.length-1):(current+delta+controls.length)%controls.length;
            controls[next]?.focus();
        });return menu;
    }
    let companyLogoRequest=0;
    async function refreshCompanyLogo(){
        const mark=root.querySelector('[data-company-brand]'),id=state.session?.company?.id,generation=++companyLogoRequest;
        if(!mark||!id)return;
        mark.replaceChildren(icon('companyBuilding'));
        try{
            const result=await api('private-assets?kind=company_logo&object_id='+id);
            const asset=result.items?.[0];
            if(!asset||generation!==companyLogoRequest||!mark.isConnected)return;
            const blob=await api('private-assets/'+asset.id+'/content','GET',undefined,true);
            if(generation!==companyLogoRequest||!mark.isConnected||state.session?.company?.id!==id||blob.type!=='image/jpeg')return;
            const url=URL.createObjectURL(blob);
            const logo=el('img',{src:url,width:32,height:32,alt:'',decoding:'async'});
            const release=()=>URL.revokeObjectURL(url);
            logo.addEventListener('load',release,{once:true});logo.addEventListener('error',release,{once:true});
            mark.replaceChildren(logo);
        }catch(_){/* Logo is optional; the authenticated selector remains usable. */}
    }
    let releaseChecked=false;
    async function showRelease(){
        if(releaseChecked||cfg.version!=='0.131.0'||workspace!=='erp'||state.session?.workspace?.setup_required)return;
        const session=state.session;
        const active=root.querySelector('dialog[open]');
        if(active){active.addEventListener('close',()=>showRelease(),{once:true});return;}
        try{
            const {show}=await api('me/release','POST',{version:cfg.version});releaseChecked=true;
            if(!show||session!==state.session)return;
            const open=()=>{
                if(session!==state.session)return;
                const dialog=root.querySelector('dialog[open]');
                if(dialog){dialog.addEventListener('close',open,{once:true});return;}
                const scene=el('div',{class:'aerp-release-scene','aria-hidden':'true'},
                    el('span',{},el('img',{src:cfg.assets+'brand/hera-orbit.svg',width:34,height:34,alt:''})),el('span',{},icon('chat')),el('span',{},icon('reports')));
                const body=el('div',{class:'aerp-release aerp-release-074'},
                    el('section',{class:'aerp-release-hero'},el('span',{},'Avante ERP '+cfg.version),scene,
                        el('h3',{},'Conheça o Hera.'),el('p',{},'Consultas, rotinas e cadastros guiados nos acessos da sua empresa.')),
                    el('ul',{},el('li',{},cue('chat','catalog'),'Hera reúne ferramentas autorizadas e abre as rotinas do Avante para você conferir os dados.'),
                        el('li',{},cue('audit','bank'),'No Grupo, escolha a empresa da Hera e acesse valores a receber com menos passos.'),
                        el('li',{},cue('info','insight'),'Mensagens mais compactas, Centros de Custo organizados e ícones nos campos dos popups.')));
                const popup=modal('Novidades do Avante',body,true);
                body.append(button('Entendi',popup.close,'is-primary'));
            };
            open();
        }catch(_){/* Novidades não interrompem o acesso ao ERP. */}
    }
    async function changeCompany(id,options={}){
        if(companyChanging)return;
        if(!root.classList.contains('is-choosing-company')&&id===(state.session?.company?.id||cfg.company?.id))return;
        if(pendingWrites||state.busy||pdv?.isScanning?.()||root.querySelector('dialog[data-busy="1"],dialog[data-pending="1"]')){toast('Conclua ou confirme o envio atual antes de trocar a empresa.');return;}
        if((pdv?.hasDrafts?.()||state.cart.length||onboardingModule?.hasDrafts()||root.querySelector('dialog[open] form'))&&!confirm('Trocar de empresa e sair das alterações ainda não salvas?'))return;
        // Preserve only a known page, never the previous company's object IDs, query or filters.
        // A fresh document resolves permissions again and falls back if that page is unavailable.
        const page=allowedViews.includes(options.view)?options.view:allowedViews.includes(state.view)?state.view:(workspace==='pdv'?'pdv':'dashboard');
        const destination=new URL(viewUrl(page),location.href);destination.search='';
        if(typeof options.workflow==='string'&&/^(create|view)\.[a-z_]{1,40}$/.test(options.workflow))destination.searchParams.set('luca_workflow',options.workflow);
        if(options.create){destination.pathname=new URL(cfg.dashboard,location.href).pathname;destination.hash='';destination.searchParams.set('create_company','1');}
        companyChanging=true;clearSensitiveState();state.session=null;++state.token;root.querySelectorAll('dialog').forEach(node=>{node.close();node.remove();});root.querySelectorAll('.aerp-company-menu').forEach(node=>node.open=false);actions?.replaceChildren();sidebar.inert=true;root.querySelector('.aerp-topbar').inert=true;
        main.replaceChildren(el('div',{class:'aerp-company-transition',role:'status'},el('span',{class:'aerp-company-transition-mark'},icon('company')),el('strong',{},'Abrindo empresa…'),el('span',{class:'aerp-progress-line','aria-hidden':true})));window.AERP_MOTION?.appear(main.firstElementChild);
        try{const result=await api('session/company','POST',{company_id:id});if(result.selected!==id)throw new Error('Seleção não confirmada.');companyChannel?.postMessage({type:'invalidate'});allowLeave=true;history.replaceState(null,'',destination.href);location.reload();}
        catch(error){sidebar.inert=true;main.replaceChildren(empty('Confira a empresa ativa','A troca não pôde ser confirmada. Atualize o acesso antes de continuar.',button('Atualizar acesso',()=>location.reload(),'is-primary')));}
    }
    async function attachGroupAssistant(id,companies,token,preferred=null){
        if(!companies?.length)return;
        const host=root.querySelector('.aerp-topbar-utilities');if(!host)return;
        const picker=select('luca_company',companies.map(c=>[c.id,c.name]),companies.some(c=>Number(c.id)===preferred)?preferred:companies[0].id);picker.setAttribute('aria-label','Empresa da Hera');
        const launch=button([el('img',{src:cfg.assets+'brand/hera-orbit.svg',width:25,height:25,alt:''}),el('span',{},'Hera')],async event=>{
            if(state.busy||companyChanging)return;
            const selected=Number(picker.value);if(!companies.some(c=>Number(c.id)===selected))return;
            if(groupAssistant){groupAssistant.dispose();groupAssistant=null;}
            const session=await api('groups/'+id+'/assistant/'+selected+'/session');if(token!==state.token)return;
            const scopedState={session,get busy(){return state.busy;},set busy(value){state.busy=value;}};
            const scopedApi=(path,method='GET',payload,file=false,options={})=>{
                if(token!==state.token||Number(picker.value)!==selected)throw new DOMException('Contexto alterado.','AbortError');
                if(file||!/^assistant\/(?:status|message|context|products|propose|confirm|threads|history|research|resource|workflow)$/.test(path))throw new Error('Esta ferramenta não está disponível neste contexto.');
                return api('groups/'+id+'/assistant/'+selected+'/'+path.slice(10),method,payload,false,options);
            };
            const toCompany=workflow=>{
                if(workflow.company_id!==selected)return;
                if(['create.payable','create.receivable','view.payables','view.receivables'].includes(workflow.id))return groupsModule.openWorkflow(id,selected,workflow.id);
                const pages={product:'products',service:'products',customer:'customers',vendor:'vendors',quote:'quotes',sale:'orders',payable:'payables',receivable:'receivables',receipt:'financial_activity',purchase:'purchases',period_report:'reports',catalog:'products',recipes:'recipes',banking:'bank_reconciliation',titles:'payables'};
                const view=workflow.id.startsWith('view.')?workflow.id.slice(5):pages[workflow.id.slice(7)];
                if(!allowedViews.includes(view)||workflow.company_id!==selected)return;
                return changeCompany(selected,{view,workflow:workflow.id});
            };
            groupAssistant=window.AERP_ASSISTANT?.({cfg,state:scopedState,api:scopedApi,el,button,input,field,icon,money,cents,integer,toast,
                can:key=>session.permissions.includes(permissionNames[key]||key),feature:key=>session.features.includes(key),
                openWorkflow:toCompany,navigate:view=>toCompany({id:'view.'+view,company_id:selected}),
                openProduct:()=>toCompany({id:'view.products',company_id:selected}),openOrder:()=>toCompany({id:'view.orders',company_id:selected}),
                openQuote:()=>toCompany({id:'view.quotes',company_id:selected}),openTitle:()=>toCompany({id:'view.financial_activity',company_id:selected})});
            await groupAssistant?.open(event);
        },'aerp-assistant-trigger',{'aria-label':'Abrir Hera para a empresa selecionada'});
        picker.addEventListener('change',()=>{if(state.busy||groupAssistant?.hasPending()){picker.value=picker.dataset.current||String(companies[0].id);return;}groupAssistant?.dispose();groupAssistant=null;picker.dataset.current=picker.value;});
        picker.dataset.current=picker.value;
        host.append(el('div',{class:'luca-group-launch'},picker,launch));
    }

    async function showGroup(id=null,tab='overview',range=null){
        if(companyChanging||pendingWrites||state.busy||root.querySelector('dialog[data-busy="1"],dialog[data-pending="1"]')){toast('Conclua a ação atual antes de abrir o grupo.');return;}
        if((pdv?.hasDrafts?.()||state.cart.length||onboardingModule?.hasDrafts()||root.querySelector('dialog[open][data-dirty="1"] form'))&&!confirm('Abrir o grupo e sair das alterações ainda não salvas?'))return;
        clearSensitiveState();state.session=null;cfg.company=null;state.view='business_group';++state.token;
        root.querySelectorAll('dialog').forEach(node=>{node.close();node.remove();});shell();
        root.classList.remove('is-choosing-company','is-onboarding');root.classList.add('is-group-context');
        sidebar.inert=false;root.querySelector('.aerp-topbar').inert=false;title.textContent='Grupo empresarial';actions.replaceChildren();main.dataset.motionPage='business_group';
        const token=state.token;
        const sidebarContent=el('div',{class:'aerp-sidebar-panel'},el('div',{class:'aerp-group-nav-brand'},icon('team'),el('span',{},el('small',{},'GRUPO EMPRESARIAL'),el('strong',{},'Visão conjunta'))));
        const groupNav=el('nav',{class:'aerp-group-sidebar aerp-sidebar-scroll','aria-label':'Navegação do grupo'});sidebarContent.append(groupNav);
        if(id)for(const [key,label,symbol] of [['overview','Painel do grupo','dashboard'],['companies','Empresas','company'],['banking','Conciliação bancária','bank'],['payables','Contas a pagar','moneyOut'],['receivables','Valores a receber','moneyIn'],['centers','Centros de custo','company'],['reports','Relatórios','reports'],['requests','Solicitações','bell']])groupNav.append(button([icon(symbol),el('span',{},label)],()=>showGroup(id,key,range),'aerp-nav-link'+(key===tab?' is-active':''),{'aria-current':key===tab?'page':null,'data-group-area':key}));

        if((cfg.companyCreation||[]).some(item=>item.remaining>0)||(cfg.groups?.creation||[]).some(item=>item.remaining>0))sidebarContent.append(button([icon('plus'),'Adicionar empresa'],addCompanyOrGroup,'is-primary'));
        sidebar.replaceChildren(sidebarContent);main.replaceChildren(skeleton('table'));
        const destination=new URL(cfg.dashboard,location.href);destination.hash=id?'group-'+id:'groups';history.replaceState(null,'',destination.href);
        try{
            const directory=await api('companies');cfg.companies=directory.items||[];cfg.companyCreation=directory.creation||[];cfg.groups=directory.groups;
            sidebarContent.querySelectorAll('button.is-primary').forEach(node=>node.remove());
            if(cfg.companyCreation.some(item=>item.remaining>0)||cfg.groups.creation.some(item=>item.remaining>0))sidebarContent.append(button([icon('plus'),'Adicionar empresa'],addCompanyOrGroup,'is-primary'));
            const content=id?await groupsModule.render(id,tab,range):await groupsModule.choose(cfg.groups);if(token!==state.token)return;
            if(id){await api('groups/'+id+'/open','POST',{});if(token!==state.token)return;cfg.groups.preferred=id;}
            main.replaceChildren(content);if(id)await attachGroupAssistant(id,content.lucaCompanies,token,content.lucaPreferredCompany);sidebarContent.querySelector('.aerp-group-nav-brand strong').textContent=content.dataset.groupName||'Seus grupos';if(content.dataset.groupReports==='0')sidebarContent.querySelector('[data-group-area=reports]')?.remove();window.AERP_MOTION?.page(main);showRelease();
        }
        catch(error){if(token===state.token&&error.name!=='AbortError')main.replaceChildren(empty('Grupo indisponível',displayError(error),button('Consultar grupos',()=>showGroup(null),'is-primary')));}
    }
    async function init() {
        if(starting)return;starting=true;
        root.classList.toggle('is-onboarding',state.view==='onboarding');root.classList.toggle('is-eye-comfort',state.session?.experience?.eye_comfort===true);
        root.classList.toggle('is-choosing-company',Boolean(cfg.chooseCompany&&cfg.companies?.length>1));
        state.session=null;shell();sidebar.inert=true;root.querySelector('.aerp-topbar').inert=true;main.replaceChildren(skeleton('table'));
        try {
            // Embedded shell errors are a snapshot. Recheck the authenticated directory first.
            const bootstrap=await api('bootstrap'),directory=bootstrap.directory;cfg.companies=directory.items||[];cfg.companyCreation=directory.creation||[];cfg.currentAccountName=directory.account?.name||'';cfg.groups=directory.groups||{items:[],creation:[]};
            const groupMatch=/^#group-([1-9][0-9]{0,17})$/.exec(location.hash);
            if(workspace==='erp'&&!cfg.onboardingCompany&&((groupMatch)||location.hash==='#groups'||(cfg.view==='dashboard'&&!location.hash&&!new URL(location.href).search&&cfg.groups.items.length))){await showGroup(groupMatch?Number(groupMatch[1]):cfg.groups.preferred||null);return;}
            if(!cfg.companies.length){root.classList.remove('is-choosing-company');main.replaceChildren(location.hash==='#team'?teamInvitationView():missingCompany());return;}
            if(cfg.chooseCompany&&cfg.companies.length>1){main.replaceChildren(location.hash==='#team'?teamInvitationView():companySelector(cfg.companies,true));return;}
            const target=cfg.onboardingCompany||(cfg.error&&cfg.companies.length===1?cfg.companies[0].id:null);
            if(target){
                if(!cfg.companies.some(company=>company.id===Number(target))){main.replaceChildren(companySelector(cfg.companies,true));return;}
                const selected=await api('session/company','POST',{company_id:Number(target)});
                if(selected.selected!==Number(target))throw new Error('Seleção não confirmada. Atualize o acesso.');
                cfg.error=null;cfg.company=null;cfg.onboardingCompany=null;companyChannel?.postMessage({type:'invalidate'});
            }
            state.session = !target&&bootstrap.session ? bootstrap.session : await api('session'); root.classList.remove('is-choosing-company');shell();
            if(state.session.workspace?.setup_required&&workspace==='pdv'){allowLeave=true;location.replace(new URL('onboarding',cfg.dashboard.replace(/\/?$/,'/')).href);return;}
            if (!state.session.company) { main.replaceChildren(missingCompany()); return; }
            const requested = canonicalView(location.hash.replace('#', ''));
            if(requested&&names[requested]&&routeVisible(requested))state.view=requested;
            if(!routeVisible(state.view))state.view=viewEntries.keys().next().value||(workspace==='pdv'?'pdv':'dashboard');
            if(requested&&requested!==state.view)history.replaceState(null,'',viewUrl(state.view));
            if(state.session.workspace?.setup_required&&workspace==='erp'){state.view='onboarding';history.replaceState(null,'',viewUrl('onboarding'));}
            if(cfg.view==='inventory' || location.hash==='#stock') history.replaceState(null, '', viewUrl(state.view));
            await renderView();
            refreshCompanyLogo();
            showRelease();
            if(new URL(location.href).searchParams.get('create_company')==='1'){
                const clean=new URL(location.href);clean.searchParams.delete('create_company');history.replaceState(null,'',clean.href);
                const option=directory.creation?.find(item=>item.id===state.session.company.id);if(option)createCompany(option);
            }
            const mpResult=new URL(location.href).searchParams.get('mp_result');
            if(mpResult==='connected'||mpResult==='failed'){
                toast(mpResult==='connected'?'Conta Mercado Pago conectada.':'Não foi possível conectar. '+oauthMessage(new URL(location.href).searchParams.get('oauth_step')),mpResult==='failed');
                const clean=new URL(location.href);clean.searchParams.delete('mp_result');clean.searchParams.delete('oauth_step');history.replaceState(null,'',clean.href);
            }
        } catch (error) {
            if(['aerp_company_required','aerp_forbidden'].includes(error.code)&&cfg.companies?.length)main.replaceChildren(companySelector(cfg.companies,true));
            else main.replaceChildren(empty('Acesso indisponível',displayError(error),el('div',{class:'aerp-empty-actions'},button('Tentar novamente',init,'is-primary'),el('a',{class:'aerp-button',href:cfg.dashboard},'Atualizar acesso'),cfg.logout?el('a',{class:'aerp-button',href:cfg.logout},'Sair'):null)));
        }
        finally{starting=false;transition?.ready();const id=new URL(location.href).searchParams.get('luca_workflow');if(id&&state.session?.company){const clean=new URL(location.href);clean.searchParams.delete('luca_workflow');history.replaceState(null,'',clean.href);void openHeraWorkflow({id,company_id:state.session.company.id}).catch(error=>toast(displayError(error),true));}}
    }
    window.addEventListener('pagehide', () => { if(renderedView)workspaceState?.set(renderedView,{scroll:window.scrollY}); catalogReview?.dispose();onboardingModule?.dispose();commerceModule?.dispose();clearSensitiveState(); attempts.clear(); companyChannel?.close(); main?.replaceChildren(); root.querySelectorAll('dialog').forEach(dialog => { dialog.close(); dialog.remove(); }); });
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    window.addEventListener('beforeunload',event=>{if(!allowLeave&&(pendingWrites>0 || state.busy || assistantModule?.hasPending() || onboardingModule?.hasDrafts() || pdv?.hasDrafts?.() || state.cart.length || root.querySelector('dialog[data-pending="1"],dialog[open][data-dirty="1"]'))){event.preventDefault();event.returnValue='';}});
    window.addEventListener('popstate', () => { const group=/^#group-([1-9][0-9]{0,17})$/.exec(location.hash);if(workspace==='erp'&&(group||location.hash==='#groups')){showGroup(group?Number(group[1]):null);return;}if(state.view==='business_group'){location.reload();return;} const requested = canonicalView(location.hash.replace('#', '')) || (location.pathname.replace(/\/+$/,'').endsWith('/onboarding')?'onboarding':workspace==='pdv'?'pdv':'dashboard'); if (allowedViews.includes(requested) && routeVisible(requested)) { if(location.hash==='#stock')history.replaceState(null, '', viewUrl(requested));navigate(requested, false); } });
    screens=window.AERP_SCREEN_OPTIONS?.({api,el,button,input,select,field,formModal,icon});
    catalogReview=window.AERP_CATALOG_REVIEW?.({state,api,el,button,input,field,select,icon,money,number,modal,formModal,remotePicker,table,paging,showOrder,toast,can,feature,today,integer,empty,manualSaleForm:()=>commerceModule.manualSaleForm()});
    commerceModule=window.AERP_COMMERCE?.({customerButton:picker=>catalogReview.customerButton(picker),presetChoice,accountSelect,bankSelect,assets:cfg.assets,fileDrop,today,contactForm,term,feature,navigate,showOrder,productForm,paging,state,api,el,button,input,field,select,icon,can,money,number,date,cents,integer,modal,formModal,table,listView,remotePicker,renderView,getActions:()=>actions,toast,helpIcon});
    productEditor=window.AERP_PRODUCT_EDITOR?.({ncmEnabled:()=>cfg.assistantChat===true,state,recipeFlow:(...args)=>window.AERP_RECIPE_FLOW?.({el,button,input,select,field,icon,modal,number},...args),term,productionEnabled:()=>state.session?.experience?.production_enabled===true,productOperationsEnabled:()=>state.session?.experience?.product_operations===true,fileDrop,toast,uploadPhoto:(id,file)=>commerceModule.uploadProductPhoto(id,file),modal,attachments:(...args)=>commerceModule.attachments(...args),api,el,button,input,field,helpIcon,select,icon,cents,integer,can,feature,formModal,remotePicker,choices});
    teamModule=window.AERP_TEAM?.({toast,acceptInvitation:()=>myAccountModule.acceptInvitation(),modal,state,api,el,button,input,field,select,muted,icon,formModal,table,listView,paging,getActions:()=>actions});
    keys=window.AERP_KEYBOARD?.({state,el});accountModule=window.AERP_ACCOUNT?.({state,api,el,input,field,select,formModal,keys});
    printingModule=window.AERP_PRINTING?.({autoRead,state,api,el,button,input,field,select,muted,modal,can,toast,browserPrint:browserPrintReceipt,preferences:()=>accountModule.open('printing')});
    salesModule=window.AERP_SALES?.({today,segmented,feature,can,manualSaleForm:()=>commerceModule.manualSaleForm(),openReport:(type,period)=>{reportsModule?.showSalesType(type,period);navigate('report_analysis');},term,state,api,el,button,input,select,icon,money,number,date,table:(headers,rows)=>table(headers,rows,{preview:true}),empty,paging,showOrder,printReceipt,helpIcon,skeleton});
    pdv = cfg.pdvEnabled && typeof window.AERP_PDV === 'function' ? window.AERP_PDV({quoteForm:(...args)=>commerceModule.quoteForm(...args), photo:(...args)=>commerceModule.photo(...args),state, api, el, button, input, field, select, muted, icon, money, number, date, cents, integer, can, toast, modal, table, remotePicker, formModal, contactForm, navigate, renderView, showOrder, openCash, cashShiftFields,cashShiftPayload,closeCash:beginCashClose,empty, paging,screens,pageLink,skeleton,keys,openShortcuts:()=>accountModule.open('keyboard'), getActions: () => actions }) : null;
    catalogModule = typeof window.AERP_CATALOG==='function' ? window.AERP_CATALOG({importXml:()=>commerceModule.importXml(),segmented,term,photo:(...args)=>commerceModule.photo(...args),state,api,el,button,input,field,select,muted,icon,money,number,date,cents,integer,can,feature,routeVisible,toast,modal,table,formModal,productForm,empty,paging,choices,screens,skeleton,pageLink,navigate,helpIcon,getActions:()=>actions,getTitle:()=>title}) : null;
    recipesModule=window.AERP_RECIPES?.({segmented,stockEditor:(...args)=>catalogModule.stockEditor(...args),number,state,api,el,button,input,select,field,icon,can,feature,toast,modal,formModal,remotePicker,table,paging,empty,productEditor,productForm,getActions:()=>actions});
    reportsModule = typeof window.AERP_REPORTS==='function' ? window.AERP_REPORTS({workspaceState,modal,today,accountSelect,bankSelect,cue,progressiveList,navigate,segmented,state,api,el,icon,button,input,field,helpIcon,select,muted,money,number,date,can,feature,toast,table,empty,paging,pageLink,skeleton,showOrder,showFinanceTitle:id=>financeModule?.titleDetail(id),openBank:query=>{financeModule?.prepareBank(query);return navigate('bank_reconciliation');},remotePicker,screens,formModal,refresh:renderView,getActions:()=>actions}) : null;
    dashboard = typeof window.AERP_DASHBOARD === 'function' ? window.AERP_DASHBOARD({ autoRead,progressiveList,cfg,today,segmented,showOverdue:direction=>financeModule?.showOverdue(direction),bankLogo:code=>cfg.assets+'banks/'+code+'.png',openStatement:id=>{reportsModule?.showStatement(id);navigate('report_analysis');}, state, api, el, button, input, field, select, money, number, date, cents, can, feature, muted, toast, empty, table, modal, listView, formModal, confirmCommand, exportCsv, navigate, renderView, showOrder,openPeriodReport:period=>{reportsModule.showSalesPeriod(period);return navigate('report_analysis');},icon,screens,pageLink,skeleton, getActions: () => actions }) : null;
    const financeUI={workspaceState,autoRead,progressiveList,empty,assets:cfg.assets,today,segmented,fileDrop,screens,bankLogo:code=>cfg.assets+'banks/'+code+'.png',accountSelect,bankSelect,formatMoneyInput,attachments:(...args)=>commerceModule.attachments(...args),state,term,api,el,button,input,field,helpIcon,select,muted,icon,money,number,date,cents,integer,can,feature,toast,modal,table,formModal,remotePicker,paging,pageLink,navigate,renderView,skeleton,openFinanceReport:(type,filters)=>{reportsModule?.showFinance(type,filters);navigate('report_analysis');},openCategoryReport:(basis,query={})=>{reportsModule?.showFinance('finance_categories',{basis,...query});navigate('report_analysis');},openStatement:accountId=>{reportsModule?.showStatement(accountId);navigate('report_analysis');},getActions:()=>actions};
    financeModule=window.AERP_FINANCE?.(financeUI);
    operationsModule=window.AERP_OPERATIONS?.({showOrder,importXml:()=>commerceModule.importXml(),state,api,el,button,input,field,select,choices,number,money,date,cents,integer,can,toast,modal,table,listView,remotePicker,formModal,confirmCommand,renderView,navigate,getActions:()=>actions,skeleton,paging,muted,pageLink,helpIcon,icon,expenseForm:()=>dashboard.expenseForm(),purchaseFinance:purchase=>purchase.financial_title_id?financeModule.titleDetail(purchase.financial_title_id):financeModule.titleForm('expense',{type:'purchase',id:purchase.id,total:purchase.total_cents,label:'Pagamento do recebimento #'+purchase.id})});
    myAccountModule=window.AERP_MY_ACCOUNT?.({modal,cfg,state,api,el,button,input,field,icon,onNameChange:name=>{cfg.currentAccountName=name;if(state.session?.user)state.session.user.account_name=name;},onSignedOut:()=>{clearSensitiveState();state.session=null;sidebar.inert=true;root.querySelector('.aerp-topbar').inert=true;companyChannel?.postMessage({type:'invalidate'});}});
    settingsModule=window.AERP_SETTINGS?.({assets:cfg.assets,shippingConnection,refreshShell:()=>{shell();return renderView();},companyIcons,companyColors,companyBadge,refreshCompanyLogo,companyIndex:()=>Math.max(0,(cfg.companies||[]).findIndex(company=>company.id===state.session?.company?.id)),openPreferences:section=>accountModule.open(section),setCompanyMenu:menu=>{
        state.session.company_menu=menu;
        shell();return renderView();
    },state,feature,api,el,button,input,field,select,icon,can,formModal,modal,navigate,renderView,toast});
    guide=window.AERP_GUIDED_TOUR?.({cfg,state,api,el,button,icon,can,feature});
    onboardingModule=window.AERP_ONBOARDING?.({cfg,bankSelect,state,api,el,button,input,field,select,icon,toast,navigate,applyNavigationProfile,requestKey});
    workflowModule=window.AERP_WORKFLOWS?.({remotePicker,autoRead,cents,integer,state,api,el,button,input,field,select,icon,money,can,modal,formModal,navigate,paging,showOrder,quoteDetail:id=>commerceModule.quoteDetail(id),manualSaleForm:quote=>commerceModule.manualSaleForm(quote),openNotice:action=>notificationsModule.openAction(action),assistant:()=>assistantModule?.open?.()});
    notificationsModule=window.AERP_NOTIFICATIONS?.({navigate,can,autoRead,workspace,modal,state,api,el,button,icon,money,openAction:action=>{
        if(action==='stock_low'){catalogModule?.chooseStock('low');return navigate('products');}
        if(action==='income_today'||action==='expense_today')return navigate(action==='income_today'?'receivables':'payables');
        if(action==='income_overdue'||action==='expense_overdue'){const direction=action==='income_overdue'?'income':'expense';financeModule?.showOverdue(direction);return navigate(direction==='income'?'receivables':'payables');}
        if(action==='cash_shift_due')return navigate('cash');
        if(action==='stock_review')return navigate('stock_counts');
        if(action==='pix_review'){if(typeof pdv?.openPixHistory==='function')return pdv.openPixHistory();toast('Atualize o módulo de ponto de venda para consultar o histórico Pix.',true);}
    }});
    async function openHeraWorkflow(workflow){
        if(!workflow||workflow.company_id!==state.session?.company?.id||typeof workflow.id!=='string')return;
        const checked=await api('assistant/workflow','POST',{id:workflow.id});
        const handlers={product:()=>productForm(),service:()=>productForm(null,null,'service'),customer:()=>contactForm('customer'),vendor:()=>contactForm('vendor'),quote:()=>commerceModule.quoteForm(),sale:()=>commerceModule.manualSaleForm(),payable:()=>financeModule.titleForm('expense'),receivable:()=>financeModule.titleForm('income'),receipt:()=>financeModule.receiptForm(),purchase:()=>operationsModule.createPurchase(),period_report:()=>navigate('reports'),catalog:()=>navigate('products'),recipes:()=>navigate('recipes'),banking:()=>navigate('bank_reconciliation'),titles:()=>navigate('payables')};
        if(checked.id.startsWith('create.')){const id=checked.id.slice(7);if(Object.hasOwn(handlers,id))return handlers[id]();}
        if(checked.id.startsWith('view.')&&routeVisible(checked.id.slice(5)))return navigate(checked.id.slice(5));
        toast('Esta rotina não está disponível na sua navegação.',true);
    }
    assistantModule=window.AERP_ASSISTANT?.({openWorkflow:openHeraWorkflow,openProduct:async id=>{if(can('product_manage')){const product=await api('products/'+id);return productEditor.open(product);}navigate('products');},openOrder:id=>showOrder(id),openQuote:id=>commerceModule.quoteDetail(id),navigate,openTitle:id=>financeModule.titleDetail(id),openPrinting:()=>printingModule?.open(),cfg,state,api,el,button,input,field,icon,money,cents,integer,can,feature,toast,renderView,refreshAfterMutation:()=>state.view==='products'?catalogModule?.refresh():Promise.resolve(),
        isScanning:()=>Boolean(pdv?.isScanning?.()),openReport:report=>{
            if(!routeVisible('report_analysis')){toast('Análises indisponíveis na sua navegação.',true);return;}
            reportsModule?.fromAssistant(report);
            navigate('report_analysis');
        }});
    quickCreateModule=window.AERP_QUICK_CREATE?.({state,api,el,button,input,icon,cue,formModal,toast,date,progressiveList,
        openPos:()=>routeVisible('dashboard')&&feature('pos')&&can('sales.create')&&cfg.pdvEnabled?navigate('pdv'):null,
        posAvailable:()=>feature('pos')&&can('sales.create')&&cfg.pdvEnabled,
        openRecent:async item=>{
            if(item.type==='product'){
                if(state.session?.experience?.production_enabled===true&&(item.action==='recipe.save'||item.action==='recipe.produce'))return productEditor.recipes(item.id);
                const product=await api('products/'+item.id);
                if(can('product_manage'))return productForm(product);
                catalogModule.chooseSearch(product.sku);return navigate('products');
            }
            if(item.type==='order')return showOrder(item.id);
            if(item.type==='quote')return commerceModule.quoteDetail(item.id);
            if(item.type==='title')return financeModule.titleDetail(item.id);
        },
        ready:()=>{if(!state.session?.company)return false;if(companyChanging||pendingWrites||state.busy||pdv?.isScanning?.()||state.session?.workspace?.setup_required||root.querySelector('dialog[open]')){toast('Conclua a ação em andamento antes de abrir outro cadastro.');return false;}return true;},
        handlers:{catalog:()=>navigate('products'),recipes:()=>navigate('recipes'),banking:()=>navigate('bank_reconciliation'),titles:()=>navigate('payables'),product:()=>productForm(),service:()=>productForm(null,null,'service'),customer:()=>contactForm('customer'),vendor:()=>contactForm('vendor'),quote:()=>commerceModule.quoteForm(),sale:()=>commerceModule.manualSaleForm(),payable:()=>financeModule.titleForm('expense'),receivable:()=>financeModule.titleForm('income'),receipt:()=>financeModule.receiptForm(),purchase:()=>operationsModule.createPurchase()}
    });
    document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&state.session?.company&&!state.busy&&!root.querySelector('dialog[open]')){event.preventDefault();findFunction();}});
    document.addEventListener('keydown',event=>{if(state.view==='cash'&&can('cash.operate')&&!state.busy&&!root.querySelector('dialog[open],.aerp-user-menu[open]')&&keys?.matches('close_register',event)){event.preventDefault();beginCashClose().catch(error=>toast(error.message,true));}});
    document.addEventListener('click',event=>{root.querySelectorAll('.aerp-user-menu[open],.aerp-company-menu[open]').forEach(menu=>{if(!menu.contains(event.target))menu.open=false;});});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=root.querySelector('.aerp-user-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();}}});
    const companyChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('aerp-context-invalidation'):null;
    companyChannel?.addEventListener('message',event=>{
        if(event.data?.type!=='invalidate'||companyChanging)return;
        const pending=pendingWrites>0||state.busy||assistantModule?.hasPending()||Boolean(root.querySelector('dialog[data-pending="1"]'));
        clearSensitiveState();state.session=null;++state.token;root.querySelectorAll('dialog').forEach(node=>{node.close();node.remove();});sidebar?.replaceChildren();actions?.replaceChildren();root.querySelector('.aerp-topbar').inert=true;
        main?.replaceChildren(empty('Empresa alterada em outra aba',pending?'Atualize o acesso. Se havia um envio em andamento, confira o resultado na empresa de origem.':'Atualize o acesso para carregar a empresa selecionada.',button('Atualizar acesso',()=>location.reload(),'is-primary')));
    });
    groupsModule=window.AERP_GROUPS?.({permissionNames,financeUI,state,api,el,button,input,field,select,icon,money,modal,formModal,toast,enterCompany:id=>changeCompany(id),open:showGroup,companyBadge,addCompany:addCompanyOrGroup,assets:cfg.assets,directory:()=>cfg.companies||[]});
    init();
})();
