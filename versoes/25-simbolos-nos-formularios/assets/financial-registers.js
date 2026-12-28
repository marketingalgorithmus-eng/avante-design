window.AERP_FINANCIAL_REGISTERS=function(ui){
    'use strict';
    const {state,api,el,button,input,field,select,icon,money,cents,integer,can,toast,today,modal,formModal,table,paging,skeleton,pageLink}=ui;
    const endpoint='finance/registers';
    const titles={employee:'Funcionário',property:'Imóvel',vehicle:'Veículo',contract:'Contrato'};
    const events={
        salary:['Salário','expense'],bonus:['Bonificação','expense'],rent_in:['Aluguel a receber','income'],rent_out:['Aluguel a pagar','expense'],
        iptu:['IPTU','expense'],ipva:['IPVA','expense'],maintenance:['Manutenção','expense']
    };
    const employmentTypes=[['','Não informado'],['employment','Emprego'],['temporary','Temporário'],['internship','Estágio'],['other','Outro vínculo']];
    const employmentLabel=record=>employmentTypes.find(([key])=>key===record.employment_type)?.[1]||'Não informado';
    const contractTypes=[['lease','Locação'],['service','Serviços'],['purchase','Compra e fornecimento'],['employment','Trabalho'],['other','Outro']];
    const areaFor=kind=>kind==='employee'?'people':kind==='contract'?'contracts':'assets';
    const iconFor=kind=>({employee:'customers',property:'company',vehicle:'orders',contract:'receipt'})[kind];
    const contractState=record=>record.status==='archived'?'Arquivado':record.starts_on>today()?'Vigência futura':!record.ends_on?'Prazo indeterminado':record.ends_on<today()?'Vencido':record.ends_on<=today(new Date(Date.now()+30*86400000))?'Vence em até 30 dias':'Em vigor';
    const assetTypes={
        property:[['house','Casa'],['apartment','Apartamento'],['land','Terreno'],['commercial','Imóvel comercial'],['rural','Imóvel rural'],['other','Outro imóvel']],
        vehicle:[['car','Automóvel'],['motorcycle','Motocicleta'],['pickup','Picape'],['truck','Caminhão'],['van','Van'],['other','Outro veículo']]
    };
    const assetLabel=record=>assetTypes[record.kind]?.find(([key])=>key===record.asset_type)?.[1]||titles[record.kind];
    function portrait(record){
        const {kind,asset_type,id}=record;
        if(areaFor(kind)!=='assets')return el('span',{class:'aerp-register-tile-icon'},icon(iconFor(kind)));
        const style=assetTypes[kind].some(([key])=>key===asset_type)?asset_type:kind==='vehicle'?'car':'house';
        // Stable variation keeps the same asset recognizable between list and detail.
        const palette=(Number(id)||0)%4;
        return el('span',{class:'aerp-asset-scene is-'+kind+' is-'+style+' tone-'+palette,'aria-hidden':'true'},
            el('span',{class:'aerp-asset-object'},el('i'),el('b'),el('em')));
    }
    let municipalities;
    function locations(){
        if(!municipalities){
            const assetBase=new URL(ui.assets,location.href);
            const source=new URL('ibge-municipios.json',assetBase);
            if(source.origin!==location.origin)throw Error('Cadastro de municípios indisponível.');
            municipalities=fetch(source,{credentials:'omit',redirect:'error'}).then(response=>{
                if(!response.ok)throw Error('Cadastro de municípios indisponível.');
                return response.json();
            }).catch(()=>{municipalities=null;throw Error('Não foi possível carregar os municípios. Tente novamente.');});
        }
        return municipalities;
    }
    function optionalInt(value){return value===''?null:integer(value,0);}
    let occupations;
    function cboOccupations(){
        if(!occupations){
            const source=new URL('cbo-ocupacoes.json',new URL(ui.assets,location.href));
            if(source.origin!==location.origin)throw Error('Tabela de CBO indisponível.');
            occupations=fetch(source,{credentials:'omit',redirect:'error'}).then(response=>{
                if(!response.ok)throw Error('Tabela de CBO indisponível.');
                return response.json();
            }).catch(error=>{occupations=null;throw error;});
        }
        return occupations;
    }
    async function editAsset(kind,item,done){
        const stamp=epoch,geo=await locations();
        if(stamp!==epoch)return;
        const vehicle=kind==='vehicle',name=titles[kind].toLowerCase();
        const uf=select('uf',[['','Selecione a UF'],...Object.keys(geo).map(code=>[code,code])],item?.uf||'');
        const city=select('municipality_id',[]);
        uf.required=true;
        city.required=true;
        const fillCities=(selected='')=>{
            city.replaceChildren(el('option',{value:''},uf.value?'Selecione o município':'Escolha a UF primeiro'),
                ...Object.entries(geo[uf.value]||{}).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([id,label])=>el('option',{value:id},label)));
            city.disabled=!uf.value;
            if(selected&&Object.hasOwn(geo[uf.value]||{},selected))city.value=selected;
        };
        uf.addEventListener('change',()=>fillCities());
        fillCities(item?.municipality_id);
        const type=select('asset_type',[['','Selecione o tipo'],...assetTypes[kind]],item?.asset_type||'');
        type.required=true;
        const preview=el('div',{class:'aerp-asset-preview'});
        const draw=()=>preview.replaceChildren(portrait({kind,asset_type:type.value,id:item?.id}),
            el('div',{},el('strong',{},assetLabel({kind,asset_type:type.value})),el('span',{},vehicle?'Identificação e município de registro':'Identificação e localização do imóvel')));
        draw();type.addEventListener('change',draw);
        const registerField=(label,key,max,attributes={})=>field(label,input(key,item?.[key]??'','text',{maxlength:max,...attributes}));
        const vehicleFields=[
            registerField('Marca','make',60),registerField('Modelo','model',80),
            registerField('Ano de fabricação','manufacture_year',4,{inputmode:'numeric',pattern:'[0-9]{4}'}),
            registerField('Ano modelo','model_year',4,{inputmode:'numeric',pattern:'[0-9]{4}'}),
            registerField('Placa brasileira','plate',8,{autocapitalize:'characters',pattern:'[A-Za-z]{3}-?[0-9][A-Za-z0-9][0-9]{2}'}),
            registerField('Quilometragem (km)','odometer_km',9,{inputmode:'numeric',pattern:'[0-9]{1,9}'})
        ];
        const areaValue=item?.area_centisqm?(item.area_centisqm/100).toFixed(2).replace('.',','):'';
        const propertyFields=[
            field('Endereço e número',input('address',item?.address||'','text',{maxlength:140}),true),
            registerField('Bairro','neighborhood',80),
            field('Área (m²)',el('input',{name:'area',value:areaValue,type:'text',maxlength:13,inputmode:'decimal',pattern:'[0-9]{1,9}([.,][0-9]{1,2})?'}))
        ];
        const popup=formModal((item?'Editar ':'Cadastrar ')+name,[
            preview,
            field(vehicle?'Nome de identificação':'Nome do imóvel',input('name',item?.name||'','text',{required:true,maxlength:100}),true),
            field('Tipo',type),
            field('Data da aquisição',input('acquired_on',item?.acquired_on||'','date',{max:today()})),
            el('h3',{class:'aerp-wide aerp-asset-form-title'},vehicle?'Dados do veículo':'Localização e área'),
            ...(vehicle?vehicleFields:[]),
            item?.jurisdiction&&!item.uf?el('p',{class:'aerp-wide aerp-asset-legacy'},'Localização anterior: '+item.jurisdiction):null,
            field('UF',uf),field('Município',city),
            ...(!vehicle?propertyFields:[]),
            field('Referência interna · opcional',input('reference',item?.reference||'','text',{maxlength:75}),true)
        ],v=>{
            const payload={area:'assets',name:v.name.trim(),asset_type:v.asset_type,uf:v.uf,municipality_id:v.municipality_id,
                reference:v.reference.trim(),acquired_on:v.acquired_on,...(item?{version:item.version}:{kind})};
            if(vehicle)Object.assign(payload,{make:v.make.trim(),model:v.model.trim(),plate:v.plate.toUpperCase().replace('-',''),
                manufacture_year:optionalInt(v.manufacture_year),model_year:optionalInt(v.model_year),odometer_km:optionalInt(v.odometer_km)});
            else {
                const [square='0',fraction='']=v.area.replace(',','.').split('.');
                const area=v.area===''?null:Number(square)*100+Number(fraction.padEnd(2,'0'));
                Object.assign(payload,{address:v.address.trim(),neighborhood:v.neighborhood.trim(),area_centisqm:area});
            }
            return api(endpoint+(item?'/'+item.id:''),item?'PUT':'POST',payload);
        },{wide:true,refresh:false,onSuccess:done});
        popup.dialog.classList.add('aerp-register-dialog','aerp-asset-dialog','is-'+kind);
        return popup;
    }
    function assetFacts(record){
        const items=record.kind==='vehicle'?[
            ['Marca e modelo',[record.make,record.model].filter(Boolean).join(' ')],
            ['Fabricação / modelo',[record.manufacture_year,record.model_year].filter(Boolean).join(' / ')],
            ['Placa',record.plate],['Quilometragem',typeof record.odometer_km==='number'?record.odometer_km.toLocaleString('pt-BR')+' km':'']
        ]:[
            ['Endereço',record.address],['Bairro',record.neighborhood],
            ['Área',record.area_centisqm?(record.area_centisqm/100).toLocaleString('pt-BR',{maximumFractionDigits:2})+' m²':'']
        ];
        items.push(['Aquisição',record.acquired_on?date(record.acquired_on):''],['Referência interna',record.reference]);
        const fields=items.filter(([,value])=>value!==undefined&&value!=='');
        return fields.length?el('dl',{class:'aerp-asset-facts'},...fields.map(([label,value])=>el('div',{},el('dt',{},label),el('dd',{},value)))):null;
    }
    const date=value=>String(value||'').slice(0,10).split('-').reverse().join('/');
    let epoch=0;
    function dispose(){epoch++;}
    const canEdit=area=>can('finance_manage')&&(area!=='people'||can('payroll_manage'))&&(area!=='contracts'||can('contracts_manage'));
    async function edit(kind,item,done){
        if(areaFor(kind)==='assets')return editAsset(kind,item,done);
        const employee=kind==='employee',contract=kind==='contract',area=areaFor(kind);
        const stamp=epoch;
        let cboField=null;
        if(employee){
            const codes=await cboOccupations();if(stamp!==epoch)return;
            const listId='aerp-cbo-'+crypto.randomUUID(),code=input('cbo_code',item?.cbo_code||'','text',{maxlength:6,inputmode:'numeric',pattern:'[0-9]{6}',list:listId,placeholder:'Código ou escolha uma ocupação'});
            const description=el('span',{class:'aerp-cbo-description',role:'status'},codes[code.value]||'');
            const choices=el('datalist',{id:listId},Object.entries(codes).map(([value,label])=>el('option',{value},label)));
            code.addEventListener('input',()=>{const valid=code.value===''||Object.hasOwn(codes,code.value);code.setCustomValidity(valid?'':'Selecione um código existente na tabela de CBO.');description.textContent=codes[code.value]||'';});
            cboField=field('CBO · cargo no eSocial',el('div',{class:'aerp-cbo-field'},code,choices,description),true);
        }
        const contractFields=contract?[
            field('Tipo',select('contract_type',contractTypes,item?.contract_type||'other')),
            field('Outra parte',input('counterparty',item?.counterparty||'','text',{required:true,maxlength:100}),true),
            field('Início da vigência',input('starts_on',item?.starts_on||today(),'date',{required:true})),
            field('Fim da vigência · opcional',input('ends_on',item?.ends_on||'','date')),
            field('Referência interna',input('reference',item?.reference||'','text',{maxlength:75}),true),
            field('Observação · opcional',input('notes',item?.notes||'','text',{maxlength:500}),true)
        ]:[];
        const name=field('Nome completo',input('name',item?.name||'','text',{required:true,maxlength:100}),true);
        const block=(heading,...fields)=>el('section',{class:'aerp-wide aerp-employee-form-section'},el('h3',{},heading),el('div',{class:'aerp-fields'},...fields));
        const sections=employee?[
            block('Identificação',name,
                field('Matrícula interna',input('employee_reference',item?.employee_reference||'','text',{maxlength:40})),
                field('Departamento',input('department',item?.department||'','text',{maxlength:80}))),
            block('Vínculo e remuneração',
                field('Cargo',input('job_title',item?.job_title||'','text',{required:true,maxlength:100}),true),
                cboField,
                field('Tipo de vínculo',select('employment_type',employmentTypes,item?.employment_type||'')),
                field('Admissão',input('started_on',item?.started_on||today(),'date',{required:true,max:today()})),
                field('Salário base (R$)',input('salary',item?(item.salary_cents/100).toFixed(2):'','text',{required:true,inputmode:'decimal'})))
        ]:[
            block('Partes e tipo',field('Nome do contrato',input('name',item?.name||'','text',{required:true,maxlength:100}),true),contractFields[0],contractFields[1]),
            block('Vigência',contractFields[2],contractFields[3]),
            el('details',{class:'aerp-wide aerp-contract-extra',open:Boolean(item?.reference||item?.notes)},el('summary',{},'Referência e observação'),
                el('div',{class:'aerp-fields'},contractFields[4],contractFields[5]))
        ];
        const popup=formModal(item?'Editar '+titles[kind].toLowerCase():'Cadastrar '+titles[kind].toLowerCase(),sections,v=>api(endpoint+(item?'/'+item.id:''),item?'PUT':'POST',{
            area,name:v.name.trim(),...(item?{version:item.version}:{kind}),
            ...(employee?{job_title:v.job_title.trim(),salary_cents:cents(v.salary),started_on:v.started_on,department:v.department.trim(),employment_type:v.employment_type,employee_reference:v.employee_reference.trim(),cbo_code:v.cbo_code.trim()}:{contract_type:v.contract_type,counterparty:v.counterparty.trim(),reference:v.reference.trim(),starts_on:v.starts_on,ends_on:v.ends_on,notes:v.notes.trim()})
        }),{refresh:false,onSuccess:done});
        popup.dialog.classList.add('aerp-register-dialog','is-'+kind);
        return popup;
    }
    async function schedule(item,done){
        const stamp=epoch,area=areaFor(item.kind);
        const [expenses,income,centers]=await Promise.all([
            api('finance/categories?direction=expense&per_page=100'),
            area==='assets'?api('finance/categories?direction=income&per_page=100'):Promise.resolve({items:[]}),
            api('finance/centers?per_page=100')
        ]);
        if(stamp!==epoch)return;
        const kinds=item.kind==='employee'?['salary','bonus']:['rent_in','rent_out',item.kind==='property'?'iptu':'ipva','maintenance'];
        const type=select('event_kind',kinds.map(k=>[k,events[k][0]]));
        const category=select('category_id',[]),costCenter=select('cost_center_id',[[0,'Selecione um centro'],...centers.items.map(c=>[c.id,c.name])]);
        category.required=true;costCenter.required=true;costCenter.options[0].value='';
        const reference=input('reference_key','','text',{maxlength:32,pattern:'[A-Za-z0-9_\\-]{1,32}'});
        const refField=field('Referência do lançamento',reference,true);
        const amount=input('amount',item.salary_cents?(item.salary_cents/100).toFixed(2):'','text',{required:true,inputmode:'decimal'});
        const first=input('due_on',today(),'date',{required:true});
        const dueField=field('Vencimento',first);
        const split=input('installment_count','1','number',{min:1,max:12,step:1,required:true});
        const splitField=field('Parcelas mensais do imposto',split);
        const plan=el('div',{class:'aerp-wide aerp-asset-schedule'});
        const guide=el('div',{class:'aerp-wide aerp-setup-actions'});
        function drawPlan(){
            plan.replaceChildren();
            if(split.disabled||Number(split.value)<2)return;
            try{
                const count=integer(split.value),total=cents(amount.value);
                if(count>12||count>total||!first.value)return;
                const [year,month,day]=first.value.split('-').map(Number);
                plan.append(el('h3',{},'Confira os valores e vencimentos da guia.'));
                for(let i=0;i<count;i++){
                    const last=new Date(Date.UTC(year,month+i,0)).getUTCDate();
                    const due=new Date(Date.UTC(year,month+i-1,Math.min(last,day))).toISOString().slice(0,10);
                    const value=Math.floor(total/count)+(i<total%count?1:0);
                    plan.append(el('div',{},el('strong',{},'Parcela '+(i+1)),
                        field('Vencimento',input('tax_due_'+i,due,'date',{required:true})),
                        field('Valor (R$)',input('tax_amount_'+i,(value/100).toFixed(2),'text',{required:true,inputmode:'decimal'}))
                    ));
                }
            }catch(_){plan.replaceChildren();}
        }
        [split,first,amount].forEach(control=>control.addEventListener('change',drawPlan));
        function sync(){
            const options=(events[type.value][1]==='income'?income:expenses).items;
            category.replaceChildren(el('option',{value:''},'Selecione a operação'),...options.map(c=>el('option',{value:c.id},c.name)));
            refField.hidden=!['maintenance','bonus'].includes(type.value);reference.required=!refField.hidden;
            if(type.value==='bonus'&&!reference.value)reference.value='BON-'+today();
            if(type.value==='bonus')amount.value='';
            else if(type.value==='salary')amount.value=(item.salary_cents/100).toFixed(2);
            splitField.hidden=!['iptu','ipva'].includes(type.value);split.disabled=splitField.hidden;
            drawPlan();
            guide.replaceChildren();
            if(!options.length)guide.append(pageLink('Cadastrar operação financeira','financial_categories'));
            if(!centers.items.length)guide.append(pageLink('Cadastrar centro de custo','financial_centers'));
        }
        type.addEventListener('change',sync);sync();
        const popup=formModal(area==='people'?'Registrar remuneração':'Registrar vencimento',[
            el('div',{class:'aerp-wide aerp-register-context'},icon(area==='people'?'customers':'company'),el('strong',{},item.name)),
            field('Tipo de lançamento',type,true),guide,field('Valor do título (R$)',amount),
            field('Competência',input('competence_on',today(),'date',{required:true})),dueField,splitField,plan,
            field('Operação financeira',category),field('Centro de custo',costCenter),refField
        ],v=>{
            const key=['maintenance','bonus'].includes(v.event_kind)?v.reference_key:v.competence_on.slice(0,['iptu','ipva'].includes(v.event_kind)?4:7);
            const count=integer(v.installment_count??1);
            const payment=count>1?{installments:Array.from({length:count},(_,i)=>({due_on:v['tax_due_'+i],amount_cents:cents(v['tax_amount_'+i])}))}:{due_on:v.due_on};
            return api(endpoint+'/'+item.id+'/title','POST',{area,version:item.version,event_kind:v.event_kind,reference_key:key,amount_cents:cents(v.amount),competence_on:v.competence_on,...payment,category_id:integer(v.category_id),cost_center_id:integer(v.cost_center_id)});
        },{refresh:false,submitLabel:'Criar título e vencimento',onSuccess:done});
        popup.dialog.classList.add('aerp-register-dialog','is-'+item.kind);
        return popup;
    }
    async function detail(item,after){
        const stamp=epoch,area=areaFor(item.kind),body=el('div',{class:'aerp-register-detail'},skeleton()),popup=modal(item.name,body,true);
        popup.dialog.classList.add('aerp-register-dialog','is-'+item.kind);
        if(area==='assets')popup.dialog.classList.add('aerp-asset-dialog');
        let sequence=0;
        const employee=area==='people';
        const historyState=row=>row.status!=='active'?'Cancelado':row.settled_cents>=row.total_cents?'Quitado':row.due_on.slice(0,10)<today()?'Em atraso':'Em aberto';
        const employeeOverview=record=>el('section',{class:'aerp-employee-overview'},
            el('div',{class:'aerp-employee-identity'},portrait(record),el('div',{},el('strong',{},record.job_title),el('span',{},[record.department,employmentLabel(record)].filter(Boolean).join(' · '))),
                el('span',{class:'aerp-employee-status'},record.status==='active'?'Cadastro ativo':'Cadastro arquivado')),
            el('dl',{class:'aerp-employee-facts'},...[
                ['Admissão',date(record.started_on)],['Salário base',money(record.salary_cents)],
                ['Matrícula interna',record.employee_reference],['CBO',record.cbo_code?record.cbo_code+' · '+record.cbo_title:'']
            ].filter(([,value])=>value).map(([label,value])=>el('div',{},el('dt',{},label),el('dd',{},value)))));
        async function load(page=1){
            const run=++sequence;
            try {
                const data=await api(endpoint+'/'+item.id+'?'+new URLSearchParams({area,page,per_page:15}));
                if(stamp!==epoch||sequence!==run||!popup.dialog.open)return;
                const record=data.record;
                popup.dialog.querySelector('.aerp-dialog-head h2').textContent=record.name;
                const archive=record.status==='active'?'Arquivar cadastro':'Restaurar cadastro';
                const isContract=area==='contracts',asset=area==='assets';
                const contractBanner=isContract?el('section',{class:'aerp-contract-banner','data-tone':contractTone(record)},
                    portrait(record),el('div',{},el('span',{},'Parte contratante'),el('strong',{},record.counterparty),
                        record.reference?el('span',{},record.reference):null),contractPill(record)):null;
                const contractLedger=isContract?linkedTitles(data.events.items):null;
                body.replaceChildren(...[
                    employee?employeeOverview(record):isContract?contractBanner:el('div',{class:asset?'aerp-asset-preview':'aerp-register-banner'},portrait(record),el('div',{},el('strong',{},asset?assetLabel(record):record.job_title||record.counterparty),el('span',{},asset?record.jurisdiction:record.started_on?'Admissão em '+date(record.started_on):record.reference)),record.salary_cents?el('strong',{},money(record.salary_cents)):isContract?el('span',{class:'aerp-pill'},contractState(record)):null),
                    asset?assetFacts(record):null,
                    isContract?el('dl',{class:'aerp-contract-facts'},el('div',{},el('dt',{},'Vigência'),el('dd',{},date(record.starts_on)+(record.ends_on?' a '+date(record.ends_on):' em diante'))),el('div',{},el('dt',{},'Tipo'),el('dd',{},contractTypes.find(([key])=>key===record.contract_type)?.[1]||'Outro')),record.notes?el('div',{},el('dt',{},'Observação'),el('dd',{},record.notes)):null):null,
                    canEdit(area)&&record.status==='active'?el('div',{class:'aerp-row-actions'},!isContract?button([icon('plus'),area==='people'?'Registrar remuneração':'Registrar vencimento'],()=>schedule(record,()=>load()),'is-primary'):null,button('Editar cadastro',()=>edit(record.kind,record,()=>{after();load();}))):null,
                    !isContract?el('h3',{},area==='people'?'Salários e bonificações':record.kind==='vehicle'?'IPVA, manutenção e locações':'Aluguéis, IPTU e manutenção'):null,
                    !isContract?table(['Lançamento','Referência','Vencimento','Valor','Situação',''],data.events.items.map(row=>[events[row.event_kind][0],row.reference_key,date(row.due_on),money(row.total_cents),employee?el('span',{class:'aerp-payroll-state','data-tone':historyState(row)==='Quitado'?'paid':historyState(row)==='Em atraso'?'late':historyState(row)==='Cancelado'?'closed':'open'},historyState(row)):historyState(row),button('Abrir título',()=>ui.titleDetail(row.title_id),'is-small')])):null,
                    contractLedger,
                    data.events.total>15?paging(data.events,load):null,
                    isContract?el('div',{class:'aerp-contract-files'},skeleton()):null,
                    canEdit(area)?el('div',{class:'aerp-instrument-footer'},button(archive,()=>formModal(archive,[el('p',{class:'aerp-wide'},isContract?'Os documentos e o cadastro ficam disponíveis no arquivo.':'Os títulos já registrados ficam disponíveis no Financeiro.')],()=>api(endpoint+'/'+record.id+'/archive','POST',{area,version:record.version,archived:record.status==='active'}),{refresh:false,onSuccess:()=>{popup.close();after();}}),'is-small')):null
                ].filter(Boolean));
                if(isContract){
                    const slot=body.querySelector('.aerp-contract-files');
                    ui.attachments('contract',record.id,canEdit(area)&&record.status==='active').then(files=>{if(stamp===epoch&&sequence===run&&popup.dialog.open)slot.replaceChildren(files);}).catch(error=>{if(stamp===epoch&&sequence===run&&popup.dialog.open)slot.replaceChildren(el('p',{role:'alert'},error.message));});
                }
                window.AERP_MOTION?.enter(body);
            }catch(e){if(stamp===epoch&&sequence===run&&popup.dialog.open)body.replaceChildren(el('p',{role:'alert'},e.message),button('Tentar novamente',()=>load(page)));}
        }
        await load();
    }
    function linkedTitles(items){
        const headers=['Descrição','Tipo','Competência','Valor','Situação',''];
        const section=el('section',{class:'aerp-contract-ledger'},el('h3',{},'Títulos vinculados'));
        if(!items.length){
            section.append(el('p',{class:'aerp-contract-empty'},'Nenhum título vinculado.'));
            return section;
        }
        const grid=table(headers,items.map(row=>[
            row.label,row.direction==='income'?'A receber':'A pagar',date(row.competence_on),money(row.total_cents),
            row.status!=='active'?'Cancelado':row.settled_cents>=row.total_cents?'Quitado':'Em aberto',
            button('Abrir título',()=>ui.titleDetail(row.title_id),'is-small')
        ]));
        grid.querySelectorAll('tbody tr').forEach(row=>{
            [...row.cells].forEach((cell,index)=>{cell.dataset.label=headers[index]||'';});
        });
        section.append(grid);
        return section;
    }

    function contractTone(record){
        if(record.status!=='active')return 'archived';
        if(record.ends_on&&String(record.ends_on).slice(0,10)<today())return 'ended';
        if(record.ends_on&&String(record.ends_on).slice(0,10)<=today(new Date(Date.now()+30*86400000)))return 'due';
        if(record.starts_on&&String(record.starts_on).slice(0,10)>today())return 'scheduled';
        return 'active';
    }
    function contractPill(record){
        return el('span',{class:'aerp-contract-pill','data-tone':contractTone(record)},contractState(record));
    }
    async function render(area){
        const stamp=epoch,people=area==='people',contracts=area==='contracts',result=el('div',{class:'aerp-register-page is-'+area},skeleton());
        let archived=false,sequence=0,layout='grid',query='',pending=null;
        const search=input('contract_search','','search',{placeholder:'Buscar contrato pelo nome','aria-label':'Buscar contrato pelo nome',maxlength:100});
        const list=el('div',{class:'aerp-contract-workspace-results'});
        const viewControls=el('div',{class:'aerp-contract-view-controls',role:'group','aria-label':'Visualização dos contratos'});
        for(const [view,label,symbol] of [['grid','Grade','dashboard'],['list','Lista','orders']]){
            const control=button([icon(symbol),label],()=>{
                layout=view;list.dataset.layout=view;
                viewControls.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===control)));
            },'is-small',{'aria-pressed':String(view===layout)});
            viewControls.append(control);
        }
        const form=el('form',{class:'aerp-contract-toolbar'},el('div',{class:'aerp-contract-search'},icon('search'),search,
            el('button',{type:'submit',class:'aerp-button is-small'},'Buscar')),viewControls);
        form.addEventListener('submit',event=>{event.preventDefault();query=search.value.trim();load();});
        if(contracts)result.replaceChildren(form,list);
        const toggle=button('Arquivados',()=>{archived=!archived;toggle.textContent=archived?'Ver ativos':'Arquivados';return load();});
        ui.getActions().append(toggle);
        if(canEdit(area)){
            const kinds=people?['employee']:contracts?['contract']:['property','vehicle'];
            for(const kind of kinds)ui.getActions().append(button([icon('plus'),'Cadastrar '+titles[kind].toLowerCase()],()=>edit(kind,null,()=>load()),'is-primary'));
        }
        async function load(page=1){
            const run=++sequence;
            const params=new URLSearchParams({area,status:archived?'archived':'active',page,per_page:15});
            if(contracts&&query)params.set('search',query);
            pending?.abort();const request=new AbortController();pending=request;
            if(contracts)list.setAttribute('aria-busy','true');
            let data;
            try{data=await api(endpoint+'?'+params,'GET',undefined,false,{signal:request.signal});}
            catch(error){
                if(!contracts)throw error;
                if(stamp===epoch&&run===sequence&&error.name!=='AbortError')list.replaceChildren(el('p',{role:'alert'},error.message));
                return;
            }finally{if(run===sequence&&contracts)list.removeAttribute('aria-busy');}
            if(stamp!==epoch||run!==sequence)return;
            if(contracts){
                list.dataset.layout=layout;
                const tiles=data.items.map(item=>{
                    const dates=item.starts_on?date(item.starts_on)+(item.ends_on?' a '+date(item.ends_on):' · sem data final'):'Vigência não informada';
                    return button([el('span',{class:'aerp-contract-folder','aria-hidden':'true'},icon('archive')),
                        el('span',{class:'aerp-contract-name'},el('strong',{},item.name),el('span',{},item.counterparty||'')),
                        el('span',{class:'aerp-contract-date'},dates),contractPill(item),icon('next')],()=>detail(item,()=>load(page)),'aerp-contract-drive-tile');
                });
                list.replaceChildren(data.items.length?el('div',{class:'aerp-contract-drive-items'},tiles):
                    ui.empty(query?'Nenhum contrato encontrado.':archived?'Nenhum contrato arquivado.':'Seus contratos, organizados',query?'Tente outro nome.':'Reúna vigências, documentos e lançamentos vinculados.',!archived&&canEdit(area)?button([icon('plus'),'Cadastrar contrato'],()=>edit('contract',null,()=>load()),'is-primary'):null),
                    paging(data,load));
                window.AERP_MOTION?.stagger(tiles,{step:30,duration:190});
                return;
            }
            result.replaceChildren(
                data.items.length?el('div',{class:'aerp-register-grid'},...data.items.map(item=>button(el('span',{class:'aerp-register-tile is-'+item.kind},
                    portrait(item),
                    el('span',{},el('strong',{},item.name),el('span',{},people?[item.job_title,item.department].filter(Boolean).join(' · '):contracts?item.counterparty:assetLabel(item)+' · '+item.jurisdiction)),
                    el('span',{class:'aerp-register-tile-tail'},item.salary_cents?money(item.salary_cents):contracts?contractPill(item):'',icon('next'))),()=>detail(item,()=>load(page)),'aerp-register-button'))):
                    ui.empty(archived?'Nenhum cadastro arquivado.':people?'Sua equipe começa aqui':'Seu patrimônio em um só lugar',people?'Cadastre os funcionários para acompanhar salários e bonificações.':'Cadastre imóveis e veículos para acompanhar despesas e vencimentos.',!archived&&canEdit(area)?el('div',{class:'aerp-empty-actions'},...(people?['employee']:['property','vehicle']).map(kind=>button([icon('plus'),'Cadastrar '+titles[kind].toLowerCase()],()=>edit(kind,null,()=>load()),'is-primary'))):null),
                paging(data,load)
            );
        }
        await load();return result;
    }
    return {render,dispose};
};
