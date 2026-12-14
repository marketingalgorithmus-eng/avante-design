/* Inventory losses and customer history share the existing authorized domain. */
window.AERP_CATALOG_REVIEW=function(ui){
    'use strict';
    const {state,api,el,button,input,field,select,icon,money,number,modal,formModal,remotePicker,table,paging,showOrder,toast}=ui;
    let epoch=0,read=null,filterTimer=null;
    const today=ui.today,causes={damage:'Avaria',expiry:'Vencimento',production:'Falha de fabricação',quality:'Qualidade',other:'Outra causa'};
    const stages={storage:'Armazenamento',manufacturing:'Fabricação',sale:'Venda',transport:'Transporte'};
    const date=value=>String(value).slice(0,10).split('-').reverse().join('/');
    function dispose(){clearTimeout(filterTimer);++epoch;read?.abort();read=null;}
    async function history(id){
        const stamp=epoch,company=state.session.company.id,content=el('div',{class:'aerp-customer-history'});
        const popup=modal('Histórico do cliente',content,true);let sequence=0,controller=null;
        popup.dialog.addEventListener('close',()=>{++sequence;controller?.abort();},{once:true});
        async function load(page=1){
            const ticket=++sequence;controller?.abort();controller=new AbortController();
            const data=await api('contacts/'+id+'/history?'+new URLSearchParams({page,per_page:10}),'GET',undefined,false,{signal:controller.signal});
            if(ticket!==sequence||stamp!==epoch||state.session?.company?.id!==company||!popup.dialog.open)return;
            const m=data.metrics;
            content.replaceChildren(...[el('header',{class:'aerp-customer-history-heading'},el('span',{class:'aerp-customer-history-avatar'},icon('customers')),el('div',{},el('small',{},'RELACIONAMENTO COM O CLIENTE'),el('h3',{},data.customer.name))),el('div',{class:'aerp-review-metrics'},
                metric('Compras registradas',number(m.purchases),'blue'),metric('Total após devoluções',money(m.spent_cents),'teal'),metric('Última compra',m.last_purchase?date(m.last_purchase):'—','violet')),
                data.scope==='own'?el('p',{class:'aerp-section-hint'},'Histórico das vendas permitidas ao seu usuário.'):null,
                data.items.length?table(['Pedido','Data','Situação','Valor líquido',''],data.items.map(o=>['#'+o.id,date(o.created_at),o.status==='refunded'?'Estornado':'Registrado',money(o.status==='refunded'?0:o.total_cents-o.returned_cents),button('Abrir pedido',()=>showOrder(o.id),'is-small')])):ui.empty('Este relacionamento está começando','As compras deste cliente aparecerão aqui.',ui.can('sale_manual')&&ui.can('finance_manage')&&ui.feature('finance')?button([icon('plus'),'Registrar venda'],()=>{popup.close();return ui.manualSaleForm();},'is-primary'):null),
                data.items.length?paging(data,load):null].filter(Boolean));
        }
        try{await load();}catch(error){if(error.name!=='AbortError'&&stamp===epoch&&state.session?.company?.id===company&&popup.dialog.open)content.replaceChildren(el('p',{class:'aerp-form-error',role:'alert'},error.message));}
    }
    function customerButton(picker){
        const node=button([icon('orders'),'Histórico do cliente'],()=>history(Number(picker.select.value)),'is-small aerp-customer-history-button',{hidden:true});
        const sync=()=>{
            const show=Number(picker.select.value)>0&&ui.feature('sales')&&ui.can('order_read')&&ui.can('contact_read');
            const entered=node.hidden&&show;node.hidden=!show;
            if(entered)window.AERP_MOTION?.appear(node);
        };
        picker.select.addEventListener('change',sync);sync();return node;
    }
    const metric=(label,value,tone)=>el('article',{class:'aerp-review-metric is-'+tone},el('span',{},label),el('strong',{},value));
    async function lossForm(reload,seed=null){
        const stamp=epoch,products=await api('products?kind=product&per_page=25');
        if(stamp!==epoch)return;
        const picker=remotePicker('products','kind=product',null,seed?[seed,...products.items.filter(item=>item.id!==seed.id)]:products.items,'Escolha um produto ou insumo',seed?.id||'');
        const quantity=input(null,1,'number',{required:true,min:1,max:1000000,step:1});
        const when=input(null,today(),'date',{required:true,max:today()});
        const cause=select(null,Object.entries(causes)),stage=select(null,Object.entries(stages));
        const batch=input(null,'','number',{min:1,step:1,inputmode:'numeric'});
        const batchField=field('Número da fabricação · opcional',batch);batchField.hidden=true;
        stage.addEventListener('change',()=>{batchField.hidden=stage.value!=='manufacturing';if(batchField.hidden)batch.value='';});
        const notes=input(null,'','text',{maxlength:500});
        const preview=el('div',{class:'aerp-loss-stock-preview',role:'status'});
        let product=null,sequence=0,popup;
        const sync=async()=>{
            const seq=++sequence;product=null;preview.textContent='Conferindo estoque…';
            if(!Number(picker.select.value)){preview.textContent='';return;}
            const found=await api('products/'+Number(picker.select.value));
            if(stamp!==epoch||seq!==sequence||!popup.dialog.open)return;
            product=found;draw();
        };
        const draw=()=>{
            if(!product)return;
            const q=Number(quantity.value),left=product.stock-q;
            preview.replaceChildren(el('strong',{},'Disponível '+number(product.stock)+' '+(product.stock_unit||'UN')),
                el('span',{},'Após a perda '+number(left)));
            preview.classList.toggle('is-error',left<Number(product.reserved_stock||0));
        };
        popup=formModal('Registrar perda de estoque',[
            el('div',{class:'aerp-wide aerp-loss-form-hero'},icon('stock'),el('div',{},el('h3',{},'Ocorrência de perda'),el('p',{},'Registre a ocorrência e confira a baixa no estoque atual.'))),
            field('Produto ou insumo',picker.node,true),preview,field('Quantidade perdida',quantity),field('Data da ocorrência',when),field('Causa',cause),field('Etapa',stage),batchField,field('Observações',notes,true)
        ],async()=>{
            if(!product||product.id!==Number(picker.select.value))throw new Error('Aguarde a conferência do produto.');
            return api('stock-losses','POST',{product_id:product.id,product_version:product.version,quantity:ui.integer(quantity.value),occurred_on:when.value,cause:cause.value,stage:stage.value,batch_id:batch.value?ui.integer(batch.value):0,notes:notes.value.trim()});
        },{wide:true,refresh:false,submitLabel:'Registrar e baixar estoque',success:'Perda registrada.',onSuccess:reload});
        picker.select.addEventListener('change',()=>sync().catch(error=>toast(error.message,true)));quantity.addEventListener('input',draw);
        popup.dialog.addEventListener('close',()=>{++sequence;picker.dispose?.();},{once:true});if(seed)void sync().catch(error=>toast(error.message,true));
    }
    async function losses(){
        const stamp=epoch,from=input(null,today(new Date(Date.now()-29*86400000)),'date',{required:true}),to=input(null,today(),'date',{required:true,max:today()});
        const result=el('div',{class:'aerp-loss-results'}),page=el('div',{class:'aerp-loss-page'});
        const search=input(null,'','search',{maxlength:100,placeholder:'Produto ou SKU',autocomplete:'off','aria-label':'Buscar perdas por produto ou SKU'}),causeFilter=select(null,[['all','Todas as causas'],...Object.entries(causes)]),statusFilter=select(null,[['all','Todas as situações'],['active','Registradas'],['void','Estornadas']]);

        async function load(next=1){
            read?.abort();const controller=new AbortController();read=controller;result.setAttribute('aria-busy','true');
            try{
                const data=await api('stock-losses?'+new URLSearchParams({from:from.value,to:to.value,search:search.value.trim(),cause:causeFilter.value,status:statusFilter.value,page:next,per_page:25}),'GET',undefined,false,{signal:controller.signal});
                if(stamp!==epoch||controller.signal.aborted)return;
                const records=data.series.reduce((n,r)=>n+Number(r.records),0),units=data.series.reduce((n,r)=>n+Number(r.quantity),0);
                const max=Math.max(1,...data.series.map(r=>Number(r.quantity)));
                const chart=el('div',{class:'aerp-loss-chart','aria-label':'Perdas por dia'},...data.series.map(r=>el('div',{class:'aerp-loss-day'},el('div',{class:'aerp-loss-bar','data-loss-height':Math.max(3,Math.round(r.quantity/max*100))},el('strong',{},number(r.quantity))),el('span',{},date(r.day)),el('span',{class:'aerp-sr-only'},number(r.quantity)+' unidades'))));
                chart.querySelectorAll('[data-loss-height]').forEach(bar=>bar.style.setProperty('--loss-height',bar.dataset.lossHeight+'%'));
                const breakdown=el('div',{class:'aerp-loss-causes'},...data.causes.map(r=>button(el('span',{},el('span',{},causes[r.cause]),el('strong',{},number(r.records)+(Number(r.records)===1?' ocorrência':' ocorrências'))),()=>{causeFilter.value=r.cause;void load();},'aerp-loss-cause',{'aria-label':'Filtrar causa '+causes[r.cause]})));
                if(!data.items.length){result.replaceChildren(ui.empty('Nenhuma perda neste período','Registre uma ocorrência para acompanhar as causas e o estoque.',button([icon('plus'),'Registrar perda'],()=>lossForm(()=>load()),'is-primary')));return;}
                result.replaceChildren(el('div',{class:'aerp-review-metrics'},metric('Ocorrências ativas',number(records),'violet'),metric('Soma das quantidades',number(units),'rose'),data.cost_visible?metric('Custo cadastrado estimado',money(data.series.reduce((n,r)=>n+Number(r.cost_cents),0)),'amber'):null),
                    el('div',{class:'aerp-loss-insights'},el('section',{class:'aerp-card aerp-panel'},el('h3',{},'Evolução das perdas'),chart),el('section',{class:'aerp-card aerp-panel'},el('h3',{},'Causas'),breakdown)),
                    table(['Ocorrência','Produto','Perda','Causa e etapa','Fabricação','Situação',''],data.items.map(r=>[
                        date(r.occurred_on),el('div',{},el('strong',{},r.name),el('small',{class:'aerp-cell-note'},r.sku),r.notes?el('p',{},r.notes):null),r.quantity+' '+r.stock_unit,
                        el('div',{},causes[r.cause],el('small',{class:'aerp-cell-note'},stages[r.stage])),r.batch_id?'#'+r.batch_id:'—',
                        el('span',{class:'aerp-pill '+(r.status==='active'?'is-warning':'')},r.status==='active'?'Registrada':'Estornada'),
                        el('div',{class:'aerp-row-actions'},button(icon('plus'),()=>lossForm(()=>load(next),{id:r.product_id,name:r.name,sku:r.sku}),'aerp-icon-button',{'aria-label':'Nova perda de '+r.name,title:'Nova perda deste produto'}),r.status==='active'?button('Estornar',()=>formModal('Estornar perda',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],v=>api('stock-losses/'+r.id+'/void','POST',{version:r.version,reason:v.reason.trim()}),{refresh:false,onSuccess:()=>load(next),success:'Estoque recomposto.'}),'is-small'):null)
                    ])),paging(data,load));
                window.AERP_MOTION?.enter(result);
            }catch(error){if(stamp===epoch&&error.name!=='AbortError')result.replaceChildren(el('p',{role:'alert'},error.message),button('Tentar novamente',()=>load(next)));}
            finally{if(read===controller)result.removeAttribute('aria-busy');}
        }
        const dateRange=el('div',{class:'aerp-loss-range'},field('De',from),field('Até',to));
        const form=el('form',{class:'aerp-loss-filters'},field('Produto ou insumo',search),field('Causa',causeFilter),field('Situação',statusFilter),dateRange,el('button',{class:'aerp-button',type:'submit'},icon('search'),'Consultar'));
        form.addEventListener('submit',event=>{event.preventDefault();clearTimeout(filterTimer);void load();});
        search.addEventListener('input',()=>{clearTimeout(filterTimer);filterTimer=setTimeout(()=>{if(stamp===epoch)void load();},320);});
        for(const control of [from,to,causeFilter,statusFilter])control.addEventListener('change',()=>{if(form.reportValidity())void load();});
        const ranges=el('div',{class:'aerp-loss-shortcuts','aria-label':'Período das perdas'},...[[0,'Hoje'],[6,'7 dias'],[29,'30 dias']].map(([days,label])=>button(label,()=>{const end=today(),date=new Date(end+'T12:00:00Z');date.setUTCDate(date.getUTCDate()-days);from.value=date.toISOString().slice(0,10);to.value=end;void load();},'is-small')),button('Limpar filtros',()=>{search.value='';causeFilter.value=statusFilter.value='all';void load();},'is-small'));
        page.append(el('header',{class:'aerp-loss-heading'},el('div',{},el('span',{class:'aerp-loss-emblem'},icon('stock')),el('div',{},el('strong',{},'Controle de perdas'),el('small',{},'Estoque, causas e ocorrências'))),button([icon('plus'),'Registrar perda'],()=>lossForm(()=>load()),'is-primary')),ranges,form,result);
        window.AERP_MOTION?.enter(page);
        load();return page;
    }
    return {losses,history,customerButton,dispose};
};
