/* Clear sections, bounded supplier lookup, authoritative single product mutation. */
window.AERP_PRODUCT_EDITOR=function(ui){
    'use strict';
    const state=ui.state;
    const {attachments,fileDrop,toast,uploadPhoto,api,el,button,input,modal,field,helpIcon,select,icon,cents,integer,can,feature,formModal,remotePicker,choices}=ui;
    const money=ui.money||((v)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100)),number=ui.number||((v)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(v));
    const term=ui.term||((_key,fallback)=>fallback);
    const fieldHints={
        'Nome do produto':'Nome exibido no catálogo e no atendimento.','SKU':'Código interno único para localizar o produto.','Código de barras':'Informe o código do fabricante. Se estiver vazio, o servidor gera um código interno ao salvar; ele não substitui o GTIN fiscal. Etiquetas aceitam até 40 caracteres ASCII imprimíveis.','Categoria':'Grupo usado para encontrar e analisar produtos.','Publicação':'Arquivados deixam de aparecer na venda.','Descrição':'Detalhes úteis para identificar o produto.','Preço regular':'Preço de venda antes de uma possível promoção.','Preço promocional':'Preço temporário de venda; deixe vazio para não aplicar.','Custo unitário':'Custo de aquisição ou produção informado por unidade.','Disponibilidade':'Indica se o produto pode ser vendido ou está sob encomenda.','Controle de quantidade':'Quando ativo, as vendas e ajustes mudam o estoque registrado.','Quantidade atual':'Quantidade registrada agora; alterações geram movimento auditável.','Estoque mínimo':'Ao chegar a este saldo, o produto aparece nos alertas.','Motivo do ajuste':'Explique por que a quantidade registrada mudou.','Fornecedor principal':'Fornecedor associado ao cadastro deste produto.',
        'NCM':'Classificação da mercadoria. Confirme o código vigente na tabela oficial e com sua contabilidade.','CEST':'Código especificador da substituição tributária quando aplicável; confirme a exigência para o produto.','Origem':'Origem da mercadoria usada na classificação fiscal.','Unidade comercial':'Unidade em que o produto é comercializado, como UN ou KG.','CFOP de referência':'Código de referência para uma operação; a operação real pode exigir outro CFOP.','CST ICMS':'Código de situação tributária do ICMS para o regime aplicável.','CSOSN':'Código de operação do Simples Nacional quando aplicável.','CST PIS':'Código de situação tributária do PIS.','CST COFINS':'Código de situação tributária da COFINS.','CST IBS/CBS':'Código de situação tributária de IBS/CBS conforme tabela vigente.','Classificação IBS/CBS':'Código cClassTrib correspondente ao tratamento de IBS/CBS, sujeito às tabelas vigentes.'
    };
    async function operationEditor(product){
        const data=await api('finance/categories?direction=income&per_page=100');
        const categories=data.items.filter(item=>item.status==='active');
        const rows=el('div',{class:'aerp-recipe-parts'});
        const status=el('strong',{role:'status'});
        const update=()=>{
            try{const sum=[...rows.children].reduce((total,row)=>total+(row.percent.value?cents(row.percent.value):0),0);
                status.textContent=rows.children.length?(sum/100).toLocaleString('pt-BR')+'% de 100%':'Sem classificação por item';
            }catch(_){status.textContent='Confira os percentuais.';}
        };
        const add=part=>{
            if(rows.children.length>=8)return;
            const options=categories.map(item=>[item.id,item.name]);
            if(part&&!options.some(([id])=>id===part.category_id))options.unshift([part.category_id,part.name+' · inativa']);
            const operation=select(null,[['0','Selecione a operação'],...options],part?.category_id||0);
            const percent=input(null,part?part.bps/100:rows.children.length?'':100,'number',{min:0.01,max:100,step:'.01',required:true});
            const row=el('div',{class:'aerp-bank-allocation-row'},field('Operação de receita',operation),field('Participação (%)',percent),button(icon('close'),()=>{row.remove();update();},'is-small is-danger',{'aria-label':'Remover operação'}));
            Object.assign(row,{operation,percent});rows.append(row);percent.addEventListener('input',update);update();
        };
        product.operation_split.forEach(add);
        update();
        return {rows,status,add};
    }

    async function flow(productId,recipeId=0){
        const data=await api('products/'+productId+'/recipes');
        if(!data.items.length){toast('Cadastre uma receita para abrir o fluxo.',true);return;}
        return ui.recipeFlow?.(data.product,data.items,recipeId);
    }
    function recipeEditor(product,recipe=null,reopen=null){
        const rows=el('div',{class:'aerp-recipe-parts'});
        const mode=product.loss_mode||state.session?.experience?.production_loss_mode||'none';
        const componentLoss=['component','both'].includes(mode),totalLoss=['total','both'].includes(mode);
        const total=input('total_loss',(recipe?.total_loss_bps||0)/100,'number',{min:0,max:100,step:'.01',required:true});
        const add=part=>{
            if(rows.children.length>=20)return;
            const picker=remotePicker('products','kind=product','recipe_component',part?.item?[part.item]:[],'Buscar produto ou matéria-prima',part?.product_id||0);
            const quantity=input(null,part?.quantity||1,'number',{min:1,max:1000000,step:1,required:true});
            const loss=input(null,(part?.loss_bps||0)/100,'number',{min:0,max:100,step:'.01',required:true});
            const row=el('div',{class:'aerp-bank-allocation-row'},field('Insumo',picker.node),field('Quantidade por produto'+(part?.item?' · '+part.item.stock_unit:''),quantity),componentLoss?field('Perda do insumo (%)',loss):null,
                button(icon('close'),()=>{picker.dispose?.();row.remove();},'is-small is-danger',{'aria-label':'Remover insumo'}));
            Object.assign(row,{picker,quantity,loss});rows.append(row);
        };
        if(recipe)recipe.components.forEach(add);else add(null);
        const popup=formModal(recipe?'Editar receita':'Nova receita',[field('Nome da receita',input('name',recipe?.name||'','text',{required:true,maxlength:100}),true),
            recipe?field('Situação',select('status',[['active','Ativa'],['archived','Arquivada']],recipe.status),true):null,
            totalLoss?field('Perda total da receita (%)',total,true):null,
            el('section',{class:'aerp-wide'},el('h3',{},'Insumos por unidade de '+product.name),rows,
                button([icon('plus'),'Adicionar insumo'],()=>add(null),'is-small is-positive'),recipe?button([icon('recipes'),'Ver fluxo salvo'],()=>flow(product.id,recipe.id),'is-small'):null)],values=>{
            if(!rows.children.length)throw new Error('Adicione pelo menos um insumo.');
            const components=[...rows.children].map(row=>({
                product_id:integer(row.picker.select.value),quantity:integer(row.quantity.value),loss_bps:cents(row.loss.value)
            }));
            return api('products/'+product.id+'/recipes','POST',{recipe_id:recipe?.id||0,version:recipe?.version||0,name:values.name.trim(),status:values.status||'active',components,total_loss_bps:totalLoss?cents(total.value):(recipe?.total_loss_bps||0)});
        },{wide:true,refresh:false,success:'Receita salva.',onSuccess:()=>{if(reopen)reopen().catch(error=>toast(error.message,true));}});
        popup.dialog.addEventListener('close',()=>[...rows.children].forEach(row=>row.picker.dispose?.()),{once:true});
    }

    async function recipes(productId){
        const data=await api('products/'+productId+'/recipes');
        const popup=modal('Receitas de '+data.product.name,el('div',{class:'aerp-recipe-dialog'},
            el('div',{class:'aerp-row-actions'},button([icon('plus'),'Nova receita'],()=>{popup.close();recipeEditor(data.product,null,()=>recipes(productId));},'is-primary',{disabled:!data.product.active||!can('product_manage')}),data.product.production_recipe_id&&can('product_manage')?button('Usar apenas estoque pronto',async()=>{const product=await api('products/'+productId);await api('products/'+productId,'PUT',{version:product.version,production_recipe_id:0});popup.close();return recipes(productId);},'is-small'):null),
            ...data.items.map(recipe=>el('article',{class:'aerp-recipe-option'},el('div',{},el('strong',{},recipe.name),recipe.estimated_cost_cents!=null?el('div',{class:'aerp-recipe-cost'},'Custo · lote de 1: '+money(recipe.estimated_cost_cents)+' · Ganho bruto: '+money(recipe.estimated_profit_cents)):null,el('small',{},recipe.components.length+(recipe.components.length===1?' insumo':' insumos')+(recipe.status==='archived'?' · Arquivada':''))),
                button([icon('edit'),'Editar'],()=>{popup.close();recipeEditor(data.product,recipe,()=>recipes(productId));},'is-small',{disabled:!can('product_manage')}),
                recipe.status==='active'&&can('product_manage')?button([icon('check'),data.product.production_recipe_id===recipe.id?'Usada na venda':'Usar na venda'],async()=>{
                    const product=await api('products/'+productId);
                    await api('products/'+productId,'PUT',{version:product.version,production_recipe_id:recipe.id});
                    popup.close();return recipes(productId);
                },'is-small',{disabled:data.product.production_recipe_id===recipe.id}):null))));
        return popup;
    }

    async function produce(productId,order=null){
        const data=await api('products/'+productId+'/recipes');
        const active=data.items.filter(recipe=>recipe.status==='active');
        if(!data.product.active||!active.length){toast('Cadastre uma receita ativa para este produto antes de produzir.',true);return;}
        const chosen=select('recipe',active.map(recipe=>[recipe.id,recipe.name])),quantity=input('quantity',order?.pending||1,'number',{required:true,min:1,max:order?.pending||1000000,step:1});
        const total=el('p',{role:'status'});
        const update=()=>{
            const recipe=active.find(item=>item.id===Number(chosen.value)),n=Number(quantity.value);
            total.textContent=recipe&&Number.isInteger(n)&&n>0?recipe.components.length+' insumos · '+n+(n===1?' unidade a produzir':' unidades a produzir'):'Confira a quantidade.';
        };
        chosen.addEventListener('change',update);quantity.addEventListener('input',update);update();
        return formModal(order?'Produzir e entregar · Venda #'+order.id:'Produzir '+data.product.name,[
            field('Receita',chosen,true),field('Quantidade',quantity,true),el('div',{class:'aerp-wide'},total)
        ],values=>{
            const recipe=active.find(item=>item.id===Number(values.recipe));
            if(!recipe)throw new Error('Selecione uma receita ativa.');
            return api('products/'+productId+'/produce','POST',{recipe_id:recipe.id,version:recipe.version,quantity:integer(values.quantity),order_id:order?.id||0});
        },{submitLabel:order?'Confirmar produção e entrega':'Confirmar produção',success:order?'Produção e entrega registradas.':'Produção registrada. Estoque atualizado.'});
    }
    async function open(product=null,parent=null,kind='product'){
        const current=product || {name:parent ? (parent.name+' · variante').slice(0,190) : '',sku:'',barcode:'',category:parent?.category || '',price_cents:parent?.price_cents || 0,sale_price_cents:parent?.sale_price_cents ?? null,cost_cents:parent?.cost_cents || 0,stock:0,min_stock:5,track_stock:1,status:'active',availability:'in_stock',description:'',fiscal:parent?.fiscal || {}};
        const service=(product?.item_kind||kind)==='service';const material=product?.catalog_use==='material'||kind==='material';
        if(service&&parent)throw new Error('Serviços não usam variantes de mercadorias.');
        if(service&&!product)Object.assign(current,{item_kind:'service',track_stock:0,stock:0,min_stock:0});
        const fiscal=current.fiscal || {},hasVendors=!service&&feature('vendors') && can('vendor_read');let supplier=null;
        if(hasVendors)supplier=remotePicker('contacts','kind=vendor','vendor_id',[],'Sem fornecedor principal',current.vendor_id||0);
        const name=input('name',current.name,'text',{required:true,maxlength:190}),sku=input('sku',current.sku,'text',{required:true,maxlength:100});
        const stock=input('stock',current.stock,'number',{min:0,max:2147483647,step:1,required:true});
        const track=choices('track_stock',[['1','Controlar','stock','neutral'],['0','Sem controle','close','neutral']],String(current.track_stock));
        const availability=choices('availability',[['in_stock','Em estoque','check','success'],['out_of_stock','Fora de estoque','close','danger'],['on_order','Sob encomenda','clock','warning']],current.availability);
        const minimum=input('min_stock',current.min_stock ?? 5,'number',{min:0,max:1000000,step:1,required:true});
        const reason=input('stock_reason','','text',{maxlength:190});
        const reasonField=product?field('Motivo do ajuste',reason,true):null;
        const quantities=el('div',{class:'aerp-fields aerp-wide aerp-conditional-fields'},field('Quantidade atual',stock),field('Estoque mínimo',minimum),reasonField);
        function reveal(node,show){if(node.hidden===!show)return;node.hidden=!show;if(show&&window.AERP_MOTION?.enabled())node.animate([{opacity:0,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});}
        const syncStock=()=>{const enabled=track.value==='1';reveal(quantities,enabled);stock.disabled=minimum.disabled=!enabled;if(reasonField){const changed=enabled&&Number(stock.value)!==Number(current.stock);reveal(reasonField,changed);reason.disabled=!changed;reason.required=changed;}};
        track.addEventListener('change',syncStock);stock.addEventListener('input',syncStock);
        const promotion=input('has_promotion','1','checkbox',{checked:current.sale_price_cents!=null});
        const sale=input('sale',current.sale_price_cents==null?'':(current.sale_price_cents/100).toFixed(2),'text',{inputmode:'decimal'}),saleField=field('Preço promocional',sale);
        const syncPromotion=()=>{reveal(saleField,promotion.checked);sale.disabled=!promotion.checked;sale.required=promotion.checked;};promotion.addEventListener('change',syncPromotion);syncPromotion();syncStock();
        const ncmCaptionId='aerp-ncm-'+crypto.randomUUID();
        const ncm=input('fiscal_ncm',fiscal.ncm||'','text',{maxlength:8,inputmode:'numeric',placeholder:'8 dígitos','aria-label':'NCM','aria-describedby':ncmCaptionId});
        let ncmRead=null,ncmSequence=0,ncmLookupController=null,ncmLookupSequence=0,ncmLookupTimer=null,suggestedCode=null;
        const ncmCache=new Map(),ncmSummary=el('small',{id:ncmCaptionId,class:'aerp-ncm-caption','aria-live':'polite'},'Informe um código ou recomende pelo título e descrição.');
        const composition=input(null,'','text',{maxlength:240,placeholder:'Ex.: porcelana, aço inox, algodão'}),purpose=input(null,'','text',{maxlength:240,placeholder:'Ex.: servir bebidas, uso doméstico'});
        const ncmResults=el('div',{class:'aerp-ncm-results','aria-live':'polite'}),ncmOptions=el('details',{class:'aerp-ncm-alternatives',hidden:true},el('summary',{},'Outras sugestões',icon('chevron')));
        const ncmMaterialField=field('Material e composição',composition),ncmUseField=field('Função e uso',purpose);
        const ncmExtra=el('div',{class:'aerp-ncm-extra',hidden:true},el('p',{},'A descrição precisa de mais detalhes para reduzir ambiguidades.'),el('div',{class:'aerp-fields'},ncmMaterialField,ncmUseField));
        const actor=()=>state.session?.user?.id+':'+state.session?.company?.id;
        const description=()=>popup.dialog.querySelector('textarea[name=description]')?.value.trim()||'';
        const showNcm=(item,fromAI=false)=>{
            ncmSummary.textContent=item?(item.summary||item.description)+(fromAI?' · Sugestão da IA, revise.':''):'Código não encontrado na tabela consultada. Revise o enquadramento.';
            ncmSummary.title=item?[item.context,item.description].filter(Boolean).join(' › '):'';
        };
        async function lookupNcm(){
            clearTimeout(ncmLookupTimer);ncmLookupController?.abort();const code=ncm.value.trim(),stamp=++ncmLookupSequence,principal=actor();
            ncmBox.dataset.suggested=code===suggestedCode?'1':'0';
            if(!/^[0-9]{8}$/.test(code)){ncmSummary.textContent=code?'Use oito dígitos para consultar a descrição.':'Informe ou recomende um código.';ncmSummary.title='';return;}
            if(ncmCache.has(code)){showNcm(ncmCache.get(code),code===suggestedCode);return;}
            const control=ncmLookupController=new AbortController();ncmSummary.textContent='Consultando descrição…';
            try{const result=await api('assistant/ncm-lookup','POST',{code},false,{signal:control.signal});if(stamp!==ncmLookupSequence||actor()!==principal||!ncm.isConnected||ncm.value.trim()!==code)return;ncmCache.set(code,result.item);if(ncmCache.size>20)ncmCache.delete(ncmCache.keys().next().value);showNcm(result.item,code===suggestedCode);}
            catch(error){if(error.name!=='AbortError'&&stamp===ncmLookupSequence&&ncm.isConnected){ncmSummary.textContent='Descrição indisponível. Você pode editar o código manualmente.';ncmSummary.title='';}}
        }
        const applyNcm=item=>{ncmLookupSequence++;ncmLookupController?.abort();ncmCache.set(item.code,item);suggestedCode=item.code;ncm.value=item.code;ncmBox.dataset.suggested='1';showNcm(item,true);ncm.dispatchEvent(new Event('input',{bubbles:true}));};
        const suggest=button([icon('chat'),'Recomendar com IA'],async()=>{
            const fields={title:name.value.trim(),description:description(),material:composition.value.trim(),use:purpose.value.trim()};
            if(fields.title.length<3){ncmResults.replaceChildren(el('small',{role:'alert'},'Preencha o título do produto para recomendar o NCM.'));return;}
            if(new TextEncoder().encode(fields.description).length>6000){ncmResults.replaceChildren(el('small',{role:'alert'},'Resuma a descrição do produto antes de recomendar o NCM.'));return;}
            const stamp=++ncmSequence,principal=actor(),previousCode=ncm.value;ncmRead?.abort();const control=ncmRead=new AbortController();
            ncmResults.replaceChildren(el('small',{class:'aerp-ncm-activity',role:'status'},icon('refresh'),'Conferindo uma recomendação…'));suggest.disabled=true;
            try{
                const result=await api('assistant/ncm','POST',{...fields,processing_acknowledged:true},false,{signal:control.signal});
                if(stamp!==ncmSequence||actor()!==principal||!ncm.isConnected)return;
                if(fields.title!==name.value.trim()||fields.description!==description()||fields.material!==composition.value.trim()||fields.use!==purpose.value.trim()||previousCode!==ncm.value){ncmResults.replaceChildren(el('small',{},'Os dados mudaram durante a consulta. Recomende novamente para usar os valores atuais.'));return;}
                ncmOptions.querySelectorAll('article').forEach(item=>item.remove());ncmOptions.hidden=true;
                if(!result.items.length){ncmMaterialField.hidden=!result.needs?.includes('material');ncmUseField.hidden=!result.needs?.includes('use');ncmExtra.hidden=ncmMaterialField.hidden&&ncmUseField.hidden;ncmResults.replaceChildren(...result.questions.map(text=>el('small',{},text)));if(result.needs?.includes('description'))ncmResults.append(el('small',{},'Complemente a descrição na aba Cadastro e recomende novamente.'));return;}
                const items=result.items.filter(item=>typeof item.code==='string'&&/^[0-9]{8}$/.test(item.code));if(!items.length)throw new Error('Nenhum código validado foi recebido.');
                applyNcm(items[0]);ncmExtra.hidden=true;
                ncmResults.replaceChildren();
                if(items.length>1){ncmOptions.hidden=false;for(const item of items)ncmOptions.append(el('article',{class:'aerp-ncm-alternative'},el('span',{},el('b',{},item.code),el('small',{},item.summary||item.description)),button('Usar',()=>applyNcm(item),'is-small')));}
            }catch(error){if(error.name!=='AbortError'&&stamp===ncmSequence&&ncm.isConnected){ncmResults.replaceChildren(el('small',{role:'alert'},error.message||'A recomendação está indisponível. Você pode editar o código.'));if(can('company_settings')&&error.diagnosticCode)ncmResults.append(el('small',{},'Referência: '+error.diagnosticCode));if(can('company_settings')&&error.assistantContext)ncmResults.append(button('Copiar diagnóstico',async()=>{try{await navigator.clipboard.writeText(error.assistantContext);toast('Diagnóstico copiado.');}catch{toast('Não foi possível copiar o diagnóstico.');}},'is-small'));}}
            finally{if(stamp===ncmSequence&&suggest.isConnected)suggest.disabled=false;}
        },'is-small aerp-ncm-recommend',{title:'Recomendar NCM com o título e a descrição atuais. Somente esses textos e complementos técnicos serão enviados à IA.'});
        const ncmBox=el('div',{class:'aerp-ncm-inline','data-suggested':'0'},el('div',{class:'aerp-ncm-entry'},ncm,!service&&can('product_manage')&&ui.ncmEnabled?.()?suggest:null),ncmSummary,ncmResults,ncmOptions,ncmExtra);
        ncm.addEventListener('input',()=>{clearTimeout(ncmLookupTimer);ncmLookupSequence++;ncmLookupController?.abort();const code=ncm.value.trim();ncmBox.dataset.suggested=code===suggestedCode?'1':'0';if(ncmCache.has(code))showNcm(ncmCache.get(code),code===suggestedCode);else{ncmSummary.textContent=code?'Consultando descrição do código informado…':'Informe um código ou recomende pelo título e descrição.';ncmSummary.title='';}ncmLookupTimer=setTimeout(()=>void lookupNcm(),400);});
        const invalidateNcm=()=>{const shown=suggestedCode!==null||Boolean(ncmRead&&!ncmRead.signal.aborted);ncmSequence++;ncmRead?.abort();ncmRead=null;suggestedCode=null;composition.value=purpose.value='';ncmExtra.hidden=true;ncmOptions.hidden=true;ncmBox.dataset.suggested='0';suggest.disabled=false;if(ncmCache.has(ncm.value.trim()))showNcm(ncmCache.get(ncm.value.trim()),false);if(shown)ncmResults.replaceChildren(el('small',{},'Produto alterado. Revise o código ou recomende novamente.'));};
        name.addEventListener('input',invalidateNcm);
        const sections=[
            ['general','products','Cadastro',el('div',{class:'aerp-fields'},parent ? el('p',{class:'aerp-wide aerp-editor-parent'},term('variation','Variação')+' de '+parent.name+' · #'+parent.id) : null,field('Nome do produto',name,true),parent?el('p',{class:'aerp-wide aerp-variation-hint'},term('variation_hint','Cada variação possui seu próprio SKU, preço e saldo de estoque.')):null,field('SKU',el('div',{class:'aerp-input-action'},sku,button(icon('refresh'),async()=>{const data=await api('products/sku');if(sku.isConnected){sku.value=data.sku;sku.dispatchEvent(new Event('input',{bubbles:true}));}},'aerp-icon-button',{'aria-label':'Gerar SKU automático',title:'Gerar SKU'}))),field('Código de barras',input('barcode',current.barcode || '','text',{maxlength:100,placeholder:'Gerado automaticamente ao salvar'})),field('Categoria',input('category',current.category || '','text',{maxlength:100})),field('Publicação',choices('status',[['active','Ativo','check','success'],['archived','Arquivado','archive','neutral']],current.status)),field('Descrição',el('textarea',{name:'description',maxlength:2000,rows:3},current.description || ''),true))],
            ['price','cash','Preços',el('div',{class:'aerp-fields'},field('Preço regular',input('price',(current.price_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),field('Aplicar preço promocional',promotion),saleField,field('Custo unitário',input('cost',(current.cost_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),null)],
            ['stock','stock','Estoque',el('div',{class:'aerp-fields'},field('Disponibilidade',availability,true),field('Controle de quantidade',track,true),quantities)],
            ...(hasVendors ? [['supplier','vendors','Fornecedor',el('div',{class:'aerp-fields'},field('Fornecedor principal',supplier.node,true),el('p',{class:'aerp-wide aerp-muted'},'Vincula o produto a um fornecedor da sua empresa. Compras e histórico continuam no cadastro do fornecedor.'))]] : []),
            ['fiscal','audit','Fiscal',el('div',{class:'aerp-fields'},field('NCM',ncmBox),field('CEST',input('fiscal_cest',fiscal.cest || '','text',{maxlength:7,inputmode:'numeric',placeholder:'7 dígitos'})),field('Origem',select('fiscal_origin',[['','Não definida'],['0','0 · Nacional'],['1','1 · Importação direta'],['2','2 · Adquirida no mercado interno'],['3','3 · Nacional, conteúdo importado > 40% e ≤ 70%'],['4','4 · Nacional, processo produtivo básico'],['5','5 · Nacional, conteúdo importado ≤ 40%'],['6','6 · Importação direta, sem similar nacional'],['7','7 · Mercado interno, sem similar nacional'],['8','8 · Nacional, conteúdo importado > 70%']],fiscal.origin ?? '')),field('Unidade comercial',input('fiscal_unit',fiscal.unit || '','text',{maxlength:6,placeholder:'UN, KG, CX…'})),field('CFOP de referência',input('fiscal_cfop',fiscal.cfop || '','text',{maxlength:4,inputmode:'numeric'})),field('CST ICMS',input('fiscal_cst_icms',fiscal.cst_icms || '','text',{maxlength:2,inputmode:'numeric'})),field('CSOSN',input('fiscal_csosn',fiscal.csosn || '','text',{maxlength:3,inputmode:'numeric'})),field('CST PIS',input('fiscal_cst_pis',fiscal.cst_pis || '','text',{maxlength:2,inputmode:'numeric'})),field('CST COFINS',input('fiscal_cst_cofins',fiscal.cst_cofins || '','text',{maxlength:2,inputmode:'numeric'})),field('CST IBS/CBS',input('fiscal_cst_ibs_cbs',fiscal.cst_ibs_cbs || '','text',{maxlength:3,inputmode:'numeric'})),field('Classificação IBS/CBS',input('fiscal_cclass_trib',fiscal.cclass_trib || '','text',{maxlength:6,inputmode:'numeric',placeholder:'cClassTrib · 6 dígitos'})),el('p',{class:'aerp-wide aerp-fiscal-note'},'Revise os códigos com a contabilidade. Este cadastro não emite notas.'))],
        ];
        if(!service){
            const sizes=[['weight_grams','Peso embalado (g)',1000000],['width_cm','Largura (cm)',300],['height_cm','Altura (cm)',300],['length_cm','Comprimento (cm)',300]];
            const measures=sizes.map(([key,label,max])=>input(key,current[key]||parent?.[key]||'','number',{min:1,max,step:1,inputmode:'numeric'}));
            const shipping=el('div',{class:'aerp-fields'},el('div',{class:'aerp-wide aerp-form-context'},icon('vendors'),el('strong',{},'Pronto para enviar')), ...sizes.map(([,label],i)=>field(label,measures[i])));
            const sync=()=>{const filled=measures.some(control=>control.value!=='');measures.forEach(control=>control.required=filled);};measures.forEach(control=>control.addEventListener('input',sync));sync();
            sections.push(['shipping','vendors','Frete',shipping]);
        }
        const presetRows=el('div',{class:'aerp-preset-rows'});
        const canChooseRecipe=ui.productionEnabled?.()&&feature('inventory')&&can('stock_manage');
        function addPreset(preset=null){
            const key=preset?.key||[...crypto.getRandomValues(new Uint8Array(8))].map(n=>n.toString(16).padStart(2,'0')).join('');
            const row=el('div',{class:'aerp-preset-row','data-key':key},field('Nome do adicional',input(null,preset?.label||'','text',{required:true,maxlength:80})),field('Adicional por unidade (R$)',input(null,((preset?.amount_cents||0)/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),field('Observação do pedido',input(null,preset?.note||'','text',{maxlength:300}),true));
            const linked=preset?.recipe_id ? [{id:preset.recipe_id,name:'Receita vinculada #'+preset.recipe_id}] : [];
            if(canChooseRecipe){
                const picker=remotePicker('recipes','status=active',null,linked,'Sem consumo de insumos',preset?.recipe_id||0,
                    recipe=>recipe.name+(recipe.product_name?' · '+recipe.product_name:''));
                row.recipe=picker.select;
                row.append(field('Receita do adicional',picker.node,true));
            }else if(linked.length){
                row.recipe=select(null,[[linked[0].id,linked[0].name]],linked[0].id);
                row.recipe.disabled=true;
                row.append(field('Receita do adicional',row.recipe,true));
            }
            row.append(button([icon('close'),'Remover'],()=>{row.remove();popup.dialog.querySelector('form').dispatchEvent(new Event('input',{bubbles:true}));},'is-danger is-small'));presetRows.append(row);
        }
        (current.order_presets||[]).forEach(addPreset);
        sections.push(['presets','note','Opcionais',el('div',{class:'aerp-product-presets'},el('p',{},'Modelos opcionais com valor e observação por unidade do item.'),presetRows,button([icon('plus'),'Adicionar modelo'],()=>{if(presetRows.children.length>=10){toast('Use até dez adicionais por produto.',true);return;}addPreset();popup.dialog.querySelector('form').dispatchEvent(new Event('input',{bubbles:true}));},'is-positive'))]);
        const prices=sections.find(s=>s[0]==='price')[3],priceControl=prices.querySelector('[name=price]'),costControl=prices.querySelector('[name=cost]');
        if(!can('product_cost_read'))costControl.closest('.aerp-field').remove();
        if(can('product_profit_read')&&can('product_cost_read')){
            const markup=input('markup_preview',current.markup_bps==null?'':(current.markup_bps/100).toFixed(2),'text',{inputmode:'decimal',placeholder:'%'}),margin=el('output',{class:'aerp-pricing-margin',role:'status'});let percentageChanged=false;
            const update=source=>{try{const cost=cents(costControl.value);if(source==='markup'&&cost>0&&markup.value.trim()){const text=markup.value.trim(),bps=text.startsWith('-')?-cents(text.slice(1)):cents(text);if(bps< -10000||bps>1000000)throw Error();const price=Math.floor((cost*(10000+bps)+5000)/10000);priceControl.value=(price/100).toFixed(2);percentageChanged=true;}else{const price=cents(priceControl.value);markup.value=cost>0?(((price-cost)*100)/cost).toFixed(2):'';percentageChanged=false;}const price=cents(priceControl.value);margin.textContent=price>0?'Margem sobre a venda: '+number((price-cost)*100/price)+'% · Ganho bruto '+money(price-cost):'Informe o preço para conferir a margem';}catch(_){margin.textContent='Confira custo e percentual';}};
            markup.addEventListener('input',()=>update('markup'));priceControl.addEventListener('input',()=>update('price'));costControl.addEventListener('input',()=>update('cost'));prices.append(field('Acréscimo sobre o custo (%)',markup),margin);update('price');
        }
        if(service){for(let index=sections.length-1;index>=0;index--)if(['stock','supplier','fiscal'].includes(sections[index][0]))sections.splice(index,1);sections[0][3].querySelector('.aerp-field-label').textContent='Nome do serviço';sections.push(['service','clock','Prestação',el('div',{class:'aerp-fields'},field('Disponibilidade do serviço',select('service_availability',[['in_stock','Disponível para venda'],['out_of_stock','Indisponível']],current.availability||'in_stock'),true),field('Unidade de cobrança',select('service_unit',[['execution','Por execução'],['hour','Por hora'],['session','Por sessão'],['visit','Por visita']],current.service_unit||'execution'),true),field('Duração estimada (minutos)',input('duration_minutes',current.duration_minutes||0,'number',{min:0,max:10080,step:1}),true,'Opcional. Não reserva horários nem cria agendamentos.'),el('p',{class:'aerp-wide aerp-fiscal-note'},'A venda é um registro gerencial. NFS-e precisa de integração fiscal própria. Quantidades são inteiras na unidade escolhida.'))]);}
        if(ui.productionEnabled?.()&&!service&&product&&feature('inventory')&&can('stock_manage')&&can('product_manage')){
            sections.push(['recipes','stock','Receitas',el('div',{class:'aerp-recipe-entry'},
                button('Gerenciar receitas',()=>recipes(product.id),'is-small'),
                button('Produzir',()=>produce(product.id),'is-positive',{disabled:!product.track_stock||product.status!=='active'}))]);
        }
        if(!service&&ui.productionEnabled?.())sections[0][3].append(field('Uso do cadastro',select('catalog_use',[['product','Produto para venda'],['material','Insumo da produção'],['both','Produto e insumo']],current.catalog_use||(material?'material':'product')),true));
        let operations=null;
        if(ui.productOperationsEnabled?.()&&feature('finance')&&can('finance_manage')){
            const editor=el('div',{class:'aerp-fields'},el('p',{class:'aerp-wide'},'O rateio aparece em Vendas por operação. O título financeiro mantém a operação escolhida no pagamento.'));
            const configure=button('Editar operações',async()=>{
                configure.disabled=true;
                try{
                    operations=await operationEditor({...current,operation_split:current.operation_split||[]});
                    if(!editor.isConnected)return;
                    editor.replaceChildren(el('div',{class:'aerp-wide'},operations.status,operations.rows,
                        button([icon('plus'),'Adicionar operação'],()=>operations.add(null),'is-small is-positive')));
                }catch(error){configure.disabled=false;throw error;}
            },'is-small');
            editor.append(configure);sections.push(['operations','bank','Operação financeira',editor]);
        }
        const packUnit=select('stock_unit',[['UN','Unidade'],['FOLHA','Folha'],['ML','Mililitro (mL)'],['G','Grama (g)'],['CM','Centímetro (cm)']],current.stock_unit||'UN');
        packUnit.disabled=Boolean(product);
        if(!service&&feature('inventory')&&can('stock_manage')){
            const packSize=input('pack_size',current.pack_size||1,'number',{min:1,max:10000,step:1,required:true});
            const packLabel=select('pack_label',[['pacote','Pacote'],['caixa','Caixa'],['resma','Resma'],['fardo','Fardo'],['frasco','Frasco'],['rolo','Rolo']],current.pack_label||'pacote');
            const conversion=el('output',{class:'aerp-pack-equation'});
            const updatePack=()=>conversion.textContent='1 '+packLabel.value+' = '+(packSize.value||'…')+' '+packUnit.options[packUnit.selectedIndex].text.toLowerCase()+(Number(packSize.value)>1?'s':'');
            packSize.addEventListener('input',updatePack);packLabel.addEventListener('change',updatePack);packUnit.addEventListener('change',updatePack);updatePack();
            sections.find(item=>item[0]==='stock')[3].append(field('Unidade do estoque',packUnit,false,{tooltip:'Preços e quantidades usam esta unidade inteira. Ela é mantida após o cadastro para preservar o histórico.'}),el('details',{class:'aerp-wide aerp-pack-settings',open:Number(current.pack_size)>1},el('summary',{},icon('products'),'Compra por embalagem'),el('div',{class:'aerp-fields'},field('Embalagem',packLabel),field('Quantidade na embalagem',packSize),el('div',{class:'aerp-wide'},conversion))));
        }
        const picker=input('new_photo','','file',{accept:'image/jpeg,image/png,image/webp','aria-label':'Imagem do cadastro'});
        let previewUrl=null;
        const localPreview=el('div',{class:'aerp-editor-photo-preview'},icon('products'));
        const photoBody=el('div',{class:'aerp-editor-photo-body'},product?el('p',{role:'status'},'Carregando imagens…'):el('div',{},localPreview,fileDrop(picker,'Adicionar imagem',5*1024*1024)));
        const photo=el('aside',{class:'aerp-editor-photo'},el('header',{},el('h2',{},'Imagens'),button([icon('arrow'),'Voltar'],()=>showPhotos(false),'aerp-photo-back')),photoBody);
        picker.addEventListener('change',()=>{
            if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;localPreview.replaceChildren(icon('products'));
            const file=picker.files?.[0];if(!file||file.size<=0||file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))return;
            previewUrl=URL.createObjectURL(file);localPreview.replaceChildren(el('img',{src:previewUrl,alt:'Imagem selecionada para o cadastro'}));
        });
        const fieldIcons={'Nome do produto':'products','SKU':'barcode','Código de barras':'barcode','Categoria':'layers','Publicação':'eye','Descrição':'recipes','Preço regular':'cash','Aplicar preço promocional':'discount','Preço promocional':'discount','Custo unitário':'cash','Quantidade atual':'stock','Estoque mínimo':'stock','Motivo do ajuste':'audit','Disponibilidade':'check','Controle de quantidade':'stock','Fornecedor principal':'vendors','NCM':'audit','CEST':'audit','Origem':'company','Unidade comercial':'products','CFOP de referência':'receipt','CST ICMS':'audit','CSOSN':'audit','CST PIS':'audit','CST COFINS':'audit','CST IBS/CBS':'audit','Classificação IBS/CBS':'audit','Peso embalado (g)':'products','Largura (cm)':'expand','Altura (cm)':'expand','Comprimento (cm)':'expand','Unidade do estoque':'stock','Compra por embalagem':'purchases'};
        sections.forEach(([, , ,content])=>content.querySelectorAll('.aerp-field-label').forEach(label=>{const name=label.textContent.trim();const symbol=fieldIcons[name]||'products';const cue=el('span',{class:'aerp-product-field-icon','aria-hidden':'true'},icon(symbol));label.prepend(cue);if(fieldHints[name])label.append(helpIcon(name,fieldHints[name]));}));
        if(service){for(const section of sections)section[3].querySelectorAll('.aerp-field-label').forEach(label=>{const text=[...label.childNodes].find(node=>node.nodeType===Node.TEXT_NODE);if(text?.textContent==='Custo unitário')text.textContent='Custo estimado por unidade';if(text?.textContent==='Descrição')label.append(helpIcon('Escopo do serviço','Descreva o escopo comercial. Não inclua prontuários, dados de saúde ou segredos do cliente.'));});}
        let active='general';const tabs=el('div',{class:'aerp-editor-tabs',role:'tablist','aria-label':service?'Seções do serviço':'Seções do produto'}),panels=el('div',{class:'aerp-editor-panels'});
        const activate=id=>{active=id;if(id==='fiscal')void lookupNcm();tabs.querySelectorAll('[role="tab"]').forEach(tab=>{const selected=tab.dataset.section===id;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected ? 0 : -1;});panels.querySelectorAll('[role="tabpanel"]').forEach(panel=>panel.hidden=panel.dataset.section!==id);};
        sections.forEach(([id,iconId,label,content])=>{
            const tab=button(el('span',{class:'aerp-button-content'},icon(iconId),label),()=>activate(id),'aerp-editor-tab',{role:'tab',id:'aerp-tab-'+id,'aria-controls':'aerp-panel-'+id,'data-section':id});tabs.append(tab);
            panels.append(el('section',{class:'aerp-editor-panel',role:'tabpanel',id:'aerp-panel-'+id,'aria-labelledby':'aerp-tab-'+id,'data-section':id},el('h3',{},label),content));
        });
        tabs.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const ids=sections.map(item=>item[0]);let index=ids.indexOf(active);index=event.key==='Home' ? 0 : event.key==='End' ? ids.length-1 : (index+(event.key==='ArrowRight' ? 1 : -1)+ids.length)%ids.length;activate(ids[index]);tabs.querySelector('[data-section="'+ids[index]+'"]').focus();});
        const preview=el('div',{class:'aerp-editor-preview'},el('span',{class:'aerp-editor-product-icon'},icon(service?'clock':'products')),el('div',{},el('strong',{},current.name || (service?'Novo serviço':'Novo produto')),el('p',{},current.sku || 'SKU ainda não informado')));
        name.addEventListener('input',()=>preview.querySelector('strong').textContent=name.value || (service?'Novo serviço':'Novo produto'));sku.addEventListener('input',()=>preview.querySelector('p').textContent=sku.value || 'SKU ainda não informado');
        const popup=formModal(product ? (service?'Editar serviço':material?'Editar insumo':'Editar produto') : parent ? 'Nova '+term('variation','variação').toLocaleLowerCase('pt-BR') : service?'Cadastrar serviço':material?'Cadastrar insumo':'Cadastrar produto',[el('div',{class:'aerp-wide aerp-product-editor'},preview,tabs,el('div',{class:'aerp-editor-layout'},panels))],async values=>{
            const payload={name:values.name.trim(),sku:values.sku.trim(),barcode:values.barcode.trim(),category:values.category.trim(),description:values.description.trim(),status:values.status,price_cents:cents(values.price),sale_price_cents:promotion.checked ? cents(values.sale) : null,...(can('product_cost_read')?{cost_cents:cents(values.cost)}:{}),availability:service?values.service_availability:values.availability,track_stock:service?0:Number(values.track_stock),...(!service&&track.value==='1'?{stock:integer(values.stock,0),min_stock:integer(values.min_stock,0)}:service?{stock:0,min_stock:0}:{}),fiscal:Object.fromEntries(Object.keys(values).filter(key=>key.startsWith('fiscal_')).map(key=>[key.slice(7),values[key].trim().toUpperCase()]))};
            if(!service)for(const key of ['weight_grams','width_cm','height_cm','length_cm'])payload[key]=values[key]?integer(values[key]):0;
            payload.order_presets=[...presetRows.children].map(row=>{const controls=row.querySelectorAll('input');return {key:row.dataset.key,label:controls[0].value.trim(),amount_cents:cents(controls[1].value),note:controls[2].value.trim(),...(Number(row.recipe?.value)?{recipe_id:integer(row.recipe.value)}:{})};});
            if(!service&&ui.productionEnabled?.())payload.catalog_use=values.catalog_use;
            if(service){Object.assign(payload,{item_kind:'service',service_unit:values.service_unit,duration_minutes:integer(values.duration_minutes||'0',0),track_stock:0,stock:0,min_stock:0,vendor_id:0,parent_id:0,fiscal:{}});}
            if(!service&&feature('inventory')&&can('stock_manage'))Object.assign(payload,{stock_unit:packUnit.value,pack_label:values.pack_label,pack_size:integer(values.pack_size)});
            if(product){payload.version=Number(product.version);if(reasonField&&Object.hasOwn(values,'stock_reason'))payload.stock_reason=(values.stock_reason||'').trim();}
            if(parent && !product)payload.parent_id=Number(parent.id);
            if(supplier)payload.vendor_id=integer(values.vendor_id,0);
            if(operations){
                payload.operation_split=[...operations.rows.children].map(row=>({category_id:integer(row.operation.value),bps:cents(row.percent.value)}));
                if(payload.operation_split.length&&payload.operation_split.reduce((sum,part)=>sum+part.bps,0)!==10000)throw new Error('As operações devem somar 100%.');
            }
            // Skip unchanged values and the no-op request; server version/permissions remain authoritative.
            if(product){
                for(const key of Object.keys(payload)){
                    if(['version','stock_reason'].includes(key))continue;
                    const previous=key==='fiscal'?Object.fromEntries(Object.keys(payload.fiscal).map(name=>[name,String(product.fiscal?.[name]??'').trim().toUpperCase()])):product[key];
                    if(JSON.stringify(payload[key])===JSON.stringify(previous))delete payload[key];
                }
                if(!Object.hasOwn(payload,'stock'))delete payload.stock_reason;
                if(Object.keys(payload).length===1)return {id:product.id,version:product.version};
            }
            const result=await api(product ? 'products/'+product.id : 'products',product ? 'PUT' : 'POST',payload);
            if(!product&&picker.files?.[0]?.size){
                try{await uploadPhoto(result.id,picker.files[0]);}
                catch(error){return {...result,photoError:error.message};}
            }
            return result;
        },{wide:true,submitLabel:product ? 'Salvar alterações' : service?'Cadastrar serviço':material?'Cadastrar insumo':'Cadastrar produto',onSuccess:result=>{if(result?.photoError)toast('Cadastro salvo. Não foi possível confirmar a imagem. '+result.photoError,true);}});
        popup.dialog.classList.add('aerp-product-editor-dialog','aerp-editor-with-photos');
        const main=el('div',{class:'aerp-editor-main'});main.append(...popup.dialog.childNodes);popup.dialog.append(photo,main);
        const photoButton=button([icon('products'),'Imagens'],()=>showPhotos(true),'aerp-photo-toggle is-small');preview.append(photoButton);
        const compact=matchMedia('(max-width:800px)');
        function showPhotos(show){popup.dialog.classList.toggle('is-photo-open',show);main.inert=compact.matches&&show;photo.inert=compact.matches&&!show;if(compact.matches)(show?photo.querySelector('button'):photoButton)?.focus();}
        const onResize=()=>showPhotos(popup.dialog.classList.contains('is-photo-open'));compact.addEventListener('change',onResize);photo.inert=compact.matches;
        const form=popup.dialog.querySelector('form');form.noValidate=true;form.querySelector('textarea[name=description]')?.addEventListener('input',invalidateNcm);
        picker.addEventListener('change',()=>{popup.dialog.dataset.dirty='1';});
        const preservePhoto=()=>{if(picker.files?.[0])popup.dialog.dataset.dirty='1';};form.addEventListener('input',preservePhoto);form.addEventListener('change',preservePhoto);
        const lockPhoto=()=>{photo.inert=popup.dialog.dataset.busy==='1'||popup.dialog.dataset.pending==='1'||(compact.matches&&!popup.dialog.classList.contains('is-photo-open'));};
        const writeObserver=new MutationObserver(lockPhoto);writeObserver.observe(popup.dialog,{attributes:true,attributeFilter:['data-busy','data-pending']});
        if(product&&state.session?.experience?.production_enabled&&can('stock_manage')&&can('product_cost_read')&&can('product_profit_read')){
            api('products/'+product.id+'/recipes').then(data=>{if(!popup.dialog.isConnected)return;const active=data.items.filter(r=>r.status==='active');const chosen=active.find(r=>r.id===data.product.production_recipe_id)||active[0];if(!chosen||chosen.estimated_cost_cents==null)return;const price=Number(product.sale_price_cents??product.price_cents);const cost=chosen.estimated_cost_cents;const detail=el('section',{class:'aerp-recipe-product-cost'},el('div',{},el('small',{},'Custo da receita · '+chosen.name),el('strong',{},money(cost))),el('div',{},el('small',{},'Margem bruta estimada'),el('strong',{},price?((price-cost)*100/price).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'—')));const entry=popup.dialog.querySelector('.aerp-recipe-entry');(entry||preview).append(detail);}).catch(()=>{});
        }
        if(product)attachments('product',product.id,true).then(content=>{if(popup.dialog.isConnected)photoBody.replaceChildren(content);}).catch(error=>{if(popup.dialog.isConnected)photoBody.replaceChildren(el('p',{role:'status'},error.message));});
        popup.dialog.addEventListener('close',()=>{ncmSequence++;ncmRead?.abort();ncmLookupSequence++;ncmLookupController?.abort();clearTimeout(ncmLookupTimer);writeObserver.disconnect();compact.removeEventListener('change',onResize);if(previewUrl)URL.revokeObjectURL(previewUrl);},{once:true});
        popup.dialog.addEventListener('cancel',event=>{if(compact.matches&&popup.dialog.classList.contains('is-photo-open')){event.preventDefault();event.stopImmediatePropagation();showPhotos(false);}},{capture:true});
        form.addEventListener('submit',event=>{const invalid=form.querySelector(':invalid');if(invalid){event.preventDefault();event.stopImmediatePropagation();const panel=invalid.closest('[role="tabpanel"]');if(panel)activate(panel.dataset.section);invalid.reportValidity();invalid.focus();}},true);
        activate('general');return popup;
    }
    return {open,produce,recipes,recipeEditor,flow};
};
