/* Algorithmus PDV. Own online UI; shared business authority stays in Algorithmus ERP. */
window.AERP_PDV = function (ui) {
    'use strict';
    const { photo,state, api, el, button, input, field, select, muted, icon, money, number, date, cents, integer, can, toast, modal, table, remotePicker, formModal, contactForm, navigate, renderView, showOrder, cashShiftFields,cashShiftPayload,closeCash,empty, paging,screens,pageLink,skeleton,keys:shortcuts,openShortcuts, getActions } = ui;
    const actionLabel=(name,label,action)=>el('span',{class:'aerp-button-content'},icon(name),el('span',{},label),shortcuts?.badge(action));
    const motion=window.AERP_MOTION;
    let removeKeys = null, epoch = 0, lastReceipt=0, pendingRead=null;
    let cachedInitial=null,connected=null,toolsChanged=null,pendingCount=0,offlineMessage='',pendingScanner=null,pendingCustomer=null;
    const catalogMemory=new Map();
    const offline=window.AERP_OFFLINE_DRAFTS?.({state,api,changed:()=>{
        toolsChanged?.();offline?.list().then(rows=>{pendingCount=rows.length;toolsChanged?.();}).catch(()=>{});
    }});
    let recoveryTask=Promise.resolve(),recoveryTimer=null,recoveryGeneration=0,reconnectPending=false,reconnectQueued=false,recoveryInFlight=false;
    const recoveryRows=new Map();
    const recoverySignature=draft=>JSON.stringify({items:draft.cart.map(line=>[Number(line.product.id),line.quantity,line.presetKey||'']),discount:Number(draft.discount||0)});
    const uncertainPayment=()=>Boolean(document.querySelector('dialog[data-pending="1"],dialog[data-busy="1"]'));
    function queueRecovery(force=false){
        if(state.view!=='pdv')return recoveryTask;
        if(!offline?.ready()){offlineMessage='Reconecte para preparar o armazenamento protegido. Mantenha este atendimento aberto.';toolsChanged?.();return recoveryTask;}
        if(uncertainPayment()||(!force&&(state.busy||connected!==false&&navigator.onLine)))return recoveryTask;
        saveDraft();const generation=recoveryGeneration,company=state.session?.company?.id;
        const snapshots=drafts.filter(d=>d.cart.length&&!d.workOrder&&!d.counterOrder).map(d=>({id:d.id,signature:recoverySignature(d),discount:can('sales.discount')?Number(d.discount||0):0,cart:d.cart.map(line=>({product:{id:Number(line.product.id)},quantity:line.quantity,presetKey:line.presetKey}))}));
        recoveryTask=recoveryTask.catch(()=>{}).then(async()=>{
            for(const draft of snapshots){
                if(generation!==recoveryGeneration||company!==state.session?.company?.id)return;
                const previous=recoveryRows.get(draft.id);if(previous?.signature===draft.signature)continue;
                const id=await offline.save(draft.cart,draft.discount,previous?.id||null);
                if(generation!==recoveryGeneration)return;recoveryRows.set(draft.id,{id,signature:draft.signature});
            }
            if(generation===recoveryGeneration){offlineMessage=snapshots.length?'Atendimento protegido neste aparelho. A venda será confirmada online.':'';toolsChanged?.();}
        }).catch(error=>{if(generation===recoveryGeneration){offlineMessage=error.message;toolsChanged?.();}});
        return recoveryTask;
    }
    function scheduleRecovery(){clearTimeout(recoveryTimer);if(connected===false||!navigator.onLine)recoveryTimer=setTimeout(()=>queueRecovery(),220);}
    function resumeRecovery(){
        if(!reconnectPending||reconnectQueued||state.view!=='pdv'||state.busy||state.checkoutPreparing||pendingCustomer?.()||document.querySelector('dialog[open]')||!offline?.ready()||connected===false||!navigator.onLine)return;
        const generation=recoveryGeneration;reconnectQueued=true;queueMicrotask(()=>{reconnectQueued=false;if(generation!==recoveryGeneration||state.view!=='pdv'||state.busy||uncertainPayment())return;reconnectPending=false;syncDrafts(true).catch(error=>toast(error.message,true));});
    }
    window.addEventListener('aerp:connection',event=>{const wasOffline=connected===false;connected=event.detail.connected;if(connected===false){if(!recoveryInFlight)reconnectPending=true;queueRecovery();}else if(wasOffline&&!recoveryInFlight)reconnectPending=true;toolsChanged?.();resumeRecovery();});
    window.addEventListener('offline',()=>{connected=false;if(!recoveryInFlight)reconnectPending=true;queueRecovery();toolsChanged?.();});
    window.addEventListener('online',()=>{connected=null;if(!recoveryInFlight)reconnectPending=true;toolsChanged?.();resumeRecovery();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&(connected===false||!navigator.onLine)){clearTimeout(recoveryTimer);queueRecovery();}});
    let drafts=[],activeDraft=null,draftCounter=0,pixTimer=null;
    function saveDraft(){const draft=drafts.find(item=>item.id===activeDraft);if(draft)Object.assign(draft,{cart:state.cart,customer:state.customer,held:state.held,counterOrder:state.counterOrder||0,workOrder:state.workOrder||0,discount:state.discount || 0});}
    function ensureDraft(){if(!drafts.length){activeDraft=++draftCounter;drafts.push({id:activeDraft,cart:state.cart,customer:state.customer,held:state.held,counterOrder:state.counterOrder||0,workOrder:state.workOrder||0,discount:state.discount || 0});}else saveDraft();}
    function hasDrafts(){saveDraft();return drafts.some(item=>item.cart.length>0);}
    function clearDrafts(){++recoveryGeneration;clearTimeout(recoveryTimer);recoveryRows.clear();reconnectPending=false;reconnectQueued=false;drafts=[];activeDraft=null;lastReceipt=0;state.discount=0;state.workOrder=0;state.counterOrder=0;cachedInitial=null;catalogMemory.clear();pendingCount=0;toolsChanged=null;offline?.clear().catch(()=>{});}

    const price = product => Number(product.effective_price_cents ?? product.sale_price_cents ?? product.price_cents);
    function dispose() { clearTimeout(recoveryTimer);clearTimeout(pixTimer);pixTimer=null;++epoch;pendingRead?.abort();pendingRead=null; removeKeys?.(); removeKeys=null;toolsChanged=null;pendingScanner=null;pendingCustomer=null; }
    async function syncDrafts(automatic=false){
        if(state.busy)return;if(pendingScanner?.()){toast('Aguarde a leitura dos códigos antes de sincronizar.');return;}recoveryInFlight=true;state.busy=true;toolsChanged?.();
        try{
            if(uncertainPayment())return;
            clearTimeout(recoveryTimer);if(automatic)await queueRecovery(true);await recoveryTask;
            const generation=recoveryGeneration,view=epoch,result=await offline.sync();
            if(generation!==recoveryGeneration)return result;
            for(const draft of drafts){const pending=recoveryRows.get(draft.id);if(pending&&result.sent_ids?.includes(pending.id)){if(recoverySignature(draft)===pending.signature){draft.cart=[];draft.customer=0;draft.held=null;draft.discount=0;if(draft.id===activeDraft)Object.assign(state,{cart:[],customer:0,held:null,discount:0,workOrder:0,counterOrder:0});}recoveryRows.delete(draft.id);}}
            if(view===epoch&&result.sent&&automatic)renderView();
            if(result.sent)toast(result.sent+' rascunho(s) enviado(s) para Vendas em espera. Revise antes de concluir.');
            if(result.failures.length)toast(result.failures[0].message,true);
            if(!result.sent&&!result.failures.length)await api('cash/session');
            return result;
        }finally{recoveryInFlight=false;state.busy=false;toolsChanged?.();}
    }
    async function localDrafts(){
        if(pendingScanner?.()){toast('Aguarde a leitura dos códigos.');return;}
        if(!offline?.ready()){try{await offline?.prepare();}catch(error){toast(error.message,true);return;}}
        const current=epoch,rows=await offline.list();if(current!==epoch)return;
        const restore=async draft=>{
            if(state.cart.length&&!window.confirm('Substituir a venda atual por este rascunho?'))return;
            state.busy=true;toolsChanged?.();
            try{const items=[];for(const item of draft.payload.items){const product=connected===false?catalogMemory.get(item.product_id):await api('products/'+item.product_id);if(!product)throw new Error('Conecte o PDV para atualizar os produtos deste rascunho.');items.push({product,quantity:item.quantity,presetKey:item.preset_key});}
                if(current!==epoch)return;
                await offline.remove(draft.id);state.cart=items;state.customer=0;state.held=null;state.workOrder=0;state.counterOrder=0;state.discount=can('sales.discount')?draft.payload.discount_cents:0;if(state.discount>estimate())state.discount=0;state.workOrder=0;state.counterOrder=0;popup.close();
            }finally{state.busy=false;toolsChanged?.();}renderView();
        };
        const content=el('div',{class:'aerp-order-detail'},el('p',{class:'aerp-inline-warning'},'Rascunhos sem cliente e sem pagamento. Após enviar, retome em Vendas em espera para revisar preços e estoque.'),table(['Rascunho','Itens',''],rows.map(draft=>[draft.invalid?'Rascunho danificado':draft.payload.name,draft.invalid?'—':number(draft.payload.items.reduce((sum,item)=>sum+item.quantity,0)),el('div',{class:'aerp-row-actions'},!draft.invalid?button('Retomar',()=>restore(draft),'is-small'):null,button('Descartar',async()=>{if(!window.confirm('Descartar este rascunho do aparelho?'))return;await offline.remove(draft.id);popup.close();localDrafts();},'is-small is-danger'))])),el('small',{class:'aerp-muted'},'Rascunhos expiram em até 24 horas ou quando a sessão expira.'),rows.length?button('Enviar para vendas em espera',async()=>{await syncDrafts();popup.close();localDrafts();},'is-primary'):null);
        const popup=modal('Rascunhos offline',content,true);
    }
    async function counterOrders(){
        if(state.busy||pendingScanner?.())return;
        const current=epoch,search=input('counter_search','','search',{placeholder:'Número ou nome do pedido',maxlength:100,'aria-label':'Buscar pedido do balcão'}),content=el('div'),status=el('p',{role:'status',class:'aerp-muted'});
        const popup=modal('Pedidos do balcão',el('div',{class:'aerp-order-detail'},el('p',{},'Selecione o pedido e confira os valores antes de receber.'),search,status,content),true);
        let sequence=0,read=null,timer=null;
        const load=async(page=1)=>{
            read?.abort();read=new AbortController();const ticket=++sequence;status.textContent='Consultando pedidos…';
            try{
                const data=await api('counter-orders?'+new URLSearchParams({page,per_page:25,search:search.value.trim()}),'GET',undefined,false,{signal:read.signal});
                if(current!==epoch||ticket!==sequence||!popup.dialog.isConnected)return;
                content.replaceChildren(table(['Pedido','Valor',''],data.items.map(row=>['#'+row.id+' · '+row.label,money(row.total_cents),button('Receber no caixa',async()=>{
                    if(state.busy)return;
                    if(state.cart.length&&!window.confirm('Substituir a venda atual pelo pedido do balcão?'))return;
                    state.busy=true;toolsChanged?.();
                    try{
                        const source=await api('counter-orders/'+row.id);
                        if(current!==epoch||!popup.dialog.isConnected)return;
                        state.cart=source.items.map(line=>({product:line.product,quantity:line.quantity,presetKey:line.preset_key,preset:line.preset}));state.customer=source.customer_id;state.discount=source.discount_cents;state.held=null;state.workOrder=0;state.counterOrder=source.id;
                        popup.close();await renderView();
                    }finally{state.busy=false;toolsChanged?.();}
                },'is-small is-primary')])),paging(data,load));
                if(!data.items.length)content.prepend(el('p',{},'Nenhum pedido aguardando no caixa.'));
                status.textContent=data.total+' pedido(s) aguardando';
            }catch(error){if(error.name!=='AbortError'&&current===epoch&&popup.dialog.isConnected){status.textContent=error.message;content.replaceChildren(button('Tentar novamente',()=>load(page)));}}
        };
        search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>load(),250);});
        popup.dialog.addEventListener('close',()=>{++sequence;read?.abort();clearTimeout(timer);},{once:true});await load();search.focus();
    }
    async function heldCarts() {
        if(pendingScanner?.()){toast('Aguarde a leitura dos códigos.');return;}
        const current = epoch;
        try {
            const data = await api('held-carts?per_page=100');
            if (current !== epoch) return;
            const rows = (data.items || []).map(cart => [cart.name, date(cart.created_at), el('div', { class: 'aerp-row-actions' }, button('Retomar', async () => {
                if (state.cart.length && !window.confirm('Substituir o carrinho atual por este carrinho em espera?')) return;
                try {
                    const detail = await api('held-carts/' + cart.id);
                    state.cart = detail.items.map(item => ({ product: item.product, quantity: Number(item.quantity),presetKey:item.preset_key })); state.customer = Number(detail.customer_id || 0); state.held = Number(detail.id);state.workOrder=Number(detail.work_order_id||0);state.counterOrder=0;state.discount=can('sales.discount') ? Number(detail.discount_cents || 0) : 0;if(state.discount>estimate()){state.discount=0;state.workOrder=0;state.counterOrder=0;toast('Os preços mudaram. Revise o desconto antes de concluir.');} popup.close(); renderView();
                } catch (error) { toast(error.message, true); }
            }, 'is-small'), button('Excluir', async () => {
                if (!window.confirm('Excluir este carrinho em espera?')) return;
                try { await api('held-carts/' + cart.id, 'DELETE'); popup.close(); heldCarts(); } catch (error) { toast(error.message, true); }
            }, 'is-small'))]);
            const popup = modal('Vendas em espera', el('div', { class: 'aerp-order-detail' }, table(['Nome', 'Data', ''], rows)), true);
        } catch (error) { toast(error.message, true); }
    }
    const selection=line=>line.presetKey?{preset_key:line.presetKey}:{};
    const linePrice=line=>price(line.product)+(state.workOrder||state.counterOrder?0:Number(line.product.order_presets?.find(p=>p.key===line.presetKey)?.amount_cents||0));
    function estimate() { return state.cart.reduce((sum, line) => sum + linePrice(line) * line.quantity, 0); }
    function choosePreset(line,changed){
        const options=line.product.order_presets||[];
        if(!options.length&&!line.presetKey)return null;
        if(state.workOrder||state.counterOrder)return line.preset?el('div',{class:'aerp-pdv-preset'},el('strong',{},line.preset.label),el('small',{},line.preset.note)):null;
        const missing=line.presetKey&&!options.some(p=>p.key===line.presetKey);
        const chosen=select(null,[['','Sem adicional'],...(missing?[[line.presetKey,'Adicional anterior indisponível · escolha novamente']]:[]),...options.map(p=>[p.key,p.label+' · +'+money(p.amount_cents)+' / un.'])],line.presetKey||'');chosen.setAttribute('aria-label','Adicional de '+line.product.name);chosen.disabled=state.busy;
        if(missing)chosen.setAttribute('aria-invalid','true');
        chosen.addEventListener('change',()=>{if(state.busy)return;line.presetKey=chosen.value;changed();});
        return el('div',{class:'aerp-pdv-preset'},chosen,el('small',{},options.find(p=>p.key===line.presetKey)?.note||''));
    }
    function canConfigureTerminal(){
        return Boolean(state.cash&&state.session?.features?.includes('finance')&&can('finance_manage')&&can('cash_all'));
    }
    async function configureTerminal(){
        if(!canConfigureTerminal())return;
        const current=epoch,cash=state.cash;
        const [setup,registered]=await Promise.all([api('pos/finance-routes'),api('finance/pos-routes')]);
        if(current!==epoch||state.cash?.id!==cash.id)return;
        const terminal=select('terminal_id',[[0,'Escolher durante a venda'],
            ...(setup.terminals||[]).map(item=>[item.id,item.name])],setup.default_terminal_id||0);
        const cardRoute=(setup.items||[]).some(item=>item.method==='card');
        const fields=el('div',{class:'aerp-wide aerp-fields',hidden:true});
        const submitOptions={refresh:false,success:'Maquininha do caixa configurada.'};
        if(!setup.terminals?.length&&!setup.saved_terminal_id){
            modal('Maquininha deste caixa',el('div',{class:'aerp-form'},el('p',{},'Cadastre uma maquininha ativa em Maquininhas e repasses no ERP para selecioná-la neste caixa.')));
            return;
        }
        let account,category;
        if(!cardRoute&&setup.terminals?.length){
            const [accounts,categories]=await Promise.all([
                api('finance/accounts?options=1&active=1&kind=clearing&per_page=100'),
                api('finance/categories?active=1&direction=income&per_page=100')
            ]);
            if(current!==epoch||state.cash?.id!==cash.id)return;
            const common=(registered.items||[]).find(item=>Number(item.register_id)===Number(cash.register_id));
            const choices=(categories.items||[]).filter(item=>!common||item.id===common.category_id);
            const destinations=(accounts.items||[]).filter(item=>!item.system_key);
            account=select('account_id',[['','Selecione'],...destinations.map(item=>[item.id,item.name])],destinations.length===1?destinations[0].id:'');
            category=select('category_id',[['','Selecione'],...choices.map(item=>[item.id,item.name])],choices.length===1?choices[0].id:'');
            fields.append(field('Conta de repasses',account),field('Operação de recebimento',category));
            if(!destinations.length||!choices.length)fields.append(muted('Cadastre uma conta de repasses e uma operação de receita ativa no ERP.'));
        }
        const sync=()=>{
            fields.hidden=cardRoute||terminal.value==='0';
            for(const pick of [account,category].filter(Boolean)){pick.disabled=fields.hidden;pick.required=!fields.hidden;}
        };
        terminal.addEventListener('change',sync);
        sync();
        return formModal('Maquininha deste caixa',[
            field('Preferência para '+cash.register_name,terminal,true),
            fields,
        ],values=>api('finance/pos-terminal','POST',{
            register_id:Number(cash.register_id),terminal_id:Number(values.terminal_id),
            expected_terminal_id:Number(setup.saved_terminal_id||0),
            ...(!fields.hidden?{account_id:integer(values.account_id),category_id:integer(values.category_id)}:{})
        }),submitOptions);
    }
    async function selectRegister() {
        const current=epoch;
        const data=await api('cash/session');if(current!==epoch)return;
        if(data.session){navigate('cash');return;}
        const registers=data.registers || [], available=registers.filter(register=>!register.occupied);
        if(!registers.length){toast('Nenhum caixa cadastrado. Solicite o cadastro ao responsável.',true);return;}
        const choice=input('register_id',available[0]?.id || '','hidden');
        const opening=input('opening','0.00','text',{required:true,inputmode:'decimal'});
        const list=el('div',{class:'aerp-register-grid'},registers.map(register=>{
            const node=button(el('span',{},icon('cash'),el('strong',{},register.name),muted(register.occupied ? 'Em uso' : 'Disponível')),()=>{
                choice.value=String(register.id);list.querySelectorAll('button').forEach(button=>{const selected=button===node;button.classList.toggle('is-selected',selected);button.setAttribute('aria-pressed',String(selected));});
            },'aerp-register-option'+(Number(choice.value)===Number(register.id) ? ' is-selected' : ''),{disabled:register.occupied,'aria-pressed':String(Number(choice.value)===Number(register.id))});return node;
        }));
        const popup=formModal('Abrir meu turno',[el('div',{class:'aerp-wide'},choice,list),field('Fundo inicial em dinheiro',opening,true),...cashShiftFields()],values=>{
            if(!values.register_id)throw new Error('Todos os caixas estão em uso. Aguarde uma liberação.');
            return api('cash/open','POST',{register_id:integer(values.register_id),opening_cents:cents(values.opening),...cashShiftPayload(values)});
        },{success:'Turno aberto.',submitLabel:'Abrir turno'});
        if(!available.length)popup.dialog.querySelector('button[type="submit"]').disabled=true;
    }
    async function productionOrders(){
        if(state.busy||pendingScanner?.())return;const current=epoch,content=el('div',{class:'aerp-order-detail'}),popup=modal('Ordens prontas para recebimento',content,true);
        const load=async(page=1)=>{const data=await api('pos/work-orders?'+new URLSearchParams({page,per_page:25}));if(current!==epoch||!popup.dialog.isConnected)return;content.replaceChildren(table(['Ordem','Orçamento','Total',''],data.items.map(row=>['#'+row.id,row.label,money(row.total_cents),button('Carregar no PDV',async()=>{if(state.cart.length&&!window.confirm('Substituir a venda atual pela ordem aprovada?'))return;state.busy=true;try{const source=await api('pos/work-orders/'+row.id);const cart=await Promise.all(source.items.map(async line=>({product:{...await api('products/'+line.product_id),effective_price_cents:line.price_cents},quantity:line.quantity,presetKey:line.preset_key,preset:line.preset})));if(current!==epoch)return;state.cart=cart;state.customer=Number(source.customer_id);state.discount=source.discount_cents;state.held=null;state.workOrder=source.id;state.counterOrder=0;popup.close();renderView();}finally{state.busy=false;}},'is-small')])),paging(data,load));};await load();
    }
    const pixLabels={prepared:'Preparando cobrança',unknown:'Conferindo cobrança',pending:'Aguardando Pix',completed:'Pix recebido',paid_review:'Pix recebido · revisão necessária',late_review:'Pix recebido após cancelamento · revisão necessária',cancelled:'Cobrança encerrada',test_paid:'Simulação concluída',reversal_review:'Devolução no provedor · confira o financeiro'};
    async function showPixHistory(){
        const data=await api('payments/pix'),content=el('div',{class:'aerp-order-detail'});
        const popup=modal('Cobranças Pix · últimas 50',content,true);
        content.append(table(['Cobrança','Valor','Situação',''],data.items.map(row=>[row.id.slice(-8).toUpperCase(),money(row.amount_cents),pixLabels[row.state]||'Em revisão',button('Abrir',async()=>{const detail=await api('payments/pix/'+row.id);popup.close();showPix(detail);},'is-small')])));
    }
    function showPix(initial){
        clearTimeout(pixTimer);const viewEpoch=epoch,companyId=state.session?.company?.id;
        const heading=el('h3',{}),status=el('p',{class:'aerp-pix-status',role:'status','aria-live':'polite'}),visual=el('div',{class:'aerp-pix-visual'}),info=el('div',{class:'aerp-pix-info'}),actions=el('div',{class:'aerp-form-actions'}),content=el('div',{class:'aerp-pix-checkout'},heading,status,visual,info,actions);
        const popup=modal('Pagamento por Pix',content);let current=initial,busy=false,finished=false,failures=0;
        const valid=()=>popup.dialog.open&&viewEpoch===epoch&&companyId===state.session?.company?.id;
        const refresh=async(cancel=false,background=false)=>{
            if(!valid()||busy)return;busy=true;popup.dialog.dataset.busy='1';actions.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent=cancel?'Confirmando cancelamento…':'Conferindo recebimento…';
            try{const checked=current.checked_at?Date.parse(current.checked_at.replace(' ','T')+'Z'):0;const local=background&&!cancel&&checked&&Date.now()-checked<15000;const row=await api('payments/pix/'+current.id+(cancel?'/cancel':local?'':'/refresh'),local?'GET':'POST',local?undefined:{});if(!valid())return;current=row;failures=0;draw();}
            catch(e){failures++;if(valid())status.textContent=e.message;}
            finally{busy=false;popup.dialog.dataset.busy='0';actions.querySelectorAll('button').forEach(b=>b.disabled=false);schedule();}
        };
        const schedule=()=>{clearTimeout(pixTimer);if(valid()&&['prepared','unknown','pending','paid_review'].includes(current.state))pixTimer=setTimeout(()=>{if(document.hidden){schedule();return;}refresh(false,true);},Math.min(30000,6000*Math.pow(2,Math.min(failures,2))));};
        const draw=()=>{
            heading.textContent=money(current.amount_cents);status.textContent=pixLabels[current.state]||'Conferindo pagamento';visual.replaceChildren();info.replaceChildren();actions.replaceChildren();
            if(current.mode==='test')info.append(el('p',{class:'aerp-inline-warning'},'Ambiente de teste · não entregue produtos por esta simulação.'));
            if(current.state==='pending'&&current.qr_code&&current.qr_code_base64){
                const img=el('img',{alt:'QR Code Pix desta cobrança',width:256,height:256,src:'data:image/png;base64,'+current.qr_code_base64});visual.append(img);
                const code=input('pix_code',current.qr_code,'text',{readonly:true,'aria-label':'Código Pix Copia e Cola'});
                info.append(el('div',{class:'aerp-pix-copy'},code,button('Copiar código',async()=>{try{await navigator.clipboard.writeText(current.qr_code);toast('Código Pix copiado.');}catch(_){code.focus();code.select();toast('Selecione e copie o código Pix.');}},'is-small')));
                if(current.expires_at)info.append(muted('Validade informada pelo provedor: '+date(current.expires_at)));
            }
            if(['prepared','unknown','pending','paid_review','late_review'].includes(current.state)){
                if(current.failure_code)info.append(el('p',{class:'aerp-inline-warning'},['paid_review','late_review'].includes(current.state)?'O dinheiro pode ter sido recebido. A venda exige conferência pelo responsável; evite uma nova cobrança.':'A confirmação ainda está pendente. A cobrança será consultada com a mesma referência.'));
                actions.append(button(actionLabel('refresh','Conferir agora','confirm_payment'),()=>refresh(),'is-small',{'aria-label':'Conferir agora'}));
                if(current.state==='paid_review'&&current.failure_code==='completion_review'&&can('finance_manage')&&can('order_all'))actions.append(button('Revisar conta de recebimento',async()=>{
                    const routes=await api('finance/pos-routes'),options=(routes.items||[]).filter(route=>route.method==='pix'&&Number(route.register_id)===current.register_id);
                    if(!options.length){toast('Cadastre um destino Pix para este caixa em Contas e bancos.',true);return;}
                    formModal('Revisar destino do Pix recebido',[field('Conta aprovada para este caixa',select('route_id',options.map(route=>[route.id,route.account_name])),true),field('Motivo da correção',input('reason','','text',{required:true,maxlength:190}),true)],async values=>{
                        const reviewed=await api('payments/pix/'+current.id+'/review','POST',{route_id:integer(values.route_id),reason:values.reason.trim()});if(valid()){current=reviewed;draw();}return reviewed;
                    },{refresh:false,submitLabel:'Conferir e concluir venda',success:'Destino revisado. Confira a situação do Pix.'});
                },'is-small'));
                if(!['paid_review','late_review'].includes(current.state))actions.append(button('Cancelar cobrança',async()=>{if(window.confirm('Cancelar este Pix? Os produtos serão liberados após a confirmação do Mercado Pago.'))await refresh(true);},'is-small is-danger'));
                actions.append(button('Acompanhar depois',()=>popup.close(),'is-small'));
            }else if(current.state==='completed'&&current.order_id){
                visual.append(el('span',{class:'aerp-pix-success','aria-hidden':'true'},icon('check')));motion?.appear(visual);
                actions.append(button('Abrir venda #'+current.order_id,()=>{popup.close();showOrder(current.order_id,true);},'is-primary'));
                if(!finished){finished=true;const original=current.items||[];const same=original.length===state.cart.length&&original.every(item=>state.cart.some(line=>Number(line.product.id)===item.product_id&&line.quantity===item.quantity&&(line.presetKey||'')===(item.preset_key||'')));if(same&&Number(state.customer||0)===current.customer_id&&Number(state.discount||0)===current.discount_cents){state.cart=[];state.customer=0;state.held=null;state.discount=0;state.workOrder=0;state.counterOrder=0;}lastReceipt=current.order_id;toast('Pix confirmado. Venda concluída.');}
            }else actions.append(button('Fechar',()=>popup.close(),'is-primary'));
            if(current.state==='reversal_review')info.append(el('p',{class:'aerp-inline-warning'},'O provedor informou alteração financeira. O registro original foi preservado; o responsável precisa conciliar a devolução.'));
        };
        const onKey=event=>{if([...document.querySelectorAll('dialog[open]')].at(-1)===popup.dialog&&shortcuts?.matches('confirm_payment',event)&&['prepared','unknown','pending','paid_review','late_review'].includes(current.state)){event.preventDefault();refresh();}};
        document.addEventListener('keydown',onKey);
        popup.dialog.addEventListener('close',()=>{document.removeEventListener('keydown',onKey);clearTimeout(pixTimer);if(finished)renderView();},{once:true});draw();motion?.appear(content);schedule();
    }
    async function checkout() {
        if (!state.cash || !state.cart.length || state.busy) return;
        if(pendingScanner?.()){toast('Aguarde a leitura dos códigos antes de abrir o pagamento.');return;}
        if(pendingCustomer?.()){toast('Aguarde a identificação do cliente.');return;}
        if(connected===false||!navigator.onLine){if(state.workOrder||state.counterOrder){toast('Este pedido permanece no servidor. Reconecte para concluir.',true);return;}await queueRecovery();const draft=drafts.find(d=>d.id===activeDraft),stored=draft&&recoveryRows.get(activeDraft)?.signature===recoverySignature(draft);toast(stored?'Atendimento guardado. Reconecte para revisar e concluir a venda.':'Mantenha este atendimento aberto e reconecte para confirmar a proteção.',!stored);return;}
        const checkoutEpoch=epoch,trigger=document.querySelector('.aerp-checkout-button');
        const basePayload={session_id:Number(state.cash.id),customer_id:Number(state.customer||0),items:state.cart.map(line=>({product_id:Number(line.product.id),quantity:line.quantity,...selection(line)})),discount_cents:can('sales.discount')||state.counterOrder?Number(state.discount||0):0,held_cart_id:Number(state.held||0),work_order_id:Number(state.workOrder||0),counter_order_id:Number(state.counterOrder||0)};
        state.busy=true;state.checkoutPreparing=true;trigger?.classList.add('is-loading');trigger?.setAttribute('aria-busy','true');toolsChanged?.();
        let quote,routeData,pixOptions;
        try{[quote,routeData,pixOptions]=await Promise.all([api('pos/quote','POST',basePayload),api('pos/finance-routes'),api('payments/pix/options')]);if(pixOptions.active){showPix(pixOptions.active);return;}if(checkoutEpoch!==epoch)return;for(const item of quote.items){const line=state.cart.find(line=>Number(line.product.id)===Number(item.product_id));if(line)line.product.effective_price_cents=Number(item.price_cents)-(state.workOrder||state.counterOrder?0:Number(item.preset?.amount_cents||0));}}
        finally{state.busy=false;state.checkoutPreparing=false;trigger?.classList.remove('is-loading');trigger?.removeAttribute('aria-busy');toolsChanged?.();}
        if(checkoutEpoch!==epoch)return;
        const total=Number(quote.total_cents),paymentRows=el('div',{class:'aerp-payment-lines'}),changeText=el('strong',{},money(0)),changeLabel=muted('Troco em dinheiro');
        const paymentMethods=[['cash','Dinheiro'],...(pixOptions.enabled?[['pix_auto',pixOptions.mode==='test'?'Pix · QR de teste':'Pix · QR Code']]:[]),['card','Cartão'],['pix','Pix manual'],['other','Outro']];
        const payer=input('payer_email','','email',{maxlength:254,autocomplete:'off'}),payerField=field('E-mail do pagador · obrigatório para gerar o Pix',payer);payerField.hidden=true;
        const accountHint=el('span',{class:'aerp-payment-account-hint'},muted('Conta de recebimento'),shortcuts?.badge('payment_account'));
        let form,submit;
        const methodNote=el('p',{class:'aerp-payment-method-note aerp-muted'});
        const describeMethod=()=>{const automatic=paymentRows.querySelector('[name="method[]"]')?.value==='pix_auto';payerField.hidden=!automatic;payer.required=automatic;const split=form?.querySelector('.aerp-payment-more');if(split)split.hidden=automatic;const change=form?.querySelector('.aerp-payment-change');if(change)change.hidden=automatic;if(submit){submit.setAttribute('aria-label',automatic?'Gerar QR Code':'Concluir venda');submit.replaceChildren(automatic?actionLabel('cash','Gerar QR Code','confirm_payment'):actionLabel('check','Concluir venda','confirm_payment'));}for(const row of paymentRows.children){const label=row.children[1]?.querySelector(':scope>span');if(label)label.textContent=row.querySelector('[name="method[]"]').value==='card'?'Valor aprovado no cartão':'Valor recebido';}const methods=[...paymentRows.querySelectorAll('[name="method[]"]')].map(node=>node.value);methodNote.textContent=automatic?(pixOptions.mode==='test'?'Simulação: pagamentos de teste não geram venda nem movimentam o estoque.':'O QR será exibido aqui. Aguarde a confirmação automática do recebimento.'):methods.includes('pix')?'Registre o Pix após conferir o recebimento na conta da empresa.':methods.includes('card')?'Confirme o pagamento na maquininha antes de concluir.':'';const missing=methods.filter(method=>!(routeData.items||[]).some(route=>route.method===(method==='pix_auto'?'pix':method)));if(missing.length)methodNote.textContent+=(methodNote.textContent?' ':'')+'Destino financeiro não configurado para '+missing.map(method=>Object.fromEntries(paymentMethods)[method]).join(', ')+'. Esses valores ficam sem baixa financeira automática. Em pagamento dividido com destino definido, o restante fica pendente no Financeiro.';methodNote.hidden=!methodNote.textContent;accountHint.hidden=![...paymentRows.querySelectorAll('[name="route_id[]"]')].some(node=>node.options.length>1&&node.value!=='0');};
        const focusAmount=()=>{const node=paymentRows.querySelector('input');node?.focus();node?.select();};
        const updateChange=()=>{
            try{
                let cash=0,noncash=0;
                for(const row of paymentRows.children){const amount=cents(row.querySelector('input').value);if(row.querySelector('select').value==='cash')cash+=amount;else noncash+=amount;}
                if(noncash>total){changeLabel.textContent='Excesso em cartão/Pix · confira';changeText.textContent=money(noncash-total);changeText.classList.add('is-payment-warning');}
                else if(cash+noncash<total){changeLabel.textContent='Falta receber';changeText.textContent=money(total-cash-noncash);changeText.classList.remove('is-payment-warning');}
                else{changeLabel.textContent='Troco em dinheiro';changeText.textContent=money(cash-(total-noncash));changeText.classList.remove('is-payment-warning');}
            }catch(_){changeLabel.textContent='Preencha os valores recebidos';changeText.textContent='—';changeText.classList.remove('is-payment-warning');}
        };
        const addPayment=(amount='')=>{
            const used=[...paymentRows.querySelectorAll('[name="method[]"]')].map(node=>node.value);if(used.includes('pix_auto'))return;const available=paymentMethods.find(([id])=>!used.includes(id));if(!available)return;
            const method=select('method[]',paymentMethods,available[0]),value=input('amount[]',amount,'text',{required:true,inputmode:'decimal','aria-label':'Valor recebido'});
            const valueField=field('Valor recebido',value);
            const destination=select('route_id[]',[[0,'Sem lançamento automático']]);const destinationField=field('Conta de recebimento',destination);const updateDestination=()=>{const options=(routeData.items||[]).filter(route=>route.method===(method.value==='pix_auto'?'pix':method.value)),previous=destination.value;destination.replaceChildren(...(options.length?options.map(route=>el('option',{value:route.id},route.account_name)):[el('option',{value:0},'Sem lançamento automático')]));if(options.some(route=>String(route.id)===previous))destination.value=previous;destination.disabled=!options.length;};const cardMode=select(null,[['recorded','Registrar na conta selecionada'],['scheduled','A receber da operadora']], 'recorded'),cardCount=input(null,1,'number',{min:1,max:60,step:1,'aria-label':'Parcelas do repasse'}),cardDate=input(null,new Date(Date.now()+30*86400000).toISOString().slice(0,10),'date',{'aria-label':'Primeiro repasse previsto'});
            const terminal=select('card_terminal',[[0,'Sem maquininha vinculada'],...(routeData.terminals||[]).map(t=>[t.id,t.name])]),cardType=select('card_type',[['credit','Crédito'],['debit','Débito']]),cardBrand=select('card_brand',[['other','Outra'],['visa','Visa'],['mastercard','Mastercard'],['elo','Elo'],['amex','American Express'],['hipercard','Hipercard']]);
            const cardDates=el('div',{class:'aerp-fields',hidden:true},field('Parcelas do repasse',cardCount),field('Primeiro repasse previsto',cardDate));
            const cardFields=el('div',{class:'aerp-card-schedule',hidden:true},field('Recebimento do cartão',cardMode,true),field('Maquininha',terminal),field('Modalidade',cardType),field('Bandeira',cardBrand),cardDates,el('small',{},'Informe a agenda acordada com a operadora. Competência é a data da venda; previsão não confirma crédito no banco.'));
            const syncCard=()=>{if(terminal.value!=='0')cardMode.value='scheduled';if(cardType.value==='debit')cardCount.value=1;cardCount.readOnly=cardType.value==='debit';cardFields.hidden=method.value!=='card'||destination.value==='0';cardDates.hidden=cardMode.value!=='scheduled';};
            const cardDefaults=()=>{const t=(routeData.terminals||[]).find(t=>t.id===Number(terminal.value));if(t){const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+Number(t[cardType.value+'_days']||0)*86400000));cardDate.value=day;}syncCard();};terminal.addEventListener('change',cardDefaults);cardType.addEventListener('change',cardDefaults);cardMode.addEventListener('change',syncCard);destination.addEventListener('change',syncCard);const defaultTerminal=(routeData.terminals||[]).find(item=>item.id===routeData.default_terminal_id)
                ||(routeData.terminals?.length===1?routeData.terminals[0]:null);
            if(defaultTerminal){terminal.value=String(defaultTerminal.id);cardDefaults();}
            
            const row=el('div',{class:'aerp-payment-line'},field('Meio de pagamento',method),valueField,destinationField,cardFields,button(icon('close'),()=>{if(paymentRows.children.length<2)return;row.remove();updateChange();},'aerp-icon-button',{'aria-label':'Remover pagamento'}));
            updateDestination();method.addEventListener('change',()=>{if(method.value==='pix_auto'&&paymentRows.children.length>1){method.value='pix';toast('Use o Pix automático como pagamento único desta venda.',true);}const auto=method.value==='pix_auto';value.readOnly=auto;valueField.hidden=auto;if(auto)value.value=(total/100).toFixed(2);updateDestination();cardMode.value=(routeData.items||[]).find(item=>String(item.id)===destination.value)?.account_kind==='clearing'?'scheduled':'recorded';syncCard();updateChange();describeMethod();(auto?payer:value).focus();if(!auto)value.select();});value.addEventListener('input',updateChange);paymentRows.append(row);updateChange();describeMethod();return row;
        };
        addPayment((total/100).toFixed(2));
        const error=el('p',{class:'aerp-form-error',role:'alert',hidden:true});
        submit=el('button',{type:'submit',class:'aerp-button is-primary aerp-payment-confirm'},actionLabel('check','Concluir venda','confirm_payment'));
        const methodKey=el('div',{class:'aerp-payment-key'},muted('Trocar meio de pagamento'),shortcuts?.badge('payment_method'),accountHint);
        form=el('form',{class:'aerp-form'},el('div',{class:'aerp-checkout-total'},muted('Total a receber'),el('strong',{},money(total))),quote.discount_cents?el('p',{class:'aerp-muted'},'Desconto incluído: '+money(quote.discount_cents)):null,paymentRows,payerField,methodKey,methodNote,el('div',{class:'aerp-payment-change',role:'status','aria-live':'polite'},changeLabel,changeText),el('details',{class:'aerp-payment-more'},el('summary',{},'Dividir pagamento'),button(actionLabel('plus','Adicionar meio de pagamento','split_payment'),()=>{const row=addPayment();row?.querySelector('input')?.focus();},'is-small')),error,el('div',{class:'aerp-form-actions'},submit));
        const popup=modal('Pagamento',form);let pendingPayload=null;
        const keyHandler=event=>{
            if(!popup.dialog.open||state.busy||event.target.closest?.('textarea'))return;
            if(shortcuts?.matches('payment_method',event)){event.preventDefault();const current=document.activeElement?.closest('.aerp-payment-line')?.querySelector('select')||paymentRows.querySelector('select');const used=[...paymentRows.querySelectorAll('[name="method[]"]')].filter(node=>node!==current).map(node=>node.value);for(let step=1;step<=current.options.length;step++){const next=(current.selectedIndex+step)%current.options.length;if(!used.includes(current.options[next].value)){current.selectedIndex=next;break;}}current.dispatchEvent(new Event('change'));}
            else if(shortcuts?.matches('split_payment',event)){event.preventDefault();addPayment()?.querySelector('input')?.focus();}
            else if(shortcuts?.matches('remove_payment',event)){event.preventDefault();const row=document.activeElement?.closest('.aerp-payment-line')||paymentRows.lastElementChild;if(paymentRows.children.length>1){row.remove();updateChange();describeMethod();focusAmount();}}
            else if(shortcuts?.matches('payment_account',event)){event.preventDefault();const row=document.activeElement?.closest('.aerp-payment-line')||paymentRows.firstElementChild;const destination=row?.querySelector('[name="route_id[]"]');if(destination&&!destination.closest('[hidden]'))destination.focus();}
            else if(shortcuts?.matches('confirm_payment',event)){event.preventDefault();form.requestSubmit(submit);}
        };
        document.addEventListener('keydown',keyHandler);popup.dialog.addEventListener('close',()=>document.removeEventListener('keydown',keyHandler),{once:true});
        form.addEventListener('submit',async event=>{
            event.preventDefault();if(state.busy)return;error.hidden=true;
            try{
                const payments=pendingPayload?.payments||[...paymentRows.children].map(row=>({method:row.querySelector('select').value,amount_cents:cents(row.querySelector('input').value),route_id:integer(row.querySelector('[name="route_id[]"]').value,0),...(row.querySelector('.aerp-card-schedule select')?.value==='scheduled'&&row.querySelector('[name="method[]"]').value==='card'?{card_receivable:{terminal_id:integer(row.querySelector('[name=card_terminal]').value,0),mode:row.querySelector('[name=card_type]').value,brand:row.querySelector('[name=card_brand]').value,count:integer(row.querySelector('.aerp-card-schedule input[type=number]').value),first_due_on:row.querySelector('.aerp-card-schedule input[type=date]').value}}:{})}));
                if(!payments.length||payments.some(payment=>payment.amount_cents<=0))throw new Error('Informe um pagamento com valor positivo.');
                if(new Set(payments.map(payment=>payment.method)).size!==payments.length)throw new Error('Use uma linha por meio de pagamento.');
                if(!payments.some(payment=>payment.method==='pix_auto')){const noncash=payments.filter(payment=>payment.method!=='cash').reduce((sum,payment)=>sum+payment.amount_cents,0),paid=payments.reduce((sum,payment)=>sum+payment.amount_cents,0);if(noncash>total)throw new Error('Cartão, Pix e outros meios não geram troco. Ajuste o valor recebido.');if(paid<total)throw new Error('Ainda falta receber '+money(total-paid)+'. Confira os pagamentos.');}
                const payload=pendingPayload||{...basePayload,quote_reference:quote.quote_reference,payments,...(payments.some(p=>p.method==='pix_auto')?{payer_email:payer.value.trim()}:{})};pendingPayload=payload;
                state.busy=true;popup.dialog.dataset.busy='1';[...form.elements].forEach(control=>control.disabled=true);submit.textContent='Confirmando venda…';
                if(payments.some(payment=>payment.method==='pix_auto')){if(payments.length!==1||payments[0].amount_cents!==total)throw new Error('O Pix automático precisa corresponder ao total da venda.');const pixPayload={...basePayload,quote_reference:quote.quote_reference,route_id:payments[0].route_id,payer_email:payload.payer_email};const result=await api('payments/pix','POST',pixPayload);pendingPayload=null;popup.dialog.dataset.pending='0';popup.dialog.dataset.busy='0';popup.close();showPix(result);return;}
                const result=await api('orders','POST',payload);pendingPayload=null;popup.dialog.dataset.pending='0';state.cart=[];state.customer=0;state.held=null;state.discount=0;state.workOrder=0;state.counterOrder=0;
                popup.dialog.dataset.busy='0';popup.close();lastReceipt=Number(result.id||0);toast(result.finance?.status==='recorded'?'Venda concluída. Estoque atualizado e recebimento registrado no financeiro.':result.finance?.status==='partial'?'Venda concluída. Estoque atualizado; há um valor a receber no financeiro.':'Venda concluída. Estoque atualizado. Confira o recebimento no financeiro.');state.busy=false;
                try{await renderView();if(result.id)await showOrder(result.id,true);}catch(_){toast('Venda concluída. Abra Último recibo para consultar ou imprimir o comprovante.',true);}
            }catch(failure){if(!failure.retryable)pendingPayload=null;popup.dialog.dataset.pending=pendingPayload?'1':'0';error.textContent=failure.message;error.hidden=false;}
            finally{state.busy=false;popup.dialog.dataset.busy='0';[...form.elements].forEach(control=>control.disabled=Boolean(pendingPayload&&control!==submit));submit.replaceChildren(pendingPayload?'Tentar confirmar':actionLabel('check','Concluir venda','confirm_payment'));if(!pendingPayload)describeMethod();}
        });
        describeMethod();requestAnimationFrame(focusAmount);
    }

    async function pdvView() {
        const currentView = epoch;
        ensureDraft();
        const tool=(name,label,action)=>button(el('span',{class:'aerp-pos-tool-content'},icon(name),el('span',{},label)),action,'aerp-pos-tool',{title:label,'aria-label':label});
        const keyMarkers=el('nav',{class:'aerp-pos-key-markers','aria-label':'Atalhos do atendimento'});
        const network=el('span',{class:'aerp-pos-network',role:'status'}),recoveryStatus=el('div',{class:'aerp-pos-recovery-state',role:'status',hidden:true});
        const sync=tool('refresh','Rascunhos offline',localDrafts),fullscreen=tool('expand','Tela cheia',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(_){toast('Não foi possível ampliar a tela.',true);}});
        const keys=tool('keyboard','Personalizar atalhos',openShortcuts);
        const pixTool=tool('cash','Cobranças Pix',async()=>{const p=await api('payments/pix/options');if(p.active)showPix(p.active);else if(can('order_all'))showPixHistory();else toast('Você não possui Pix em andamento.');});
        const moreTools=el('div',{class:'aerp-pos-more-tools'},pixTool,sync,keys,fullscreen),more=el('details',{class:'aerp-pos-more'},el('summary',{},icon('more'),'Mais ações',icon('chevron')),moreTools),toolbar=el('div',{class:'aerp-pos-tools'},network,more);
        if(can('counter_receive')&&state.session.experience?.counter_checkout){const counterTool=tool('orders','Pedidos do balcão',counterOrders);counterTool.dataset.pdvAction='counter_orders';counterTool.append(shortcuts?.badge('counter_orders'));toolbar.append(counterTool);}
        if(can('order_all')&&can('quote_read'))moreTools.append(tool('orders','Ordens prontas',productionOrders));
        if(can('quote_read'))moreTools.append(tool('receipt','Orçamentos',()=>navigate('quotes')));
        if(lastReceipt)moreTools.append(tool('receipt','Último recibo',()=>showOrder(lastReceipt)));
        getActions().append(toolbar);
        let refreshCart=null,lastBusy=state.busy;
        toolsChanged=()=>{if(currentView!==epoch)return;network.replaceChildren(icon('wifi'),el('span',{},connected===false||!navigator.onLine?'Sem conexão':connected===true?'Conectado':'Online'));network.classList.toggle('is-offline',connected===false);sync.classList.toggle('has-pending',pendingCount>0);sync.dataset.count=String(pendingCount);sync.querySelector('.aerp-pos-tool-content > span').textContent=(offline?.isSyncing()?'Enviando…':'Rascunhos')+(pendingCount?' · '+pendingCount:'');sync.title=offlineMessage||'Rascunhos offline';sync.disabled=state.busy;keyMarkers.querySelectorAll('button').forEach(node=>node.disabled=state.busy);network.title=offlineMessage;recoveryStatus.hidden=connected!==false&&navigator.onLine;recoveryStatus.textContent=uncertainPayment()?'Envio em conferência. Retome a mesma confirmação ao reconectar.':offlineMessage||(offline?.ready()?'Sem conexão. O atendimento será protegido neste aparelho.':'Sem conexão. O armazenamento protegido ainda não está preparado.');resumeRecovery();if(lastBusy!==state.busy){lastBusy=state.busy;refreshCart?.();}};
        const bindButton=(node,action)=>{node.dataset.pdvAction=action;node.append(shortcuts?.badge(action));return node;};
        bindButton(pixTool,'pix_payments');bindButton(sync,'offline_drafts');bindButton(fullscreen,'fullscreen');bindButton(keys,'shortcuts');const productionTool=toolbar.querySelector('[aria-label="Ordens prontas"]');if(productionTool)bindButton(productionTool,'production');
        let cartBox=null;
        const initialRead=new AbortController();pendingRead=initialRead;
        const initialOptions={signal:initialRead.signal};
        let initial;
        try{initial=await Promise.all([api('cash/session','GET',undefined,false,initialOptions), state.customer?api('contacts/lookup','POST',{id:Number(state.customer)}):Promise.resolve({items:[]}), api('catalog/categories','GET',undefined,false,initialOptions)]);if(currentView===epoch)cachedInitial=initial;}
        catch(error){if(!error.network||!cachedInitial)throw error;initial=cachedInitial;}
        const [cashData,customers,categories]=initial;
        if(currentView !== epoch) throw new Error('Carregamento cancelado.');
        let customerReads=0;pendingCustomer=()=>customerReads>0;
        state.cash = cashData.session || null;
        const cashState=el('div',{class:'aerp-pos-session'+(state.cash?' is-open':' is-closed')},icon('cash'),el('span',{},el('strong',{},state.cash?state.cash.register_name:'Caixa fechado'),muted(state.cash?.shift_name||state.session.user.name)),state.cash?button(actionLabel('clock','Meu turno','register'),selectRegister,'is-small'):button(actionLabel('cash','Abrir turno','register'),selectRegister,'is-primary'),
            canConfigureTerminal()?button([icon('card'),'Maquininha'],configureTerminal,'is-small',{'aria-label':'Configurar maquininha deste caixa'}):null);
        const catalog = el('div', { class: 'aerp-product-grid aerp-async-result' }); cartBox = el('aside', { class: 'aerp-card aerp-cart' });
        const search = input('search', '', 'search', { placeholder: 'Produto ou serviço, SKU ou código', 'aria-label': 'Buscar produto', autocomplete: 'off' });
        const focusSearch=()=>requestAnimationFrame(()=>{if(currentView!==epoch||!search.isConnected||state.view!=='pdv'||document.querySelector('dialog[open],.aerp-user-menu[open]'))return;const active=document.activeElement;if(active!==search&&active?.matches('input,textarea,select,[contenteditable="true"]'))return;search.focus({preventScroll:true});});
        const scanButton=button(icon('barcode'),()=>{search.focus();search.select();},'aerp-pos-scan-input',{'aria-label':'Focar leitor de código de barras',title:'Leitor de código de barras · modo teclado e Enter'});
        const searchForm=el('form',{class:'aerp-search-row aerp-pos-search'},el('div',{class:'aerp-pos-search-box'},el('span',{class:'aerp-pos-search-icon'},icon('search')),search,scanButton,shortcuts?.badge('search')));
        const category = select('category', [['','Todas as categorias'], ...(categories.items || []).map(item=>[item.category,item.category])]);
        category.setAttribute('aria-label','Filtrar por categoria');
        const catalogCount=el('span',{class:'aerp-pos-product-count'});
        const categoryRow=el('div',{class:'aerp-pos-catalog-filters'},category,catalogCount);
        const tabs=el('div',{class:'aerp-sale-tabs','aria-label':'Vendas em andamento'});
        const useDraft=id=>{if(state.busy)return;if(pendingScanner?.()){toast('Aguarde a leitura dos códigos antes de trocar de venda.');return;}saveDraft();const draft=drafts.find(item=>item.id===id);if(!draft)return;activeDraft=id;Object.assign(state,{cart:draft.cart,customer:draft.customer,held:draft.held,counterOrder:draft.counterOrder||0,workOrder:draft.workOrder||0,discount:draft.discount});renderCart();focusSearch();};
        const newDraft=()=>{if(state.busy)return;if(pendingScanner?.()){toast('Aguarde a leitura dos códigos antes de abrir outra venda.');return;}if(!state.cart.length && !state.customer){search.focus();return;}if(drafts.length>=10){toast('Guarde ou feche uma venda antes de abrir outra.',true);return;}saveDraft();const draft={id:++draftCounter,cart:[],customer:0,held:null,counterOrder:0,workOrder:0,discount:0};drafts.push(draft);useDraft(draft.id);search.focus();};
        function renderTabs(){tabs.replaceChildren(...(drafts.length>1?drafts.map(draft=>el('div',{class:'aerp-sale-tab'+(draft.id===activeDraft?' is-active':'')},button('Venda '+draft.id+(draft.cart.length?' · '+draft.cart.length:''),()=>useDraft(draft.id),'',{'aria-pressed':String(draft.id===activeDraft),disabled:state.busy}),button(icon('close'),()=>{if(pendingScanner?.()){toast('Aguarde a leitura dos códigos.');return;}if(draft.cart.length && !window.confirm('Descartar esta venda ainda não concluída?'))return;saveDraft();drafts=drafts.filter(item=>item.id!==draft.id);if(activeDraft===draft.id)useDraft(drafts[0].id);else renderTabs();},'aerp-sale-tab-close',{'aria-label':'Fechar venda '+draft.id,disabled:state.busy}))):[]),button(actionLabel('plus','Nova venda','new_sale'),newDraft,'aerp-new-sale',{disabled:state.busy}));}
        const renderCart = () => {
            const positions=motion?.capture(cartBox);
            saveDraft();scheduleRecovery();renderTabs();
            cartBox.classList.toggle('has-items',state.cart.length>0);
            const units=state.cart.reduce((sum,line)=>sum+line.quantity,0);cartBox.replaceChildren(el('div',{class:'aerp-cart-heading'},el('h2', {}, 'Venda atual'),el('span',{class:'aerp-pill is-info'},number(units)+(units===1?' item':' itens'))));
            const chosen=(customers.items||[]).find(item=>Number(item.id)===state.customer);
            const documentInput=input('customer_document','','text',{placeholder:'CPF ou CNPJ','aria-label':'CPF ou CNPJ do cliente',maxlength:30,autocomplete:'off'});
            const chooseCustomer=async id=>{const targetDraft=activeDraft,targetCart=state.cart;customerReads++;try{const data=await api('contacts/lookup','POST',{id:Number(id)});if(currentView!==epoch||activeDraft!==targetDraft||state.cart!==targetCart)return;customers.items=data.items;state.customer=Number(data.items[0]?.id||0);saveDraft();renderCart();}finally{customerReads--;}};
            const lookup=async()=>{if(state.busy||pendingScanner?.()||customerReads)return;const targetDraft=activeDraft,targetCart=state.cart;customerReads++;try{const data=await api('contacts/lookup','POST',{document:documentInput.value.trim()});if(currentView!==epoch||activeDraft!==targetDraft||state.cart!==targetCart)return;if(data.items.length){customers.items=data.items;state.customer=Number(data.items[0].id);saveDraft();renderCart();}else{toast('CPF não encontrado. Cadastre o cliente para identificá-lo.');}}finally{customerReads--;}};
            const createCustomer=()=>formModal('Novo cliente',[field('CPF/CNPJ',input('document',documentInput.value,'text',{required:true,maxlength:18,autocomplete:'off'}),true),field('Nome',input('name','','text',{required:true,maxlength:190}),true),el('details',{class:'aerp-wide aerp-pos-client-extra'},el('summary',{},'Contato e endereço opcionais'),field('Telefone',input('phone','','tel',{maxlength:30})),field('E-mail',input('email','','email',{maxlength:190})),field('Endereço',input('address','','text',{maxlength:1000})))],async values=>{const result=await api('contacts','POST',{kind:'customer',name:values.name.trim(),document:values.document.trim(),phone:values.phone.trim(),email:values.email.trim(),address:values.address.trim(),country_code:'',city:''});await chooseCustomer(result.id);},{refresh:false,success:'Cliente identificado na venda.'});
            const clientForm=el('form',{class:'aerp-pos-client-lookup'},documentInput,el('button',{class:'aerp-button is-small',type:'submit'},'Buscar'),can('contacts.write')?button('Novo cliente',createCustomer,'is-small'):null);clientForm.addEventListener('submit',event=>{event.preventDefault();lookup().catch(error=>toast(error.message,true));});
            cartBox.append(el('div',{class:'aerp-pos-customer-summary'},icon('customers'),el('div',{},el('strong',{},chosen?.name||'Consumidor não identificado'),chosen?muted(chosen.document_masked):null),state.customer?button(icon('close'),()=>{if(state.busy||pendingScanner?.())return;state.customer=0;customers.items=[];saveDraft();renderCart();},'aerp-icon-button',{'aria-label':'Remover identificação do cliente'}):null),el('details',{class:'aerp-pos-customer-more'},el('summary',{},el('span',{},state.customer?'Trocar cliente por CPF':'Identificar cliente por CPF'),shortcuts?.badge('customer'),icon('chevron')),clientForm));
            const lines = el('div', { class: 'aerp-cart-lines' }, state.cart.length ? state.cart.map(line => {
                const quantity = input('quantity', line.quantity, 'number', { min: 1,max:10000, step: 1, 'aria-label': 'Quantidade de ' + line.product.name, disabled: state.busy||Boolean(state.workOrder||state.counterOrder) });
                quantity.addEventListener('change', () => { try {const amount=integer(quantity.value);if(amount>10000)throw new Error('Use até 10.000 unidades por produto.');line.quantity=amount; renderCart(); } catch (error) { quantity.value = String(line.quantity); toast(error.message, true); } });
                const change=delta=>{line.quantity=Math.min(10000,Math.max(1,line.quantity+delta));renderCart();};
                return el('div', { class: 'aerp-cart-line', 'data-motion-key':'product:'+line.product.id }, el('div', {}, el('strong', {}, line.product.name), muted(line.product.sku),choosePreset(line,renderCart),line.product.availability==='on_order' ? el('span',{class:'aerp-pill is-warning'},icon('clock'),'Sob encomenda') : null), el('div', { class: 'aerp-cart-line-tools' },button('−',()=>change(-1),'aerp-quantity-step',{'aria-label':'Diminuir '+line.product.name,disabled:state.busy||Boolean(state.workOrder||state.counterOrder)||line.quantity<=1}),quantity,button('+',()=>change(1),'aerp-quantity-step',{'aria-label':'Aumentar '+line.product.name,disabled:state.busy||Boolean(state.workOrder||state.counterOrder)}), el('span', {}, money(linePrice(line) * line.quantity)), button(icon('close'), () => { if (state.busy) return; state.cart = state.cart.filter(item => item !== line); renderCart(); }, 'aerp-icon-button', { 'aria-label': 'Remover ' + line.product.name, disabled: state.busy||Boolean(state.workOrder||state.counterOrder) })));
            }) : el('p', { class: 'aerp-cart-empty' }, 'Escolha produtos ou serviços para começar.'));
            if(state.counterOrder)cartBox.append(el('p',{class:'aerp-production-context'},'Pedido de balcão #'+state.counterOrder+' · confira e receba o pagamento.'));
            if(state.workOrder)cartBox.append(el('p',{class:'aerp-production-context'},'Ordem #'+state.workOrder+' · orçamento aprovado. Confira os itens antes de receber.'));
            cartBox.append(el('div',{class:'aerp-cart-keyboard-note',hidden:!state.cart.length},muted('Quantidades'),shortcuts?.badge('cart_focus')),lines, el('div', { class: 'aerp-cart-total' }, el('span', {}, 'Total estimado'), el('strong', {}, money(Math.max(0,estimate()-(state.discount || 0))))));
            if (!state.cash) cartBox.append(el('p', { class: 'aerp-inline-warning' }, 'Selecione seu caixa para concluir a venda.'));
            const extras=el('details',{class:'aerp-cart-more',open:connected===false,hidden:!state.cart.length},el('summary',{},icon('more'),'Mais opções da venda',icon('chevron')));
            if(can('sales.discount') && state.cart.length)extras.append(button(state.discount ? 'Desconto: '+money(state.discount) : 'Aplicar desconto',()=>formModal('Desconto da venda',[field('Valor',input('discount',((state.discount || 0)/100).toFixed(2),'text',{required:true,inputmode:'decimal'}),true)],values=>{const amount=cents(values.discount);if(amount>estimate())throw new Error('O desconto não pode superar a venda.');state.discount=amount;renderCart();},{refresh:false,success:'Desconto aplicado.'}),'is-small aerp-pos-discount'));
            if(can('quote_manage')&&ui.quoteForm)extras.append(button(el('span',{class:'aerp-button-content'},icon('receipt'),'Salvar como orçamento'),async()=>{
                if(state.busy||!state.cart.length)return;
                if(pendingScanner?.()||pendingCustomer?.())throw new Error('Aguarde a leitura e a seleção do cliente.');
                if(state.workOrder||state.counterOrder||state.held)throw new Error('Conclua ou limpe o atendimento vinculado antes de criar outro orçamento.');
                const tenant=state.session.company.id,actor=state.session.user.id;
                const cartSnapshot=()=>JSON.stringify({customer_id:Number(state.customer||0),discount_cents:Number(state.discount||0),items:state.cart.map(line=>({product_id:Number(line.product.id),quantity:line.quantity,...selection(line)}))});
                const snapshot=cartSnapshot(),seed={customer_id:Number(state.customer||0),discount_cents:can('sales.discount')?Number(state.discount||0):0,items:state.cart.map(line=>({product_id:Number(line.product.id),name:line.product.name,sku:line.product.sku,quantity:line.quantity,...selection(line),preset:line.preset}))};
                state.busy=true;toolsChanged?.();
                try{await ui.quoteForm(null,false,seed,()=>{
                    if(currentView!==epoch||state.session.company.id!==tenant||state.session.user.id!==actor)return;
                    if(cartSnapshot()===snapshot){state.cart=[];state.customer=0;state.held=null;state.discount=0;state.workOrder=0;state.counterOrder=0;saveDraft();}
                });}finally{state.busy=false;toolsChanged?.();}
            },'is-small aerp-pos-quote',{disabled:!state.cart.length||state.busy||Boolean(state.workOrder||state.counterOrder||state.held)}));
            cartBox.append(button(actionLabel('check',state.checkoutPreparing?'Conferindo valores…':'Ir para pagamento','payment'), checkout, 'is-primary aerp-checkout-button'+(state.checkoutPreparing?' is-loading':''), { disabled: !state.cash || !state.cart.length || state.busy }), el('div', { class: 'aerp-cart-secondary' }, button('Colocar em espera', () => formModal('Guardar venda', [field('Nome', input('name', '', 'text', { required: true, maxlength: 100 }), true)], async values => { if(pendingScanner?.())throw new Error('Aguarde a leitura dos códigos.'); await api('held-carts', 'POST', { name: values.name.trim(),discount_cents:can('sales.discount') ? Number(state.discount || 0) : 0, customer_id: Number(state.customer || 0),work_order_id:Number(state.workOrder||0), items: state.cart.map(line => ({ product_id: Number(line.product.id), quantity: line.quantity,...selection(line) })) }); state.cart = []; state.customer = 0; state.held = null;state.discount=0;state.workOrder=0;state.counterOrder=0; }, { success: 'Venda guardada.' }), '', { disabled: !state.cart.length || state.busy }), button('Limpar', () => { if(pendingScanner?.()){toast('Aguarde a leitura dos códigos.');return;}if (!state.busy && window.confirm('Limpar a venda atual?')) { state.cart = []; state.customer = 0; state.held = null;state.discount=0;state.workOrder=0;state.counterOrder=0; renderCart(); } }, '', { disabled: !state.cart.length || state.busy })));
            const saveOffline=button(el('span',{class:'aerp-button-content'},icon('save'),'Guardar rascunho offline'),async()=>{if(state.busy)return;if(pendingScanner?.())throw new Error('Aguarde a leitura dos códigos.');state.busy=true;toolsChanged?.();try{await recoveryTask;await offline.save(state.cart,can('sales.discount')?Number(state.discount||0):0,recoveryRows.get(activeDraft)?.id||null);recoveryRows.delete(activeDraft);state.cart=[];state.customer=0;state.held=null;state.discount=0;state.workOrder=0;state.counterOrder=0;toast('Rascunho guardado neste aparelho, sem cliente nem pagamento.');}finally{state.busy=false;renderCart();toolsChanged?.();}},'aerp-offline-save',{disabled:!state.cart.length||state.busy||!offline?.ready()});
            const secondary=cartBox.querySelector('.aerp-cart-secondary');if(secondary){bindButton(secondary.children[0],'hold_sale');bindButton(secondary.children[1],'clear_sale');}const discountButton=extras.querySelector('.aerp-pos-discount');if(discountButton)bindButton(discountButton,'discount');bindButton(saveOffline,'save_offline');if(state.workOrder||state.counterOrder){if(discountButton)discountButton.disabled=true;cartBox.querySelectorAll('.aerp-pos-customer-more input,.aerp-pos-customer-more button,.aerp-pos-customer-more select').forEach(node=>node.disabled=true);saveOffline.disabled=true;if(state.counterOrder&&secondary)secondary.children[0].disabled=true;saveOffline.title='A ordem aprovada permanece no servidor. Use Vendas em espera para guardar o atendimento.';}if(secondary)extras.append(secondary);extras.append(saveOffline);cartBox.append(extras);
            if(positions)motion.reflow(cartBox,positions);
        };
        const addProduct = product => {
            if (state.busy) return;if(state.workOrder||state.counterOrder){toast('Os itens seguem o orçamento aprovado. Conclua ou limpe esta venda para adicionar outros produtos.');return;}
            if(product.catalog_use==='material'){toast('Este item é um insumo da produção.',true);return;}
            if(product.availability==='out_of_stock' || (product.availability!=='on_order' && product.track_stock && Number(product.available_stock??product.stock)<=0)){toast('Este produto está indisponível.',true);return;}
            if(product.availability==='on_order')toast('Sob encomenda: o recibo indicará os itens pendentes de entrega.');
            const existing = state.cart.find(line => Number(line.product.id) === Number(product.id)); if(existing?.quantity>=10000){toast('Limite de 10.000 unidades por produto.',true);return;}if(!existing&&state.cart.length>=100){toast('Limite de 100 produtos por venda.',true);return;}if (existing) {existing.product=product;existing.quantity += 1;} else state.cart.push({ product, quantity: 1 }); renderCart();
            const line=cartBox.querySelector('[data-motion-key="product:'+Number(product.id)+'"]');if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)line?.animate?.([{background:'#e7f4f2'},{background:'transparent'}],{duration:450});focusSearch();
        };
        const remember=product=>{catalogMemory.set(Number(product.id),product);if(catalogMemory.size>500)catalogMemory.delete(catalogMemory.keys().next().value);};
        const tiles=products=>products.map(product=>{
            const picture=el('span',{class:'aerp-product-icon'},icon(product.item_kind==='service'?'clock':'products'));
            const tile=button(el('span',{class:'aerp-product-content'},picture,el('strong',{},product.name),el('small',{},product.sku),product.sale_price_cents!==null?el('del',{class:'aerp-product-old-price'},money(product.price_cents)):null,el('span',{class:'aerp-product-price'},money(price(product))),el('small',{class:'aerp-product-stock'},product.availability==='on_order'?'Sob encomenda':product.availability==='out_of_stock'?'Indisponível':product.track_stock&&product.production_capacity>0?number(Math.max(0,Number(product.stock)-Number(product.reserved_stock||0)))+' prontos · pode produzir '+number(product.production_capacity):product.track_stock?number(product.available_stock??product.stock)+(Number(product.reserved_stock)>0?' disponíveis · '+number(product.reserved_stock)+' reservados':' em estoque'):product.item_kind==='service'?'Serviço · '+({execution:'execução',hour:'hora',session:'sessão',visit:'visita'}[product.service_unit]||'execução'):'Sem controle de estoque')),()=>addProduct(product),'aerp-product-tile',{disabled:Boolean(product.availability==='out_of_stock'||(product.availability!=='on_order'&&product.track_stock&&Number(product.available_stock??product.stock)<=0))});
            if(product.photo_id&&photo)photo(product.photo_id,product.name).then(image=>{if(image&&picture.isConnected)picture.replaceChildren(image);});return tile;
        });
        const scanRead=new AbortController();let scanTail=Promise.resolve(),scansPending=0;
        pendingScanner=()=>scansPending>0;
        const scan=code=>{
            if(state.busy)return;
            if(!code.trim()||code.length>100||scansPending>=20){toast('Confira o código ou aguarde as leituras pendentes.',true);return;}
            scansPending++;
            scanTail=scanTail.then(async()=>{if(currentView!==epoch)return;try{
                let product;
                try{product=await api('catalog/scan?'+new URLSearchParams({code:code.trim()}),'GET',undefined,false,{signal:scanRead.signal});}
                catch(error){if(!error.network)throw error;const matches=[...catalogMemory.values()].filter(item=>[item.sku,item.barcode].filter(Boolean).includes(code.trim()));if(matches.length!==1)throw new Error('Código não disponível no catálogo já carregado. Conecte o PDV para consultar.');product=matches[0];}
                if(currentView!==epoch)return;remember(product);addProduct(product);search.value='';
            }catch(error){if(currentView!==epoch||error.name==='AbortError')return;if(error.status===404){search.value=code;await loadProducts(false);}else toast(error.message,true);}
            }).finally(()=>{scansPending--;focusSearch();});return scanTail;
        };
        let sequence = 0;
        const loadProducts = async (barcode = false, page = 1) => {
            if(barcode&&search.value.trim())return scan(search.value.trim());
            pendingRead?.abort();const read=new AbortController();pendingRead=read;
            const current = ++sequence;catalogCount.textContent='';catalog.setAttribute('aria-busy', 'true');catalog.replaceChildren(skeleton('tiles'));
            try {
                const data = await api('products?' + new URLSearchParams({ usage:'sale',search: search.value.trim(), category:category.value, status: 'active', per_page: 30, page }),'GET',undefined,false,{signal:read.signal}); if (current !== sequence || currentView !== epoch) return;
                const products = data.items || [];catalogCount.textContent=number(data.total)+(Number(data.total)===1?' item':' itens');
                products.forEach(remember);catalog.replaceChildren(...(products.length ? tiles(products) : [empty('Nenhum produto encontrado', 'Confira o nome, SKU ou código de barras.')]));
                if (Number(data.total || 0) > Number(data.per_page || 30)) catalog.append(el('div', { class: 'aerp-grid-pagination' }, paging(data, next => loadProducts(false, next))));
            } catch (error) { if(current===sequence && currentView===epoch && error.name!=='AbortError'){
                if(error.network&&catalogMemory.size){const text=search.value.trim().toLocaleLowerCase('pt-BR');const matches=[...catalogMemory.values()].filter(item=>(!category.value||item.category===category.value)&&[item.name,item.sku,item.barcode||''].some(value=>value.toLocaleLowerCase('pt-BR').includes(text)));catalog.replaceChildren(el('p',{class:'aerp-local-catalog-note'},'Catálogo já carregado · preços e estoque serão conferidos ao retomar a venda.'),...tiles(matches.slice((page-1)*30,page*30)),el('div',{class:'aerp-grid-pagination'},paging({total:matches.length,page,per_page:30},next=>loadProducts(false,next))));}
                else catalog.replaceChildren(empty('Não foi possível buscar produtos', error.message, button('Tentar novamente', () => loadProducts(false, page))));
            } }
            finally { if (current === sequence) {catalog.removeAttribute('aria-busy');if(pendingRead===read)pendingRead=null;} }
        };
        let searchTimer=null;refreshCart=renderCart;searchForm.addEventListener('submit', event => { event.preventDefault();clearTimeout(searchTimer);loadProducts(true); });search.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(currentView===epoch)loadProducts(false);},280);});renderCart();toolsChanged();loadProducts();
        offline?.prepare().then(()=>{if(currentView!==epoch)return;renderCart();toolsChanged();}).catch(error=>{if(currentView!==epoch)return;offlineMessage=error.message;toolsChanged?.();});
        category.addEventListener('change',()=>loadProducts(false));
        let buffer='',previousKey=0;
        const onKeys=event=>{
            if(state.view!=='pdv'||state.busy||document.querySelector('dialog[open],.aerp-user-menu[open]'))return;
            const editable=event.target.closest?.('input,textarea,select,[contenteditable="true"]');
            if(!editable&&!event.ctrlKey&&!event.metaKey&&!event.altKey){const time=performance.now();if(time-previousKey>100)buffer='';if(event.key==='Enter'&&buffer.length>=4){event.preventDefault();const code=buffer;buffer='';scan(code);return;}if(event.key.length===1&&!event.repeat){previousKey=time;buffer=(buffer+event.key).slice(-100);}else if(event.key!=='Shift')buffer='';}
            const actions=['counter_orders','pix_payments','hold_sale','clear_sale','discount','offline_drafts','fullscreen','shortcuts','production','save_offline'];
            for(const action of actions)if(shortcuts?.matches(action,event)){event.preventDefault();const node=document.querySelector('[data-pdv-action="'+action+'"]');if(node&&!node.disabled){const details=node.closest('details');if(details)details.open=true;node.click();}return;}
            if(shortcuts?.matches('cart_focus',event)){event.preventDefault();const quantity=cartBox.querySelector('input[name=quantity]');quantity?.focus();quantity?.select();return;}
            if(event.target===search&&event.key==='ArrowDown'){event.preventDefault();catalog.querySelector('.aerp-product-tile:not(:disabled)')?.focus();return;}
            if(event.target.matches?.('.aerp-product-tile')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();const items=[...catalog.querySelectorAll('.aerp-product-tile:not(:disabled)')],index=items.indexOf(event.target),columns=Math.max(1,Math.round(catalog.clientWidth/Math.max(1,event.target.offsetWidth)));const step=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:event.key==='ArrowUp'?-columns:columns;items[Math.max(0,Math.min(items.length-1,index+step))]?.focus();return;}
            if(shortcuts?.matches('print_receipt',event)){event.preventDefault();if(lastReceipt)showOrder(lastReceipt,true);return;}
            if(shortcuts?.matches('search',event)){event.preventDefault();search.focus();search.select();}
            if(shortcuts?.matches('customer',event)){event.preventDefault();const area=cartBox.querySelector('.aerp-pos-customer-more');area.open=true;const field=area.querySelector('input');field?.focus();field?.select();}
            if(shortcuts?.matches('new_sale',event)){event.preventDefault();newDraft();}
            if(shortcuts?.matches('held',event)){event.preventDefault();heldCarts();}
            if(shortcuts?.matches('register',event)){event.preventDefault();selectRegister().catch(error=>toast(error.message,true));}
            if(shortcuts?.matches('close_register',event)){event.preventDefault();closeCash().catch(error=>toast(error.message,true));}
            if(shortcuts?.matches('payment',event)){event.preventDefault();checkout().catch(error=>toast(error.message,true));}
        };
        const afterDialog=()=>{focusSearch();resumeRecovery();};
        const afterPointer=event=>{if(event.target.closest('.aerp-product-tile')||(event.target.closest('.aerp-pos-catalog')&&!event.target.closest('button,a,input,textarea,select,summary')))focusSearch();};
        document.addEventListener('keydown',onKeys);document.addEventListener('close',afterDialog,true);document.addEventListener('pointerup',afterPointer);
        removeKeys=()=>{document.removeEventListener('keydown',onKeys);document.removeEventListener('close',afterDialog,true);document.removeEventListener('pointerup',afterPointer);clearTimeout(searchTimer);scanRead.abort();};focusSearch();
        const hints=[['search','search','Buscar',()=>{search.focus();search.select();}],['customer','customers','Cliente',()=>{const area=cartBox.querySelector('.aerp-pos-customer-more');if(area){area.open=true;area.querySelector('input')?.focus();}}],['payment','check','Pagamento',checkout],['held','clock','Em espera',heldCarts],['new_sale','plus','Nova venda',newDraft],['close_register','cash','Fechar turno',closeCash]];
        if(can('counter_receive')&&state.session.experience?.counter_checkout)hints.push(['counter_orders','orders','Balcão',counterOrders]);
        for(const [action,symbol,label,run]of hints)keyMarkers.append(button([icon(symbol),el('span',{},label),shortcuts?.badge(action)],()=>{if(!state.busy)return run();},'aerp-pos-key-marker',{'data-pdv-shortcut':action,hidden:!shortcuts?.label(action),disabled:state.busy,'aria-label':label+(shortcuts?.label(action)?' · '+shortcuts.label(action):'')}));
        keyMarkers.hidden=![...keyMarkers.children].some(node=>!node.hidden);
        return el('div', {class:'aerp-pos-workspace'},el('div',{class:'aerp-pos-operation-head'},cashState,tabs,button(actionLabel('clock','Vendas em espera','held'),heldCarts,'aerp-pos-held is-small')),keyMarkers,recoveryStatus,el('div', { class: 'aerp-pos-layout' }, el('section', { class: 'aerp-pos-catalog','aria-label':'Escolher produtos ou serviços para a venda' }, searchForm,categoryRow,catalog), cartBox));
    }
    return {openPixHistory:showPixHistory,render:pdvView,dispose,hasDrafts,clearDrafts,isScanning:()=>Boolean(pendingScanner?.()),clearOffline:()=>offline?.clear(true)};
};
