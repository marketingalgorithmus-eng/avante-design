/* Recorded investments and consortium contracts. The server owns every balance. */
window.AERP_INVESTMENTS=function(ui){
    'use strict';
    const {api,el,button,input,field,select,icon,money,cents,integer,can,modal,formModal,table,paging,skeleton,toast}=ui;
    const today=ui.today,day=v=>String(v||'').slice(0,10).split('-').reverse().join('/');
    const labels={deposit:'Aporte',withdrawal:'Resgate',yield:'Rendimento',iof:'IOF',irrf:'IRRF',reversal:'Estorno'};
    let epoch=0;
    const section=(title,...content)=>el('section',{class:'aerp-investment-section'},el('h3',{},title),...content);
    const metric=(label,value)=>el('div',{class:'aerp-investment-metric'},el('span',{},label),el('strong',{},money(value)));
    const responsiveTable=(headers,rows,name)=>{const node=table(headers,rows);node.classList.add('is-responsive-list',name);node.querySelectorAll('tbody tr').forEach(row=>[...row.children].forEach((cell,index)=>{if(!cell.hasAttribute('colspan'))cell.dataset.label=headers[index]||'Ações';}));return node;};
    function dispose(){++epoch;}
    function setupGuide(title,{operation,center,bank,detail}){
        return modal(title,el('div',{class:'aerp-setup-actions'},
            detail?el('p',{},detail):null,
            operation?el('section',{},el('h3',{},'Operação financeira'),el('p',{},operation),ui.pageLink('Abrir operações financeiras','financial_categories')):null,
            center?el('section',{},el('h3',{},'Centro de custo'),el('p',{},'Cadastre um centro para identificar a área que responde por estes valores.'),ui.pageLink('Abrir centros de custo','financial_centers')):null,
            bank?el('section',{},el('h3',{},'Conta bancária'),el('p',{},'Cadastre a conta própria da empresa que receberá os resgates.'),ui.pageLink('Abrir contas e bancos','financial_accounts')):null));
    }
    async function createInvestment(done){
        const at=epoch,result=await api('finance/accounts?kind=bank&active=1&per_page=100');if(at!==epoch)return;
        const own=result.items.filter(a=>!a.investment_id);
        if(!own.length)return setupGuide('Vincule um banco à aplicação',{bank:true});
        return formModal('Criar conta de aplicação',[
            field('Nome da aplicação',input('name','','text',{required:true,maxlength:100}),true),
            field('Banco de aporte e resgate',ui.accountSelect('bank_account_id',own.map(a=>({...a,name:a.name+(a.shared?' · compartilhada':'')}))),true),
            field('Data de abertura',input('opened_on',today(),'date',{required:true,max:today()})),
            field('Classificação de caixa revisada',select('cash_equivalent',[['','Selecione a classificação'],['0','Investimento fora dos equivalentes de caixa'],['1','Equivalente de caixa']]),true),
        ],v=>{if(!['0','1'].includes(v.cash_equivalent))throw Error('Selecione a classificação de caixa revisada.');return api('finance/investments','POST',{name:v.name.trim(),bank_account_id:integer(v.bank_account_id),opened_on:v.opened_on,cash_equivalent:v.cash_equivalent==='1'});},{refresh:false,submitLabel:'Criar aplicação',onSuccess:done});
    }
    async function movement(item,kind,done){
        const outgoing=['iof','irrf'].includes(kind),classified=['yield','iof','irrf'].includes(kind),at=epoch;
        const [cats,centers]=classified?await Promise.all([api('finance/categories?direction='+(outgoing?'expense':'income')+'&per_page=100'),api('finance/centers?per_page=100')]):[{items:[]},{items:[]}];
        if(at!==epoch)return;
        const allowedDre=kind==='yield'?['financial_income']:['financial_expense','excluded','tax'];
        const choices=cats.items.filter(c=>allowedDre.includes(c.dre_group)&&c.dfc_group!=='unclassified');
        if(classified&&(!choices.length||!centers.items.length))return setupGuide('Prepare a classificação do movimento',{operation:!choices.length&&(kind==='yield'?'Escolha uma receita classificada como Receita financeira na DRE e revise a classificação na DFC.':'Escolha uma despesa com classificação DRE e DFC revisada para o imposto.'),center:!centers.items.length});
        const source=kind==='deposit'?item.bank.name:item.account.name,target=kind==='withdrawal'?item.bank.name:item.account.name;
        const limit=kind==='yield'?{}:{max:(Math.max(0,item.balance_cents)/100).toFixed(2)};
        const popup=formModal(labels[kind]+' · '+item.account.name,[
            el('div',{class:'aerp-wide aerp-investment-path'},el('span',{},classified?item.account.name:source),icon(kind==='withdrawal'?'arrow':'plus'),el('strong',{},classified?labels[kind]:target)),
            field('Valor (R$)',input('amount','','text',{required:true,inputmode:'decimal',...limit})),
            field('Data do movimento',input('posted_on',today(),'date',{required:true,max:today(),min:dayISO(item.account.opening_on)})),
            ...(classified?[field('Operação financeira',select('category_id',choices.map(c=>[c.id,c.name])),true),field('Centro de custo',select('cost_center_id',centers.items.map(c=>[c.id,c.name])),true)]:[]),
        ],v=>api('finance/investments/'+item.id+'/movements','POST',{version:item.version,kind,amount_cents:cents(v.amount),posted_on:v.posted_on,...(classified?{category_id:integer(v.category_id),cost_center_id:integer(v.cost_center_id)}:{})}),{refresh:false,submitLabel:'Registrar '+labels[kind].toLowerCase(),onSuccess:done});
        popup.dialog.classList.add('aerp-investment-dialog');return popup;
    }
    const dayISO=value=>String(value||'').slice(0,10);
    async function investmentDetail(id){
        const at=epoch,content=el('div',{class:'aerp-investment-detail'},skeleton()),popup=modal('Aplicação financeira',content,true);let seq=0;
        popup.dialog.classList.add('aerp-investment-dialog');
        async function load(page=1){const n=++seq;try{
            const item=await api('finance/investments/'+id+'?'+new URLSearchParams({page,per_page:20}));if(at!==epoch||n!==seq||!popup.dialog.open)return;
            const writable=can('finance_manage')&&item.status==='active';
            const reverse=event=>formModal('Estornar '+labels[event.kind].toLowerCase(),[
                el('p',{class:'aerp-wide'},money(event.amount_cents)+' · '+day(event.posted_on)),
                field('Data do estorno',input('posted_on',today(),'date',{required:true,max:today(),min:dayISO(event.posted_on)})),
            ],v=>api('finance/investments/'+id+'/reverse','POST',{version:item.version,event_id:event.id,posted_on:v.posted_on}),{refresh:false,submitLabel:'Confirmar estorno',onSuccess:()=>load(page)});
            content.replaceChildren(...[
                el('section',{class:'aerp-investment-hero'},el('div',{},el('span',{},'Saldo registrado'),el('h2',{},money(item.balance_cents)),el('strong',{},item.account.name)),el('div',{class:'aerp-investment-bank'},item.bank.bank_code?el('img',{src:ui.bankLogo(item.bank.bank_code),alt:'',width:40,height:40}):icon('bank'),el('span',{},'Banco vinculado',el('strong',{},item.bank.name)))),
                ...(writable?[el('div',{class:'aerp-investment-actions'},...['deposit','withdrawal','yield','iof','irrf'].map(kind=>button([icon(kind==='deposit'?'plus':kind==='withdrawal'?'arrow':'cash'),labels[kind]],()=>movement(item,kind,()=>load()),kind==='deposit'?'is-primary':kind==='withdrawal'?'':'is-small')))]:[]),
                el('div',{class:'aerp-investment-history-title'},el('h3',{},'Movimentações'),ui.feature?.('reports')&&can('report_read')?button([icon('chart'),'Extrato'],()=>{popup.close();ui.openStatement(item.account_id);},'is-small'):null),
                responsiveTable(['Data','Movimento','Valor','Situação',''],item.history.items.map(event=>[day(event.posted_on),labels[event.kind]||event.kind,money(event.amount_cents),el('span',{class:'aerp-pill'+(event.status==='voided'?'':' is-success')},event.status==='voided'?'Estornado':'Registrado'),el('div',{class:'aerp-row-actions'},event.title_id?button('Ver título',()=>ui.titleDetail(event.title_id),'is-small'):null,writable&&event.status==='active'&&event.kind!=='reversal'?button('Estornar',()=>reverse(event),'is-small is-danger'):null)]),'aerp-investment-history'),
                paging(item.history,load),
                ui.feature('reports')&&can('report_read')?button([icon('reports'),'Abrir extrato da aplicação'],()=>ui.openStatement(item.account.id),'is-small'):null,
                can('finance_manage')&&item.balance_cents===0?button(item.status==='active'?'Arquivar aplicação':'Restaurar aplicação',()=>formModal(item.status==='active'?'Arquivar aplicação':'Restaurar aplicação',[el('p',{class:'aerp-wide'},item.account.name)],()=>api('finance/investments/'+id+'/archive','POST',{version:item.version,archived:item.status==='active'}),{refresh:false,onSuccess:()=>{popup.close();ui.renderView();}}),'is-small'):null,
            ].filter(node=>node!==null&&node!==undefined));window.AERP_MOTION?.enter(content);
        }catch(e){if(at===epoch&&n===seq&&popup.dialog.open)content.replaceChildren(el('p',{role:'alert'},e.message),button('Tentar novamente',()=>load(page)));}}
        await load();
    }
    function dueAt(start,index){const [y,m,d]=start.split('-').map(Number),anchor=new Date(Date.UTC(y,m-1+index,1)),last=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,0)).getUTCDate();return new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth(),Math.min(d,last))).toISOString().slice(0,10);}
    async function createConsortium(done){
        const at=epoch,[cats,centers]=await Promise.all([api('finance/categories?direction=expense&per_page=100'),api('finance/centers?per_page=100')]);if(at!==epoch)return;
        const capitals=cats.items.filter(c=>c.dre_group==='excluded'&&c.dfc_group!=='unclassified'),fees=cats.items.filter(c=>c.dre_group!=='unclassified'&&c.dfc_group!=='unclassified');
        const capitalOp=select('capital_category_id',[
            ...(capitals.length>1?[['','Selecione uma operação']]:[]),
            ...capitals.map(c=>[c.id,c.name]),['new','Preparar operação para consórcios']
        ]);
        const center=select('cost_center_id',[
            ...(centers.items.length>1?[['','Selecione um centro']]:[]),
            ...centers.items.map(c=>[c.id,c.name]),['new','Preparar centro Consórcios']
        ]);
        capitalOp.required=true;
        center.required=true;
        const dfc=select('capital_dfc',[['','Selecione a classificação revisada'],['operating','Operacional'],['investing','Investimento'],['financing','Financiamento']]);
        const confirmation=input('confirmed','yes','checkbox');
        const dfcField=field('Classificação na DFC',dfc,true);
        const setupCopy=el('p',{},'');
        const setup=el('div',{class:'aerp-wide aerp-consortium-setup'},icon('settings'),
            el('div',{},el('h4',{},'Preparação do cadastro'),setupCopy,dfcField,
                el('label',{class:'aerp-consortium-confirm'},confirmation,'Confirmo a preparação junto com o cadastro.')));
        const syncSetup=()=>{
            const newCapital=capitalOp.value==='new',newCenter=center.value==='new';
            setup.hidden=!newCapital&&!newCenter;
            dfc.disabled=!newCapital;
            dfc.required=newCapital;
            dfcField.hidden=!newCapital;
            confirmation.required=!setup.hidden;
            confirmation.disabled=setup.hidden;
            confirmation.checked=false;
            const proposed=[newCapital?'Operação Consórcios · fundo comum e reserva, fora da DRE':null,newCenter?'Centro de custo Consórcios':null].filter(Boolean);
            setupCopy.textContent=proposed.join(' + ')+'.';
        };
        [capitalOp,center,dfc].forEach(control=>control.addEventListener('change',syncSetup));
        syncSetup();
        const count=input('count',12,'number',{min:1,max:60,required:true}),first=input('first_due_on',today(),'date',{required:true}),capital=input('monthly_capital','','text',{inputmode:'decimal'}),fee=input('monthly_fee','0.00','text',{inputmode:'decimal'}),schedule=el('div',{class:'aerp-consortium-schedule'});let parts=[];
        let planSource='';
        const currentPlan=()=>JSON.stringify([count.value,first.value,capital.value,fee.value]);
        const planStatus=el('p',{class:'aerp-wide aerp-consortium-plan-state',role:'status',hidden:true});
        const syncPlan=()=>{
            if(!parts.length)return;
            planStatus.hidden=false;
            const stale=planSource!==currentPlan();
            planStatus.textContent=stale?'Os dados do plano mudaram. Gere as parcelas novamente e confira os valores.':parts.length+' parcelas preparadas para conferência.';
        };
        [count,first,capital,fee].forEach(control=>control.addEventListener('input',syncPlan));
        const rebuild=()=>{
            try{const n=integer(count.value),base=cents(capital.value),tax=cents(fee.value);if(n>60||!base)throw Error('Informe de 1 a 60 parcelas e um fundo comum positivo.');if(!/^\d{4}-\d{2}-\d{2}$/.test(first.value))throw Error('Informe o primeiro vencimento.');
                if(planSource&&parts.length&&!confirm('Substituir o plano atual e suas edições pelas novas parcelas?'))return;
                parts=Array.from({length:n},(_,i)=>{const due=dueAt(first.value,i);return {due:input('due_'+i,due,'date',{required:true}),competence:input('competence_'+i,due,'date',{required:true}),capital:input('capital_'+i,(base/100).toFixed(2),'text',{required:true,inputmode:'decimal'}),fee:input('fee_'+i,(tax/100).toFixed(2),'text',{required:true,inputmode:'decimal'})};});
                schedule.replaceChildren(responsiveTable(['Parcela','Vencimento','Competência das taxas','Fundo comum e reserva (R$)','Administração e seguro (R$)'],parts.map((p,i)=>[String(i+1),p.due,p.competence,p.capital,p.fee]),'aerp-consortium-editor-table'));
                planSource=currentPlan();
                syncPlan();
            }catch(e){toast(e.message,true);}
        };
        const generate=button([icon('plus'),'Montar parcelas'],rebuild,'is-small');
        const popup=formModal('Cadastrar consórcio',[
            el('div',{class:'aerp-wide'},section('Contrato',el('div',{class:'aerp-fields'},field('Nome do consórcio',input('label','','text',{required:true,maxlength:100}),true),field('Administradora',input('administrator','','text',{required:true,maxlength:100}),true),field('Grupo',input('group','','text',{required:true,maxlength:60})),field('Cota',input('quota','','text',{required:true,maxlength:60})),field('Carta de crédito (R$)',input('credit','','text',{required:true,inputmode:'decimal'})),field('Contratação',input('contracted_on',today(),'date',{required:true,max:today()}))))),
            el('div',{class:'aerp-wide'},section('Classificação gerencial',el('div',{class:'aerp-fields'},field('Fundo comum e reserva',capitalOp,true),field('Administração e seguro',select('fee_category_id',[[0,'Sem taxas'],...fees.map(c=>[c.id,c.name])]),true),field('Centro de custo',center,true),setup))),
            el('div',{class:'aerp-wide'},section('Plano de parcelas',el('div',{class:'aerp-fields'},field('Quantidade',count),field('Primeiro vencimento',first),field('Fundo comum e reserva por parcela (R$)',capital),field('Administração e seguro por parcela (R$)',fee)),generate,planStatus,schedule)),
        ],v=>{
            if(!parts.length)throw Error('Monte e confira as parcelas antes de cadastrar.');
            if(planSource!==currentPlan())throw Error('Gere novamente o plano de parcelas antes de registrar o contrato.');
            const plan=parts.map((_,i)=>({due_on:v['due_'+i],competence_on:v['competence_'+i],
                capital_cents:cents(v['capital_'+i]),fee_cents:cents(v['fee_'+i])}));
            const feeId=integer(v.fee_category_id,0);
            if(plan.some(part=>part.fee_cents>0)&&!feeId)throw Error('Selecione a operação financeira para as taxas.');
            const newCapital=v.capital_category_id==='new',newCenter=v.cost_center_id==='new';
            const payload={
                label:v.label.trim(),administrator:v.administrator.trim(),group:v.group.trim(),quota:v.quota.trim(),
                credit_cents:cents(v.credit),contracted_on:v.contracted_on,
                ...(newCapital?{}:{capital_category_id:integer(v.capital_category_id)}),
                ...(newCenter?{}:{cost_center_id:integer(v.cost_center_id)}),
                fee_category_id:plan.some(part=>part.fee_cents>0)?feeId:0,
                installments:plan
            };
            if(newCapital||newCenter)payload.setup={confirmed:v.confirmed==='yes',create_center:newCenter,...(newCapital?{capital_dfc:v.capital_dfc}:{})};
            return api('finance/consortia','POST',payload);
        },{wide:true,refresh:false,submitLabel:'Registrar contrato e títulos',onSuccess:done});
        popup.dialog.classList.add('aerp-investment-dialog','aerp-consortium-dialog');
        return popup;
    }
    async function consortiumDetail(id){
        const at=epoch,body=el('div',{class:'aerp-investment-detail'},skeleton()),popup=modal('Consórcio',body,true);
        popup.dialog.classList.add('aerp-investment-dialog','aerp-consortium-dialog');
        async function load(){try{const item=await api('finance/consortia/'+id);if(at!==epoch||!popup.dialog.open)return;
            const pending=item.titles.reduce((sum,t)=>sum+t.installments.reduce((a,p)=>a+(t.status==='active'?p.amount_cents-p.settled_cents:0),0),0);
            const closeLabel=item.status==='closed'?'Reabrir acompanhamento':'Encerrar acompanhamento';
            const closeAction=can('finance_manage')&&(item.status==='closed'||pending===0)?button(closeLabel,()=>formModal(closeLabel,[el('p',{class:'aerp-wide'},item.label)],()=>api('finance/consortia/'+id+'/close','POST',{version:item.version,closed:item.status!=='closed'}),{refresh:false,onSuccess:()=>{popup.close();ui.renderView();}}),'is-small'):null;
            body.replaceChildren(...[el('section',{class:'aerp-investment-hero'},el('div',{},el('span',{},item.details.administrator),el('h2',{},item.label),el('strong',{},'Grupo '+item.details.group+' · Cota '+item.details.quota))),el('div',{class:'aerp-investment-metrics'},metric('Carta contratada',item.credit_cents),metric('Títulos em aberto',pending)),...item.titles.map(title=>section(title.label,el('div',{class:'aerp-investment-history-title'},el('span',{class:'aerp-pill'},title.status==='active'?'Em acompanhamento':'Cancelado'),button('Abrir título',()=>ui.titleDetail(title.id),'is-small')),responsiveTable(['Parcela','Vencimento','Valor','Pago'],title.installments.map(p=>[String(p.sequence),day(p.due_on),money(p.amount_cents),money(p.settled_cents)]),'aerp-consortium-title-table'))),closeAction].filter(node=>node!==null&&node!==undefined));window.AERP_MOTION?.enter(body);
        }catch(e){if(at===epoch&&popup.dialog.open)body.replaceChildren(el('p',{role:'alert'},e.message),button('Tentar novamente',load));}}
        await load();
    }
    async function render(kind='investments'){
        const at=epoch,root=el('div',{class:'aerp-investment-page'},skeleton());let status='active',seq=0;
        const consortium=kind==='consortia';
        if(consortium){
            if(ui.state.session?.consortia_available!==true)return el('p',{role:'status'},'Disponível em cadastros por CPF.');
            root.classList.add('aerp-consortia');
        }
        const toggle=button(consortium?'Encerrados':'Arquivadas',()=>{status=status==='active'?(consortium?'closed':'archived'):'active';toggle.textContent=status==='active'?(consortium?'Encerrados':'Arquivadas'):'Ver ativos';return load();},'is-small');
        if(!consortium)ui.getActions().append(toggle);
        const tabs=consortium?ui.segmented([['active','Em acompanhamento'],['closed','Encerrados']],status,next=>{
            status=next;
            load().catch(error=>root.querySelector('.aerp-consortium-list')?.replaceChildren(el('p',{role:'alert'},error.message)));
        },'Situação dos consórcios','aerp-consortium-tabs'):null;
        const list=consortium?el('div',{class:'aerp-consortium-list'},skeleton()):root;
        if(consortium)root.replaceChildren(tabs,list);
        if(can('finance_manage'))ui.getActions().append(button([icon('plus'),consortium?'Cadastrar consórcio':'Criar aplicação'],()=>consortium?createConsortium(()=>load()):createInvestment(()=>load()),'is-primary'));
        async function load(page=1){const n=++seq;const result=await api('finance/'+kind+'?'+new URLSearchParams({status,page,per_page:20}));if(at!==epoch||n!==seq)return;
            const tiles=result.items.map(item=>consortium?
                button(el('span',{class:'aerp-consortium-card'},
                    el('span',{class:'aerp-consortium-card-icon'},icon('receipt')),
                    el('span',{class:'aerp-consortium-card-title'},el('strong',{},item.label),
                        el('span',{class:'aerp-loan-status is-'+(item.status==='closed'?'closed':'active')},item.status==='closed'?'Encerrado':'Em acompanhamento')),
                    el('span',{class:'aerp-consortium-card-credit'},el('span',{},'Carta de crédito'),el('strong',{},money(item.credit_cents))),
                    el('span',{class:'aerp-consortium-card-open'},'Ver contrato',icon('next'))
                ),()=>consortiumDetail(item.id),'aerp-consortium-card-button'):
                button(el('span',{class:'aerp-investment-tile-body'},
                    el('span',{class:'aerp-investment-tile-icon'},item.bank_code?el('img',{src:ui.bankLogo(item.bank_code),alt:'',width:38,height:38}):icon('bank')),
                    el('span',{class:'aerp-investment-tile-copy'},el('strong',{},item.name),el('span',{},item.bank_name)),
                    el('strong',{class:'aerp-investment-tile-value'},money(item.balance_cents)),icon('arrow')
                ),()=>investmentDetail(item.id),'aerp-investment-tile'));
            list.replaceChildren(...[
                tiles.length?el('div',{class:consortium?'aerp-consortium-grid':'aerp-investment-grid'},...tiles):
                    el('div',{class:'aerp-investment-empty'},icon('bank'),el('h2',{},consortium?'Seus consórcios em um só lugar':'Suas aplicações financeiras'),
                        el('p',{},consortium?'Registre o contrato e acompanhe os títulos de cada parcela.':'Vincule a aplicação a um banco para registrar aportes, resgates e rendimentos.')),
                result.total>20?paging(result,load):null
            ].filter(Boolean));
            window.AERP_MOTION?.enter(root);
        }
        await load();return root;
    }
    return {render,dispose};
};
