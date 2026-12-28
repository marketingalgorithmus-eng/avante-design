window.AERP_FIXED_ASSETS=function(ui){
    'use strict';
    const {remotePicker,api,el,button,input,field,select,icon,money,cents,integer,can,today,modal,formModal,table,paging,skeleton}=ui;
    const endpoint='finance/fixed-assets';
    const types=[['equipment','Máquina ou equipamento'],['it','Informática'],['furniture','Móveis e utensílios'],['vehicle','Veículo'],['building','Edificação'],['land','Terreno'],['other','Outro imobilizado']];
    const symbol=type=>({equipment:'settings',it:'pdv',furniture:'company',vehicle:'orders',building:'company',land:'stock',other:'products'})[type]||'products';
    const date=value=>String(value||'').slice(0,10).split('-').reverse().join('/')||'Não informada';
    const amount=(name,value,required=true)=>input(name,value===undefined?'':(value/100).toFixed(2),'text',{inputmode:'decimal',required});
    let epoch=0,pending=null;
    function dispose(){epoch++;pending?.abort();pending=null;}
    async function choices(){
        const [categories,centers]=await Promise.all([api('finance/categories?direction=expense&per_page=100'),api('finance/centers?per_page=100')]);
        return {categories:categories.items.filter(row=>row.status==='active'),centers:centers.items.filter(row=>row.status==='active')};
    }
    function badge(record){return el('span',{class:'aerp-fixed-status '+(record.status==='active'?'is-active':'is-archived')},record.status==='active'?(record.available_on?'Em uso':'Aguardando uso'):'Arquivado');}
    function scene(record){return el('span',{class:'aerp-fixed-scene is-'+record.asset_type,'aria-hidden':'true'},el('span',{class:'aerp-fixed-orbit'}),icon(symbol(record.asset_type)));}
    async function edit(record=null,done){
        const stamp=epoch,{categories,centers}=await choices();if(stamp!==epoch)return;
        const type=select('asset_type',types,record?.asset_type||'equipment');
        const cost=amount('cost',record?.cost_cents),residual=amount('residual',record?.residual_cents||0);
        const life=input('useful_months',record?.useful_months??60,'number',{min:1,max:1200,step:1,required:true});
        const linked=record?.source_register_id?(await api('finance/registers/'+record.source_register_id+'?area=assets')).record:null;
        if(stamp!==epoch)return;
        let source;
        const sourceField=el('div',{class:'aerp-wide aerp-field'});
        const rebuildSource=(selected=0)=>{
            source?.dispose?.();
            source=remotePicker('finance/registers','area=assets&kind='+(type.value==='vehicle'?'vehicle':'property'),'source_register_id',linked&&selected?[linked]:[],'Sem vínculo',selected);
            sourceField.replaceChildren(el('span',{class:'aerp-field-label'},'Bem já cadastrado'),source.node);
        };
        rebuildSource(record?.source_register_id||0);
        const preview=el('div',{class:'aerp-wide aerp-fixed-preview'});
        const refresh=()=>{sourceField.hidden=!['vehicle','building','land'].includes(type.value);source.select.disabled=sourceField.hidden;preview.replaceChildren(scene({asset_type:type.value}),el('div',{},el('strong',{},types.find(([key])=>key===type.value)?.[1]||''),el('span',{},'Identificação · valor · entrada em uso')));const land=type.value==='land';life.min=land?'0':'1';life.disabled=land;residual.readOnly=land;if(land){life.value='0';residual.value=cost.value;}else if(life.value==='0')life.value='60';};
        type.addEventListener('change',()=>{rebuildSource();refresh();});cost.addEventListener('input',()=>{if(type.value==='land')residual.value=cost.value;});refresh();
        const popup=formModal(record?'Editar imobilizado':'Cadastrar imobilizado',[
            preview,
            el('h3',{class:'aerp-wide'},'Identificação do bem'),
            field('Nome',input('name',record?.name||'','text',{required:true,maxlength:100}),true),field('Tipo',type),sourceField,field('Código patrimonial',input('reference',record?.reference||'','text',{maxlength:40})),
            field('Número de série',input('serial_number',record?.serial_number||'','text',{maxlength:80})),field('Localização',input('location',record?.location||'','text',{maxlength:100})),
            el('h3',{class:'aerp-wide'},'Aquisição e depreciação'),
            field('Custo de aquisição (R$)',cost),field('Valor residual (R$)',residual),field('Aquisição',input('acquired_on',record?.acquired_on||today(),'date',{required:true,max:today()})),
            field('Entrada em uso',input('available_on',record?.available_on||'','date',{max:today()})),field('Vida útil (meses)',life),
            field('Centro de custo',select('cost_center_id',[['','Selecione'],...centers.map(item=>[item.id,item.name])],record?.cost_center_id||'')),
            field('Operação de depreciação',select('depreciation_category_id',[[0,'Configurar depois'],...categories.filter(item=>item.dre_group==='depreciation').map(item=>[item.id,item.name])],record?.depreciation_category_id||0),true),
            field('Observação',input('notes',record?.notes||'','text',{maxlength:500}),true)
        ],values=>api(endpoint,'POST',{
            ...(record?{id:record.id,version:record.version}:{}),name:values.name.trim(),asset_type:values.asset_type,
            reference:values.reference.trim(),serial_number:values.serial_number.trim(),location:values.location.trim(),notes:values.notes.trim(),
            acquired_on:values.acquired_on,available_on:values.available_on,cost_cents:cents(cost.value),residual_cents:cents(residual.value),
            useful_months:type.value==='land'?0:integer(life.value),cost_center_id:integer(values.cost_center_id),depreciation_category_id:integer(values.depreciation_category_id,0),source_register_id:sourceField.hidden?0:integer(source.select.value,0)
        }),{wide:true,refresh:false,submitLabel:record?'Salvar alterações':'Cadastrar bem',onSuccess:done});
        popup.dialog.classList.add('aerp-fixed-dialog');return popup;
    }
    async function depreciate(record,done){
        const stamp=epoch,{categories,centers}=await choices();if(stamp!==epoch)return;
        const operations=categories.filter(item=>item.dre_group==='depreciation');
        const month=input('month',today().slice(0,7),'month',{required:true,max:today().slice(0,7)});
        const preview=el('div',{class:'aerp-fixed-posting-note'},icon('reports'),el('span',{},'Registro de competência, sem débito bancário.'));
        return formModal('Registrar depreciação · '+record.name,[preview,
            field('Competência',month,true),field('Operação',select('category_id',[['','Selecione Depreciação'],...operations.map(item=>[item.id,item.name])],record.depreciation_category_id||''),true),
            field('Centro de custo',select('cost_center_id',[['','Selecione'],...centers.map(item=>[item.id,item.name])],record.cost_center_id||''),true)
        ],values=>api(endpoint+'/'+record.id+'/depreciations','POST',{version:record.version,month:values.month,category_id:integer(values.category_id),cost_center_id:integer(values.cost_center_id)}),{refresh:false,submitLabel:'Registrar competência',onSuccess:done});
    }
    async function title(record,done){
        const stamp=epoch,{categories,centers}=await choices();if(stamp!==epoch)return;
        const kind=select('event_kind',[['acquisition','Aquisição'],['maintenance','Manutenção']]);
        const operation=select('category_id',[]),value=amount('amount',record.cost_cents),reference=input('reference_key','','text',{maxlength:32});
        const refresh=()=>{const acquisition=kind.value==='acquisition';operation.replaceChildren(el('option',{value:''},'Selecione a operação'),...categories.filter(item=>!acquisition||(item.dre_group==='excluded'&&item.dfc_group==='investing')).map(item=>el('option',{value:item.id},item.name)));value.readOnly=acquisition;value.value=acquisition?(record.cost_cents/100).toFixed(2):'';reference.closest('.aerp-field')?.toggleAttribute('hidden',acquisition);};
        const link=input('link_existing','1','checkbox');
        const titleId=input('title_id','','number',{min:1,step:1,inputmode:'numeric'});
        const existing=field('Número do título de aquisição existente',titleId,true);existing.hidden=true;
        const syncLink=()=>{const selected=kind.value==='acquisition'&&link.checked;existing.hidden=!selected;titleId.required=selected;titleId.disabled=!selected;};
        link.addEventListener('change',syncLink);kind.addEventListener('change',syncLink);syncLink();
        const popup=formModal('Lançamento · '+record.name,[field('Lançamento',kind,true),el('label',{class:'aerp-wide aerp-screen-choice'},link,'Vincular aquisição já registrada'),existing,field('Referência da manutenção',reference,true),field('Valor (R$)',value),field('Competência',input('competence_on',today(),'date',{required:true})),field('Vencimento',input('due_on',today(),'date',{required:true})),
            field('Operação financeira',operation,true),field('Centro de custo',select('cost_center_id',[['','Selecione'],...centers.map(item=>[item.id,item.name])],record.cost_center_id||''),true)
        ],values=>api(endpoint+'/'+record.id+'/titles','POST',link.checked&&kind.value==='acquisition'?{version:record.version,event_kind:'acquisition',title_id:integer(values.title_id)}:{version:record.version,event_kind:values.event_kind,reference_key:reference.value.trim(),amount_cents:cents(value.value),competence_on:values.competence_on,due_on:values.due_on,category_id:integer(values.category_id),cost_center_id:integer(values.cost_center_id)}),{refresh:false,submitLabel:'Registrar título a pagar',onSuccess:done});
        kind.addEventListener('change',refresh);refresh();return popup;
    }
    async function detail(id,done){
        const stamp=epoch,content=el('div',{class:'aerp-fixed-detail'},skeleton()),popup=modal('Controle do imobilizado',content,{wide:true});popup.dialog.classList.add('aerp-fixed-dialog');
        let sequence=0;
        async function load(page=1){
            const run=++sequence,data=await api(endpoint+'/'+id+'?'+new URLSearchParams({page,per_page:12}));
            if(stamp!==epoch||run!==sequence||!popup.dialog.isConnected)return;
            const record=data.record,reload=()=>{if(done)done();return load(page);};
            const actions=el('div',{class:'aerp-row-actions'});
            if(can('finance_manage')&&record.status==='active')actions.append(button([icon('edit'),'Editar cadastro'],()=>edit(record,reload),'is-small'),button([icon('plus'),'Aquisição ou manutenção'],()=>title(record,reload),'is-positive is-small'),button([icon('reports'),'Depreciação'],()=>depreciate(record,reload),'is-small',{disabled:!record.available_on||record.asset_type==='land'}));
            const facts=[['Custo de aquisição',record.cost_cents],['Depreciação registrada',record.depreciated_cents],['Valor contábil gerencial',record.carrying_cents]];
            const history=table(['Competência','Depreciação','Operação / centro','Situação',''],data.depreciations.items.map(item=>[date(item.period_on),money(item.amount_cents),el('div',{},item.category_name,el('small',{class:'aerp-cell-note'},item.center_name)),item.status==='active'?'Registrada':'Estornada',can('finance_manage')&&item.status==='active'?button('Estornar',()=>{
            return formModal('Estornar depreciação',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],values=>api(endpoint+'/'+id+'/depreciations/void','POST',{version:record.version,depreciation_id:item.id,depreciation_version:item.version,reason:values.reason.trim()}),{refresh:false,submitLabel:'Confirmar estorno',onSuccess:reload});
            },'is-small is-danger'):null]));
            const eventRows=table(['Lançamento','Título','Valor','Situação',''],data.events.map(item=>[item.event_kind==='acquisition'?'Aquisição':'Manutenção',item.label,money(item.total_cents),item.status==='active'?'Ativo':'Cancelado',button('Abrir título',()=>ui.titleDetail(item.title_id),'is-small')]));
            const archive=can('finance_manage')?button(record.status==='active'?'Arquivar bem':'Restaurar bem',()=>formModal(record.status==='active'?'Arquivar imobilizado':'Restaurar imobilizado',[el('p',{},record.name)],()=>api(endpoint+'/'+id+'/archive','POST',{version:record.version,archived:record.status==='active'}),{refresh:false,submitLabel:'Confirmar',onSuccess:reload}),'is-small is-danger'):null;
            content.replaceChildren(el('header',{class:'aerp-fixed-preview'},scene(record),el('div',{},el('h2',{},record.name),el('span',{},[record.reference,record.type_label,record.location].filter(Boolean).join(' · '))),badge(record)),
                el('div',{class:'aerp-fixed-metrics'},...facts.map(([label,value])=>el('div',{},el('small',{},label),el('strong',{},money(value))))),actions,
                el('dl',{class:'aerp-fixed-facts'},...[
                    ['Aquisição',date(record.acquired_on)],['Entrada em uso',record.available_on?date(record.available_on):'Não informada'],['Vida útil',record.useful_months?record.useful_months+' meses':'Não depreciável'],['Valor residual',money(record.residual_cents)],['Número de série',record.serial_number||'—']
                ].map(([label,value])=>el('div',{},el('dt',{},label),el('dd',{},value)))),
                el('section',{},el('h3',{},'Depreciações registradas'),history,paging(data.depreciations,load)),
                el('section',{},el('h3',{},'Aquisições e manutenções'),eventRows,data.events_has_more?el('p',{},'Últimos 100 títulos. Consulte os demais nos relatórios.'):null),archive);
        }
        await load();return popup;
    }
    async function render(){
        const stamp=epoch,container=el('div',{class:'aerp-fixed-page'}),results=el('div');let archived=false,sequence=0;
        const toggle=button('Arquivados',()=>{archived=!archived;toggle.textContent=archived?'Ver ativos':'Arquivados';return load();});
        ui.getActions().append(toggle);if(can('finance_manage'))ui.getActions().append(button([icon('plus'),'Cadastrar imobilizado'],()=>edit(null,()=>load()),'is-primary'));
        container.append(el('header',{class:'aerp-fixed-intro'},scene({asset_type:'equipment'}),el('div',{},el('h2',{},'Bens que movem sua empresa'),el('p',{},'Aquisição, localização, vida útil e depreciação em um só controle.'))),results);
        async function load(page=1){
            const run=++sequence;pending?.abort();pending=new AbortController();results.setAttribute('aria-busy','true');
            try{
                const data=await api(endpoint+'?'+new URLSearchParams({status:archived?'archived':'active',page,per_page:12}),'GET',undefined,false,{signal:pending.signal});
                if(stamp!==epoch||run!==sequence)return;
                const cards=data.items.map(record=>button([scene(record),el('span',{class:'aerp-fixed-card-name'},badge(record),el('strong',{},record.name),el('small',{},[record.reference,record.type_label].filter(Boolean).join(' · '))),el('span',{class:'aerp-fixed-card-value'},el('small',{},'Valor contábil gerencial'),el('strong',{},money(record.carrying_cents))),icon('next')],()=>detail(record.id,()=>load(page)),'aerp-fixed-card'));
                results.replaceChildren(cards.length?el('div',{class:'aerp-fixed-grid'},cards):el('p',{class:'aerp-register-empty'},archived?'Nenhum bem arquivado.':'Cadastre o primeiro imobilizado da empresa.'),paging(data,load));
                window.AERP_MOTION?.stagger(cards,{step:35,duration:220});
            }catch(error){if(stamp===epoch&&run===sequence&&error.name!=='AbortError')results.replaceChildren(el('p',{role:'alert'},error.message),button('Tentar novamente',()=>load(page)));}
            finally{if(run===sequence)results.removeAttribute('aria-busy');}
        }
        await load();return container;
    }
    return {render,dispose,detail};
};
