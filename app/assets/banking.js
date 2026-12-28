/* Statement review. The server owns account scope, matching, money and idempotency. */
window.AERP_BANKING=function(ui){
    'use strict';
    const {state,api,el,button,input,fileDrop,field,select,muted,icon,money,cents,can,feature,toast,modal,table,formModal,remotePicker,paging,pageLink,navigate,skeleton,openFinanceReport}=ui;
    let epoch=0,read=null,company=null,accountId='',cardCleanup=null;
    const today=ui.today||((value=new Date())=>value.toISOString().slice(0,10)),day=value=>String(value).slice(0,10).split('-').reverse().join('/');
    const periodStart=()=>today(new Date(Date.now()-29*86400000));
    const status=row=>{
        const value=row.review_status||row.status;
        const tones={matched:'is-success',allocated:'is-success',pending:'is-warning',duplicate:'is-warning'};
        const labels={matched:'Conciliado',allocated:'Conferido por rateio',assigned:'Atribuído à outra empresa',pending:'A conferir',ignored:'Desconsiderado',duplicate:'Duplicado confirmado',internal:'Movimento interno',operational:'Registro operacional'};
        const awaiting=row.source==='erp'&&value==='pending';
        return el('span',{class:'aerp-pill '+(tones[value]||''),
            title:awaiting?'Importe o extrato da conta e vincule o lançamento correspondente.':null},
            awaiting?'Sem vínculo no extrato':labels[value]);
    };
    const noteField=(name,value)=>field('Observação interna',input(name,value||'','text',{maxlength:500}),false,{tooltip:'Complementa o relatório sem alterar a descrição original do banco.'});
    const safeMessage=error=>['TypeError','ReferenceError','SyntaxError'].includes(error.name)?'Não foi possível apresentar os dados. Atualize a consulta.':error.message;
    function dispose(){++epoch;read?.abort();read=null;cardCleanup?.();cardCleanup=null;}
    let seed=null;
    function reset(){dispose();company=null;accountId='';seed=null;}
    function prepare(query){seed={...query};}
    const motion=node=>window.AERP_MOTION?.enter(node);
    const bankIdentity=(code,name)=>el('span',{class:'aerp-bank-identity'},
        /^\d{3}$/.test(code||'')?el('img',{src:ui.bankLogo(code),alt:'',width:28,height:28,decoding:'async'}):icon('bank'),el('span',{},name));
    function components(row){
        const parts=[['Principal','principal_cents'],['Juros','interest_cents'],['Multa','penalty_cents'],['Desconto','discount_cents'],['Tarifa','fee_cents']].filter(([,key])=>row[key]);
        return parts.length>1?el('small',{class:'aerp-bank-components'},parts.map(([label,key])=>label+' '+money(row[key])).join(' · ')):null;
    }
    const originNames={bank_erp:'Banco + ERP',erp:'ERP',bank:'Banco',drawer:'Gaveta PDV',expense:'Despesa avulsa'};
    function statementAmount(amount){
        const direction=amount>0?'income':amount<0?'expense':'neutral';
        const label=amount>0?'Entrada':amount<0?'Saída':'Valor';
        return el('span',{class:'aerp-statement-amount','data-direction':direction},
            el('span',{class:'aerp-sr-only'},label+' '),
            amount!==0?icon(amount>0?'moneyIn':'moneyOut'):null,
            el('strong',{},(amount<0?'−':amount>0?'+':'')+money(Math.abs(amount))));
    }
        async function payOnBehalf(line,target,refresh,useShared=null){
            const ticket=epoch,host=el('div',{class:'aerp-on-behalf'},skeleton('table'));
            const popup=modal('Pagamento por outra empresa / CPF',host,true);
            let searchTimer=null,serial=0;
            const valid=()=>ticket===epoch&&popup.dialog.open;
            const load=async(query='')=>{
                const at=++serial;
                const options=await api('finance/bank-transactions/'+line.id+'/on-behalf?'+new URLSearchParams({beneficiary_company_id:target,search:query}));
                if(!valid()||at!==serial)return;
                const search=input(null,query,'search',{placeholder:'Buscar conta a pagar pela descrição',maxlength:100,'aria-label':'Buscar conta a pagar'});
                const exact=options.items.filter(part=>part.remaining_cents===options.amount_cents),suggested=exact.length===1?exact[0].id:options.items.length===1?options.items[0].id:options.items.length?'':0;
                const selector=select('installment_id',[['','Selecione a conta a pagar'],[0,'Registrar um novo pagamento'],...options.items.map(part=>[part.id,part.label+' · '+day(part.due_on)+' · '+money(part.remaining_cents)])],suggested);selector.required=true;
                const category=select('category_id',[[0,'Selecione'],...options.operations.map(c=>[c.id,c.name])]),center=select('cost_center_id',[[0,'Selecione'],...options.centers.map(c=>[c.id,c.name])],options.centers.length===1?options.centers[0].id:0);
                category.required=true;center.required=true;
                const centerSummary=el('p',{class:'aerp-section-hint'});
                const fields=el('div',{class:'aerp-fields'},field('Descrição',input('label',line.description||'','text',{required:true,maxlength:190}),true),field('Operação financeira',category,true),field('Centro de custo',center,true),field('Competência',input('competence_on',String(line.posted_on).slice(0,10),'date',{required:true}),true));
                const principal=input('principal',(options.amount_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'});
                const extras=el('details',{class:'aerp-finance-optional aerp-wide'},el('summary',{},'Desconto, juros, multa ou tarifa'),el('div',{class:'aerp-fields'},...['discount','interest','penalty','fee'].map((key,i)=>field(['Desconto','Juros','Multa','Tarifa'][i],input(key,'0,00','text',{inputmode:'decimal'}),true))));
                const form=el('form',{class:'aerp-on-behalf-form'},el('div',{class:'aerp-on-behalf-route'},el('span',{},icon('bank'),state.session.company.name),icon('arrow'),el('strong',{},options.company.name),el('b',{},money(options.amount_cents))),el('p',{class:'aerp-section-hint'},'A saída permanece na conta que pagou. A conta a pagar e seu centro de custo pertencem à empresa beneficiada.'),field('Localizar conta a pagar',search,true),field('Conta a pagar',selector,true),fields,field('Valor principal',principal,true),extras);
                const duplicate=el('label',{class:'aerp-wide aerp-inline-warning'},input('ack_existing','1','checkbox',{required:true}),' Conferi as contas existentes e preciso registrar um novo pagamento.');
                const sync=()=>{const create=selector.value==='0';duplicate.hidden=!create||!options.has_similar;duplicate.querySelector('input').disabled=duplicate.hidden;fields.hidden=!create;fields.querySelectorAll('input,select').forEach(n=>n.disabled=!create);if(!create){const part=options.items.find(p=>p.id===Number(selector.value));if(part)principal.value=(Math.min(options.amount_cents,part.remaining_cents)/100).toFixed(2);}};
                form.append(duplicate);selector.addEventListener('change',()=>{sync();const part=options.items.find(p=>p.id===Number(selector.value));centerSummary.textContent=part?'Centro de custo: '+(options.centers.find(c=>c.id===part.cost_center_id)?.name||'Indisponível'):'';});sync();const chosen=options.items.find(p=>p.id===Number(selector.value));centerSummary.textContent=chosen?'Centro de custo: '+(options.centers.find(c=>c.id===chosen.cost_center_id)?.name||'Indisponível'):'';form.insertBefore(centerSummary,fields);
                const status=el('p',{role:'status',class:'aerp-wide'}),cancel=button('Cancelar',()=>popup.close()),save=el('button',{type:'submit',class:'aerp-button is-primary'},'Confirmar pagamento e conciliar');
                if(line.possible_duplicate)form.append(el('label',{class:'aerp-wide aerp-inline-warning'},input('ack_duplicate','1','checkbox',{required:true}),' Conferi a possível duplicidade deste extrato'));
                form.append(status,el('div',{class:'aerp-form-actions'},cancel,save));
                if(useShared)form.append(button('Usar conta bancária compartilhada',()=>{popup.close();return useShared();},'is-small'));
                search.addEventListener('input',event=>{if(event.isComposing)return;clearTimeout(searchTimer);searchTimer=setTimeout(()=>load(search.value.trim()).catch(error=>{if(valid())status.textContent=safeMessage(error);}),300);});
                form.addEventListener('submit',async event=>{
                    event.preventDefault();if(state.busy||!valid()||!form.reportValidity())return;
                    const values=Object.fromEntries(new FormData(form)),part=options.items.find(p=>p.id===Number(selector.value));
                    let payload;try{payload={version:line.version,beneficiary_company_id:target,confirmed:true,ack_existing:values.ack_existing==='1',ack_duplicate:values.ack_duplicate==='1',principal_cents:cents(values.principal),discount_cents:cents(values.discount||'0'),interest_cents:cents(values.interest||'0'),penalty_cents:cents(values.penalty||'0'),fee_cents:cents(values.fee||'0')};}catch(error){status.textContent=error.message;return;}
                    if(part)Object.assign(payload,{installment_id:Number(part.id),installment_version:Number(part.version)});
                    else Object.assign(payload,{label:values.label.trim(),category_id:Number(values.category_id),cost_center_id:Number(values.cost_center_id),competence_on:values.competence_on});
                    if(payload.principal_cents-payload.discount_cents+payload.interest_cents+payload.penalty_cents+payload.fee_cents!==options.amount_cents){status.textContent='Principal, descontos e acréscimos precisam fechar com o valor do extrato.';return;}
                    state.busy=true;save.disabled=true;cancel.disabled=true;popup.dialog.dataset.busy='1';form.classList.add('is-saving');
                    try{await api('finance/bank-transactions/'+line.id+'/on-behalf','POST',payload);if(valid()){state.busy=false;delete popup.dialog.dataset.busy;popup.dialog.dataset.dirty='0';popup.close();toast('Pagamento conciliado na conta de origem e registrado na empresa beneficiada.');await refresh();}}
                    catch(error){if(valid())status.textContent=safeMessage(error);}
                    finally{state.busy=false;save.disabled=false;cancel.disabled=false;delete popup.dialog.dataset.busy;form.classList.remove('is-saving');}
                });
                host.replaceChildren(form);
            };
            popup.dialog.addEventListener('close',()=>{++serial;clearTimeout(searchTimer);},{once:true});
            try{await load();}catch(error){if(valid())host.replaceChildren(el('p',{role:'alert'},safeMessage(error)));}
        }
        async function reverseOnBehalf(id,refresh){
            const line=await api('finance/bank-transactions/'+id),payment=line.on_behalf;
            if(!payment?.can_reverse){toast('É necessário acesso de gestão às duas empresas.',true);return;}
            return formModal('Desfazer pagamento por outra empresa',[
                el('p',{class:'aerp-wide'},'A conciliação e os dois lados do registro serão revertidos. A conta a pagar voltará a ficar aberta. Este comando não movimenta dinheiro no banco.'),
                field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)
            ],values=>api('finance/bank-transactions/'+id+'/on-behalf/void','POST',{version:line.version,beneficiary_company_id:payment.beneficiary_company_id,reason:values.reason.trim()}),{refresh:false,submitLabel:'Desfazer os registros',onSuccess:refresh});
        }
    async function render(){
        const current=epoch;
        if(company!==state.session.company.id){company=state.session.company.id;accountId='0';}
        const remembered=ui.workspaceState?.get('bank_reconciliation')||{};
        const seeded=Boolean(seed);const requested=seed||{accountId:remembered.account_id,from:remembered.from,to:remembered.to};seed=null;
        const accounts=await api('finance/accounts?options=1&per_page=100');if(current!==epoch)return el('div');
        const restricted=Array.isArray(state.session.account_ids);
        if(restricted&&!accounts.items.some(a=>String(a.id)===String(accountId)))accountId=String(accounts.items[0]?.id||0);
        const picker={select:select('account_id',[...(!restricted?[[0,'Todas as contas']]:[]),...accounts.items.map(a=>[a.id,a.name])],accounts.items.some(a=>a.id===Number(requested?.accountId))?requested.accountId:accountId)};
        picker.node=ui.bankSelect(picker.select,id=>accounts.items.find(a=>String(a.id)===id)?.bank_code);
        const bankSelected=()=>accounts.items.some(a=>a.id===Number(picker.select.value)&&a.kind==='bank'&&a.status==='active');
        const cashSelected=()=>accounts.items.some(a=>a.id===Number(picker.select.value)&&a.kind==='cash');
        const from=input('from',requested?.from||periodStart(),'date',{required:true,max:today()}),to=input('to',requested?.to||today(),'date',{required:true,max:today()});
        const reviewTabs=[['all','Extrato geral'],['pending','A conferir'],['reviewed','Conferidos']];
        const situation=select('status',reviewTabs);
        situation.value=cashSelected()?'all':(['all','pending','reviewed'].includes(remembered.status)?remembered.status:'pending');
        const result=el('div',{class:'aerp-async-result'}),report=button(el('span',{class:'aerp-button-content'},icon('reports'),'Relatório desta consulta',icon('arrow')),()=>{if(loaded)openFinanceReport('finance_general_statement',{account_id:loaded.account.id,from:loaded.period.from,to:loaded.period.to});},'is-small aerp-page-link',{disabled:true});
        report.hidden=restricted;
        let sequence=0,loaded=null,activeImport=null,restored=false;
        const remember=page=>ui.workspaceState?.set('bank_reconciliation',{account_id:picker.select.value,from:from.value,to:to.value,status:situation.value,page});
        const load=async(page=1,soft=false,previousPositions=null)=>{
            const workPosition=soft||restored?window.scrollY:remembered.scroll;remember(page);cardCleanup?.();cardCleanup=null;read?.abort();read=new AbortController();const seq=++sequence;accountId=picker.select.value;report.disabled=true;if(!soft)result.replaceChildren(skeleton('table',5,6));result.setAttribute('aria-busy','true');
            if(activeImport&&(activeImport.account!==accountId||activeImport.from!==from.value||activeImport.to!==to.value))activeImport=null;
            try{
                const data=await api('finance/bank-transactions?'+new URLSearchParams({account_id:accountId,from:from.value,to:to.value,status:situation.value,view:'combined',page:String(page),per_page:'25',...(activeImport?{import_id:String(activeImport.id)}:{})}),'GET',undefined,false,{signal:read.signal});
                if(current!==epoch||seq!==sequence)return;
                loaded=data;report.disabled=false;
                const metric=(label,value,tone)=>el('article',{class:'aerp-card aerp-metric aerp-bank-metric '+tone},el('span',{class:'aerp-metric-label'},label),el('strong',{},value));
                const cash=data.account.kind==='cash';
                const metrics=el('div',{class:'aerp-metrics'},metric('Entradas registradas no ERP',money(data.summary.erp_income_cents),'is-income'),metric('Saídas registradas no ERP',money(data.summary.erp_expense_cents),'is-outgoing'),
                    cash?metric('Saldo ao final',money(data.balance.closing_cents),'is-complete'):metric('Conferidos',String(data.summary.matched_count+(data.summary.allocated_count||0)),'is-complete'),
                    cash?metric('Movimentos no período',String(data.total),''):metric('A conferir',String(data.summary.pending_count),'is-pending'));
                const notes=data.daily_notes.some(item=>item.note)?el('details',{class:'aerp-card aerp-panel'},el('summary',{},'Anotações anteriores por dia'),table(['Data','Anotação'],data.daily_notes.filter(item=>item.note).map(item=>[day(item.posted_on),item.note]))):null;
                const {balance,visible_totals:totals}=data;
                const figure=(label,value)=>el('div',{},el('span',{},label),statementAmount(value));
                const review=data.import_review;
                const balanceCard=(label,value,tone)=>el('div',{class:'aerp-import-review-card is-'+tone},el('span',{},label),
                    el('strong',{},value===null?'Indisponível':money(value)));
                const opening=review?el('div',{class:'aerp-import-review-start'},
                    balanceCard('Saldo anterior no ERP ao receber o arquivo',review.before_cents,'before'),
                    review.bank_opening_cents!==null?balanceCard('Saldo inicial informado pelo banco',review.bank_opening_cents,'reference'):null,
                    button('Voltar à consulta do período',()=>{activeImport=null;load();},'is-small')):
                    el('div',{class:'aerp-bank-balance-strip is-opening'},
                    figure('Saldo inicial no ERP',balance.opening_cents),
                    balance.adjustment_cents?figure('Saldos iniciais cadastrados no período',balance.adjustment_cents):null);
                const closing=review?el('footer',{class:'aerp-bank-statement-footer aerp-import-review-end'},
                    el('div',{class:'aerp-bank-balance-strip'},
                        review.entries_cents!==null?figure('Entradas do arquivo',review.entries_cents):null,
                        review.exits_cents!==null?figure('Saídas do arquivo',-review.exits_cents):null,
                        balanceCard('Saldo final calculado',review.calculated_cents,'after'),
                        review.bank_closing_cents===null?null:balanceCard(review.bank_closing_source==='manual'?'Saldo final informado':'Saldo final do banco',review.bank_closing_cents,'reference'),
                        review.difference_cents===null?null:balanceCard(review.difference_cents===0?'Saldos conferem':'Diferença a conferir',review.difference_cents,review.difference_cents===0?'after':'difference')),
                    muted(review.calculated_cents===null?'O saldo anterior a esta importação não foi registrado.':
                        'Saldo anterior + entradas − saídas do arquivo. Este cálculo não altera o saldo da conta.'),
                    activeImport?.check?button('Ver conferência no momento do envio',()=>showBalance(activeImport.check),'is-small'):null):
                    el('footer',{class:'aerp-bank-statement-footer'},
                    el('div',{class:'aerp-bank-balance-strip'},
                        figure('Entradas da consulta',totals.entries_cents),
                        figure('Saídas da consulta',-totals.exits_cents),
                        figure('Total das movimentações',totals.net_cents),
                        figure('Saldo final no ERP',balance.closing_cents)),
                    muted(cash?'Totais de todas as páginas. O saldo considera a abertura e todos os lançamentos registrados neste Caixa da empresa.':'Totais de todas as páginas, sem itens desconsiderados. O saldo do ERP considera os lançamentos registrados. Banco e ERP ainda sem vínculo podem representar a mesma movimentação.'));
                result.replaceChildren(metrics,el('section',{class:'aerp-card aerp-bank-list'},el('div',{class:'aerp-bank-section-head'},el('h2',{},icon('bank'),cash?'Extrato do Caixa':'Movimentações do extrato'),
                    el('span',{class:'aerp-statement-period'},day(data.period.from)+' a '+day(data.period.to))),opening,
                    data.account.kind==='cash'?el('p',{class:'aerp-cash-statement-note'},icon('info'),'Saldo após cada movimento, do mais recente ao mais antigo.'):null,
                    reconciliationCards(data.items,seq),closing,paging(data,load)),...(notes?[notes]:[]));
                motion(result);restored=true;if(Number.isFinite(workPosition))requestAnimationFrame(()=>{if(current===epoch&&seq===sequence&&result.isConnected)window.scrollTo({top:workPosition,behavior:'instant'});});
            if(previousPositions&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
                    for(const node of result.querySelectorAll('[data-bank-id]')){
                        const before=previousPositions.get(node.dataset.bankId),rect=node.getBoundingClientRect();
                        if(before!==undefined&&Math.abs(before-rect.top)>1&&rect.top<innerHeight&&rect.bottom>0&&node.animate)node.animate([{transform:'translateY('+Math.min(600,Math.max(-600,before-rect.top))+'px)',opacity:.7},{transform:'translateY(0)',opacity:1}],{duration:230,easing:'cubic-bezier(.2,.8,.2,1)'});
                    }
                }
            }catch(error){if(current===epoch&&seq===sequence&&error.name!=='AbortError'){loaded=null;result.replaceChildren(el('section',{class:'aerp-empty'},el('h2',{},'Conferência indisponível'),muted(safeMessage(error)),button('Tentar novamente',()=>load(page))));}}
            finally{if(current===epoch&&seq===sequence)result.removeAttribute('aria-busy');}
        };
        const refresh=()=>{if(current===epoch)load().catch(error=>toast(safeMessage(error),true));};
        function reconciliationCards(items,seq){
            const cash=loaded.account.kind==='cash';
            const list=el('div',{class:'aerp-reconciliation-cards'+(cash?' is-cash-statement':'')},cash?null:el('div',{class:'aerp-reconcile-columns','aria-hidden':'true'},el('span',{},icon('bank'),'Lançamentos do banco'),el('span'),el('span',{},icon('orders'),'Lançamentos do Avante')));
            const controllers=new Set(),queue=[],disposers=[];
            let running=0,stopped=false;
            const alive=()=>!stopped&&current===epoch&&seq===sequence;
            const shared=new Map();
            const options=(direction,target=company)=>{
                const key=direction+':'+target;
                if(!shared.has(key))shared.set(key,api('finance/bank-allocation-options?'+new URLSearchParams({direction,...(target===company?{}:{company_id:target})})).catch(error=>{shared.delete(key);throw error;}));
                return shared.get(key);
            };
            const pump=()=>{
                while(alive()&&running<2&&queue.length){
                    const task=queue.shift();++running;
                    task().catch(()=>{}).finally(()=>{--running;pump();});
                }
            };
            const observer=new IntersectionObserver(entries=>{
                entries.forEach(entry=>{
                    if(entry.isIntersecting&&entry.target.prepare){
                        queue.push(entry.target.prepare);
                        observer.unobserve(entry.target);entry.target.prepare=null;
                    }
                });pump();
            },{rootMargin:'120px'});
            cardCleanup=()=>{stopped=true;observer.disconnect();queue.length=0;controllers.forEach(c=>c.abort());disposers.forEach(dispose=>dispose());};
            for(const row of items){
                if(cash&&row.source==='erp'&&Number.isSafeInteger(row.balance_after_cents)){
                    list.append(el('article',{class:'aerp-cash-statement-row','data-direction':row.amount_cents>0?'income':'expense','data-movement-id':String(row.id)},
                        el('time',{},day(row.posted_on)),
                        el('div',{class:'aerp-cash-statement-copy'},el('strong',{},row.description),components(row)),
                        statementAmount(row.amount_cents),
                        el('div',{class:'aerp-cash-statement-balance','data-tone':row.balance_after_cents<0?'negative':'positive'},el('small',{},'Saldo após'),el('strong',{},money(row.balance_after_cents))),
                        row.transfer_id?button(icon('edit'),()=>ui.transferDetail(row.transfer_id,refresh),'aerp-icon-button',{'aria-label':'Abrir transferência'}):row.title_id?button(icon('edit'),()=>ui.editMovement(row,refresh),'aerp-icon-button',{'aria-label':'Abrir '+row.description}):null));
                    continue;
                }
                const bank=['bank','bank_erp'].includes(row.source);
                const pending=bank&&row.status==='pending'&&can('finance_manage');
                const left=el('section',{class:'aerp-pair-bank'},
                    el('header',{},el('time',{},icon('clock'),day(row.posted_on)),bank?statementAmount(row.amount_cents):null),
                    bank?el('h3',{},row.description):el('p',{class:'aerp-section-hint'},'Aguardando o extrato da conta'),
                    el('div',{class:'aerp-pair-bank-reference'},bankIdentity(row.bank_code,bank?(row.account_name||'Extrato bancário'):'Sem movimento bancário vinculado')),
                    el('footer',{},el('span',{class:'aerp-origin-tag'},bank?'Extrato importado':originNames[row.source]),bank?status(row):null));
                const right=el('section',{class:'aerp-pair-erp'});
                const action=el('button',{type:'button',class:'aerp-button is-primary aerp-pair-confirm',disabled:true},icon('link'),'Conciliar');
                action.addEventListener('click',()=>send().catch(error=>toast(safeMessage(error),true)));
                const bridge=el('div',{class:'aerp-pair-bridge'},action,el('span',{role:'status','aria-live':'polite'}));
                const card=el('article',{class:'aerp-reconcile-pair','data-direction':row.amount_cents>0?'income':'expense','data-bank-id':String(row.id)},left,bridge,right);
                list.append(card);
                if(pending)left.querySelector('footer').append(button('Desconsiderar',()=>finishForm('Desconsiderar movimento',[
                    field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)
                ],values=>api('finance/bank-transactions/'+row.id+'/ignore','POST',{version:row.version,reason:values.reason.trim()}),'Desconsiderar'),'is-small aerp-action-danger'));
                if(!pending){
                    action.hidden=true;
                    right.append(...[el('header',{},icon('orders'),'Lançamento do Avante'),el('h3',{},row.description),statementAmount(row.amount_cents),components(row),
                        el('footer',{class:'aerp-row-actions'},
                            bank?button([icon('eye'),'Completar informações'],()=>detail(row.id),'is-small'):row.transfer_id?button([icon('edit'),'Transferência'],()=>ui.transferDetail(row.transfer_id,refresh),'is-small'):row.title_id?button([icon('edit'),'Corrigir lançamento'],()=>ui.editMovement(row,refresh),'is-small'):status(row),
                            bank&&row.status==='matched'&&!row.paid_on_behalf&&can('finance_manage')?button([icon('edit'),'Corrigir origem'],()=>correctOrigin(row.id),'is-small aerp-action-detail'):null,
                            bank&&row.status==='matched'&&can('finance_manage')?button([icon('undo'),row.paid_on_behalf?'Desfazer pagamento':'Desfazer vínculo'],()=>row.paid_on_behalf?reverseOnBehalf(row.id,()=>load(loaded?.page||1,true)):quickUnmatch(row.id),'is-small aerp-action-danger'):null,
                            bank&&row.has_allocation?button([icon('split'),'Ver rateio'],()=>openAllocation(row.id),'is-small aerp-action-allocate'):null)].filter(Boolean));
                    continue;
                }
                let line=null,selected=null,mode='existing',category,center,label,competence,companySelect,ack,ackExisting,contact=null,scopeBusy=false,scopeError='',scopeTicket=0;
                const direction=row.amount_cents>0?'income':'expense';
                const scopedField=(name,control,symbol)=>field(name,el('span',{class:'aerp-context-field'},el('span',{class:'aerp-context-symbol'},icon(symbol)),control));
                right.append(el('header',{},icon('orders'),'Lançamentos do Avante'),el('p',{class:'aerp-pair-loading',role:'status'},'Buscando correspondências…'));
                function choose(item){selected=item;mode='existing';draw();}
                function candidate(item){
                    const checked=selected?.id===item.id;
                    return button(el('span',{class:'aerp-match-option-content'},el('span',{class:'aerp-match-check'},icon(checked?'check':'orders')),el('span',{},el('strong',{},item.label),el('small',{},day(item.date))),statementAmount(item.amount_cents)),()=>choose(item),'aerp-pair-option'+(checked?' is-selected':''),{'aria-pressed':String(checked)});
                }
                function draw(){
                    if(!alive()||!card.isConnected)return;
                    const tools=el('div',{class:'aerp-pair-tools'},
                        button([icon('search'),'Buscar lançamento'],search,'is-small aerp-action-search',{disabled:scopeBusy||Boolean(scopeError)}),
                        button(mode==='new'?'Usar lançamento existente':'Novo lançamento',()=>{mode=mode==='new'?'existing':'new';draw();},'is-small aerp-action-create'),
                        button([icon('bank'),'Nova transferência'],()=>ui.transferForm(null,{onSuccess:()=>load(loaded?.page||1,true)}),'is-small aerp-action-transfer'));
                    const body=el('div',{class:'aerp-pair-body'});
                    if(mode==='existing'){
                        const suggestions=el('div',{class:'aerp-pair-suggestions'},line.matches.length?el('small',{},'Selecione o lançamento que corresponde ao extrato'):muted('Busque o lançamento ou registre o que falta.'),...line.matches.map(candidate));
                        if(selected&&!line.matches.some(item=>item.id===selected.id))suggestions.append(candidate(selected));
                        body.append(suggestions);
                    }else{
                        body.append(field('Descrição',label),scopedField('Operação financeira',category,'moneyOut'),scopedField('Centro de custo',center,'company'));
                    }
                    competence.disabled=mode!=='new'||scopeBusy||Boolean(scopeError);
                    body.append(scopedField('Competência',competence,'clock'),scopedField('Empresa',companySelect,'company'));
                    if(mode==='new'){
                        if(contact&&Number(companySelect.value)===company)body.append(field(row.amount_cents>0?'Cliente · opcional':'Fornecedor · opcional',contact.node,true));
                        if(line.matches.length||line.candidate_limit)body.append(el('label',{class:'aerp-wide'},ackExisting,' Conferi os lançamentos existentes e preciso criar um novo'));
                    }
                    if(scopeBusy||scopeError)body.append(el('p',{class:'aerp-wide aerp-scope-message',role:'status'},scopeBusy?'Carregando os dados da empresa…':scopeError));
                    if(Number(companySelect.value)!==company)body.append(el('p',{class:'aerp-wide aerp-scope-notice'},'O registro usa a conta compartilhada na empresa selecionada. Para somente distribuir o valor, use Rateio.'));
                    if(line.possible_duplicate||row.duplicate_candidate)body.append(el('label',{class:'aerp-wide aerp-inline-warning'},ack,' Conferi a possível duplicidade deste extrato'));
                    const footer=el('footer',{class:'aerp-row-actions'},
                        button([icon('split'),'Rateio'],()=>openAllocation(row.id,Number(companySelect.value)),'is-small aerp-action-allocate'),
                        button([icon('edit'),'Completar informações'],()=>detail(row.id),'is-small aerp-action-detail'));
                    right.replaceChildren(el('header',{},icon('orders'),'Lançamentos do Avante'),tools,body,footer);
                    action.disabled=scopeBusy||Boolean(scopeError);bridge.querySelector('[role=status]').textContent='';
                }
                function search(){
                    if(scopeBusy||scopeError)return;
                    const output=el('div',{class:'aerp-match-results',role:'region','aria-label':'Lançamentos encontrados'}),query=input(null,'','search',{placeholder:'Buscar por descrição ou valor. Ex.: aluguel ou 120,00',maxlength:100,'aria-label':'Descrição ou valor do lançamento',autocomplete:'off'});
                    let controller=null,ticket=0,timer=null;
                    const show=rows=>output.replaceChildren(...rows.map(item=>button(el('span',{class:'aerp-match-option-content'},icon('orders'),el('span',{},el('strong',{},item.label),el('small',{},day(item.date))),statementAmount(item.amount_cents)),()=>{choose(item);popup.close();},'aerp-pair-option')),...(rows.length?[]:[el('div',{class:'aerp-match-empty'},icon('search'),muted('Nenhum lançamento encontrado. Tente outra descrição ou valor.'))]));
                    const find=async()=>{
                        controller?.abort();controller=new AbortController();const request=controller;controllers.add(request);const at=++ticket;
                        output.setAttribute('aria-busy','true');
                        const filters=new URLSearchParams({search:query.value.trim(),target_company_id:companySelect.value});
                        try{
                            const data=await api('finance/bank-transactions/'+row.id+'?'+filters,'GET',undefined,false,{signal:request.signal});
                            if(alive()&&popup.dialog.open&&at===ticket){show(data.available||[]);if(data.limited)output.append(muted('Refine a pesquisa para encontrar outros lançamentos.'));}
                        }catch(error){if(alive()&&popup.dialog.open&&at===ticket&&error.name!=='AbortError')output.replaceChildren(muted(safeMessage(error)));}
                        finally{controllers.delete(request);if(at===ticket)output.removeAttribute('aria-busy');}
                    };
                    const popup=modal('Escolher lançamento',el('div',{class:'aerp-match-search'},el('div',{class:'aerp-match-search-input'},icon('search'),query),output),true);
                    query.addEventListener('input',event=>{if(event.isComposing)return;clearTimeout(timer);controller?.abort();++ticket;timer=setTimeout(find,280);});
                    query.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();clearTimeout(timer);find();}});
                    popup.dialog.addEventListener('close',()=>{++ticket;clearTimeout(timer);controller?.abort();},{once:true});
                    show(line.available_movements);query.focus();
                }
                async function send(confirmedTarget=false){
                    if(!alive()||state.busy||!line||scopeBusy||scopeError)return;
                    const message=bridge.querySelector('[role=status]'),target=Number(companySelect.value);
                    if((line.possible_duplicate||row.duplicate_candidate)&&!ack.checked){message.textContent='Confira a duplicidade.';return;}
                    let path='match',payload={version:line.version,ack_duplicate:ack.checked,target_company_id:target,confirm_target:confirmedTarget};
                    if(mode==='existing'){
                        if(!selected){message.textContent='Escolha o lançamento.';return;}
                        payload.movement_ids=selected.movement_ids;
                    }else{
                        if(!category.reportValidity()||!center.reportValidity()||!competence.reportValidity())return;
                        if((line.matches.length||line.candidate_limit)&&!ackExisting.checked){message.textContent='Confira os lançamentos já existentes.';return;}
                        path='record';payload={...payload,category_id:Number(category.value),cost_center_id:Number(center.value),contact_id:target===company?Number(contact?.select.value||0):0,label:label.value.trim(),competence_on:competence.value,ack_existing:ackExisting.checked};
                    }
                    if(target!==company&&!confirmedTarget){
                        const confirmation=modal('Confirmar empresa de destino',el('div',{class:'aerp-target-confirm'},icon('company'),el('p',{},'Este movimento será registrado e conciliado em '+companySelect.selectedOptions[0].textContent+' pela conta compartilhada.'),muted('A origem será preservada e o valor será contado na empresa de destino.'),button('Confirmar nesta empresa',()=>{confirmation.close();send(true);},'is-primary')));
                        return;
                    }
                    state.busy=true;card.classList.add('is-matching');card.querySelectorAll('button,input,select').forEach(n=>n.disabled=true);message.textContent='Conciliando…';
                    try{
                        await api('finance/bank-transactions/'+row.id+'/'+path,'POST',payload);
                        if(!alive())return;
                        card.classList.replace('is-matching','is-matched');action.replaceChildren(icon('check'),'Conciliado');message.textContent='Vínculo confirmado';
                        const positions=new Map([...result.querySelectorAll('[data-bank-id]')].map(node=>[node.dataset.bankId,node.getBoundingClientRect().top]));
                        if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&card.animate)await card.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.985)'}],{duration:170,easing:'ease-in',fill:'forwards'}).finished.catch(()=>{});
                        if(alive())await load(1,true,positions);
                    }catch(error){
                        if(alive()){
                            card.classList.remove('is-matching');card.querySelectorAll('button,input,select').forEach(n=>n.disabled=false);draw();message.textContent=safeMessage(error);
                            if(error.retryable)action.textContent='Confirmar envio';
                            else if(error.status===409){action.disabled=true;right.append(button('Atualizar correspondências',()=>load(1,true),'is-small'));}
                        }
                    }finally{state.busy=false;}
                }
                async function scopeChanged(useShared=false){
                    const targetCompany=Number(companySelect.value);
                    if(direction==='expense'&&targetCompany!==company&&useShared!==true){
                        const picked=targetCompany;companySelect.value=String(company);
                        return payOnBehalf(line,picked,()=>load(loaded?.page||1,true),()=>{companySelect.value=String(picked);return scopeChanged(true);});
                    }
                    const ticket=++scopeTicket,target=targetCompany;scopeBusy=true;scopeError='';selected=null;draw();
                    try{
                        const [fresh,opts]=await Promise.all([api('finance/bank-transactions/'+row.id+'?target_company_id='+target),options(direction,target)]);
                        if(!alive()||ticket!==scopeTicket)return;
                        line=fresh;hydrate(opts);mode=line.matches.length?'existing':'new';
                    }catch(error){if(alive()&&ticket===scopeTicket)scopeError=safeMessage(error);}
                    finally{if(alive()&&ticket===scopeTicket){scopeBusy=false;draw();}}
                }
                function hydrate(opts){
                    category.replaceChildren(el('option',{value:''},'Selecione'),...opts.operations.map(c=>el('option',{value:c.id},c.name)));
                    center.replaceChildren(el('option',{value:''},'Selecione'),...opts.centers.map(c=>el('option',{value:c.id},c.name)));
                    if(opts.centers.length===1)center.value=String(opts.centers[0].id);
                }
                card.prepare=async()=>{
                    const controller=new AbortController();controllers.add(controller);
                    try{
                        const [fresh,opts]=await Promise.all([api('finance/bank-transactions/'+row.id,'GET',undefined,false,{signal:controller.signal}),options(direction)]);
                        if(!alive()||!card.isConnected)return;
                        line=fresh;
                        if(line.status!=='pending'||line.version!==row.version){right.replaceChildren(muted('Movimento atualizado.'),button('Consultar movimento',()=>load(1,true),'is-small'));return;}
                        selected=line.matches.length===1&&line.matches[0].date===String(line.posted_on).slice(0,10)&&!line.possible_duplicate&&!row.duplicate_candidate?line.matches[0]:null;
                        mode=line.matches.length||line.candidate_limit?'existing':'new';
                        companySelect=select(null,opts.companies.length?opts.companies.map(c=>[c.id,c.name]):[[company,state.session.company.name]],company);
                        companySelect.addEventListener('change',scopeChanged);
                        category=select(null,[]);category.required=true;center=select(null,[]);center.required=true;hydrate(opts);
                        label=input(null,line.description,'text',{maxlength:190});competence=input(null,String(line.posted_on).slice(0,10),'date',{required:true});
                        ack=input(null,'1','checkbox');ackExisting=input(null,'1','checkbox');
                        const income=row.amount_cents>0;
                        if(feature(income?'customers':'vendors')&&can(income?'contact_read':'vendor_read')){contact=remotePicker('contacts','kind='+(income?'customer':'vendor'),null,[],'Não vincular');disposers.push(()=>contact.dispose?.());}
                        draw();
                    }catch(error){if(alive()&&error.name!=='AbortError')right.replaceChildren(muted(safeMessage(error)),button('Tentar novamente',()=>load(1,true),'is-small'));}
                    finally{controllers.delete(controller);}
                };
                observer.observe(card);
            }
            if(!items.length)list.append(el('div',{class:'aerp-empty'},icon('check'),'Nenhum movimento neste filtro.'));
            return ui.progressiveList?ui.progressiveList(list,{initial:5,step:5,label:'movimentos nesta página'}):list;
        }
        function selectImport(id,account,start,end,check=null){
            activeImport={id,account:String(account),from:start,to:end,check};
            picker.select.value=String(account);
            picker.select.dispatchEvent(new Event('aerp-bank-identity'));
            from.value=start;to.value=end;
            situation.value='pending';tabs.setValue(situation.value);
        }
        function noteForm(line){
            finishForm('Anotação do movimento',[noteField('note',line.note)],values=>api('finance/bank-transactions/'+line.id+'/note','POST',{version:line.version,note:values.note.trim()}),'Salvar anotação');
        }
        async function openAllocation(id,targetCompany=null){
            try{
                const line=await api('finance/bank-transactions/'+id);
                if(current!==epoch)return;
                const list=()=>line.allocations.length?table(['Empresa','Centro de custo','Operação','Valor'],line.allocations.map(part=>[part.company_name||'—',part.name,part.category_name||'—',money(part.amount_cents)])):muted('Este movimento ainda não tem rateio.');
                if(!can('finance_manage')||!['pending','matched'].includes(line.status)||line.allocations.some(part=>part.restricted))return modal('Rateio do extrato',list());
                const direction=line.amount_cents>0?'income':'expense', active=state.session.company.id;
                const query=new URLSearchParams({direction}),url='finance/bank-allocation-options?';
                const initial=await api(url+query);
                if(current!==epoch)return;
                const options=new Map([[active,Promise.resolve(initial)]]);
                const loadOptions=company=>{
                    if(!options.has(company)){
                        const request=api(url+new URLSearchParams({direction,company_id:company})).catch(error=>{options.delete(company);throw error;});
                        options.set(company,request);
                    }
                    return options.get(company);
                };
                const rows=el('div',{class:'aerp-bank-allocation'}),balance=el('strong',{role:'status'});
                const target=Math.abs(line.amount_cents);
                const amounts=()=>[...rows.children].map(row=>row.amount.value.trim()?cents(row.amount.value):0);
                const remainder=()=>target-amounts().reduce((sum,value)=>sum+value,0);
                const update=()=>{
                    try{
                        const left=remainder();
                        balance.textContent=left<0?'Excedente '+money(-left):left?'Falta distribuir '+money(left):'Total distribuído';
                        balance.dataset.state=left===0?'complete':left<0?'error':'pending';
                    }catch(_){balance.textContent='Confira os valores';balance.dataset.state='error';}
                };
                const add=(part=null)=>{
                    if(rows.childElementCount>=12)return;
                    const companies=initial.companies.map(item=>[item.id,item.name]);
                    if(!companies.some(([id])=>id===active))companies.unshift([active,state.session.company.name]);
                    if(part&&!companies.some(([id])=>id===part.company_id))companies.push([part.company_id,part.company_name]);
                    const company=select(null,companies,part?.company_id||targetCompany||active);
                    const center=select(null,[]),operation=select(null,[]),amount=input(null,part?(part.amount_cents/100).toFixed(2):'','text',{required:true,inputmode:'decimal'});
                    const row=el('div',{class:'aerp-bank-allocation-row'},field('Empresa',company),field('Centro de custo',center),field('Operação',operation),field('Valor',amount));
                    const remaining=button('Usar saldo restante',()=>{
                        const others=[...rows.children].filter(item=>item!==row).reduce((sum,item)=>sum+(item.amount.value?cents(item.amount.value):0),0);
                        if(target<=others)throw new Error('Não há saldo restante para esta linha.');
                        amount.value=((target-others)/100).toFixed(2);update();
                    },'is-small');
                    row.append(el('div',{class:'aerp-row-actions'},remaining,button(icon('close'),()=>{row.remove();update();},'is-small is-danger',{'aria-label':'Remover parcela'})));
                    Object.assign(row,{company,center,operation,amount});rows.append(row);
                    let version=0;
                    async function hydrate(saved=null){
                        const seq=++version;row.loading=true;center.disabled=operation.disabled=true;
                        try{
                            const data=await loadOptions(Number(company.value));
                            if(current!==epoch||seq!==version)return;
                            center.replaceChildren(el('option',{value:'0'},'Selecione o centro'),...data.centers.map(item=>el('option',{value:item.id},item.name)));
                            operation.replaceChildren(el('option',{value:'0'},'Sem operação'),...data.operations.map(item=>el('option',{value:item.id},item.name)));
                            center.value=String(data.centers.some(item=>item.id===saved?.cost_center_id)?saved.cost_center_id:0);
                            operation.value=String(data.operations.some(item=>item.id===saved?.category_id)?saved.category_id:0);
                            row.loading=false;center.disabled=operation.disabled=false;
                        }catch(error){if(current===epoch&&seq===version)toast(safeMessage(error),true);}
                    }
                    company.addEventListener('change',()=>hydrate());amount.addEventListener('input',update);hydrate(part);update();
                };
                if(line.allocations.length)line.allocations.forEach(add);else add();
                finishForm('Ratear movimento do extrato',[
                    el('div',{class:'aerp-wide'},el('div',{class:'aerp-bank-allocation-total'},el('div',{},el('small',{},line.description),el('strong',{},'Total '+money(target))),balance),rows,
                        el('div',{class:'aerp-row-actions'},button(el('span',{class:'aerp-button-content'},icon('plus'),'Adicionar parcela'),()=>add(),'is-small is-positive'),button('Dividir igualmente',()=>{
                            const parts=[...rows.children];if(!parts.length||target<parts.length)throw new Error('Adicione parcelas compatíveis com o valor do movimento.');
                            const quotient=Math.floor(target/parts.length);
                            parts.forEach((row,index)=>{row.amount.value=((quotient+(index<target%parts.length?1:0))/100).toFixed(2);});update();
                        },'is-small')))
                ],async ()=>{
                    const allocations=[...rows.children].map(row=>{
                        if(row.loading||!Number(row.center.value))throw new Error('Selecione o centro de custo de cada parcela.');
                        return {company_id:Number(row.company.value),cost_center_id:Number(row.center.value),category_id:Number(row.operation.value),amount_cents:cents(row.amount.value)};
                    });
                    if(allocations.length&&remainder()!==0)throw new Error('Distribua o valor total do movimento.');
                    const saved=await api('finance/bank-transactions/'+line.id+'/allocation','POST',{version:line.version,allocations});
                    if(current===epoch&&line.status==='pending'){
                        situation.value=allocations.length?'reviewed':'pending';
                        tabs.setValue(situation.value);
                    }
                    return saved;
                },'Salvar rateio');
            }catch(error){if(current===epoch)toast(safeMessage(error),true);}
        }
        function duplicateForm(line){
            const candidates=select('keep_id',[['','Selecione o movimento original'],...line.duplicates.map(row=>[row.id,'#'+row.id+' · '+row.description])]);
            candidates.required=true;
            finishForm('Confirmar duplicidade',[el('p',{class:'aerp-wide'},line.description+' · '+day(line.posted_on)+' · '+money(line.amount_cents)),field('Movimento que será mantido',candidates,true),field('Conferi que as duas linhas são o mesmo movimento',input('confirmed','1','checkbox',{required:true}),true)],values=>api('finance/bank-transactions/'+line.id+'/duplicate','POST',{version:line.version,keep_id:Number(values.keep_id),confirmed:values.confirmed==='1'}),'Confirmar duplicidade');
        }
        function duplicateField(line){return line.possible_duplicate?field('Revisei e este movimento é diferente do semelhante já importado',input('ack_duplicate','1','checkbox',{required:true}),true):null;}
        function finishForm(title,fields,submit,label='Confirmar conciliação',highlight=false){
            let border;
            const showBorder=()=>{
                border=document.createElement('div');
                border.className='aerp-reconcile-border';
                border.setAttribute('aria-hidden','true');
                document.body.append(border);
                return border;
            };
            const send=async values=>{
                if(!highlight||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return submit(values);
                const delay=setTimeout(showBorder,180);
                try{
                    const result=await submit(values);
                    clearTimeout(delay);
                    const quick=!border;
                    const cue=border||showBorder();
                    if(quick)cue.classList.add('is-quick');
                    cue.classList.add('is-confirmed');
                    return result;
                }finally{
                    clearTimeout(delay);
                    if(border){
                        const cue=border;
                        cue.classList.add('is-ending');
                        setTimeout(()=>cue.remove(),650);
                        border=null;
                    }
                }
            };
            const popup=formModal(title,fields,send,{submitLabel:label,success:'Conferência salva.',refresh:false,onSuccess:refresh,wide:true});
            requestAnimationFrame(()=>popup.dialog.querySelector('input:not([type="checkbox"]),select,textarea')?.focus());return popup;
        }
        function linkForm(line,focusSearch){
            const endpoint='finance/bank-transactions/'+line.id;
            const name=input('','', 'search',{maxlength:100,placeholder:'Buscar por descrição ou valor. Ex.: aluguel ou 120,00','aria-label':'Descrição ou valor do lançamento'});
            const output=el('div',{class:'aerp-bank-movement-options'});
            const total=el('p',{class:'aerp-bank-selected-total','aria-live':'polite'});
            const selected=new Map();
            let submitControl;
            const sync=()=>{
                const sum=[...selected.values()].reduce((n,item)=>n+item.amount_cents,0);
                const balanced=selected.size>0&&sum===line.amount_cents;
                total.textContent='Selecionado: '+money(sum)+' · Diferença: '+money(line.amount_cents-sum);
                total.classList.toggle('is-balanced',balanced);
                if(submitControl)submitControl.disabled=!balanced;
            };
            const draw=items=>{
                output.replaceChildren(...items.map(item=>{
                    const check=input('','1','checkbox');check.checked=selected.has(item.id);
                    check.addEventListener('change',()=>{if(check.checked)selected.set(item.id,item);else selected.delete(item.id);sync();});
                    return el('label',{},check,el('span',{},el('strong',{},item.label),el('small',{},day(item.date)),components(item)),el('strong',{},money(item.amount_cents)));
                }));
                if(!items.length)output.append(el('p',{},'Nenhum lançamento encontrado. Tente outra data, descrição ou valor.'));
                sync();
            };
            let pending;
            async function search(){
                pending?.abort();const request=new AbortController();pending=request;
                try{
                    const filters=new URLSearchParams();
                    if(name.value.trim())filters.set('search',name.value.trim());
                    output.setAttribute('aria-busy','true');
                    const data=await api(endpoint+(filters.size?'?'+filters:''),'GET',undefined,false,{signal:request.signal});
                    if(request.signal.aborted||!popup.dialog.isConnected||current!==epoch)return;
                    draw(data.available||data.available_movements||[]);
                    if(data.limited||data.candidate_limit)output.append(muted('Refine os filtros para ver outros lançamentos.'));
                }catch(error){if(error.name!=='AbortError')toast(safeMessage(error),true);}
                finally{if(pending===request)output.removeAttribute('aria-busy');}
            }
            const bank=el('section',{class:'aerp-reconcile-side aerp-reconcile-bank','data-tone':line.amount_cents>0?'income':'outgoing'},
                bankIdentity(line.bank_code,line.account_name||'Extrato bancário'),el('h3',{},line.description),
                el('span',{},day(line.posted_on)),el('strong',{class:line.amount_cents<0?'aerp-debit':'aerp-credit'},money(line.amount_cents)));
            const erp=el('section',{class:'aerp-reconcile-side'},
                el('h3',{},'Lançamentos do Avante'),
                el('div',{class:'aerp-match-search-input'},icon('search'),name),
                output,total,el('div',{class:'aerp-bank-secondary'},
                    button('Limpar seleção',()=>{selected.clear();output.querySelectorAll('input[type=checkbox]').forEach(check=>check.checked=false);sync();},'is-small'),
                    button(el('span',{class:'aerp-button-content'},icon('plus'),'Criar lançamento'),()=>{popup.close();recordForm(line).catch(error=>toast(safeMessage(error),true));},'is-small')));
            if(!focusSearch&&line.matches.length===1)selected.set(line.matches[0].id,line.matches[0]);
            draw(line.available_movements);
            const popup=finishForm('Conciliar movimento',[el('div',{class:'aerp-wide aerp-reconcile-compare'},bank,erp),duplicateField(line)],
            async values=>{
                const ids=[...selected.values()].flatMap(item=>item.movement_ids);
                if(!ids.length)throw new Error('Selecione o lançamento correspondente.');
                pending?.abort();
                const result=await api(endpoint+'/match','POST',{version:line.version,movement_ids:ids,ack_duplicate:Boolean(values.ack_duplicate)});
                if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
                    submitControl.classList.add('aerp-reconcile-confirmed');submitControl.textContent='Conciliado';
                    await new Promise(resolve=>setTimeout(resolve,430));
                }
                return result;
            },'Conciliar',true);
            submitControl=popup.dialog.querySelector('button[type=submit]');
            sync();
            let searchTimer;name.addEventListener('input',()=>{clearTimeout(searchTimer);pending?.abort();searchTimer=setTimeout(search,280);});
            popup.dialog.addEventListener('close',()=>{clearTimeout(searchTimer);pending?.abort();},{once:true});
            name.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();clearTimeout(searchTimer);search();}});
            if(focusSearch)requestAnimationFrame(()=>name.focus());
        }
        async function recordForm(line){
            const direction=line.amount_cents>0?'income':'expense';
            const [cats,centers]=await Promise.all([api('finance/categories?direction='+direction+'&per_page=100'),api('finance/centers?per_page=100')]);if(current!==epoch)return;
            if(!cats.items.length){toast('Cadastre uma categoria de '+(direction==='income'?'receita':'despesa')+' antes de registrar.',true);navigate('financial_categories');return;}
            const category=remotePicker('finance/categories','direction='+direction,'category_id',cats.items.filter(item=>item.status==='active'));
            const center=remotePicker('finance/centers','','cost_center_id',centers.items,'Sem centro de custo');
            finishForm('Registrar movimento que falta no financeiro',[el('div',{class:'aerp-wide aerp-form-context'},line.description+' · '+money(line.amount_cents)),field('Descrição no financeiro',input('label','','text',{maxlength:190,placeholder:'Ex.: tarifa da conta'}),false,{tooltip:'Deixe vazio para usar uma referência ao movimento importado. A descrição original do banco continua preservada.'}),field('Categoria',category.node,true),field('Data de competência',input('competence_on',String(line.posted_on).slice(0,10),'date',{required:true}),true),field('Centro de custo',center.node),duplicateField(line),(line.matches.length||line.candidate_limit)?field('Conferi os lançamentos existentes e preciso criar um novo',input('ack_existing','1','checkbox',{required:true}),true):null],values=>api('finance/bank-transactions/'+line.id+'/record','POST',{version:line.version,category_id:Number(values.category_id),cost_center_id:Number(values.cost_center_id||0),label:values.label.trim(),competence_on:values.competence_on,ack_existing:Boolean(values.ack_existing),ack_duplicate:Boolean(values.ack_duplicate)}),'Registrar e conciliar');
        }
        async function correctOrigin(id){
            const current=epoch,line=await api('finance/bank-transactions/'+id);if(current!==epoch)return;
            const items=line.origins||[],show=origin=>origin.kind==='transfer'?ui.transferDetail(origin.id,refresh):ui.titleDetail(origin.id);
            if(items.length===1)return show(items[0]);
            if(!items.length){toast('Abra as informações do movimento para revisar o vínculo.');return detail(id);}
            const popup=modal('Qual registro deseja corrigir?',el('div',{class:'aerp-group-requests'},...items.map(origin=>button([icon('edit'),origin.label],()=>{popup.close();return show(origin);}))),true);
        }
        async function quickUnmatch(id){
            const current=epoch,line=await api('finance/bank-transactions/'+id);if(current!==epoch)return;
            if(line.status!=='matched'){toast('A conferência mudou. Atualize a consulta.');return;}
            return finishForm('Desfazer vínculo do extrato',[
                el('p',{class:'aerp-wide'},day(line.posted_on)+' · '+line.description+' · '+money(line.amount_cents)),
                el('p',{class:'aerp-wide'},'O movimento volta à conferência. Os registros financeiros são preservados e podem ser corrigidos pela origem.'),
                field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)
            ],v=>api('finance/bank-transactions/'+line.id+'/unmatch','POST',{version:line.version,reason:v.reason.trim()}),'Desfazer vínculo');
        }
        async function detail(id,focusSearch=false){
            try{
                const line=await api('finance/bank-transactions/'+id);if(current!==epoch)return;
                if(line.status==='pending'&&can('finance_manage')&&!line.possible_duplicate&&!line.duplicates?.length)return linkForm(line,focusSearch);
                const content=el('div',{class:'aerp-bank-detail','data-tone':line.amount_cents>0?'income':'outgoing'},el('div',{class:'aerp-bank-entry-head'},status(line),el('strong',{class:line.amount_cents<0?'aerp-debit':'aerp-credit'},money(line.amount_cents))),el('p',{},day(line.posted_on)),el('h3',{},line.description),line.possible_duplicate?el('p',{class:'aerp-inline-warning'},'Outro arquivo contém um movimento semelhante. Confira antes de confirmar.'):null,line.note?el('p',{},'Observação interna: '+line.note):null,line.review_reason?el('p',{},'Motivo da conferência: '+line.review_reason):null);
                const popup=modal('Conferir movimento do banco',content,true);
                if(line.on_behalf){content.append(el('section',{class:'aerp-on-behalf-route'},icon('company'),el('strong',{},line.on_behalf.company_name?'Pagamento de '+line.on_behalf.company_name:'Pagamento por outra empresa'),line.on_behalf.can_reverse?button([icon('undo'),'Desfazer pagamento'],()=>{popup.close();return reverseOnBehalf(line.id,()=>load(loaded?.page||1,true));},'is-small'):null));}
                if(line.assignment){
                    content.append(el('section',{class:'aerp-assignment-status'},icon('company'),el('strong',{},'Atribuído a '+line.assignment.company_name),muted(line.assignment.returnable?'O movimento pode voltar à conferência da empresa de origem.':'Para devolver à origem, desfaça o vínculo e revise a baixa e o rateio na empresa de destino.'),button('Devolver à origem',()=>{popup.close();finishForm('Devolver movimento à origem',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],values=>api('finance/bank-transactions/'+line.id+'/assignment/return','POST',{version:line.version,reason:values.reason}),'Devolver à conferência');},'is-small aerp-action-detail',{disabled:!line.assignment.returnable})));
                }
                if(line.duplicate_of)content.append(el('p',{},'Movimento mantido · #'+line.duplicate_of));
                if(line.review_status==='allocated')content.append(el('p',{class:'aerp-callout'},'Conferido pelo rateio. Você pode vincular um lançamento do ERP quando houver correspondência.'));
                if(line.allocations?.length)content.append(table(['Centro de custo','Valor rateado'],line.allocations.map(part=>[part.name,money(part.amount_cents)])));
                if(line.status==='matched'){
                    const labels={base:'Principal líquido',interest:'Juros',penalty:'Multa',fee:'Tarifa'};
                    content.append(table(['Lançamento vinculado','Valor'],line.links.map(link=>{
                        const label=labels[String(link.kind||'').split('_').at(-1)]||'Movimento financeiro';
                        return [label+' · #'+link.movement_id,money(link.amount_cents)];
                    })));
                }
                if(line.history?.length)content.append(el('details',{},el('summary',{},'Histórico da conferência'),table(['Data UTC','Ação','Motivo'],line.history.map(event=>[day(event.date)+' '+event.date.slice(11,16),({'finance.bank.match':'Conciliação confirmada','finance.bank.unmatch':'Conciliação desfeita','finance.bank.ignored':'Movimento desconsiderado','finance.bank.pending':'Conferência reaberta','finance.bank.note':'Observação alterada','finance.bank.allocation':'Rateio alterado','finance.bank.duplicate':'Duplicidade confirmada','finance.bank.duplicate_reopened':'Duplicidade reaberta'})[event.action]||'Conferência atualizada',event.reason]))));
                if(can('finance_manage')&&line.review_status!=='assigned'){
                    if(line.status==='pending'){
                        if(line.duplicates?.length)content.append(button('Revisar duplicidade',()=>{popup.close();duplicateForm(line);},'is-small'));
                        content.append(el('h3',{},line.matches.length?'Possíveis correspondências':'Escolha como registrar'));
                        content.append(button('Buscar lançamentos',()=>{popup.close();linkForm(line,true);},'is-small'));
                        if(line.candidate_limit)content.append(mutatedHint());
                        content.append(button(el('span',{class:'aerp-button-content'},icon('plus'),'Registrar o que falta no financeiro'),()=>{popup.close();recordForm(line).catch(error=>toast(safeMessage(error),true));},'is-small '+(line.amount_cents>0?'is-income':'is-outgoing')));
                    }
                    const actions=el('div',{class:'aerp-bank-secondary'},button('Adicionar observação',()=>{popup.close();finishForm('Observação do movimento',[noteField('note',line.note)],values=>api('finance/bank-transactions/'+line.id+'/note','POST',{version:line.version,note:values.note.trim()}),'Salvar observação');},'is-small'));
                    if(line.status==='matched')actions.append(button('Desfazer conciliação',()=>{popup.close();finishForm('Desfazer conciliação',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],values=>api('finance/bank-transactions/'+line.id+'/unmatch','POST',{version:line.version,reason:values.reason}),'Desfazer vínculo');},'is-small'));
                    else actions.append(button(['ignored','duplicate'].includes(line.status)?'Voltar para conferência':'Desconsiderar movimento',()=>{popup.close();finishForm(['ignored','duplicate'].includes(line.status)?'Reabrir conferência':'Desconsiderar movimento',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],values=>api('finance/bank-transactions/'+line.id+'/ignore','POST',{version:line.version,reason:values.reason}),['ignored','duplicate'].includes(line.status)?'Reabrir':'Desconsiderar');},'is-small'));
                    content.append(actions);
                }
            }catch(error){toast(safeMessage(error),true);}
        }
        function mutatedHint(){return muted('Há mais movimentos neste intervalo do que a prévia comporta. Confira o financeiro antes de criar um novo lançamento.');}
        function dayNote(data){
            const chosen=input('date',data.period.to,'date',{required:true,min:data.period.from,max:data.period.to});const text=input('note','','text',{maxlength:500});let version=0;
            const sync=()=>{const old=data.daily_notes.find(item=>String(item.posted_on).slice(0,10)===chosen.value);text.value=old?.note||'';version=old?.version||0;};sync();chosen.addEventListener('change',sync);
            finishForm('Anotação para o relatório',[field('Dia',chosen,true),field('Observação do dia',text,false,{tooltip:'Aparece junto aos movimentos deste dia no relatório. Não altera valores.'})],values=>api('finance/bank-day-notes','POST',{account_id:data.account.id,date:values.date,version,note:values.note.trim()}),'Salvar anotação');
        }
        function showBalance(c){
            const expected=c.source==='manual'?'Saldo informado':'Saldo do arquivo';
            const moneyCard=(label,value)=>el('div',{},el('span',{},label),el('strong',{},money(value)));
            const hint=c.hints?.[0];
            modal('Conferência de saldo',el('section',{class:'aerp-balance-check', 'data-tone':c.matches?'income':'outgoing'},
                el('div',{class:'aerp-balance-check-head'},icon(c.matches?'check':'info'),el('div',{},
                    el('h3',{},c.matches?'Os saldos conferem':'Há uma diferença a revisar'),el('p',{},'Posição em '+day(c.date)))),
                el('div',{class:'aerp-balance-check-values'},moneyCard(expected,c.expected_cents),moneyCard('Saldo registrado no ERP',c.erp_cents),moneyCard('Diferença · ERP menos banco',c.difference_cents)),
                c.source==='manual'&&Number.isSafeInteger(c.file_closing_cents)&&c.file_closing_cents!==c.expected_cents?
                    el('p',{class:'aerp-inline-warning'},'O saldo do arquivo é '+money(c.file_closing_cents)+'. Confira se o saldo digitado é da mesma data.'):null,
                hint?el('p',{},'Um registro '+(hint.source==='bank'?'do banco ainda sem vínculo':'do ERP ainda sem vínculo')+' tem valor compatível: '+money(hint.amount_cents)+' em '+day(hint.date)+'. Confira a origem antes de vincular.'):
                    c.split_hint?el('p',{},'Em '+day(c.split_hint.date)+', dois movimentos do extrato somam a diferença: '+c.split_hint.amounts_cents.map(money).join(' e ')+'. Confira se o valor foi registrado em conjunto no ERP.'):
                    c.ambiguous?el('p',{},'Há mais de uma hipótese para a diferença. Confira datas e descrições antes de vincular.'):
                    !c.matches?el('p',{},'Confira o saldo inicial, as datas de corte e se o débito ou crédito foi dividido em vários lançamentos.'):null),true);
        }
        function recordAdditional(){
            const content=el('div',{class:'aerp-bank-record-choice'});
            const popup=modal('Registrar movimento no ERP',content);
            for(const [direction,label,symbol] of [['income','Registrar entrada','moneyIn'],['expense','Registrar saída','moneyOut']]){
                content.append(button(el('span',{class:'aerp-button-content'},icon(symbol),label),async()=>{
                    const accountId=Number(picker.select.value);
                    await popup.close();
                    if(current===epoch)return ui.entryForm(direction,{accountId,onSuccess:refresh});
                },direction==='income'?'is-income':'is-outgoing'));
            }
        }
        function upload(){
            const eligible=accounts.items.filter(account=>account.kind==='bank'&&account.status==='active');
            if(!eligible.length){
                modal('Importar extrato',el('div',{class:'aerp-bank-detail'},el('p',{},'Cadastre uma conta bancária ativa para importar o extrato.'),pageLink('Contas e bancos','financial_accounts')));
                return;
            }
            const target=select('target_account',[['','Selecione o banco'],...eligible.map(account=>[account.id,account.name])],
                bankSelected()?picker.select.value:'');
            target.required=true;
            const confirm=input('confirm_account','1','checkbox',{required:true});
            const confirmation=field('Conferi que o arquivo pertence à conta selecionada',confirm,true);
            target.addEventListener('change',()=>{confirm.checked=false;});
            const file=input('statement','','file',{accept:'.ofx,.csv,.xml',required:true}),format=select('format',[['ofx','OFX'],['csv','CSV'],['camt053','XML CAMT.053']]);
            const dateFormat=select('date_format',[['br','Dia/mês/ano'],['iso','Ano-mês-dia']]),decimal=select('decimal_separator',[[',','Vírgula (1.234,56)'],['.','Ponto (1,234.56)']]);
            const mapping=el('div',{class:'aerp-wide aerp-bank-csv'});let mapReady=false;
            const csv=el('div',{class:'aerp-wide aerp-bank-csv'},field('Datas no CSV',dateFormat),field('Separador decimal',decimal),mapping,el('p',{},'Selecione as colunas do arquivo. Use um único valor por linha: negativo nas saídas, positivo nas entradas. Cabeçalho obrigatório e arquivo UTF-8.'));
            const mapColumns=async()=>{mapReady=false;mapping.replaceChildren();const selected=file.files?.[0];if(!selected||selected.size>524288)return;
                const raw=await selected.text();if(file.files?.[0]!==selected)return;const head=raw.replace(/^\uFEFF/,'').split(/\r?\n/)[0],delimiter=(head.match(/;/g)||[]).length>(head.match(/,/g)||[]).length?';':',';
                const names=[];let label='',quoted=false;for(let i=0;i<head.length;i++){const char=head[i];if(char==='"'){if(quoted&&head[i+1]==='"'){label+='"';i++;}else quoted=!quoted;}else if(char===delimiter&&!quoted){names.push(label.trim());label='';}else label+=char;}names.push(label.trim());if(names.length>30||names.length<3){mapping.append(muted('Use um CSV com cabeçalho e até 30 colunas.'));return;}
                const labels={date:'Coluna de data',description:'Coluna de descrição',amount:'Coluna de valor',id:'Identificador bancário'},aliases={date:['data','date'],description:['descricao','descrição','description','historico','histórico'],amount:['valor','amount'],id:['identificador','id','documento']};
                Object.entries(labels).forEach(([key,title],index)=>{let initial=names.findIndex(name=>aliases[key].includes(name.toLowerCase()));if(initial<0)initial=key==='id'?-1:index;const choices=names.map((name,i)=>[i,(i+1)+' · '+name.slice(0,70)]);if(key==='id')choices.unshift([-1,'Arquivo sem identificador']);mapping.append(field(title,select('column_'+key,choices,String(initial))));});mapReady=true;
            };
            const sync=()=>{csv.hidden=format.value!=='csv';if(format.value==='csv')mapColumns().catch(()=>{mapReady=false;});};sync();format.addEventListener('change',sync);file.addEventListener('change',()=>{const extension=file.files?.[0]?.name.split('.').pop()?.toLowerCase();format.value=extension==='xml'?'camt053':extension==='csv'?'csv':'ofx';sync();});
            const closing=input('expected_closing','','text',{inputmode:'decimal',maxlength:20,placeholder:'Opcional'});
            formModal('Importar extrato do banco',[field('Conta bancária',ui.bankSelect(target,id=>eligible.find(account=>String(account.id)===id)?.bank_code),true),field('Arquivo do extrato',fileDrop(file,'Escolher extrato',512*1024),true,{tooltip:'Até 512 KB e 500 movimentos. São aceitos OFX, CSV e CAMT.053 XML .02, .04 ou .08.'}),field('Formato',format,true),csv,field('Saldo do banco na data final',closing,false,{tooltip:'Opcional. Use o saldo contábil da última data do extrato.'}),confirmation],async values=>{
                const selected=file.files?.[0];if(!selected||selected.size>524288)throw new Error('Escolha um arquivo de até 512 KB.');
                const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Não foi possível ler o arquivo.'));reader.readAsDataURL(selected);});
                if(values.format==='csv'&&!mapReady)throw new Error('Confira as colunas do CSV antes de enviar.');
                const columns=values.format==='csv'?Object.fromEntries(['date','description','amount','id'].map(key=>[key,key==='id'&&Number(values.column_id)===-1?null:Number(values['column_'+key])])):undefined;
                const response=await api('finance/bank-imports','POST',{account_id:Number(values.target_account),format:values.format,content,...(values.expected_closing.trim()?{expected_closing_cents:values.expected_closing.trim().startsWith('-')?-cents(values.expected_closing.trim().slice(1)):cents(values.expected_closing.trim())}:{}),confirm_account:Boolean(values.confirm_account),date_format:values.date_format,decimal_separator:values.decimal_separator,...(columns?{columns}:{})});picker.select.value=values.target_account;picker.select.dispatchEvent(new Event('aerp-bank-identity'));if(response.from&&response.to){from.value=response.from;to.value=response.to;}situation.value='pending';tabs.setValue(situation.value);return response;
            },{wide:true,submitLabel:'Conferir arquivo',success:'Extrato recebido. Revise os movimentos.',refresh:false,onSuccess:response=>{
                if(current!==epoch)return;
                selectImport(response.id,picker.select.value,response.from,response.to,response.balance_check);
                toast(response.already_imported?'Arquivo já importado. Nenhum novo movimento foi criado.':response.imported_count+' movimentos adicionados · '+response.duplicate_count+' duplicados ignorados.');
                refresh();
            }});
        }
        async function history(){
            if(!bankSelected()){toast('Selecione uma conta bancária ativa.',true);return;}
            const account=picker.select.value;
            try{
                const data=await api('finance/bank-imports?'+new URLSearchParams({account_id:account,per_page:'25'}));
                if(current!==epoch||picker.select.value!==account)return;
                const popup=modal('Arquivos importados',el('div',{},table(['Recebido','Formato','Período','Adicionados','Duplicados',''],data.items.map(item=>[
                    day(item.created_at),item.format.toUpperCase(),day(item.from_on)+' a '+day(item.to_on),
                    String(item.imported_count),String(item.duplicate_count),button('Conferir',()=>{
                        popup.close();selectImport(item.id,account,item.from_on.slice(0,10),item.to_on.slice(0,10));refresh();
                    },'is-small')])),muted('Últimos 25 arquivos desta conta. O arquivo original não fica guardado.')),true);
            }catch(error){toast(safeMessage(error),true);}
        }
        const importButton=can('finance_manage')?button(el('span',{class:'aerp-button-content'},icon('download'),'Importar extrato'),upload,'is-primary'):null;
        const historyButton=button('Arquivos importados',history,'is-small');
        const consolidated=feature('reports')&&can('report_read')&&state.session.role==='owner'?button([icon('reports'),'Extrato consolidado'],()=>openFinanceReport('finance_statement',{account_id:picker.select.value,from:from.value,to:to.value,scope:'shared'}),'is-small'):null;
        const toolbar=el('div',{class:'aerp-bank-toolbar'},el('div',{},importButton,can('finance_manage')?button([icon('plus'),'Registrar movimento'],recordAdditional,'is-small aerp-action-soft',{'data-tone':'bank'}):null,historyButton),el('div',{},consolidated,report));
        const filterStatus=field('Conferência',situation);filterStatus.hidden=true;
        const form=el('form',{class:'aerp-bank-filters'},field('Conta',picker.node,false),field('De',from),field('Até',to),filterStatus,el('button',{type:'submit',class:'aerp-button'},'Consultar'));
        let reviewStatus=situation.value;
        const tabs=ui.segmented(reviewTabs,situation.value,value=>{reviewStatus=value;situation.value=value;return load();},'Conferência dos movimentos','aerp-bank-tabs aerp-segmented-wide aerp-bank-underline');
        const syncAccount=()=>{if(consolidated)consolidated.hidden=!accounts.items.some(a=>String(a.id)===picker.select.value&&Number(a.shared)===1);tabs.hidden=cashSelected();if(importButton)importButton.hidden=cashSelected();historyButton.hidden=cashSelected();};
        syncAccount();
        form.addEventListener('submit',event=>{event.preventDefault();load();});picker.select.addEventListener('change',()=>{
            syncAccount();
            if(cashSelected())situation.value='all';
            else situation.value=reviewStatus;
            load();
        });situation.addEventListener('change',()=>load());
        load(seeded?1:remembered.page||1);
        if(requested?.id){if(requested.action==='allocation')openAllocation(requested.id);else detail(requested.id);}
        return el('div',{class:'aerp-banking'},toolbar,tabs,form,result);
    }
    return {render,dispose,reset,prepare};
};
