/* Operational UI. Commands use the authorized, versioned ERP domain. */
window.AERP_OPERATIONS=function(ui){
    'use strict';
    const {importXml,state,api,el,button,input,field,select,choices,number,money,date,cents,integer,can,toast,modal,table,listView,remotePicker,formModal,confirmCommand,renderView,navigate,getActions,skeleton,paging,muted,pageLink,helpIcon,icon}=ui;
    let epoch=0;const labels={ordered:'A receber',partial:'Recebido parcialmente',completed:'Conferido',cancelled:'Cancelado',open:'Em contagem',submitted:'Aguardando revisão',approved:'Aprovado'};
    const badge=status=>el('span',{class:'aerp-pill '+(status==='completed'||status==='approved'?'is-success':'')},labels[status]||status);
    function dispose(){++epoch;}
    async function create(kind,seeds=[]){
        const current=epoch;const products=await api('products?per_page=3&status=active&kind=product');if(current!==epoch)return;
        seeds.forEach(seed=>{if(!products.items.some(item=>Number(item.id)===Number(seed.id)))products.items.push(seed);});
        const purchase=kind==='purchase';let vendors=null;if(purchase){vendors=await api('contacts?kind=vendor&per_page=3');if(current!==epoch)return;}
        if(purchase&&seeds.length&&new Set(seeds.map(item=>Number(item.vendor_id))).size===1){const vendorId=Number(seeds[0].vendor_id);if(vendorId&&!vendors.items.some(item=>Number(item.id)===vendorId)){const detail=await api('vendors/'+vendorId+'/summary');if(current!==epoch)return;vendors.items.push(detail.vendor);}}
        const rows=el('div',{class:'aerp-operation-lines'}),label=input('label',seeds.length?'Reposição de estoque':'','text',{required:true,maxlength:190,placeholder:purchase?'Ex.: Reposição de camisetas':'Ex.: Contagem da prateleira A'});
        const vendor=purchase?remotePicker('contacts','kind=vendor','vendor_id',vendors.items||[],'Selecione o fornecedor'):null;
        if(vendor&&seeds.length&&new Set(seeds.map(item=>Number(item.vendor_id))).size===1){vendor.select.value=String(seeds[0].vendor_id||'');vendor.select.dispatchEvent(new Event('change'));}
        const add=(seed=null)=>{if(rows.children.length>=100){toast('Limite de 100 produtos por operação.',true);return;}const picker=remotePicker('products','status=active&kind=product','product',products.items||[],'Selecione um produto',seed?.id||'');const row=el('div',{class:'aerp-operation-line'},field('Produto',picker.node));row._picker=picker;
            if(purchase){const qty=input('quantity',1,'number',{min:1,max:10000,required:true,'aria-label':'Quantidade pedida'}),cost=input('cost','','text',{required:true,inputmode:'decimal','aria-label':'Custo unitário acordado'});row._qty=qty;row._cost=cost;row.append(field('Quantidade',qty),field('Custo unitário',cost));picker.select.addEventListener('change',()=>{const product=picker.item?.()||(products.items||[]).find(p=>Number(p.id)===Number(picker.select.value));if(product&&product.cost_cents!==undefined)cost.value=(product.cost_cents/100).toFixed(2);});}
            if(seed&&purchase){row._qty.value=String(Math.min(10000,seed.suggested_quantity));row._cost.value=((seed.cost_cents||0)/100).toFixed(2);}
            row.append(button(el('span',{class:'aerp-button-content'},icon('close'),'Remover'),()=>{row._picker.dispose?.();row.remove();},'is-small is-danger'));rows.append(row);
        };if(seeds.length)seeds.forEach(add);else add();
        return formModal(purchase?'Novo pedido de compra':'Nova contagem',[field('Nome',label,true),purchase?field('Fornecedor',vendor.node,true):null,el('div',{class:'aerp-wide'},rows,button(el('span',{class:'aerp-button-content'},icon('plus'),'Adicionar produto'),()=>add(),'is-small is-positive')),el('p',{class:'aerp-wide aerp-muted'},purchase?'Revise quantidades e custos. O estoque muda somente após o recebimento.':'Conte os itens fisicamente; o estoque só muda após aprovação.')],async()=>{
            const selected=[...rows.children];if(!selected.length)throw new Error('Selecione pelo menos um produto.');
            if(purchase)return api('purchase-orders','POST',{label:label.value.trim(),vendor_id:integer(vendor.select.value),items:selected.map(row=>({product_id:integer(row._picker.select.value),quantity:integer(row._qty.value),cost_cents:cents(row._cost.value)}))});
            return api('stock-counts','POST',{label:label.value.trim(),product_ids:selected.map(row=>integer(row._picker.select.value))});
        },{wide:true,submitLabel:purchase?'Criar pedido':'Criar contagem',success:purchase?'Pedido criado. Receba a mercadoria quando chegar.':'Contagem criada. Abra o detalhe para contar.'});
    }
    async function renderReplenishment(){
        const current=epoch,results=el('div',{class:'aerp-async-result'}),selected=new Map();
        const search=input('search','','search',{placeholder:'Produto ou SKU','aria-label':'Buscar produto para reposição',maxlength:100});
        const order=button(el('span',{class:'aerp-button-content'},ui.icon('purchases'),'Criar pedido dos selecionados'),()=>create('purchase',[...selected.values()]),'is-primary',{disabled:true});
        getActions().append(order);
        let read=null,sequence=0;
        const load=async(page=1)=>{read?.abort();read=new AbortController();const request=++sequence;selected.clear();order.disabled=true;results.replaceChildren(skeleton());
            try{const data=await api('replenishment?'+new URLSearchParams({page,per_page:25,search:search.value.trim()}),'GET',undefined,false,{signal:read.signal});if(current!==epoch||request!==sequence)return;
                const rows=data.items.map(item=>{const check=input('selected',item.id,'checkbox',{'aria-label':'Selecionar '+item.name,disabled:!item.suggested_quantity});check.addEventListener('change',()=>{if(check.checked)selected.set(item.id,item);else selected.delete(item.id);order.disabled=!selected.size;order.querySelector('span').lastChild.textContent='Criar pedido'+(selected.size?' · '+selected.size+' selecionados':' dos selecionados');});return [check,el('span',{},item.name,el('small',{class:'aerp-cell-note'},item.sku)),item.vendor_name||'Sem fornecedor',number(item.stock),number(item.min_stock),number(item.ordered_quantity),item.suggested_quantity?el('strong',{class:'aerp-replenish-quantity'},number(item.suggested_quantity)):el('span',{class:'aerp-pill is-info'},'Já pedido')];});
                results.replaceChildren(data.items.length?table(['', 'Produto','Fornecedor','Estoque','Mínimo',el('span',{},'A receber ',helpIcon('A receber','Quantidade pendente de pedidos de compra abertos. Ainda não entrou no estoque.')),el('span',{},'Sugestão ',helpIcon('Sugestão','Mínimo cadastrado menos o saldo atual e o que já foi pedido. Revise a quantidade antes de criar o pedido.'))],rows):el('div',{class:'aerp-empty'},el('h2',{},'Nenhum produto precisa de reposição pelo mínimo cadastrado')),paging(data,load));
            }catch(error){if(current===epoch&&request===sequence&&error.name!=='AbortError')results.replaceChildren(el('div',{class:'aerp-inline-warning'},error.message,button('Tentar novamente',()=>load(page))));}
        };
        const form=el('form',{class:'aerp-search-row'},search,el('button',{type:'submit',class:'aerp-button'},'Buscar'));form.addEventListener('submit',event=>{event.preventDefault();load();});
        await load();return el('div',{},el('div',{class:'aerp-section-context'},muted('Selecione os produtos, revise o fornecedor e crie o pedido.'),pageLink('Ver pedidos de compra','purchase_orders')),form,results);
    }
    async function renderExpenses(){
        const current=epoch,status=select('status',[['active','Ativas'],['voided','Anuladas'],['all','Todas']]),results=el('div',{class:'aerp-async-result'});status.setAttribute('aria-label','Situação das despesas');
        if(can('expense_manage'))getActions().append(button('Registrar despesa avulsa',ui.expenseForm,'is-primary'));
        const categories={operations:'Operação',ads:'Publicidade',fees:'Taxas',other:'Outras'};let sequence=0;
        const load=async(page=1)=>{const request=++sequence;results.replaceChildren(skeleton());try{const data=await api('expenses?'+new URLSearchParams({status:status.value,page,per_page:25}));if(current!==epoch||request!==sequence)return;results.replaceChildren(table(['Descrição','Categoria','Data','Valor','Situação',''],data.items.map(item=>[el('span',{},item.label,item.void_reason?el('small',{class:'aerp-cell-note'},'Anulação: '+item.void_reason):null),categories[item.category]||'Outras',item.occurred_on.split('-').reverse().join('/'),money(item.amount_cents),el('span',{class:'aerp-pill '+(item.status==='active'?'is-success':'')},item.status==='active'?'Ativa':'Anulada'),item.status==='active'&&can('expense_manage')?button('Anular',()=>confirmCommand('Anular despesa',item.label,reason=>api('expenses/'+item.id+'/void','POST',{reason}),'Despesa anulada.'),'is-small is-danger'):null])),paging(data,load));}catch(error){if(current===epoch&&request===sequence)results.replaceChildren(muted(error.message),button('Tentar novamente',()=>load(page)));}};
        status.addEventListener('change',()=>load());await load();return el('div',{},el('div',{class:'aerp-section-context'},el('span',{},'Custos avulsos já ocorridos ',helpIcon('Despesas avulsas','Registros separados das contas a pagar e compras. Não registre o mesmo gasto nas duas áreas. Não movimentam uma conta financeira.')),pageLink('Contas a pagar','payables')),el('div',{class:'aerp-search-row'},status),results);
    }
    function render(purchase){
        if(purchase&&can('stock_manage'))getActions().append(button(el('span',{class:'aerp-button-content'},icon('purchases'),'Entrada por XML'),importXml,'is-small'));
        getActions().append(button(el('span',{class:'aerp-button-content'},icon('plus'),purchase?'Novo pedido de compra':'Nova contagem'),()=>create(purchase?'purchase':'count'),'is-primary is-positive'));
        return listView(purchase?'purchase-orders':'stock-counts',purchase?'Buscar pelo nome do pedido':'',items=>table(purchase?['Pedido','Criado em','Valor acordado','Situação','']:['Contagem','Criada em','Situação',''],items.map(item=>purchase?[item.label,date(item.created_at),money(item.total_cents),badge(item.status),button('Conferir pedido',()=>purchaseDetail(item.id),'is-small')]:[item.label,date(item.created_at),badge(item.status),button('Abrir contagem',()=>countDetail(item.id),'is-small')])));
    }
    async function purchaseDetail(id){
        const current=epoch,data=await api('purchase-orders/'+id);if(current!==epoch)return;
        const content=el('div',{class:'aerp-order-detail'},badge(data.status),table(['Produto','Pedido','Aceito','Rejeitado','Cancelado','Pendente'],data.items.map(line=>[el('span',{},line.name,el('small',{class:'aerp-cell-note'},line.sku)),number(line.quantity),number(line.received_quantity),number(line.rejected_quantity),number(line.cancelled_quantity),number(line.quantity-line.received_quantity-line.rejected_quantity-line.cancelled_quantity)])),el('h3',{},'Recebimentos registrados'),table(['Compra recebida','Data','Valor'],data.receipts.map(row=>[button('#'+row.id,()=>{popup.close();return receiptDetail(row.id);},'is-link'),date(row.created_at),money(row.total_cents)])));
        const controls=el('div',{class:'aerp-form-actions'}),popup=modal(data.label,el('div',{},content,controls),true);
        if(['ordered','partial'].includes(data.status)){
            controls.append(button('Receber remessa',()=>{popup.close();const lines=data.items.filter(line=>line.quantity-line.received_quantity-line.rejected_quantity-line.cancelled_quantity>0);const inputs=lines.map(line=>{const max=line.quantity-line.received_quantity-line.rejected_quantity-line.cancelled_quantity;const a=input('accepted_'+line.product_id,'0','number',{min:0,max,required:true,'aria-label':'Quantidade aceita de '+line.name}),r=input('rejected_'+line.product_id,'0','number',{min:0,max,required:true,'aria-label':'Quantidade rejeitada de '+line.name}),c=input('cancelled_'+line.product_id,'0','number',{min:0,max,required:true,'aria-label':'Quantidade cancelada de '+line.name});return {line,a,r,c,max};});
                formModal('Conferir remessa',[el('div',{class:'aerp-wide'},table(['Produto','Pendente','Aceito','Rejeitado','Cancelado'],inputs.map(row=>[row.line.name,number(row.max),row.a,row.r,row.c]))),field('Referência ou motivo',input('reason','','text',{required:true,maxlength:190,placeholder:'Ex.: Remessa 1; embalagem avariada'}),true),el('p',{class:'aerp-wide aerp-muted'},'Somente os itens aceitos entram no estoque. O custo é o acordado no pedido.')],values=>{const items=inputs.map(row=>({product_id:Number(row.line.product_id),accepted:integer(row.a.value,0),rejected:integer(row.r.value,0),cancelled:integer(row.c.value,0)})).filter(row=>row.accepted+row.rejected+row.cancelled>0);return api('purchase-orders/'+id+'/receive','POST',{version:Number(data.version),reason:values.reason.trim(),items});},{wide:true,submitLabel:'Confirmar remessa',success:'Remessa conferida. Itens aceitos disponíveis no estoque.'});
            },'is-primary'),button('Cancelar saldo pendente',()=>{popup.close();confirmCommand('Cancelar saldo do pedido','Os recebimentos já registrados serão preservados.',reason=>api('purchase-orders/'+id+'/cancel','POST',{version:Number(data.version),reason}));},'is-danger'));
        }
    }
    async function receiptDetail(id){
        const current=epoch,data=await api('purchases/'+id);if(current!==epoch)return;const actions=el('div',{class:'aerp-form-actions'});const popup=modal('Recebimento #'+id,el('div',{class:'aerp-order-detail'},table(['Produto','Quantidade','Custo unitário','Total'],data.items.map(item=>[el('span',{},item.name,el('small',{class:'aerp-cell-note'},item.sku)),number(item.quantity),money(item.cost_cents),money(item.total_cents)])),actions),true);
        if(data.financial_title_id&&can('finance_read'))actions.append(button('Ver conta a pagar',()=>{popup.close();ui.purchaseFinance(data);}));else if(can('finance_manage'))actions.append(button('Registrar conta a pagar',()=>{popup.close();ui.purchaseFinance(data);},'is-primary'));
    }
    async function countDetail(id){
        const current=epoch,data=await api('stock-counts/'+id);if(current!==epoch)return;
        const editable=['open','submitted'].includes(data.status),rows=data.items.map(line=>{const changed=Number(line.product_version)!==Number(line.current_version);const count=input('count_'+line.product_id,changed?'':line.counted_stock??'','number',{min:0,max:2147483647,disabled:!editable,placeholder:changed?'Reconte':'Não contado','aria-label':'Quantidade contada de '+line.name});return {line,count,changed};});
        const scanner=input('code','','search',{placeholder:'Ler código de barras ou SKU','aria-label':'Localizar item da contagem'});scanner.addEventListener('keydown',event=>{if(event.key!=='Enter')return;event.preventDefault();const found=rows.filter(row=>[row.line.barcode,row.line.sku].filter(Boolean).includes(scanner.value.trim()));if(found.length!==1){toast('Código não encontrado ou ambíguo nesta contagem.',true);return;}const row=found[0];row.count.focus();row.count.select();scanner.value='';});
        const content=el('div',{class:'aerp-order-detail'},badge(data.status),editable?scanner:null,table(['Produto','Saldo da contagem','Saldo atual','Quantidade contada'],rows.map(row=>[el('div',{},row.line.name,el('small',{class:'aerp-cell-note'},row.line.sku),row.changed&&editable?el('span',{class:'aerp-pill is-warning'},'Estoque mudou · reconte'):null),number(row.line.expected_stock),number(row.line.current_stock),row.count])),el('p',{class:'aerp-muted'},'Salvar registra a contagem; enviar solicita revisão. Aprovar aplica as diferenças ao estoque.'));
        const popup=editable?formModal(data.label,[el('div',{class:'aerp-wide'},content)],()=>{const items=rows.filter(row=>row.count.value!=='').map(row=>({product_id:Number(row.line.product_id),product_version:Number(row.line.current_version),counted_stock:integer(row.count.value,0)}));return api('stock-counts/'+id+'/record','POST',{version:Number(data.version),items});},{wide:true,submitLabel:'Salvar quantidades',success:'Quantidades salvas. Envie a contagem para revisão.'}):modal(data.label,content,true);
        const controls=editable?popup.dialog.querySelector('.aerp-form-actions'):el('div');
        if(editable){
            if(data.status==='open')controls.append(button('Enviar para revisão',async()=>{if(rows.some(row=>row.count.value!==String(row.line.counted_stock??'')))throw new Error('Salve as quantidades antes de enviar para revisão.');popup.close();formModal('Enviar contagem para revisão',[el('p',{class:'aerp-wide'},'As quantidades salvas serão enviadas para aprovação.')],()=>api('stock-counts/'+id+'/submit','POST',{version:Number(data.version)}),{submitLabel:'Enviar para revisão',success:'Contagem enviada.'});}));
            if(data.status==='submitted'&&can('stock_approve'))controls.append(button('Aprovar e ajustar estoque',async()=>{if(rows.some(row=>row.count.value!==String(row.line.counted_stock??'')))throw new Error('Salve a recontagem e envie para revisão antes de aprovar.');popup.close();confirmCommand('Aprovar contagem','As diferenças serão registradas como ajustes de estoque. Se algum produto mudou, será necessário recontá-lo.',reason=>api('stock-counts/'+id+'/approve','POST',{version:Number(data.version),reason}),'Contagem aprovada e estoque ajustado.');},'is-primary'));
            controls.append(button('Cancelar contagem',()=>{popup.close();confirmCommand('Cancelar contagem','O estoque não será alterado.',reason=>api('stock-counts/'+id+'/cancel','POST',{version:Number(data.version),reason}));},'is-danger'));
        }
    }
    async function exchangeForm(order){
        const current=epoch,company=state.session.company.id;
        const [cash,routes]=await Promise.all([api('cash/session'),api('pos/finance-routes')]);
        if(current!==epoch||company!==state.session.company.id)return;
        if(!cash.session)throw new Error('Abra o caixa correspondente à venda.');
        const originals=(order.items||[]).filter(line=>line.quantity-line.pending_quantity-line.returned_quantity>0);
        if(!originals.length)throw new Error('Esta venda não tem itens entregues para trocar.');
        const selected=originals.map((line,i)=>({line,quantity:input(null,i?0:1,'number',{min:0,max:line.quantity-line.pending_quantity-line.returned_quantity,step:1,'aria-label':'Devolver '+line.name}),restock:choices('restock_'+line.id,[['1','Voltar ao estoque','stock','success'],['0','Sem reposição','close','warning']],line.item_kind==='service'?'0':'1')}));
        const additions=el('div',{class:'aerp-exchange-products'}),returned=el('strong'),replacement=el('strong'),difference=el('strong'),dueLabel=el('span');
        const route=select('route_id',[['0','Escolha como receber ou devolver'],...(routes.items||[]).map(r=>[r.id,({cash:'Dinheiro',pix:'Pix',card:'Cartão',other:'Outro'})[r.method]+' · '+r.account_name])]);
        const confirmed=input('refund_confirmed','1','checkbox'),confirmation=el('label',{class:'aerp-screen-choice',hidden:true},confirmed,el('span',{},'Confirmei a devolução da diferença ao cliente'));
        const destination=field('Diferença da troca',route);
        const valid=()=>current===epoch&&company===state.session.company.id&&popup.dialog.isConnected;
        function totals(){
            let credit=0,total=0;
            for(const item of selected){const q=Number(item.quantity.value)||0;credit+=Math.floor(item.line.total_cents*(item.line.returned_quantity+q)/item.line.quantity)-item.line.returned_cents;}
            for(const row of additions.children)total+=(row.product?.effective_price_cents??row.product?.price_cents??0)*(Number(row.quantity.value)||0);
            const delta=total-credit;returned.textContent=money(credit);replacement.textContent=money(total);difference.textContent=money(Math.abs(delta));dueLabel.textContent=delta>0?'Cliente paga':delta<0?'Devolver ao cliente':'Sem diferença';difference.className=delta<0?'aerp-debit':'aerp-credit';destination.hidden=!delta;confirmation.hidden=delta>=0;
            return delta;
        }
        function add(){
            if(additions.children.length>=20)return;
            const picker=remotePicker('products','status=active&kind=product&usage=sale','replacement_'+additions.children.length,[],'Escolha o novo produto',0),quantity=input(null,1,'number',{min:1,max:10000,step:1,required:true,'aria-label':'Quantidade do novo produto'}),price=el('strong',{},'—');
            const row=el('div',{class:'aerp-exchange-product'},picker.node,quantity,price,button(icon('close'),()=>{row.sequence++;picker.dispose?.();row.remove();totals();},'is-small is-danger',{'aria-label':'Remover produto da troca'}));
            Object.assign(row,{picker,quantity,product:null,sequence:0,loading:false});additions.append(row);
            picker.select.addEventListener('change',async()=>{
                const seq=++row.sequence;row.product=null;row.loading=true;price.textContent='…';totals();
                try{const product=await api('products/'+Number(picker.select.value));if(!valid()||!row.isConnected||seq!==row.sequence)return;row.product=product;price.textContent=money(product.effective_price_cents??product.price_cents);}
                catch(error){if(valid()&&seq===row.sequence)toast(error.message,true);}
                finally{if(seq===row.sequence){row.loading=false;totals();}}
            });quantity.addEventListener('input',totals);
        }
        const popup=formModal('Trocar produtos · #'+order.id,[
            el('section',{class:'aerp-wide aerp-exchange-originals'},el('h3',{},'Produtos devolvidos'),table(['Produto','Quantidade','Destino'],selected.map(row=>[row.line.name,row.quantity,row.restock]))),
            el('section',{class:'aerp-wide'},el('h3',{},'Novos produtos'),additions,button([icon('plus'),'Adicionar produto'],add,'is-small is-positive')),
            el('div',{class:'aerp-wide aerp-exchange-totals'},el('div',{},el('span',{},'Devolução'),returned),el('div',{},el('span',{},'Novos produtos'),replacement),el('div',{},dueLabel,difference)),destination,confirmation,
            field('Motivo',input('reason','Troca de produtos','text',{required:true,maxlength:190}),true)
        ],async values=>{
            if(!valid())throw new Error('Seu contexto mudou. Abra a troca novamente.');
            const rows=[...additions.children];if(!rows.length||rows.some(row=>row.loading||!row.product))throw new Error('Escolha e aguarde os novos produtos.');
            const items=selected.map(row=>({order_item_id:row.line.id,quantity:integer(row.quantity.value,0),restock:row.line.item_kind==='service'?0:Number(values['restock_'+row.line.id]),source:'delivered'})).filter(row=>row.quantity>0);
            const delta=totals();
            return api('orders/'+order.id+'/exchange','POST',{version:order.version,session_id:cash.session.id,reason:values.reason.trim(),items,replacements:rows.map(row=>({product_id:row.product.id,quantity:integer(row.quantity.value)})),product_versions:rows.map(row=>({product_id:row.product.id,version:row.product.version})),expected_difference_cents:delta,route_id:delta?Number(values.route_id):0,refund_confirmed:Boolean(values.refund_confirmed)});
        },{wide:true,submitLabel:'Confirmar troca',success:'Troca registrada.',onSuccess:result=>ui.showOrder?.(result.id)});
        selected.forEach(row=>row.quantity.addEventListener('input',totals));add();totals();
        popup.dialog.addEventListener('close',()=>[...additions.children].forEach(row=>{row.sequence++;row.picker.dispose?.();}),{once:true});return popup;
    }

    async function returnForm(order){
        const current=epoch,cash=await api('cash/session');if(current!==epoch)return;if(!cash.session)throw new Error('Abra seu caixa correspondente à venda para devolver itens.');
        const lines=(order.items||[]).filter(item=>item.quantity-item.returned_quantity>0);
        if(!lines.length)throw new Error('Não há itens entregues disponíveis para devolução.');
        const rows=lines.map(line=>({line,quantity:input('qty_'+line.id,'0','number',{min:0,max:line.quantity-line.pending_quantity-line.returned_quantity,required:true,'aria-label':'Quantidade a devolver de '+line.name}),restock:choices('restock_'+line.id,[['1','Voltar ao estoque','stock','success'],['0','Sem reposição','close','warning']],'1')}));
        rows.forEach(row=>{const delivered=row.line.quantity-row.line.pending_quantity-row.line.returned_quantity;row.source=select('source_'+row.line.id,[...(delivered>0?[['delivered','Devolver entregue']]:[]),...(row.line.pending_quantity>0?[['pending','Cancelar encomenda']]:[])],delivered>0?'delivered':'pending');const sync=()=>{row.quantity.max=row.source.value==='pending'?row.line.pending_quantity:delivered;row.quantity.value='0';row.restock.hidden=row.source.value==='pending'||row.line.item_kind==='service';row.quantity.dispatchEvent(new Event('input'));};row.source.addEventListener('change',sync);sync();});
        const estimate=el('strong',{},money(0));rows.forEach(row=>row.quantity.addEventListener('input',()=>{let total=0;for(const item of rows){const qty=Number(item.quantity.value)||0;total+=Math.floor(item.line.total_cents*(Number(item.line.returned_quantity)+qty)/item.line.quantity)-item.line.returned_cents;}estimate.textContent=money(total);}));
        return formModal('Devolver itens · #'+order.id,[el('div',{class:'aerp-wide'},table(['Produto','Entregue / Pendente','Quantidade','Tipo e destino'],rows.map(row=>[row.line.name,number(row.line.quantity-row.line.pending_quantity-row.line.returned_quantity)+' / '+number(row.line.pending_quantity),row.quantity,el('div',{},row.source,row.restock)]))),el('div',{class:'aerp-wide aerp-operation-total'},el('span',{},'Valor estimado da devolução'),estimate),field('Motivo',input('reason','','text',{required:true,maxlength:190}),true),el('p',{class:'aerp-wide aerp-muted'},'Sem reposição de item entregue registra custo não recuperado em despesas. Cancelar encomenda não movimenta estoque. Cartão e Pix são registros manuais; confirme a devolução do valor no meio de pagamento.')],async values=>{
            const items=rows.map(row=>({order_item_id:Number(row.line.id),quantity:integer(row.quantity.value,0),restock:row.source.value==='pending'||row.line.item_kind==='service'?0:Number(values['restock_'+row.line.id]),source:row.source.value})).filter(row=>row.quantity>0);
            const result=await api('orders/'+order.id+'/returns','POST',{version:Number(order.version),session_id:Number(cash.session.id),reason:values.reason.trim(),items});
            modal('Devolução registrada',el('div',{class:'aerp-order-detail'},table(['Meio de pagamento','Valor registrado'],result.payments.map(payment=>[({cash:'Dinheiro',card:'Cartão',pix:'Pix',other:'Outro'})[payment.method],money(payment.amount_cents)])),el('p',{class:'aerp-muted'},'O estoque e os registros internos foram atualizados. Valores não monetários exigem conferência no meio de pagamento.')),true);
        },{wide:true,submitLabel:'Confirmar devolução',success:'Devolução registrada.'});
    }
    function closeCash(cash){
        const blind=cash.blind_close===true||!can('cash_totals_read');
        const counted=input('counted','','text',{required:true,inputmode:'decimal'}),reason=input('reason','','text',{maxlength:190}),difference=el('strong');
        const reasonField=field(blind?'Observação da contagem':'Observação da conferência',reason,true,{tooltip:blind?'Observação opcional sobre a contagem física.':'Quando faltar ou sobrar dinheiro, explique a diferença. O motivo fica no histórico do turno.'});
        const values=[20000,10000,5000,2000,1000,500,200,100,50,25,10,5],rows=values.map(value=>({value,input:input('note_'+value,'0','number',{min:0,max:1000000,'aria-label':'Quantidade de '+money(value)})}));
        const sync=()=>{if(blind){difference.textContent='Contagem para conferência';reason.required=false;return;}try{const delta=cents(counted.value)-Number(cash.expected_cents);difference.textContent=delta===0?'Valor conferido':(delta>0?'Sobra: ':'Falta: ')+money(Math.abs(delta));difference.className=delta===0?'aerp-credit':'aerp-debit';reason.required=delta!==0;reasonField.classList.toggle('is-required',delta!==0);}catch(_){difference.textContent='Informe o dinheiro contado';reason.required=false;}};
        rows.forEach(row=>row.input.addEventListener('input',()=>{const total=rows.reduce((sum,row)=>sum+row.value*(Number(row.input.value)||0),0);counted.value=(total/100).toFixed(2);sync();}));counted.addEventListener('input',()=>{rows.forEach(row=>row.input.value='0');sync();});
        const denominationPanel=state.session.company.currency==='BRL'?el('details',{class:'aerp-wide aerp-cash-count'},el('summary',{},'Contar notas e moedas'),el('div',{class:'aerp-denominations'},rows.map(row=>field(money(row.value),row.input)))):null;
        const expected=blind?el('p',{class:'aerp-wide aerp-cash-blind-note'},icon('lock'),'Informe a contagem física para a conferência do responsável.'):el('div',{class:'aerp-wide aerp-operation-total'},el('span',{},'Dinheiro esperado na gaveta'),el('strong',{},money(cash.expected_cents)));
        const popup=formModal('Fechar meu turno',[el('div',{class:'aerp-wide aerp-cash-close-context'},el('strong',{},cash.register_name),muted(cash.shift_name||'Turno de caixa')),expected,field('Quanto há em dinheiro?',counted,true,{tooltip:'Conte apenas notas e moedas da gaveta. Pix e cartão não entram nesta contagem.'}),el('div',{class:'aerp-wide aerp-cash-difference',role:'status',hidden:blind},difference),reasonField,denominationPanel],values=>api('cash/close','POST',{session_id:Number(cash.id),counted_cents:cents(values.counted),reason:values.reason.trim(),...(denominationPanel&&rows.some(row=>Number(row.input.value)>0)?{denominations:rows.map(row=>({value_cents:row.value,quantity:integer(row.input.value,0)}))}:{})}),{submitLabel:'Confirmar fechamento',success:'Turno encerrado.',onSuccess:result=>{
            state.cash=null;
            const text=result.blind_close?'Sua contagem foi recebida. O responsável pode consultar a conferência.':result.difference_cents===0?'Dinheiro conferido. Seu caixa está fechado.':'Caixa fechado. A diferença e sua observação ficaram registradas.';
            const content=el('div',{class:'aerp-cash-success',role:'status'},el('div',{class:'aerp-cash-success-check','aria-hidden':true},icon('check')),el('h3',{},'Turno encerrado'),el('p',{},text),el('div',{class:'aerp-cash-success-total'},muted('Dinheiro contado'),el('strong',{},money(result.counted_cents))));
            const done=modal('Fechamento concluído',content);content.append(button('Concluir',done.close,'is-primary'));
        }});sync();requestAnimationFrame(()=>counted.focus());return popup;
    }
    return {renderReplenishment,renderExpenses,purchaseDetail,renderPurchaseOrders:()=>render(true),createPurchase:()=>create('purchase'),renderCounts:()=>render(false),returnForm,exchangeForm,closeCash,dispose};
};
