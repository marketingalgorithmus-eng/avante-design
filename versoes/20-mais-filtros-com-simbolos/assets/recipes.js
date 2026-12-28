/* Recipes share the authoritative editor and production transaction with the catalogue. */
window.AERP_RECIPES=function(ui){
    'use strict';
    const {state,api,el,button,input,select,field,icon,can,toast,formModal,remotePicker,table,paging,empty,productEditor,productForm,getActions}=ui;
    let epoch=0,read=null;
    const filters={search:'',status:'active'};
    function dispose(){++epoch;read?.abort();read=null;}
    async function equipment(product,done){
        const stamp=epoch,data=await api('recipes/equipment?id='+product.id);
        if(stamp!==epoch)return;
        const selected=new Set(data.selected_ids),checks=[];
        const search=input(null,'','search',{placeholder:'Buscar equipamento','aria-label':'Buscar equipamento',maxlength:100});
        const options=el('div',{class:'aerp-equipment-options'});
        for(const item of data.items){
            const control=el('input',{type:'checkbox',checked:selected.has(item.id),disabled:!item.active});
            // Archived assignments remain visible but can be explicitly removed.
            if(selected.has(item.id))control.disabled=false;
            const row=el('label',{class:'aerp-equipment-option'},control,icon('settings'),el('span',{},item.name+(item.active?'':' · arquivado')));
            checks.push({item,control,row});options.append(row);
        }
        search.addEventListener('input',()=>{const term=search.value.toLocaleLowerCase('pt-BR');checks.forEach(({item,row})=>{row.hidden=!item.name.toLocaleLowerCase('pt-BR').includes(term);});});
        if(!checks.length)options.append(el('p',{},'Cadastre uma máquina ou equipamento em Imobilizados para vincular este insumo.'));
        const popup=formModal('Equipamentos · '+data.product.name,[el('div',{class:'aerp-wide'},search,options)],()=>{
            const equipment_ids=checks.filter(row=>row.control.checked).map(row=>row.item.id);
            if(equipment_ids.length>20)throw new Error('Selecione até vinte equipamentos.');
            return api('recipes/equipment','POST',{id:data.product.id,version:data.product.version,equipment_ids});
        },{refresh:false,submitLabel:'Salvar destinos',success:'Destinos do insumo atualizados.',onSuccess:done});
        popup.dialog.classList.add('aerp-equipment-dialog');
        return popup;
    }
    async function render(){
        const current=epoch;
        const editRecipe=async row=>{
            if(!can('product_manage'))return productEditor.recipes(row.product_id);
            const data=await api('products/'+row.product_id+'/recipes');if(current!==epoch)return;
            const recipe=data.items.find(item=>item.id===row.id);
            if(!recipe)throw new Error('A receita mudou. Atualize a página.');
            return productEditor.recipeEditor(data.product,recipe,()=>load());
        };
        const search=input('search',filters.search,'search',{maxlength:100,placeholder:'Buscar receita, produto ou SKU','aria-label':'Buscar receita, produto ou SKU'});
        const status=select('status',[['active','Ativas'],['archived','Arquivadas'],['all','Todas']],filters.status);
        status.setAttribute('aria-label','Situação das receitas');
        const results=el('div',{class:'aerp-async-result'});
        const summary=el('div',{class:'aerp-recipes-heading'},icon('recipes'),el('h2',{},'Receitas e insumos'));
        const form=el('form',{class:'aerp-recipes-filters'},search,status,el('button',{type:'submit',class:'aerp-button'},'Buscar'));
        let stockView=false;
        const tabs=ui.segmented([['recipes','Fichas técnicas'],['materials','Estoque de insumos']],'recipes',value=>{stockView=value==='materials';status.hidden=stockView;return load(1);},'Receitas ou estoque de insumos','aerp-bank-tabs aerp-segmented-wide');
        async function network(next=1){const data=await api('recipes/network?'+new URLSearchParams({search:search.value.trim(),page:next,per_page:60}));if(current!==epoch)return;return window.AERP_PRODUCTION_NETWORK?.({el,button,icon,modal:ui.modal,number:ui.number||String,reload:()=>network(next),onPage:network},data);}
        const box=el('div',{class:'aerp-recipes-page'},summary,tabs,form,results);
        let page=1,sequence=0;
        async function load(next=page){
            read?.abort();read=new AbortController();const seq=++sequence;page=next;
            Object.assign(filters,{search:search.value.trim(),status:status.value});results.setAttribute('aria-busy','true');
            try{
                const data=await api((stockView?'products?kind=product&usage=material&':'recipes?')+new URLSearchParams({...(!stockView?filters:{search:filters.search,status:'all'}),page,per_page:stockView?60:25}),'GET',undefined,false,{signal:read.signal});
                if(current!==epoch||seq!==sequence)return;
                if(stockView){
                    results.replaceChildren(table(['Insumo','Saldo','Mínimo',''],data.items.map(n=>[
                        el('div',{},el('strong',{},n.name),el('span',{class:'aerp-cell-note'},n.sku)),
                        button(n.stock+' '+n.stock_unit,async event=>{const product=await api('products/'+n.id);if(current!==epoch)return;return ui.stockEditor(product,event.currentTarget,null,()=>{if(current===epoch)load();});},'aerp-editable-cell '+(n.stock<=0?'aerp-debit':n.stock<=n.min_stock?'aerp-stock-warning':'aerp-credit'),{'aria-label':'Editar estoque de '+n.name}),String(n.min_stock),el('div',{class:'aerp-row-actions'},button([icon('settings'),'Equipamentos'],()=>equipment(n,()=>load()),'is-small'),button('Abrir cadastro',async()=>productForm(await api('products/'+n.id)),'is-small',{disabled:!can('product_manage')}))
                    ])),paging(data,load));return;
                }
                const rows=data.items||[];
                const content=rows.length?table(['Produto fabricado','Receita','Insumos','Situação',''],rows.map(row=>[
                    el('div',{},el('strong',{},row.product_name),el('small',{class:'aerp-cell-note'},row.sku)),
                    row.name,String(row.component_count),el('span',{class:'aerp-pill '+(row.status==='active'?'is-success':'')},row.status==='active'?'Ativa':'Arquivada'),
                    el('div',{class:'aerp-row-actions'},button([icon('recipes'),'Ver fluxo'],()=>productEditor.flow(row.product_id,row.id),'is-small'),button([icon('settings'),'Configurar'],()=>productEditor.recipes(row.product_id),'is-small'),button([icon(can('product_manage')?'edit':'recipes'),can('product_manage')?'Editar receita':'Ver receita'],()=>editRecipe(row),'is-small'),
                        button([icon('plus'),'Produzir'],()=>productEditor.produce(row.product_id),'is-small is-positive',{disabled:!row.can_produce}))
                ])):empty(filters.search?'Nenhuma receita encontrada':'Nenhuma receita cadastrada',filters.search?'Tente outro nome ou situação.':'Comece escolhendo o produto que sua empresa fabrica.',can('product_manage')?button([icon('plus'),'Criar receita'],newRecipe,'is-primary'):null);
                if(rows.length){
                    content.querySelector('table').setAttribute('role','table');
                    content.querySelectorAll('tbody tr').forEach(row=>{row.setAttribute('role','row');[...row.children].forEach(cell=>cell.setAttribute('role','cell'));});
                }
                results.replaceChildren(content,paging(data,load));
                window.AERP_MOTION?.enter(box);
            }catch(error){if(current===epoch&&seq===sequence&&error.name!=='AbortError')results.replaceChildren(empty('Não foi possível consultar as receitas',error.message,button('Tentar novamente',()=>load())));}
            finally{if(seq===sequence)results.removeAttribute('aria-busy');}
        }
        function newRecipe(){
            const picker=remotePicker('products','kind=product','product_id',[],'Escolha o produto fabricado',0);
            const popup=formModal('Escolha o produto fabricado',[field('Produto',picker.node,true)],async values=>{
                const id=Number(values.product_id);
                if(!Number.isSafeInteger(id)||id<1)throw new Error('Escolha um produto cadastrado.');
                const result=await api('products/'+id+'/recipes');
                if(!result.product.active)throw new Error('Ative o produto e o controle de estoque antes de criar uma receita.');
                return result.product;
            },{refresh:false,submitLabel:'Continuar',success:false,onSuccess:product=>productEditor.recipeEditor(product,null,()=>load())});
            popup.dialog.addEventListener('close',()=>picker.dispose?.(),{once:true});
        }
        getActions().append(button([icon('recipes'),'Mapa de receitas'],()=>network(1),'is-small'));
        if(can('product_manage'))getActions().append(button([icon('plus'),'Cadastrar insumo'],()=>productForm(null,null,'material'),'is-small'),button([icon('plus'),'Criar receita'],newRecipe,'is-primary'));
        form.addEventListener('submit',event=>{event.preventDefault();load(1);});status.addEventListener('change',()=>load(1));
        await load();return box;
    }
    return {render,dispose};
};
