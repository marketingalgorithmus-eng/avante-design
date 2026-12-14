/* Algorithmus catalog. BrikPanel interaction reference; all mutations use the ERP domain. */
window.AERP_CATALOG = function(ui) {
    'use strict';
    const {photo,state,api,el,button,input,field,select,muted,icon,money,number,date,cents,integer,can,feature,toast,modal,table,formModal,productForm,empty,paging,getActions,choices,screens,skeleton,pageLink,helpIcon}=ui;
    const term=ui.term||((_key,fallback)=>fallback);
    let epoch=0,pendingRead=null,refreshCurrent=null; const savedFilters={};
    function dispose(){ ++epoch;pendingRead?.abort();pendingRead=null;refreshCurrent=null; }
    function stockEditor(product,anchor,trackOverride=null,closed=null){
            const track=choices('track_stock',[['1','Controlar','stock','neutral'],['0','Sem controle','close','neutral']],String(trackOverride ?? product.track_stock));
            const quantity=input('stock',product.stock,'number',{required:true,min:0,max:2147483647,step:1});
            const availability=choices('availability',[['in_stock','Em estoque','check','success'],['out_of_stock','Fora de estoque','close','danger'],['on_order','Sob encomenda','clock','warning']],product.availability);
            const minimum=input('min_stock',product.min_stock??5,'number',{min:0,max:1000000,step:1,required:true});
            const quantityField=field('Quantidade',quantity,true),minimumField=field('Estoque mínimo',minimum,true);
            const settings=el('details',{class:'aerp-wide aerp-stock-settings'},
                el('summary',{},'Controle e estoque mínimo'),field('Controle de estoque',track,true),minimumField);
            const sync=()=>{
                const tracked=track.value==='1';
                quantityField.hidden=minimumField.hidden=!tracked;
                quantity.readOnly=minimum.readOnly=!tracked;
            };
            track.addEventListener('change',sync);sync();
            const autosave=window.AERP_AUTOSAVE?.({state,el,button,modal,icon});
            if(!autosave)throw new Error('Atualize a página para editar o estoque.');
            const popup=autosave.open({label:'Estoque',anchor,
                fields:[quantityField,field('Disponibilidade',availability,true),settings],
                value:()=>({stock:track.value==='1'?integer(quantity.value,0):Number(product.stock),availability:availability.value,track_stock:Number(track.value),min_stock:track.value==='1'?integer(minimum.value,0):Number(product.min_stock??5)}),
                initial:{stock:product.stock,availability:product.availability,track_stock:Number(product.track_stock),min_stock:product.min_stock??5},
                payload:values=>({version:Number(product.version),...values,reason:'Ajuste rápido de estoque'}),
                save:payload=>api('products/'+product.id+'/stock-level','POST',payload),
                saved:result=>Object.assign(product,result),
                reload:async()=>{const result=await api('products/'+product.id);Object.assign(product,result);quantity.value=result.stock;availability.value=result.availability;track.value=String(result.track_stock);minimum.value=result.min_stock;sync();},
                closed:()=>closed?.()
            });
            popup.dialog.classList.add('aerp-catalog-stock-editor');
            popup.reposition?.();
            settings.addEventListener('toggle',()=>popup.reposition?.());
            if(!quantity.readOnly){quantity.focus();quantity.select();}
            return popup;
        }
    async function render() {
        const production=state.session?.experience?.production_enabled===true&&feature('inventory')&&can('stock_manage');
        const current=epoch, filters=savedFilters.catalog || {search:'',category:'',status:'all',stock:'all',type:'all',kind:'all'};
        savedFilters.catalog=filters;if(!production)filters.usage='sale';filters.usage=filters.usage==='material'?'material':'sale';
        const initialRead=new AbortController();pendingRead=initialRead;
        const [categories,pref]=await Promise.all([api('catalog/categories','GET',undefined,false,{signal:initialRead.signal}),screens.get('catalog',{signal:initialRead.signal})]); if(current!==epoch) return el('div');
        const result=el('div',{class:'aerp-async-result'}), selected=new Map(), bulk=el('div',{class:'aerp-bulk-tools',hidden:true}), count=el('strong');
        const search=input('search',filters.search,'search',{placeholder:'Nome, SKU ou código de barras','aria-label':'Buscar produtos',maxlength:100});
        const category=select('category',[['','Todas as categorias'],...(categories.items || []).map(item=>[item.category,item.category])],filters.category);
        const stock=select('stock',[['all','Todo estoque'],['in_stock','Em estoque'],['on_order','Sob encomenda'],['out_of_stock','Fora de estoque'],['low','Estoque baixo'],['untracked','Sem controle']],filters.stock);
        const kind=select('kind',[['all','Produtos e serviços'],['product','Somente produtos'],['service','Somente serviços']],filters.kind);kind.setAttribute('aria-label','Filtrar produtos ou serviços');
        const type=select('type',[['all','Todos os tipos'],['base','Produtos principais'],['variant',term('variation_plural','Variações')]],filters.type);
        category.setAttribute('aria-label','Filtrar por categoria');stock.setAttribute('aria-label','Filtrar por estoque');type.setAttribute('aria-label','Filtrar por tipo de produto');
        const statusTabs=ui.segmented([['all','Todos'],['active','Ativos'],['archived','Arquivados']],filters.status,value=>{if(state.busy){statusTabs.setValue(filters.status);toast('Aguarde a confirmação da edição.');return;}filters.status=value;return load(1);},'Situação dos produtos','aerp-catalog-status');
        statusTabs.querySelectorAll('button').forEach(node=>{node.dataset.status=node.dataset.value;node.dataset.label=node.textContent;});
        const extraCount=()=>[category.value!=='',stock.value!=='all',type.value!=='all',kind.value!=='all'].filter(Boolean).length;
        const activeFilters=()=>Boolean(search.value.trim()||extraCount());
        const filterLabel=el('span',{},'Filtros');
        const filterToggle=button(el('span',{class:'aerp-button-content'},icon('settings'),filterLabel),()=>{
            const open=window.AERP_MOTION?window.AERP_MOTION.toggle(advanced):advanced.hidden;
            if(!window.AERP_MOTION)advanced.hidden=!open;
            filterToggle.setAttribute('aria-expanded',String(open));
            if(open)(kind.disabled?category:kind).focus();
        },'aerp-catalog-filter-toggle aerp-action-soft',{'data-tone':'catalog','aria-controls':'aerp-product-extra','aria-expanded':String(extraCount()>0)});
        const clear=button('Limpar filtros',()=>{search.value='';category.value='';stock.value='all';type.value='all';kind.value='all';load(1);},'is-small');
        const advanced=el('div',{id:'aerp-product-extra',class:'aerp-catalog-filters',hidden:extraCount()===0},kind,category,stock,type,clear);
        const form=el('form',{id:'aerp-product-filters',class:'aerp-catalog-filter-panel'},el('div',{class:'aerp-catalog-search'},icon('search'),search,el('button',{class:'aerp-button',type:'submit'},'Buscar')),advanced);
        const related=el('div',{class:'aerp-catalog-related','aria-label':'Organização dos produtos'},pageLink('Categorias','categories'),production?pageLink('Receitas','recipes'):null,feature('inventory')&&can('stock_count')?pageLink('Contagens de estoque','stock_counts'):null,feature('purchases')&&feature('vendors')&&can('purchase_manage')&&can('vendor_read')?pageLink('Reposição de estoque','replenishment'):null);
        if(feature('purchases')&&feature('inventory')&&can('purchase_manage')&&can('stock_manage'))related.prepend(button([icon('purchases'),'Entrada de XML'],()=>ui.importXml(),'is-positive'));
        const heading=el('div',{class:'aerp-catalog-card-head'},statusTabs,el('div',{class:'aerp-catalog-head-tools'},can('catalog.write')||can('inventory.write')?helpIcon('Edição rápida','Clique no SKU ou custo e edite. Enter ou sair do campo salva; Esc cancela. Preço abre uma conferência; estoque salva ao sair.'):null,filterToggle));
        const usageTabs=production?ui.segmented([['sale','Produtos e serviços'],['material','Estoque de insumos']],filters.usage,value=>{if(state.busy){usageTabs.setValue(filters.usage);toast('Aguarde a confirmação da edição.');return;}filters.usage=value;kind.value=value==='material'?'product':'all';return load(1);},'Estoque comercial ou insumos','aerp-segmented-wide aerp-stock-segment'):null;
        const box=el('div',{class:'aerp-catalog-view'},usageTabs,related,el('section',{class:'aerp-catalog-card','aria-label':'Produtos e serviços'},heading,form,bulk,result));
        let sequence=0,page=1,items=[];
        const updateSelected=()=>{bulk.hidden=!selected.size;count.textContent=number(selected.size)+' selecionados';};
        const load=async(next=page,quiet=false)=>{
            if(state.busy){toast('Aguarde a confirmação da edição.');return;}
            pendingRead?.abort();const read=new AbortController();pendingRead=read;
            const seq=++sequence;page=next;selected.clear();items=[];updateSelected();result.setAttribute('aria-busy','true');if(!quiet)result.replaceChildren(skeleton('table',1+Object.keys(pref.fields).filter(key=>!pref.hidden.includes(key)).length));
            kind.disabled=production&&filters.usage==='material';if(kind.disabled)kind.value='product';
            if(kind.value==='service'){stock.value='all';type.value='all';}stock.disabled=kind.value==='service';type.disabled=kind.value==='service';
            Object.assign(filters,{search:search.value.trim(),category:category.value,stock:stock.value,type:type.value,kind:kind.value});
            statusTabs.querySelectorAll('[data-status]').forEach(node=>{const active=node.dataset.status===filters.status;node.classList.toggle('is-active',active);node.setAttribute('aria-pressed',String(active));node.textContent=node.dataset.label;});
            const applied=extraCount();
            filterToggle.classList.toggle('has-filters',applied>0);
            filterLabel.textContent=applied?'Filtros ('+applied+')':'Filtros';
            clear.disabled=!activeFilters();
            try {
                const data=await api('products?'+new URLSearchParams({...filters,usage:production?filters.usage:'all',page,per_page:pref.per_page,facets:1}),'GET',undefined,false,{signal:read.signal}); if(seq!==sequence || current!==epoch) return;
                items=data.items || [];statusTabs.querySelectorAll('[data-status]').forEach(node=>{
                    const count=data.status_counts?.[node.dataset.status]??(node.dataset.status===filters.status?data.total:null);
                    if(count!==null)node.append(el('span',{class:'aerp-catalog-tab-count'},'('+number(count)+')'));
                });
                const lastPage=Math.max(1,Math.ceil(data.total/data.per_page));
                if(next>lastPage){await load(lastPage,quiet);return;}
                draw(data);
            } catch(error){if(seq===sequence && current===epoch && error.name!=='AbortError')result.replaceChildren(empty('Não foi possível consultar',error.message,button('Tentar novamente',()=>load())));}
            finally{if(seq===sequence){result.removeAttribute('aria-busy');if(pendingRead===read)pendingRead=null;}}
        };
        const duplicate=product=>formModal(product.item_kind==='service'?'Duplicar serviço':'Duplicar produto',[field('Nome',input('name',(product.name+' · cópia').slice(0,190),'text',{required:true,maxlength:190}),true),field('Novo SKU',input('sku','','text',{required:true,maxlength:100}),true),el('p',{class:'aerp-wide aerp-muted'},'A cópia fica arquivada, sem estoque, com novo código interno e sem copiar variantes.')],async values=>{await api('products/'+product.id+'/duplicate','POST',{version:Number(product.version),name:values.name.trim(),sku:values.sku.trim()});await load();},{refresh:false,success:'Cópia criada. Localize-a no filtro Arquivados.'});
        const label=async product=>{
            const data=await api('products/'+product.id+'/label');if(current!==epoch)return;
            const labels=window.AERP_LABEL_PRINTING?.({el,button,input,field,select,modal,icon,toast});
            if(!labels)throw new Error('Não foi possível abrir as etiquetas. Atualize a página.');
            labels.open(data);
        };
        const history=async product=>{
            const content=el('div',{class:'aerp-order-detail'});const popup=modal('Movimentos · '+product.name,content,true);
            const fetchPage=async(page=1)=>{const data=await api('stock-movements?'+new URLSearchParams({product_id:product.id,page,per_page:25}));if(!popup.dialog.isConnected || current!==epoch)return;content.replaceChildren(table(['Data','Quantidade','Motivo','Operador'],(data.items || []).map(move=>[date(move.created_at),(move.delta>0 ? '+' : '')+number(move.delta),move.reason,'#'+move.user_id])),paging(data,fetchPage));};
            try{await fetchPage();}catch(error){popup.close();toast(error.message,true);}
        };
        const stockEdit=(product,anchor,trackOverride=null)=>stockEditor(product,anchor,trackOverride,()=>{if(current===epoch)load();});
        const priceEdit=(product,anchor)=>formModal('Preço',[field('Preço regular',input('price',(product.price_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'}),true),field('Promoção',input('sale',product.sale_price_cents===null ? '' : (product.sale_price_cents/100).toFixed(2),'text',{inputmode:'decimal',placeholder:'Sem promoção'}),true,'Deixe vazio para remover a promoção.')],async values=>{
            await api('products/'+product.id,'PUT',{version:Number(product.version),price_cents:cents(values.price),sale_price_cents:values.sale.trim()==='' ? null : cents(values.sale)});await load();
        },{anchor,refresh:false,submitLabel:'Salvar alterações'});
        const inline=(product,key,label,value,format)=>{
            const cell=el('div',{class:'aerp-inline-cell'});
            const show=(saved=false)=>{cell.classList.toggle('is-saved',saved);cell.replaceChildren(button(format(value),start,'aerp-editable-cell',{'aria-label':'Editar '+label+' de '+product.name,title:'Clique para editar · Enter ou sair salva · Esc cancela'}),...(saved?[el('small',{class:'aerp-inline-status',role:'status'},icon('check'),'Salvo')]:[]));};
            function start(){
                if(state.busy)return;
                cell.classList.remove('is-saved');
                const control=input(key,['cost_cents','markup_bps'].includes(key) ? (value/100).toFixed(2) : value,'text',{required:true,maxlength:key==='sku' ? 100 : 15,'aria-label':label,inputmode:['cost_cents','markup_bps'].includes(key) ? 'decimal' : 'text'});
                const error=el('small',{class:'aerp-form-error',role:'alert',hidden:true}),status=el('small',{class:'aerp-inline-status',role:'status'},'Enter ou sair salva · Esc cancela');
                let pending=null,inFlight=false,ended=false,conflict=false;
                const retry=button('Tentar confirmar',()=>commit(),'is-small',{hidden:true});
                const reload=button('Recarregar valor',async()=>{if(inFlight)return;inFlight=true;control.disabled=true;try{const result=await api('products/'+product.id);if(current!==epoch||!cell.isConnected)return;Object.assign(product,result);value=product[key];ended=true;show();}finally{inFlight=false;if(!ended)control.disabled=false;}},'is-small',{hidden:true});
                async function commit(){
                    if(ended||inFlight||conflict||!cell.isConnected||current!==epoch)return;
                    if(state.busy&&!pending){error.textContent='Aguarde o envio atual. Pressione Enter para tentar salvar este campo.';error.hidden=false;return;}
                    let payload;
                    try{if(!control.reportValidity())return;const next=['cost_cents','markup_bps'].includes(key)?(control.value.startsWith('-')?-cents(control.value.slice(1)):cents(control.value)):control.value.trim();if(!pending&&next===value){ended=true;show();return;}payload=pending||{version:Number(product.version),[key]:next};}
                    catch(failure){error.textContent=failure.message;error.hidden=false;control.setAttribute('aria-invalid','true');return;}
                    inFlight=true;state.busy=true;error.hidden=true;control.removeAttribute('aria-invalid');control.disabled=true;retry.hidden=true;status.textContent='Salvando…';cell.setAttribute('aria-busy','true');
                    try{const result=await api('products/'+product.id,'PUT',payload);if(current!==epoch||!cell.isConnected)return;Object.assign(product,payload,result);value=product[key];pending=null;ended=true;show(true);if(['markup_bps','cost_cents'].includes(key))queueMicrotask(()=>load());}
                    catch(failure){if(current!==epoch||!cell.isConnected)return;pending=failure.retryable?payload:null;conflict=failure.status===409&&failure.code==='aerp_version';error.textContent=failure.message;error.hidden=false;control.disabled=Boolean(pending)||conflict;retry.hidden=!pending;reload.hidden=!conflict;status.textContent=pending?'Resultado ainda não confirmado. Confira o mesmo envio.':conflict?'O cadastro mudou. Recarregue antes de editar.':'Alteração não salva. Corrija o valor ou pressione Esc.';control.setAttribute('aria-invalid','true');}
                    finally{inFlight=false;state.busy=Boolean(pending)&&current===epoch;cell.removeAttribute('aria-busy');}
                }
                control.addEventListener('blur',()=>{if(!ended&&!inFlight&&!pending&&!conflict)commit();});
                control.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();commit();}else if(event.key==='Escape'&&!inFlight&&!pending){event.preventDefault();event.stopPropagation();ended=true;show();}});
                cell.replaceChildren(el('div',{class:'aerp-inline-controls'},control),status,error,retry,reload);control.focus();control.select();
            }show();return cell;
        };
        function draw(data){
            if(!data.items.length){result.replaceChildren(empty(activeFilters()?'Nenhum produto neste filtro':'Seu catálogo começa aqui',activeFilters()?'Ajuste a busca ou os filtros para encontrar o item.':'Cadastre produtos e serviços para começar a vender.',can('catalog.write')?button([icon('plus'),filters.usage==='material'?'Cadastrar insumo':'Cadastrar produto'],()=>productForm(null,null,filters.usage==='material'?'material':'product'),'is-primary'):null));return;}
            const all=input(null,'','checkbox',{'aria-label':'Selecionar produtos desta página'});
            all.addEventListener('change',()=>{selected.clear();if(all.checked)items.forEach(p=>selected.set(p.id,p));result.querySelectorAll('tbody input[type="checkbox"]').forEach(node=>node.checked=all.checked);updateSelected();});
            const write=can('catalog.write'), stockWrite=feature('inventory')&&can('inventory.write');
            const columns=Object.entries(pref.fields).filter(([key])=>!pref.hidden.includes(key));
            const headers=[write ? all : '', filters.usage==='material'?'Insumo':'Produto ou serviço',...columns.map(([,label])=>label)];
            const rows=items.map(product=>{
                const checkbox=input(null,'','checkbox',{'aria-label':'Selecionar '+product.name});checkbox.addEventListener('change',()=>{if(checkbox.checked)selected.set(product.id,product);else selected.delete(product.id);all.checked=selected.size===items.length;all.indeterminate=selected.size>0 && selected.size<items.length;updateSelected();});
                const service=product.item_kind==='service';const stockButton=service?muted('Serviço · sem estoque'):stockWrite ? button(product.track_stock ? number(product.stock) : '—',event=>stockEdit(product,event.currentTarget),'aerp-stock-chip '+(product.availability==='on_order' ? 'is-on-order' : product.availability==='out_of_stock' || (product.track_stock && product.stock===0) ? 'is-unavailable' : ''),{'aria-label':'Editar estoque de '+product.name,title:'Estoque mínimo: '+number(product.min_stock)}) : muted(product.track_stock ? number(product.stock) : 'Sem controle');
                const info=product.availability==='on_order' ? ['clock','Sob encomenda','warning'] : product.availability==='out_of_stock' || (product.track_stock && product.stock===0) ? ['close','Fora de estoque','danger'] : ['check','Em estoque','success'];
                const availability=service?el('span',{class:'aerp-pill '+(product.availability==='out_of_stock'?'is-warning':'is-success')},product.availability==='out_of_stock'?'Indisponível':'Disponível'):button(el('span',{class:'aerp-button-content'},icon(info[0]),info[1]),event=>stockEdit(product,event.currentTarget),'aerp-availability is-'+info[2],{disabled:!stockWrite||service,'aria-label':'Alterar disponibilidade de '+product.name});
                const price=product.sale_price_cents===null ? money(product.price_cents) : el('span',{},el('del',{},money(product.price_cents)),el('strong',{},money(product.sale_price_cents)));
                const controls=el('div',{class:'aerp-row-actions'},write ? button(icon('edit'),()=>productForm(product),'aerp-icon-button',{'aria-label':'Editar '+product.name,title:'Editar produto'}) : null,button(icon('more'),event=>{
                    let popup;const action=(label,fn)=>button(label,()=>{popup.close();return fn();},'aerp-product-menu-action');
                    popup=modal(service?'Ações do serviço':'Ações do produto',el('div',{class:'aerp-product-menu'},!service?action('Imprimir etiqueta',()=>label(product)):null,feature('inventory')&&!service ? action('Histórico de estoque',()=>history(product)) : null,write ? action(product.status==='active'?'Arquivar':'Ativar',()=>formModal(product.status==='active'?'Arquivar item':'Ativar item',[el('p',{class:'aerp-wide'},'O histórico de vendas e estoque será preservado.')],()=>api('products/bulk-status','POST',{status:product.status==='active'?'archived':'active',items:[{id:product.id,version:product.version}]}),{refresh:false,onSuccess:()=>load()})):null,write ? action(service?'Duplicar serviço':'Duplicar produto',()=>duplicate(product)) : null,write && !service && !product.parent_id ? action('Criar '+term('variation','variação').toLocaleLowerCase('pt-BR'),()=>productForm(null,product)) : null),false,event.currentTarget);
                },'aerp-icon-button',{'aria-label':'Mais ações de '+product.name,title:'Mais ações'}));
                const cells={sku:write ? inline(product,'sku','SKU',product.sku,value=>value || '—') : product.sku,price:write ? button(price,event=>priceEdit(product,event.currentTarget),'aerp-editable-cell',{'aria-label':'Editar preço de '+product.name}) : price,cost:can('product_cost_read')?(write?inline(product,'cost_cents','Custo',product.cost_cents,money):money(product.cost_cents)):'—',markup:product.markup_bps===null?muted('Sem custo'):write?inline(product,'markup_bps','Acréscimo sobre custo',product.markup_bps,value=>number(value/100)+'%'):number(product.markup_bps/100)+'%',stock:el('div',{class:'aerp-stock-cell'},stockButton),availability,category:write ? button(product.category || '—',event=>formModal('Categoria',[field('Categoria',input('category',product.category,'text',{maxlength:100}),true)],async values=>{await api('products/'+product.id,'PUT',{version:Number(product.version),category:values.category.trim()});await load();},{anchor:event.currentTarget,refresh:false}),'aerp-editable-cell',{'aria-label':'Editar categoria de '+product.name}) : product.category || '—',status:el('span',{class:'aerp-pill '+(product.status==='active' ? 'is-success' : '')},product.status==='active' ? 'Ativo' : 'Arquivado'),barcode:service?product.barcode||'—':product.barcode?button(product.barcode,()=>label(product),'aerp-editable-cell',{'aria-label':'Abrir etiqueta de '+product.name}):'Gerado ao salvar',supplier:product.vendor_name || '—',ncm:product.fiscal?.ncm || '—',actions:controls};
                const miniature=el('span',{class:'aerp-product-miniature '+(service?'is-service':'is-product')},icon(service?'clock':'products'));if(product.photo_id)photo(product.photo_id,product.name).then(image=>{if(image&&miniature.isConnected)miniature.replaceChildren(image);});
                const name=el('div',{class:'aerp-product-name-cell'},miniature,el('div',{},write ? button(product.name,()=>productForm(product),'aerp-product-title',{title:product.name}) : el('strong',{},product.name),service||product.parent_id?el('span',{class:'aerp-catalog-kind'+(service?' is-service':'')},service?'Serviço':term('variation','Variação')):null));
                return [write ? checkbox : '',name,...columns.map(([key])=>cells[key])];
            });
            const grid=table(headers,rows);
            grid.classList.add('aerp-products-table','is-responsive-list');
            const keys=['selection','item',...columns.map(([key])=>key)];
            grid.querySelectorAll('tr').forEach(row=>{
                if(row.children.length!==keys.length)return;
                [...row.children].forEach((cell,i)=>cell.dataset.catalogColumn=keys[i]);
                row.children[1].classList.add('aerp-product-primary');
            });
            result.replaceChildren(grid,catalogPaging(data));
        }
        function catalogPaging(data){
            const active=Number(data.page),size=Number(data.per_page),total=Number(data.total);
            const last=Math.max(1,Math.ceil(total/size));
            const pages=[...new Set([1,active-1,active,active+1,last].filter(i=>i>=1&&i<=last))].sort((a,b)=>a-b);
            const links=[];
            for(const value of pages){
                if(links.length&&value>links.at(-1).page+1)links.push({node:el('span',{'aria-hidden':'true'},'…'),page:value-1});
                links.push({node:button(number(value),()=>load(value),'aerp-catalog-page',
                    {'aria-label':'Página '+value,...(active===value?{'aria-current':'page'}:{})}),page:value});
            }
            return el('div',{class:'aerp-catalog-pagination'},
                el('span',{role:'status'},total?number((active-1)*size+1)+'–'+number(Math.min(active*size,total))+' de '+number(total)+' itens':'Nenhum item'),
                last>1?el('nav',{'aria-label':'Paginação do catálogo'},
                    button('‹',()=>load(active-1),'aerp-catalog-page',{'aria-label':'Página anterior',disabled:active<=1}),
                    links.map(link=>link.node),
                    button('›',()=>load(active+1),'aerp-catalog-page',{'aria-label':'Próxima página',disabled:active>=last})):null);
        }
        getActions().append(screens.control(pref,()=>load(1)));

        if(can('catalog.write')){
            const create=button('',()=>productForm(null,null,filters.usage==='material'?'material':'product'),'is-primary');
            const service=button(el('span',{class:'aerp-button-content'},icon('settings'),'Novo serviço'),()=>productForm(null,null,'service'),'aerp-action-soft',{'data-tone':'catalog'});
            getActions().append(create,service);
            const updateCreateLabel=()=>{
                const materials=filters.usage==='material';
                create.replaceChildren(el('span',{class:'aerp-button-content'},icon(materials?'layers':'plus'),materials?'Novo insumo':'Novo produto'));
                service.hidden=materials;
            };
            updateCreateLabel();usageTabs?.addEventListener('click',updateCreateLabel);
            const bulkStatus=status=>formModal(status==='archived' ? 'Arquivar produtos' : 'Ativar produtos',[el('p',{class:'aerp-wide'},'Aplicar a '+selected.size+' produtos selecionados? O estoque e o histórico serão preservados.')],async()=>{await api('products/bulk-status','POST',{status,items:[...selected.values()].map(p=>({id:Number(p.id),version:Number(p.version)}))});await load();},{refresh:false,success:'Produtos atualizados.'});
            bulk.append(count,button('Gerar códigos ausentes',()=>formModal('Gerar códigos internos',[el('p',{class:'aerp-wide'},'Gerar códigos para até '+selected.size+' produtos selecionados? Códigos existentes serão preservados.')],async()=>{await api('products/barcodes','POST',{items:[...selected.values()].map(product=>({id:Number(product.id),version:Number(product.version)}))});await load();},{refresh:false,submitLabel:'Gerar códigos',success:'Códigos ausentes gerados.'}),'is-small'),button('Arquivar',()=>bulkStatus('archived'),'is-small'),button('Ativar',()=>bulkStatus('active'),'is-small'),button('Limpar seleção',()=>{selected.clear();updateSelected();result.querySelectorAll('input[type="checkbox"]').forEach(node=>node.checked=false);},'is-small'));
        }
        form.addEventListener('submit',event=>{event.preventDefault();load(1);});[category,stock,type,kind].forEach(node=>node.addEventListener('change',()=>load(1)));
        refreshCurrent=()=>current===epoch&&box.isConnected?load(page,true):Promise.resolve();
        load(1);return box;
    }
    return {render,dispose,refresh:()=>refreshCurrent?.(),stockEditor,chooseSearch:search=>{savedFilters.catalog={search,category:'',status:'all',stock:'all',type:'all',kind:'all'};},chooseStock:stock=>{savedFilters.catalog={search:'',category:'',status:'active',stock,type:'all'};},chooseCategory:category=>{savedFilters.catalog={...(savedFilters.catalog || {search:'',status:'active',stock:'all',type:'all'}),category};}};
};
