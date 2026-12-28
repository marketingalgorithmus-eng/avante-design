/* Business-group presentation. Server responses authorize every source independently. */
(() => {
    'use strict';
    window.AERP_GROUPS = ui => {
        const {api,el,button,input,field,select,icon,money,modal,formModal,toast,enterCompany,open,companyBadge,directory,addCompany,assets} = ui;
        let epoch=0;
        let financialModule=null;
        const selectedCompanies=new Map(),bankSeeds=new Map(),workflowSeeds=new Map();
        async function financialSpace(data,tab,page,request){
            const eligible=data.companies.filter(c=>tab==='centers'?c.can_finance_manage:c.can_finance_read);
            if(!eligible.length){page.append(el('div',{class:'aerp-group-empty'},icon('lock'),el('h2',{},'Nenhuma empresa disponível para esta ação')));return;}
            const previous=selectedCompanies.get(data.id),selected=select('group_company',eligible.map(c=>[c.id,c.name]),eligible.some(c=>c.id===previous)?previous:eligible[0].id);
            const head=el('div',{class:'aerp-group-finance-toolbar'},field(tab==='banking'?'Conta da empresa / CPF':'Empresa responsável',selected,true),el('span',{class:'aerp-group-context-note'},icon('lock'),'Os dados e as permissões seguem a empresa selecionada.'));
            const actions=el('div',{class:'aerp-page-actions'}),container=el('div',{class:'aerp-group-finance-content'});head.append(actions);page.append(head,container);
            let serial=0;
            const load=async()=>{
                const company=Number(selected.value),at=++serial;selectedCompanies.set(data.id,company);financialModule?.dispose();financialModule=null;actions.replaceChildren();container.replaceChildren(ui.financeUI.skeleton('table'));
                const current=()=>request===epoch&&at===serial&&page.isConnected;
                const scopedApi=async(path,method='GET',payload,file=false,options={})=>{
                    if(request!==epoch||at!==serial)throw new DOMException('Contexto alterado.','AbortError');
                    if(!/^(finance\/|contacts(?:[?\/]|$))/.test(path)||path.split('?')[0].includes('..')||path.startsWith('//'))throw new Error('Operação indisponível no grupo.');
                    const writing=method!=='GET';if(writing)selected.disabled=true;
                    try{const result=await api('groups/'+data.id+'/finance/'+company+'/'+path,method,payload,file,options);if(request!==epoch||at!==serial)throw new DOMException('Contexto alterado.','AbortError');return result;}
                    finally{if(writing&&request===epoch&&at===serial)selected.disabled=false;}
                };
                try{
                    const session=await api('groups/'+data.id+'/finance/'+company+'/session');if(request!==epoch||at!==serial)return;
                    if(tab==='centers'){
                        const catalogue=await scopedApi('finance/group-centers');if(request!==epoch||at!==serial)return;
                        const create=(source=null)=>formModal(source?'Compartilhar centro no grupo':'Novo centro de custo do grupo',[
                            source?el('p',{class:'aerp-wide'},source.name):field('Nome',input('name','','text',{required:true,maxlength:100}),true),
                            el('p',{class:'aerp-wide'},'O centro será disponibilizado em todas as empresas do grupo. Os lançamentos anteriores serão preservados.')
                        ],values=>{
                            const sourceCompany=source?Number(source.company_id):company;
                            return api('groups/'+data.id+'/finance/'+sourceCompany+'/finance/group-centers','POST',source?{source_center_id:Number(source.id),group_version:catalogue.version}:{name:values.name.trim(),group_version:catalogue.version});
                        },{refresh:false,submitLabel:source?'Compartilhar centro':'Criar nas empresas',onSuccess:load});
                        actions.append(button([icon('plus'),'Novo centro de custo'],()=>create(),'is-primary'));
                        const codes=new Map();for(const row of catalogue.items){const key=row.consolidation_code||'local:'+row.id;if(!codes.has(key))codes.set(key,[]);codes.get(key).push(row);}
                        const list=el('div',{class:'aerp-group-center-grid'});
                        for(const rows of codes.values()){
                            const first=rows[0],shared=rows.length===catalogue.companies.length;
                            list.append(el('article',{class:'aerp-card aerp-group-center'},el('span',{class:'aerp-cue'},icon('company')),el('h3',{},first.name),el('p',{class:'aerp-muted'},rows.length+' de '+catalogue.companies.length+' empresas'),el('div',{class:'aerp-group-center-companies'},...rows.map(row=>el('span',{class:'aerp-pill'},catalogue.companies.find(c=>Number(c.id)===Number(row.company_id))?.name||'Empresa'))),!shared?button([icon('link'),'Disponibilizar nas empresas'],()=>create(first),'is-small'):el('span',{class:'aerp-pill is-success'},icon('check'),'Disponível no grupo')));
                        }
                        if(!catalogue.items.length)list.append(el('div',{class:'aerp-group-empty'},icon('company'),el('h3',{},'Organize os custos do grupo'),button('Criar primeiro centro',()=>create(),'is-primary')));
                        container.replaceChildren(list);return;
                    }
                    const base=ui.financeUI,localState={session,view:tab==='banking'?'bank_reconciliation':tab==='receivables'?'receivables':'payables',get busy(){return ui.state.busy;},set busy(value){ui.state.busy=value;}};
                    const scopedPicker=(path,query,name,initial,zeroLabel='',value='',format=null)=>base.remotePicker(path,query,name,initial,zeroLabel,value,format,scopedApi);
                    const child={...base,state:localState,api:scopedApi,can:permission=>session.permissions.includes(ui.permissionNames?.[permission]||permission),feature:feature=>session.features.includes(feature==='contacts'?'customers':feature),workspaceState:null,autoRead:null,screens:null,attachments:null,
                        remotePicker:scopedPicker,getActions:()=>actions,navigate:()=>open(data.id,'reports',data.period),pageLink:(label)=>button(label,()=>open(data.id,'reports',data.period),'is-small'),renderView:load,
                        formModal:(label,fields,submit,options={})=>formModal(label,fields,submit,{...options,refresh:false,onSuccess:async result=>{if(options.onSuccess)await options.onSuccess(result);else if(current())await load();}}),
                        openFinanceReport:()=>open(data.id,'reports',data.period),openCategoryReport:()=>open(data.id,'reports',data.period),openStatement:()=>open(data.id,'banking',data.period),openOnBehalf:payment=>{selectedCompanies.set(data.id,payment.payer_company_id);bankSeeds.set(data.id,{id:payment.bank_transaction_id,accountId:payment.account_id});return open(data.id,'banking',data.period);}};
                    financialModule=window.AERP_FINANCE(child);if(tab==='banking'&&bankSeeds.has(data.id)){financialModule.prepareBank(bankSeeds.get(data.id));bankSeeds.delete(data.id);}const node=await financialModule.render();if(!current())return;container.replaceChildren(node);
                    const intent=workflowSeeds.get(data.id);
                    if(intent){workflowSeeds.delete(data.id);if(intent.company!==company){toast('A empresa escolhida não está mais disponível.',true);return;}if(intent.id.startsWith('create.'))await financialModule.titleForm(tab==='receivables'?'income':'expense');}
                }catch(error){workflowSeeds.delete(data.id);if(request===epoch&&at===serial&&error.name!=='AbortError')container.replaceChildren(el('div',{class:'aerp-group-empty',role:'alert'},icon('info'),el('p',{},error.message),button('Tentar novamente',load)));}
            };
            selected.addEventListener('change',()=>{if(ui.state.busy){selected.value=String(selectedCompanies.get(data.id));return;}load();});
            // The page is returned before its lazy contents are observed or painted.
            queueMicrotask(()=>load());
        }

        const observers=new Set();
        const kindLabel=company=>company?.kind==='person'?'Pessoa física · CPF':'Empresa';
        function portrait(company,index,group){
            const mark=companyBadge(company.kind==='person'?{...company.appearance,icon:'customers'}:company.appearance,index);
            if(!Number.isSafeInteger(company.logo_id))return mark;
            const serial=epoch;
            const observer=new IntersectionObserver(async entries=>{
                if(!entries.some(entry=>entry.isIntersecting))return;
                observer.disconnect();observers.delete(observer);
                try{
                    const blob=await api('groups/'+group+'/companies/'+company.id+'/logo','GET',undefined,true);
                    if(serial!==epoch||!mark.isConnected||blob.type!=='image/jpeg')return;
                    const url=URL.createObjectURL(blob),image=el('img',{src:url,alt:'',width:56,height:56,decoding:'async'});
                    const release=()=>URL.revokeObjectURL(url);image.addEventListener('load',release,{once:true});image.addEventListener('error',release,{once:true});
                    mark.replaceChildren(image);
                }catch(_){/* The authorized company can still be opened without a logo. */}
            });
            observers.add(observer);observer.observe(mark);return mark;
        }
        const text=(value)=>String(value??'');
        function checkboxes(items,selected,kind,locked=[]){
            const nodes=items.map(item=>{const control=input(kind+'_'+item.id,'','checkbox',{checked:selected.includes(item.id),disabled:locked.includes(item.id),'data-id':String(item.id)});return {item,control};});
            return {node:el('div',{class:'aerp-group-choices'},...nodes.map(({item,control})=>el('label',{},control,el('span',{},item.name)))),read:()=>nodes.filter(({control})=>control.checked).map(({item})=>item.id)};
        }
        async function editor(option,current=null){
            const options=await api('groups/options/'+option.id);
            const companies=checkboxes(options.companies,current?current.companies.map(c=>c.id):options.companies.map(c=>c.id),'group_company');
            const users=checkboxes(options.users,current?.user_ids||[options.self],'group_user',[options.self]);
            return formModal(current?'Configurar grupo empresarial':'Criar grupo empresarial',[
                field('Nome do grupo',input('name',current?.name||'','text',{required:true,maxlength:120}),true),
                field('Descrição',input('description',current?.description||'','text',{maxlength:400}),true),
                el('fieldset',{class:'aerp-wide aerp-group-fieldset'},el('legend',{},'Empresas vinculadas'),companies.node),
                el('fieldset',{class:'aerp-wide aerp-group-fieldset'},el('legend',{},'Quem pode abrir o grupo'),users.node,el('small',{},'Cada pessoa continua vendo somente os dados permitidos em cada empresa.')),
                current?field('Situação',select('status',[['active','Ativo'],['archived','Arquivar grupo']],'active'),true):null
            ].filter(Boolean),values=>api(current?'groups/'+current.id:'groups',current?'PUT':'POST',{
                ...(current?{version:current.version,status:values.status}:{contract_id:option.id}),name:values.name.trim(),description:values.description.trim(),company_ids:companies.read(),user_ids:users.read()
            }),{wide:true,refresh:false,submitLabel:current?'Salvar alterações':'Criar grupo',onSuccess:result=>result.status==='archived'?open(null):open(result.id)});
        }
        async function choose(data=null){
            data??=await api('groups');const panel=el('section',{class:'aerp-group-page'},el('header',{class:'aerp-group-hero'},el('span',{class:'aerp-group-symbol'},icon('company')),el('div',{},el('small',{},'GRUPOS EMPRESARIAIS'),el('h1',{},'Seu conjunto de empresas'),el('p',{},'Escolha o grupo para acompanhar suas empresas.'))));
            const archived=data.status==='archived',list=el('div',{class:'aerp-group-grid'});
            if(data.archived_available||archived)panel.append(el('nav',{class:'aerp-group-tabs','aria-label':'Situação dos grupos'},button('Ativos',()=>open(null),' '+(!archived?'is-active':'')),button('Arquivados',async()=>{const fresh=await api('groups?status=archived');const next=await choose(fresh);if(panel.isConnected)panel.replaceWith(next);},archived?'is-active':'')));
            data.items.forEach(group=>{
                if(!archived){list.append(button(el('span',{},icon('company'),el('strong',{},group.name),el('small',{},'Abrir grupo'),icon('arrow')),()=>open(group.id),'aerp-group-choice'));return;}
                const contract=data.creation.find(item=>item.id===group.contract_id);
                list.append(el('article',{class:'aerp-group-company'},el('h2',{},group.name),el('p',{class:'aerp-muted'},'Grupo arquivado'),button([icon('undo'),'Restaurar grupo'],()=>formModal('Restaurar grupo',[el('p',{class:'aerp-wide'},group.name),el('p',{class:'aerp-wide'},'As pessoas e empresas vinculadas serão mantidas. Cada acesso continua sujeito às permissões atuais.')],()=>api('groups/'+group.id+'/restore','POST',{version:group.version}),{refresh:false,submitLabel:'Restaurar',success:'Grupo restaurado.',onSuccess:()=>open(group.id)}),'is-primary',{disabled:!contract?.remaining}),!contract?.remaining?el('small',{},'Libere uma vaga de grupo nesta contratação para restaurar.'):null));
            });panel.append(list);
            if(data.creation.some(c=>c.remaining>0))panel.append(button([icon('plus'),'Adicionar empresa'],addCompany,'is-primary'));
            if(!data.items.length)panel.append(el('p',{class:'aerp-group-empty'},archived?'Nenhum grupo arquivado disponível neste acesso.':'Organize as empresas em um grupo para acompanhar o conjunto por aqui.'));
            return panel;
        }
        function noteForm(data,refresh){
            return formModal('Nova solicitação para uma empresa',[
                field('Empresa',select('company_id',data.companies.map(c=>[c.id,c.name])),true),
                field('Solicitação',el('textarea',{name:'text',required:true,maxlength:1000,rows:3}),true)
            ],values=>api('groups/'+data.id+'/notes','POST',{version:data.version,company_id:Number(values.company_id),text:values.text.trim()}),{refresh:false,onSuccess:refresh,submitLabel:'Registrar solicitação'});
        }
        function companyCard(company,index,group){
            const preview=directory().find(c=>c.id===company.id)||company;const f=company.finance;
            const banks=el('div',{class:'aerp-group-banks'});
            if(f)for(const code of f.bank_codes||[]){
                if(!/^[0-9]{3}$/.test(code))continue;
                const image=el('img',{src:assets+'banks/'+code+'.png',alt:'Banco '+code,width:25,height:25,loading:'lazy',decoding:'async'});
                image.addEventListener('error',()=>image.replaceWith(icon('bank')),{once:true});banks.append(image);
            }
            return el('article',{class:'aerp-group-company','data-company-id':String(company.id),'data-entity-kind':preview.kind==='person'?'person':'company'},
                el('header',{},portrait(preview,index,group),el('div',{class:'aerp-group-company-title'},el('span',{class:'aerp-entity-label'},icon(preview.kind==='person'?'customers':'companyBuilding'),kindLabel(preview)),el('h2',{},company.name),f?banks:null)),
                f?el('dl',{class:'aerp-group-company-metrics'},...[
                    ['Saldo no período',f.balance_cents,'balance','bank'],['Entradas',f.income_cents,'income','plus'],['Saídas',f.expense_cents,'expense','arrow']
                ].map(([label,value,tone,symbol])=>el('div',{'data-tone':tone},el('dt',{},icon(symbol),label),el('dd',{},money(value))))):el('p',{class:'aerp-muted'},'Resumo financeiro indisponível neste acesso.'),
                button([el('span',{},'Acessar '+(preview.kind==='person'?'cadastro':'empresa')),icon('arrow')],()=>enterCompany(company.id),'aerp-group-company-enter'));
        }
        async function render(id,tab='overview',range=null){
            const request=++epoch,query=new URLSearchParams(range?{from:range.from,to:range.to}:{});query.set('view',tab);
            const data=await api('groups/'+id+'?'+query);if(request!==epoch)throw new DOMException('Contexto alterado.','AbortError');
            const page=el('section',{class:'aerp-group-page','data-group-id':String(id)});
            page.dataset.groupName=data.name;
            page.lucaCompanies=data.companies.map(({id,name})=>({id,name}));page.lucaPreferredCompany=selectedCompanies.get(data.id);
            const refresh=()=>open(id,tab,data.period);
            const canReport=data.companies.some(company=>company.can_report);page.dataset.groupReports=canReport?'1':'0';
            const tabs=[['overview','Visão do grupo','dashboard'],['companies','Empresas','company'],...(canReport?[['reports','Relatórios','reports']]:[]),['requests','Solicitações','bell']];
            page.append(el('header',{class:'aerp-group-hero'+(['overview','companies'].includes(tab)?'':' is-compact')},el('span',{class:'aerp-group-symbol'},icon('team')),el('div',{},el('small',{},'GRUPO EMPRESARIAL'),el('h1',{},data.name),data.description?el('p',{},data.description):null,el('span',{class:'aerp-group-scope'},icon('companyBuilding'),data.companies.length+' cadastros · '+data.financial_companies+' com resumo financeiro')),data.can_manage?button([icon('settings'),'Configurar'],()=>editor({id:data.contract_id},data),'is-small'):null));

            const from=input('from',data.period.from,'date',{required:true,max:data.period.to}),to=input('to',data.period.to,'date',{required:true});
            const filter=el('form',{class:'aerp-group-period'},field('De',from),field('Até',to),el('button',{class:'aerp-button',type:'submit'},'Atualizar período'));
            filter.addEventListener('submit',event=>{event.preventDefault();if(filter.reportValidity())open(id,tab,{from:from.value,to:to.value});});
            if(tab==='overview'){
                page.append(filter,el('div',{class:'aerp-group-indicators'},...[
                    ['Empresas visíveis',data.companies.length,null,'company'],['Entradas no período',data.financial_companies?data.totals.income_cents:null,'income','arrow'],['Saídas no período',data.financial_companies?data.totals.expense_cents:null,'expense','arrow'],['Saldo no fim do período',data.financial_companies?data.totals.balance_cents:null,'balance','bank']
                ].map(([label,value,tone,symbol],i)=>el('article',{'data-tone':tone||'neutral'},icon(symbol),el('span',{},label),el('strong',{},i===0?value:value===null?'—':money(value))))),el('p',{class:'aerp-group-basis'},data.basis));
                if(data.notes.length)page.append(el('section',{class:'aerp-group-attention'},icon('bell'),el('div',{},el('strong',{},data.notes.length+' '+(data.notes.length===1?'solicitação em aberto':'solicitações em aberto')),el('p',{},'Acompanhe os próximos passos das suas empresas.')),button(['Ver solicitações',icon('arrow')],()=>open(id,'requests',data.period),'is-small')));
            }
            if(tab==='companies')page.append(el('div',{class:'aerp-group-map'},el('span',{class:'aerp-group-map-root'},icon('company'),data.name),el('span',{class:'aerp-group-map-label'},'Empresas vinculadas · agrupamento gerencial'),el('div',{},...data.companies.map(company=>button([icon('company'),company.name,icon('arrow')],()=>enterCompany(company.id),'aerp-group-map-company')))));
            if(['overview','companies'].includes(tab)){
                const search=input('group_search','','search',{placeholder:'Buscar empresa ou cadastro','aria-label':'Buscar empresa ou cadastro'});
                const list=el('div',{class:'aerp-group-grid aerp-group-businesses'});
                const draw=()=>{
                    const normalize=value=>text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
                    const matches=data.companies.filter(company=>normalize(company.name).includes(normalize(search.value.trim())));
                    observers.forEach(observer=>observer.disconnect());observers.clear();
                    list.replaceChildren(...matches.map((company,index)=>companyCard(company,index,id)));
                    if(!matches.length)list.append(el('p',{class:'aerp-group-empty'},'Nenhum cadastro encontrado.'));
                };
                search.addEventListener('input',draw);draw();
                page.append(el('div',{class:'aerp-group-section-head'},el('div',{},el('h2',{},'Seus negócios'),el('span',{class:'aerp-muted'},'Cadastros vinculados a '+data.name)),el('div',{class:'aerp-group-list-actions'},el('label',{class:'aerp-group-search'},icon('search'),search),data.can_manage?button([icon('plus'),'Adicionar empresa'],addCompany,'is-primary'):null)),list);
            }
            if(['banking','payables','receivables','centers'].includes(tab))await financialSpace(data,tab,page,request);
            if(tab==='reports'&&!canReport)page.append(el('div',{class:'aerp-group-empty'},icon('reports'),el('h2',{},'Nenhuma fonte de relatório disponível'),el('p',{},'As consultas aparecem quando seu acesso inclui financeiro e relatórios em uma empresa do grupo.')));
            if(tab==='reports'&&canReport){
                from.removeAttribute('max');
                const type=select('group_report',[['finance_dfc','DFC gerencial · método direto'],['finance_flow','Fluxo previsto e realizado'],['finance_group_centers','Resultado por centro de custo'],['finance_group_center_payments','Pagamentos e recebimentos por centro de custo']],'finance_group_centers');
                const eligible=data.companies.filter(c=>c.can_report),sources=checkboxes(eligible,eligible.slice(0,20).map(c=>c.id),'report_company');
                const selection=el('p',{class:'aerp-group-basis',role:'status'}),updateSelection=()=>selection.textContent=sources.read().length+' de '+eligible.length+' empresas disponíveis selecionadas';sources.node.addEventListener('change',updateSelection);updateSelection();
                const target=el('section',{class:'aerp-card aerp-group-report'}),send=el('button',{type:'submit',class:'aerp-button is-primary'},'Gerar relatório');
                const catalog=el('div',{class:'aerp-group-report-catalog',role:'group','aria-label':'Tipos de relatório'});
                const centerFilter=select('center_code',[[0,'Todos os centros de custo']]);
                const centerLabel=field('Centro de custo',centerFilter,true);
                const syncType=()=>{const byCenter=type.value.startsWith('finance_group_center');centerLabel.hidden=!byCenter;centerFilter.disabled=!byCenter;for(const b of catalog.children)b.setAttribute('aria-pressed',String(b.dataset.type===type.value));};
                for(const [value,label,symbol,tone] of [['finance_group_centers','Resultado por centro de custo','company','violet'],['finance_group_center_payments','Pagamentos por centro de custo','moneyOut','green'],['finance_dfc','DFC gerencial','reports','blue'],['finance_flow','Fluxo de caixa','bank','amber']]){
                    const card=button([el('span',{class:'aerp-cue'},icon(symbol)),el('strong',{},label),el('small',{},value==='finance_group_centers'?'Títulos por competência':value==='finance_group_center_payments'?'Baixas e pagamentos por terceiros':value==='finance_dfc'?'Fechamento e atividades':'Realizado e valores previstos')],()=>{type.value=value;syncType();type.dispatchEvent(new Event('change',{bubbles:true}));},'aerp-group-report-card',{'data-type':value,'data-tone':tone});catalog.append(card);
                }
                const codeSource=data.companies.find(c=>c.can_report);
                const centersData=await api('groups/'+id+'/finance/'+codeSource.id+'/finance/group-centers');if(request!==epoch)throw new DOMException('Contexto alterado.','AbortError');
                const codes=new Map();for(const c of centersData.items)if(c.consolidation_code&&!codes.has(c.consolidation_code))codes.set(c.consolidation_code,c.name);
                centerFilter.replaceChildren(el('option',{value:''},'Todos os centros de custo'),...[...codes].map(([code,name])=>el('option',{value:code},name)));
                type.hidden=true;syncType();page.append(catalog);
                const form=el('form',{class:'aerp-group-report-form'},filter,type,centerLabel,el('fieldset',{class:'aerp-group-fieldset'},el('legend',{},'Empresas · até 20 por consulta'),sources.node),selection,send);
                // Do not nest forms: the shared date controls become a field row here.
                form.replaceChild(el('div',{class:'aerp-group-period'},field('De',from),field('Até',to)),filter);
                let reportSequence=0,reportRead=null;
                const invalidate=()=>{++reportSequence;reportRead?.abort();send.disabled=false;if(target.childNodes.length)target.replaceChildren(el('p',{role:'status'},'Os filtros mudaram. Gere novamente a prévia.'));};form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
                form.addEventListener('submit',async event=>{
                    event.preventDefault();const ids=sources.read();if(!ids.length||ids.length>20){toast('Selecione de 1 a 20 empresas.',true);return;}reportRead?.abort();reportRead=new AbortController();const serial=++reportSequence;send.disabled=true;target.replaceChildren(el('p',{role:'status'},'Preparando o relatório…'));
                    try{const query=new URLSearchParams({type:type.value,from:from.value,to:to.value,company_ids:ids.join(','),...(type.value.startsWith('finance_group_center')&&centerFilter.value?{center_code:centerFilter.value}:{})}).toString(),report=await api('groups/'+id+'/reports?'+query,'GET',undefined,false,{signal:reportRead.signal});if(request!==epoch||serial!==reportSequence||!page.isConnected)return;
                        const table=el('table',{},el('thead',{},el('tr',{},...report.columns.map(c=>el('th',{scope:'col'},c)))),el('tbody',{},...report.rows.map(row=>el('tr',{},...row.map((v,i)=>el('td',{},i>=(report.type==='finance_dfc'?4:2)?money(v):v))))));
                        const download=format=>button([icon('download'),format==='pdf'?'Baixar PDF':'Baixar CSV'],async()=>{const blob=await api('groups/'+id+'/report-export?'+query+'&format='+format+'&snapshot='+encodeURIComponent(report.snapshot),'GET',undefined,true);if(request!==epoch||serial!==reportSequence||!page.isConnected)return;const url=URL.createObjectURL(blob),link=el('a',{href:url,download:'avante-grupo-'+report.type+'.'+format});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);},'is-small');
                        target.replaceChildren(el('div',{class:'aerp-group-section-head'},el('h2',{},report.title),el('div',{class:'aerp-row-actions'},download('pdf'),download('csv'))),el('p',{class:'aerp-group-basis'},report.period.from.split('-').reverse().join('/')+' — '+report.period.to.split('-').reverse().join('/')+' · '+report.sources.length+' empresas incluídas'),el('p',{},report.notes),...(report.cash_position?[el('div',{class:'aerp-group-indicators'},...[['Saldo inicial','opening_cents'],['Saldo final','closing_cents'],['Diferença a conferir','difference_cents']].map(([label,key])=>el('article',{},el('span',{},label),el('strong',{},money(report.cash_position[key])))))]:[]),el('div',{class:'aerp-group-report-quality'},...(report.quality_findings||[]).map(finding=>el('p',{class:'aerp-inline-warning'},icon('info'),finding.company+' · '+finding.message+(Number.isSafeInteger(finding.value_cents)?' '+money(finding.value_cents):finding.count?' ('+finding.count+')':'')))),
                            report.center_totals?el('div',{class:'aerp-group-indicators'},...[['Entradas','income_cents'],['Saídas','expense_cents'],['Resultado','net_cents']].map(([label,key])=>el('article',{},el('span',{},label),el('strong',{},money(report.center_totals[key]))))):null,
                            report.cash_bridge?.length?el('section',{class:'aerp-group-cash-bridge'},el('h3',{},'Composição do fechamento'),...report.cash_bridge.map(line=>el('div',{'data-kind':line.kind},el('span',{},line.label),el('strong',{},money(line.value_cents))))):null,
                            Object.keys(report.activity_components||{}).length?el('div',{class:'aerp-table-wrap'},el('table',{},el('thead',{},el('tr',{},...['Atividade','Recebimentos brutos','Pagamentos brutos','Fluxo líquido'].map(label=>el('th',{scope:'col'},label)))),el('tbody',{},...Object.entries(report.activity_components).map(([label,values])=>el('tr',{},el('td',{},label),el('td',{},money(values.income_cents)),el('td',{},money(values.expense_cents)),el('td',{},money(report.activities[label]))))))):null,
                            ...(report.positions||[]).map(position=>el('details',{class:'aerp-group-company-close'},el('summary',{},'Fechamento · '+position.company),...position.values.map(line=>el('div',{},el('span',{},line.label),el('strong',{},money(line.value_cents)))))),el('div',{class:'aerp-table-wrap'},table));
                    }catch(error){if(request===epoch&&serial===reportSequence&&error.name!=='AbortError')target.replaceChildren(el('p',{role:'alert'},error.message));}finally{if(serial===reportSequence)send.disabled=false;}
                });
                page.append(form,target);
            }
            if(tab==='requests'){
                page.append(el('div',{class:'aerp-group-section-head'},el('h2',{},'Solicitações entre empresas'),data.can_manage&&data.companies.length?button([icon('plus'),'Nova solicitação'],()=>noteForm(data,refresh),'is-primary'):null));
                const list=el('div',{class:'aerp-group-requests'});data.notes.forEach(note=>list.append(el('article',{},el('span',{class:'aerp-pill'},data.companies.find(c=>c.id===note.company_id)?.name||'Empresa'),el('p',{},note.text),data.can_manage?button([icon('check'),'Concluir'],async()=>{await api('groups/'+id+'/done','POST',{version:data.version,note_id:note.id,note_version:note.version});toast('Solicitação concluída.');return refresh();},'is-small is-positive'):null)));
                if(!data.notes.length)list.append(el('div',{class:'aerp-group-empty'},icon('check'),el('h3',{},'Solicitações em dia'),el('p',{},'As próximas solicitações das empresas disponíveis aparecem aqui.')));page.append(list);
            }
            if(!data.companies.length)page.append(el('p',{class:'aerp-group-empty'},'Nenhuma empresa disponível neste grupo para seu acesso.'));
            page.append(el('footer',{class:'aerp-group-footer'},'Valores gerenciais. O grupo preserva os registros e as permissões de cada empresa.'));
            return page;
        }
        return {render,choose,create:editor,openWorkflow(group,company,id){if(!['create.payable','create.receivable','view.payables','view.receivables'].includes(id))return;selectedCompanies.set(group,company);workflowSeeds.set(group,{company,id});return open(group,id.endsWith('receivable')||id.endsWith('receivables')?'receivables':'payables');},dispose(){++epoch;financialModule?.dispose();financialModule=null;observers.forEach(observer=>observer.disconnect());observers.clear();}};
    };
})();
