/* Financial workflows, scoped and calculated by the ERP domain. */
window.AERP_FINANCE=function(ui){
    'use strict';
    const errorMessage=error=>['TypeError','ReferenceError','SyntaxError'].includes(error.name)?'Não foi possível apresentar os dados. Atualize a consulta.':error.message;
    const {state,api,el,button,input,field,helpIcon,select,muted,icon,money,number,date,cents,integer,can,feature,toast,modal,formModal,remotePicker,paging,pageLink,navigate,renderView,skeleton,openFinanceReport,openCategoryReport,openStatement,getActions,attachments}=ui;
    const table=(headers,rows)=>ui.table(headers,rows,{preview:true});
    const bankCatalogWrite=()=>can('finance_manage')&&!Array.isArray(state.session.account_ids);
    const term=ui.term||((_key,fallback)=>fallback);
    const unavailableChart=model=>el('section',{class:'aerp-card aerp-finance-chart'},el('h2',{},model.title),muted('Gráfico indisponível. Confira os valores no detalhamento.'));
    const charts=window.AERP_FINANCE_CHARTS?.({el,button,money,number,progressiveList:ui.progressiveList})||{bars:unavailableChart,trend:unavailableChart,donut:unavailableChart,motion:()=>{},dispose:()=>{}};
    const instruments=window.AERP_INSTRUMENTS?.({...ui,titleDetail});
    const fixedAssets=window.AERP_FIXED_ASSETS?.({...ui,titleDetail});
    const registers=window.AERP_FINANCIAL_REGISTERS?.({...ui,titleDetail});
    const investments=window.AERP_INVESTMENTS?.({...ui,titleDetail});
    const banking=window.AERP_BANKING?.({...ui,table,entryForm,titleDetail,transferForm,transferDetail,editMovement});
    let epoch=0,filterCompany=null,categorySeed=null,activitySeed=null,motionCleanup=()=>{};const activeReads=new Set();const baseFilters={status:'open',search:'',basis:'due',period:'all',from:'',to:'',category_id:'0',cost_center_id:'0',account_id:'0'};const saved={income:{...baseFilters},expense:{...baseFilters}};
    const today=ui.today||((value=new Date())=>value.toISOString().slice(0,10)),day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}/.test(value)?value.slice(0,10).split('-').reverse().join('/'):'—';
    const settlementMethods=[['pix','Pix'],['boleto','Boleto'],['cash','Dinheiro'],['transfer','Transferência'],
        ['debit','Cartão de débito'],['credit','Cartão de crédito'],['other','Outra forma']];
    const directDebit=['direct_debit','Débito em conta'];
    const paymentLabels=Object.fromEntries([...settlementMethods,directDebit]);
    const explanations={'Saldo antes do período':'Saldo inicial informado e todos os movimentos anteriores ao primeiro dia, nas contas selecionadas.','Saldo ao final':'Saldo anterior, mais ajustes de abertura e todas as entradas, menos todas as saídas das contas selecionadas.','Entradas no filtro':'Movimentos positivos no período que correspondem aos filtros. Inclui transferências e estornos quando selecionados.','Saídas no filtro':'Movimentos negativos no período que correspondem aos filtros. Um filtro não altera o saldo total das contas.','A receber':'Soma do principal ainda aberto nos títulos a receber.','A pagar':'Soma do principal ainda aberto nos títulos a pagar.','Recebimentos vencidos':'Valor aberto com vencimento anterior a hoje.','Pagamentos vencidos':'Valor aberto com vencimento anterior a hoje.','Em aberto':'Parte do valor total que ainda não foi registrada como recebida ou paga.','Data de competência':'Data usada para agrupar o título pela referência gerencial, mesmo quando o dinheiro entra ou sai em outro dia.','Valor total':'Soma original das parcelas.','Categoria':'Classificação usada para agrupar receitas e despesas nos relatórios.'};
    const titled=(label,inButton=false)=>el('span',{class:'aerp-finance-label'},label,explanations[label]?(inButton?el('span',{class:'aerp-help',title:explanations[label],'data-help':explanations[label]},'?'):helpIcon(label,explanations[label])):null);
    const card=(label,value,detail='')=>el('article',{class:'aerp-card aerp-metric'},titled(label),el('strong',{},value),detail ? el('small',{class:'aerp-muted'},detail) : null);
    const banks=[['','Não informado'],['001','Banco do Brasil'],['004','Banco do Nordeste'],['033','Santander'],['077','Inter'],['104','Caixa'],['133','Cresol'],['212','Banco Original'],['237','Bradesco'],['246','Banco ABC Brasil'],['260','Nubank'],['290','PagBank'],['323','Mercado Pago'],['336','C6 Bank'],['341','Itaú'],['422','Safra'],['748','Sicredi'],['756','Sicoob']];
    const archiveRecord=(kind,row)=>formModal(row.status==='archived'?'Restaurar cadastro':'Arquivar cadastro',[el('p',{class:'aerp-wide'},row.name+' · O histórico será preservado.')],()=>api('finance/archive','POST',{kind,id:row.id,version:row.version,archived:row.status!=='archived'}));
    const bankIdentity=account=>el('span',{class:'aerp-bank-identity'},account.bank_code?el('img',{src:ui.bankLogo?.(account.bank_code)||'',alt:'',width:32,height:32,loading:'lazy',decoding:'async'}):icon('bank'),el('span',{},account.name));
    let dreGroups=[['excluded','Fora da DRE (movimento patrimonial)'],['unclassified','Não classificada'],['revenue','Receita bruta'],['deduction','Deduções de receita'],['cost','Custos'],['operating_expense','Despesas operacionais'],['financial_income','Receitas financeiras'],['financial_expense','Despesas financeiras'],['other_income','Outras receitas'],['other_expense','Outras despesas'],['tax','Tributos sobre o resultado'],['depreciation','Depreciação'],['amortization','Amortização']];
    const dfcGroups=[['unclassified','Não classificada'],['operating','Operacional'],['investing','Investimento'],['financing','Financiamento']];
    const accountMetric=(label,value,direction,status='open')=>button(el('span',{class:'aerp-finance-metric-content'},titled(label,true),el('strong',{},money(value)),el('span',{class:'aerp-finance-metric-destination'},'Ver contas',icon('arrow'))),()=>{saved[direction]={...baseFilters,status,search:''};ui.workspaceState?.set(direction==='income'?'receivables':'payables',{...saved[direction],page:1});navigate(direction==='income'?'receivables':'payables');},'aerp-card aerp-finance-metric-link',{'aria-label':label+': '+money(value)+'. Ver contas.'});
    function titleStatus(title){if(title.status==='cancelled')return el('span',{class:'aerp-pill'},'Cancelada');if(!title.remaining_cents)return el('span',{class:'aerp-pill is-success'},'Quitada');if(title.overdue_cents>0)return el('span',{class:'aerp-pill is-danger'},title.remaining_cents<(title.selected_total_cents??title.total_cents)?'Parcial · vencida':'Vencida');return el('span',{class:'aerp-pill'},title.remaining_cents<(title.selected_total_cents??title.total_cents)?'Parcial':'Em aberto');}
    const companyContext=(tone='bank')=>el('div',{class:'aerp-wide aerp-form-context is-'+tone,role:'group','aria-label':'Empresa deste registro'},el('span',{class:'aerp-form-context-icon','aria-hidden':'true'},icon('company')),el('span',{class:'aerp-form-context-copy'},el('small',{},'Empresa'),el('strong',{},state.session?.company?.name||'Empresa ativa')));
    const panel=(label,...nodes)=>el('section',{class:'aerp-card aerp-panel'},el('h2',{class:'aerp-section-title'},icon('cash'),label),nodes);
    function dispose(){motionCleanup();investments?.dispose();registers?.dispose();instruments?.dispose();fixedAssets?.dispose();++epoch;activeReads.forEach(controller=>controller.abort());activeReads.clear();charts.dispose?.();banking?.dispose();}
    function reset(){dispose();banking?.reset();saved.income={...baseFilters};saved.expense={...baseFilters};filterCompany=null;categorySeed=null;activitySeed=null;}
    const signedCents=value=>{const raw=String(value).trim();return raw.startsWith('-') ? -cents(raw.slice(1)) : cents(raw);};
    async function accountForm(next=null){return formModal('Cadastrar conta financeira',[field('Nome da conta',input('name','','text',{required:true,maxlength:100}),true,{tooltip:'Use um nome reconhecível, como Banco principal ou Caixa da loja.'}),field('Tipo de conta',select('kind',[['bank','Banco'],['cash','Caixa financeiro'],['clearing','Repasses a receber']]),true,{tooltip:'Banco e Caixa registram saldos informados por você. Repasses a receber acompanham valores de intermediários; nenhuma opção conecta uma instituição financeira.'}),field('Instituição bancária · opcional',ui.bankSelect(select('bank_code',banks),value=>value),false,{tooltip:'Identificação visual. Não conecta sua conta ao banco.'}),field('Saldo inicial',input('opening','0.00','text',{required:true,inputmode:'decimal'}),false,{tooltip:'Valor conferido por você na data inicial. Os movimentos posteriores alteram o saldo registrado.'}),field('Data inicial',input('opening_on',today(),'date',{required:true,max:today()}),false,{tooltip:'Dia em que você conferiu o saldo inicial.'}),feature('pos')?el('p',{class:'aerp-wide aerp-muted'},'O fechamento do ponto de venda é realizado em Meu caixa.'):null],values=>api('finance/accounts','POST',{name:values.name.trim(),kind:values.kind,bank_code:values.kind==='bank'?values.bank_code:'',opening_cents:signedCents(values.opening),opening_on:values.opening_on}),{refresh:!next,onSuccess:()=>{if(typeof next==='function')setTimeout(()=>Promise.resolve(next()).catch(error=>toast(error.message,true)),0);}});}
    function categoryForm(direction='income',next=null,group='unclassified',options={}){
        const fixed=Boolean(next)||Boolean(options.fixedDirection)||group!=='unclassified';
        const nature=select('direction',[['income','Valores a receber'],['expense','Valores a pagar']],direction);
        const line=select('dre_group',[]),custom=input('dre_label','','text',{maxlength:100,placeholder:'Opcional · detalhamento da linha'});
        const sync=()=>{const d=fixed?direction:nature.value;line.replaceChildren(...dreGroups.filter(([key])=>d==='income'?['excluded','unclassified','revenue','financial_income','other_income'].includes(key):!['revenue','financial_income','other_income'].includes(key)).map(([id,label])=>el('option',{value:id},label)));line.value=[...line.options].some(o=>o.value===group)?group:'unclassified';};
        nature.addEventListener('change',sync);sync();
        return formModal('Cadastrar operação financeira',[
            field('Nome da operação',input('name','','text',{required:true,maxlength:100}),true),
            fixed?null:field('Usar para',nature,true),
            field('Linha do DRE',line,true,{tooltip:'Destino exato no demonstrativo. Fora da DRE mantém movimentos patrimoniais fora do resultado.'}),
            field('Detalhamento da linha · opcional',custom,true),
            field('Operação fixa ou variável',select('cost_behavior',[['unspecified','Não definida'],['fixed','Fixa'],['variable','Variável']]),true)
        ],async values=>{const result=await api('finance/categories','POST',{name:values.name.trim(),direction:fixed?direction:values.direction,dre_group:values.dre_group,dre_label:values.dre_label.trim(),cost_behavior:values.cost_behavior});if(next)setTimeout(()=>{Promise.resolve(next()).catch(error=>toast(error.message,true));},0);return result;},{refresh:!next,success:'Operação financeira criada.',...options});
    }
    function centerForm(center=null,next=null){
        const code=input('consolidation_code',center?.consolidation_code||'','text',{maxlength:32,autocapitalize:'characters'});
        code.addEventListener('input',()=>{code.value=code.value.toUpperCase();});
        return formModal(center?'Código de consolidação':'Adicionar centro de custo',[
            center?el('p',{class:'aerp-wide'},center.name):field('Nome do centro',input('name','','text',{required:true,maxlength:100}),true),
            field('Código de consolidação (opcional)',code,true,{tooltip:'Use o mesmo código em cada empresa da organização que deve contribuir para este centro na DRE.'})
        ],values=>center?api('finance/centers/'+center.id+'/code','PUT',{version:center.version,consolidation_code:values.consolidation_code}):api('finance/centers','POST',{name:values.name.trim(),consolidation_code:values.consolidation_code}),{refresh:!next,success:'Centro de custo salvo.',onSuccess:next||undefined});
    }
    async function contractSelect(selected=0,label=''){
        if(!can('finance_manage')||!can('contracts_manage'))return null;
        const {items}=await api('finance/registers?area=contracts&per_page=100');
        if(selected&&!items.some(item=>item.id===selected))items.push({id:selected,name:label||'Contrato vinculado'});
        return select('contract_register_id',[[0,'Sem vínculo'],...items.map(item=>[item.id,item.name])],selected);
    }
    async function entryForm(direction='income',options={}){
        const current=epoch;
        const [accounts,cats,centers,contract]=await Promise.all([api('finance/accounts?per_page=100'),api('finance/categories?'+new URLSearchParams({direction,per_page:100})),api('finance/centers?per_page=100'),contractSelect()]);if(current!==epoch)return;
        const activeAccounts=accounts.items.filter(item=>item.status==='active'),categories=cats.items.filter(item=>item.status==='active');
        if(!activeAccounts.length){if(Array.isArray(state.session.account_ids)){toast('Solicite ao responsável acesso a uma conta ativa.',true);return;}return accountForm(()=>entryForm(direction,options));}
        if(!categories.length)return categoryForm(direction,()=>entryForm(direction,options));
        const preferred=activeAccounts.some(account=>account.id===options.accountId)?options.accountId:null;
        const accountInput=options.onSuccess?ui.accountSelect('account_id',activeAccounts,preferred||'0',[[0,'Selecione a conta']]):ui.accountSelect('account_id',activeAccounts);
        const received=direction==='income',amount=input('amount','','text',{required:true,inputmode:'decimal'}),posted=input('posted_on',today(),'date',{required:true,max:today()}),competence=input('competence_on',today(),'date',{required:true});
        let customCompetence=false;competence.addEventListener('input',()=>customCompetence=true);posted.addEventListener('change',()=>{if(!customCompetence)competence.value=posted.value;});
        const activeCenters=centers.items.filter(item=>item.status==='active');
        if(!activeCenters.length)return centerForm(null,()=>entryForm(direction,options));
        const center=remotePicker('finance/centers','active=1','cost_center_id',activeCenters,'Selecione o centro',activeCenters.length===1?activeCenters[0].id:0);
        center.select.options[0].value='';
        center.select.required=true;
        const method=select('payment_method',[['','Não especificada'],...settlementMethods,
            ...(!received&&activeAccounts.some(item=>item.kind==='bank')?[directDebit]:[])]);
        method.addEventListener('change',()=>{
            const target=accountInput.querySelector('select');
            if(!target)return;
            const previous=target.value;
            const accounts=method.value==='direct_debit'?activeAccounts.filter(item=>item.kind==='bank'):activeAccounts;
            target.replaceChildren(...(options.onSuccess?[el('option',{value:0},'Selecione a conta')]:[]),
                ...accounts.map(item=>el('option',{value:item.id},item.name)));
            if([...target.options].some(option=>option.value===previous))target.value=previous;
            target.dispatchEvent(new Event('aerp-bank-identity'));
        });
        const extras=el('details',{class:'aerp-wide aerp-finance-optional'},el('summary',{},'Competência e identificação'),
            el('div',{class:'aerp-fields'},field('Data de competência',competence),field('Documento ou referência',input('document_ref','','text',{maxlength:100}))));
        const popup=formModal(received?term('entry_income','Registrar entrada recebida'):term('entry_expense','Registrar saída paga'),[companyContext(),field('Descrição (opcional)',input('label','','text',{maxlength:190}),true,{tooltip:'Se deixar vazio, o lançamento usa o nome da operação.'}),field('Valor',amount,false),field('Data do movimento',posted,false,{tooltip:'Dia da entrada ou saída já realizada. Para um valor futuro, use Contas a receber ou Contas a pagar.'}),field(received?'Conta de recebimento':'Conta de pagamento',accountInput,false),field('Operação',select('category_id',categories.map(item=>[item.id,item.name])),false,{tooltip:'Agrupa o valor nos relatórios e preserva o vínculo com a receita ou despesa.'}),field('Centro de custo',center.node,false),field('Forma de pagamento',method,false),contract?field('Contrato · opcional',contract,true):null,extras],values=>api('finance/entries','POST',{direction,label:values.label.trim(),amount_cents:cents(values.amount),account_id:integer(values.account_id),category_id:integer(values.category_id),posted_on:values.posted_on,competence_on:values.competence_on,cost_center_id:integer(values.cost_center_id),payment_method:values.payment_method,document_ref:values.document_ref.trim(),...(contract?{contract_register_id:integer(values.contract_register_id,0)}:{})}),{submitLabel:received?term('entry_income','Registrar entrada'):term('entry_expense','Registrar saída'),success:received?'Entrada registrada.':'Saída registrada.',...(options.onSuccess?{refresh:false,onSuccess:options.onSuccess}:{})});requestAnimationFrame(()=>popup.dialog.querySelector('input[name="label"]').focus());return popup;
    }
    function monthlyDate(start,offset){const [year,month,day]=start.split('-').map(Number);const last=new Date(Date.UTC(year,month+offset,0)).getUTCDate();return new Date(Date.UTC(year,month-1+offset,Math.min(day,last))).toISOString().slice(0,10);}
    async function titleForm(direction,origin=null,defaults={}){
        const current=epoch;const [cats,centers,contract]=await Promise.all([api('finance/categories?'+new URLSearchParams({direction,per_page:100})),api('finance/centers?per_page=100'),contractSelect()]);if(current!==epoch)return;
        const categories=(cats.items || []).filter(cat=>cat.status==='active');if(!categories.length){return categoryForm(direction,()=>titleForm(direction,origin));}
        const vendorAllowed=direction==='expense' && feature('vendors') && can('vendor_read');const contactAllowed=direction==='income' && can('contacts.read');let picker=null;
        if(vendorAllowed || contactAllowed){
            const kind=direction==='income'?'customer':'vendor';
            picker=remotePicker('contacts','kind='+kind,'contact_id',defaults.contact?[defaults.contact]:[],direction==='income'?'Sem cliente vinculado':'Sem fornecedor vinculado',defaults.contact?.id||0);
        }
        const centerPicker=remotePicker('finance/centers','active=1','cost_center_id',(centers.items||[]).filter(center=>center.status==='active'),'Selecione o centro',0);
        const paymentMethods=[['','A definir'],...settlementMethods,directDebit];
        const payment=select('payment_method',paymentMethods);
        const card=select('card_id',[[0,'Sem cartão vinculado']]);
        const cardField=field('Cartão da empresa',card,true);
        cardField.hidden=true;
        let cardRequest=null;
        payment.addEventListener('change',()=>{
            const visible=['credit','debit'].includes(payment.value);
            cardField.hidden=!visible;
            if(!visible){card.value='0';return;}
            if(cardRequest)return;
            card.disabled=true;
            cardRequest=api('finance/instruments?kind=card&per_page=100').then(({items})=>{
                if(current!==epoch)return;
                for(const item of items)card.append(el('option',{value:item.id},item.name+' · Final '+item.last_four));
            }).catch(e=>{cardRequest=null;if(current===epoch)toast(e.message,true);}).finally(()=>{card.disabled=false;});
        });
        const total=input('total',origin ? (origin.total/100).toFixed(2) : '','text',{required:true,inputmode:'decimal'});if(origin)total.readOnly=true;
        const first=input('due_on',today(),'date',{required:true}),count=input('count',1,'number',{required:true,min:1,max:60,step:1}),schedule=el('div',{class:'aerp-wide aerp-finance-schedule',hidden:true});
        const update=()=>{try{const amount=cents(total.value),n=integer(count.value);if(n>60)return;const base=Math.floor(amount/n),extra=amount%n;schedule.hidden=false;schedule.replaceChildren(el('p',{},number(n)+' parcela'+(n===1?'':'s')+' · '+(n===1?'vence':'primeira vence')+' em '+day(first.value)),muted(money(base)+' por parcela'+(extra ? ' · diferença de centavos distribuída nas primeiras parcelas' : '')));}catch(_){schedule.hidden=true;schedule.replaceChildren();}};
        [total,first,count].forEach(node=>node.addEventListener('input',update));update();
        const extra=el('details',{class:'aerp-wide aerp-finance-optional'},el('summary',{},'Documento (opcional)'),el('div',{class:'aerp-fields'},field('Referência do documento',input('document_ref','','text',{maxlength:100}),false,{tooltip:'Número ou código da fatura para localização. Este campo não emite nem valida documento fiscal.'}),field('Data de emissão',input('issued_on','','date',{max:today()}),false,{tooltip:'Data informada no documento de origem. Não substitui a data de competência ou de vencimento.'})));
        const installments=el('details',{class:'aerp-wide aerp-finance-optional'},el('summary',{},'Parcelar valor'),field('Número de parcelas mensais',count,true,{tooltip:'Divide o valor igualmente. O primeiro vencimento fica acima; os seguintes avançam um mês.'}));
        return formModal(direction==='income'?term('new_income','Adicionar valor a receber'):term('new_expense','Adicionar conta a pagar'),[companyContext(direction==='income'?'income':'expense'),field('Descrição',input('label',origin?.label || defaults.label || '','text',{required:true,maxlength:190}),true,{tooltip:'Identifique o motivo do valor, como Venda a prazo ou Aluguel de setembro.'}),field('Operação financeira',select('category_id',categories.map(cat=>[cat.id,cat.name]),categories[0].id),true,{tooltip:'Agrupa o valor nos relatórios. Você pode cadastrar categorias para receitas e despesas separadamente.'}),picker ? field(direction==='income'?'Cliente (opcional)':'Fornecedor (opcional)',picker.node,true) : null,field('Valor total',total,false,{tooltip:'Valor principal a receber ou pagar. Pagamentos, descontos e juros são registrados depois.'}),field('Data de competência',input('competence_on',today(),'date',{required:true}),false,{tooltip:'Data à qual a receita ou despesa pertence na análise gerencial, mesmo que o dinheiro entre ou saia depois.'}),field('Vencimento',first,false,{tooltip:'Dia previsto para pagar ou receber a primeira parcela.'}),field('Centro de custo (obrigatório)',centerPicker.node,false,{tooltip:'Área, unidade ou projeto do título.'}),direction==='expense'?field('Forma de pagamento',payment,true):null,direction==='expense'?cardField:null,installments,schedule,contract?field('Contrato · opcional',contract,true):null,extra,el('label',{class:'aerp-wide aerp-screen-choice'},input('attach_document','1','checkbox'),'Abrir anexos depois de salvar')],async values=>{
            if(!Number(values.cost_center_id))throw new Error('Selecione o centro de custo do título a pagar.');
            const total=cents(values.total),n=integer(values.count);if(n>60 || total<n)throw new Error('Confira o valor e o número de parcelas.');const base=Math.floor(total/n),remainder=total%n;
            const installments=Array.from({length:n},(_,i)=>({due_on:monthlyDate(values.due_on,i),amount_cents:base+(i<remainder?1:0)}));
            const data={direction,label:values.label.trim(),category_id:integer(values.category_id),cost_center_id:integer(values.cost_center_id,0),contact_id:picker ? integer(values.contact_id,0) : 0,document_ref:values.document_ref.trim(),issued_on:values.issued_on||null,competence_on:values.competence_on,installments,...(contract?{contract_register_id:integer(values.contract_register_id,0)}:{})};if(origin){data.origin_type=origin.type;data.origin_id=Number(origin.id);}
            if(direction==='expense'&&values.payment_method){data.payment_method=values.payment_method;if(['credit','debit'].includes(values.payment_method))data.card_id=integer(values.card_id??0,0);}
            const result=await api('finance/titles','POST',data);return {...result,offer_settlement:n===1&&values.due_on===today(),attach_document:values.attach_document==='1'};
        },{sheet:true,refresh:false,success:direction==='income'?'Título a receber registrado.':'Título a pagar registrado.',onSuccess:result=>{if(result.attach_document){titleDetail(result.id).catch(()=>toast('Título salvo. Reabra-o para enviar o documento.',true));return;}if(result.offer_settlement){const popup=modal(direction==='income'?'Registrar recebimento agora?':'Registrar pagamento agora?',el('div',{},el('p',{},'O título já foi salvo e vence hoje.'),el('div',{class:'aerp-form-actions'},button('Manter em aberto',()=>{popup.close();renderView();}),button(direction==='income'?'Dar baixa no recebimento':'Dar baixa no pagamento',()=>{popup.close();quickSettle(result.id,renderView).catch(()=>toast('Título salvo. Abra-o para registrar a baixa.',true));},'is-primary'))));}else renderView();}});
    }
    async function settleForm(title,part,done,correction=null){
        const current=epoch,accounts=await api('finance/accounts?per_page=100');if(current!==epoch)return;
        const available=(accounts.items||[]).filter(account=>account.status==='active');
        if(!available.length){toast('Adicione a conta ou o caixa onde o valor entrou ou saiu.',true);navigate('financial_accounts');return;}
        let chosen=correction?{...part,remaining_cents:part.remaining_cents+correction.principal_cents}:part;
        const methods=[['','Não especificada'],...settlementMethods,
            ...(title.direction==='expense'&&available.some(item=>item.kind==='bank')?[directDebit]:[])];
        const suggested=correction?.payment_method??title.payment_method??'';
        const method=select('payment_method',methods,methods.some(([key])=>key===suggested)?suggested:'');
        const account=select('account_id',available.map(item=>[item.id,item.name]),correction?String(correction.account_id):undefined);
        if(correction&&!available.some(item=>item.id===correction.account_id)){
            toast('Reative a conta original antes de corrigir esta baixa.',true);
            return;
        }
        const accountNode=ui.bankSelect(account,id=>available.find(item=>String(item.id)===id)?.bank_code);
        method.addEventListener('change',()=>{
            const list=method.value==='direct_debit'?available.filter(item=>item.kind==='bank'):available;
            const previous=account.value;
            account.replaceChildren(...list.map(item=>el('option',{value:item.id},item.name)));
            if(list.some(item=>String(item.id)===previous))account.value=previous;
            account.dispatchEvent(new Event('aerp-bank-identity'));
        });
        const unpaid=title.installments.filter(item=>item.remaining_cents>0);
        const amountField=(key,value)=>input(key,(value/100).toFixed(2),'text',{required:true,inputmode:'decimal'});
        const principal=amountField('principal',correction?.principal_cents??chosen.remaining_cents),
            discount=amountField('discount',correction?.discount_cents??0),interest=amountField('interest',correction?.interest_cents??0),
            fee=amountField('fee',correction?.fee_cents??0),penalty=amountField('penalty',correction?.penalty_cents??0),actual=el('strong'),remaining=el('strong'),before=el('strong',{},money(chosen.remaining_cents)),note=el('p',{class:'aerp-wide aerp-settlement-note',role:'status'});
        const update=()=>{try{const base=cents(principal.value),less=cents(discount.value),extra=cents(interest.value)+cents(penalty.value),net=base-less+extra+(title.direction==='income'?-cents(fee.value):cents(fee.value));if(base<1||base>chosen.remaining_cents||less>base||net<0||net>2147483647)throw new Error();actual.textContent=money(net);remaining.textContent=money(chosen.remaining_cents-base);note.textContent=net===0?'Esta baixa quita o principal por desconto, sem movimentar dinheiro.':base<chosen.remaining_cents?'Baixa parcial: o saldo restante continuará em aberto.':'Esta baixa quita o saldo principal da parcela.';}catch(_){actual.textContent=remaining.textContent='—';note.textContent='Confira o principal, o saldo disponível e os ajustes de valor.';}};
        [principal,discount,interest,penalty,fee].forEach(control=>control.addEventListener('input',update));
        const partPicker=select('installment',unpaid.map(item=>[item.id,'Parcela '+item.sequence+' · '+day(item.due_on)+' · '+money(item.remaining_cents)]),String(chosen.id));
        partPicker.addEventListener('change',()=>{const next=unpaid.find(item=>String(item.id)===partPicker.value);if(!next)return;chosen=next;principal.value=(chosen.remaining_cents/100).toFixed(2);discount.value=interest.value=penalty.value=fee.value='0.00';before.textContent=money(chosen.remaining_cents);update();});
        const adjustments=el('details',{class:'aerp-wide aerp-finance-optional'},el('summary',{},'Desconto, juros, multa e taxa da operadora'),el('div',{class:'aerp-fields'},field('Desconto (R$)',discount,false,{tooltip:'Reduz o dinheiro movimentado, dentro do principal quitado.'}),field('Juros (R$)',interest),field('Multa (R$)',penalty),field('Taxa da operadora / banco (R$)',fee,false,{tooltip:'Valor informado e conferido com a operadora. Em recebimentos, reduz o crédito líquido; em pagamentos, aumenta a saída.'})));
        if(correction)adjustments.open=true;
        method.dispatchEvent(new Event('change'));
        update();
        return formModal(correction?'Corrigir baixa':title.direction==='income'?'Registrar recebimento':'Registrar pagamento',[
            el('div',{class:'aerp-wide aerp-settlement-context'},el('strong',{},title.label),el('div',{class:'aerp-settlement-meta'},el('span',{},'Empresa: '+state.session.company.name),el('span',{},'Operação: '+title.category_name),title.document_ref?el('span',{},'Documento: '+title.document_ref):null,title.cost_center_name&&title.cost_center_name!=='Sem centro'?el('span',{},'Centro de custo: '+title.cost_center_name):null)),
            !correction&&unpaid.length>1?field('Parcela a baixar',partPicker,true):el('p',{class:'aerp-wide aerp-muted'},'Parcela '+chosen.sequence+' · Vencimento '+day(chosen.due_on)),
            el('div',{class:'aerp-wide aerp-row-actions'},button('Pagar 50% do saldo',()=>{principal.value=(Math.floor(chosen.remaining_cents/2)/100).toFixed(2);update();},'is-small'),button('Usar saldo integral',()=>{principal.value=(chosen.remaining_cents/100).toFixed(2);update();},'is-small')),
            field('Principal a quitar',principal,false,{tooltip:'Parte do principal que será quitada, incluindo eventual desconto. Use um valor menor para baixa parcial.'}),
            field(title.direction==='income'?'Data do recebimento':'Data do pagamento',input('posted_on',correction?String(correction.posted_on).slice(0,10):today(),'date',{required:true,max:today()})),
            field('Forma de pagamento',method),
            field('Conta ou caixa',accountNode,true,{tooltip:'Conta onde a entrada ou saída será registrada. O ERP não executa transferência bancária.'}),
            adjustments,
            el('div',{class:'aerp-wide aerp-settlement-balances'},el('div',{},el('span',{},'Saldo antes da baixa'),before),el('div',{},el('span',{},'Saldo principal após a baixa'),remaining)),
            el('div',{class:'aerp-wide aerp-finance-actual'},muted(title.direction==='income'?term('settlement_income','Dinheiro que entra'):term('settlement_expense','Dinheiro que sai')),actual),note,
            field('Observação da baixa · opcional',input('note',correction?.note||'','text',{maxlength:190}),true),
            correction?field('Motivo da correção',input('reason','','text',{required:true,maxlength:190}),true):null,
            correction?el('p',{class:'aerp-wide aerp-muted'},'Ao salvar, o ERP estorna a baixa original e registra a correção no mesmo título.'):null
        ],values=>{
            const base=cents(values.principal),less=cents(values.discount);if(base<1||base>chosen.remaining_cents||less>base)throw new Error('O principal deve caber no saldo e o desconto não pode superá-lo.');
            const payload={version:Number(chosen.version),account_id:integer(values.account_id),payment_method:values.payment_method||'',principal_cents:base,discount_cents:less,interest_cents:cents(values.interest),penalty_cents:cents(values.penalty),fee_cents:cents(values.fee),posted_on:values.posted_on,note:values.note.trim()};
            return correction?api('finance/settlements/'+correction.id+'/correct','POST',{...payload,reason:values.reason.trim()}):
                api('finance/installments/'+chosen.id+'/settlements','POST',payload);
        },{refresh:false,submitLabel:correction?'Salvar correção':title.direction==='income'?'Confirmar recebimento':'Confirmar pagamento',
            success:correction?'Baixa corrigida.':'Baixa registrada.',onSuccess:()=>Promise.resolve(done()).catch(()=>toast('Atualize a consulta para conferir o saldo.',true))});
    }
    async function titleCharges(part,done){
        const current=epoch,content=el('div',{class:'aerp-charge-panel'},skeleton()),popup=modal('Cobrança do título',content,true);let stop=()=>{},sequence=0,watch=false,announced=false;
        const labels={prepared:'Preparando',failed:'Dados recusados · revise antes de gerar outra cobrança',unknown:'Resultado em conferência',pending:'Aguardando pagamento',completed:'Recebido no gateway',test_paid:'Teste concluído · sem baixa',paid_review:'Pagamento em revisão',reversal_review:'Reversão em revisão'};
        const names={mercado_pago:'Mercado Pago',stripe:'Stripe',infinitepay:'InfinitePay'};
        const valid=()=>current===epoch&&popup.dialog.open&&popup.dialog.isConnected;
        const pending=row=>['prepared','unknown','pending','paid_review'].includes(row.state);
        const schedule=rows=>{
            const needed=rows.some(pending);
            if(needed&&!watch){watch=true;stop=ui.autoRead?.(()=>load(),{valid,interval:8000})||(()=>{});}
            if(!needed&&watch){stop();watch=false;}
        };
        popup.dialog.addEventListener('close',()=>{stop();watch=false;},{once:true});
        const display=row=>{
            const information=el('div',{class:'aerp-charge-presentation'},el('div',{class:'aerp-charge-heading'},el('strong',{},names[row.provider]),el('span',{class:'aerp-pill'},row.mode==='test'?'Teste':row.method==='checkout'?'Checkout externo':row.method==='pix'?'Pix':'Boleto')),el('strong',{class:'aerp-charge-amount'},money(row.amount_cents)),el('p',{role:'status'},labels[row.state]||'Em conferência'));
            if(row.state!=='pending')return information;
            if(row.qr_code_base64&&/^[A-Za-z0-9+/=]+$/.test(row.qr_code_base64)&&row.qr_code_base64.length<=280000)information.append(el('img',{class:'aerp-charge-qr',src:'data:image/png;base64,'+row.qr_code_base64,alt:'QR Code Pix'}));
            const copy=(label,value)=>{const control=input(null,value,'text',{readOnly:true,'aria-label':label});information.append(el('div',{class:'aerp-charge-copy'},control,button('Copiar',async()=>{try{await navigator.clipboard.writeText(value);toast(label+' copiado.');}catch(_){control.focus();control.select();}},'is-small')));};
            if(row.qr_code)copy('Código Pix',row.qr_code);if(row.digitable_line)copy('Linha digitável',row.digitable_line);
            if(row.url){try{const u=new URL(row.url),allowed={mercado_pago:['www.mercadopago.com.br'],stripe:['checkout.stripe.com'],infinitepay:['buy.infinitepay.io']};if(u.protocol==='https:'&&allowed[row.provider].includes(u.hostname)&&!u.port&&!u.username&&!u.password){information.append(el('a',{class:'aerp-button is-primary',href:u.href,target:'_blank',rel:'noopener noreferrer',referrerpolicy:'no-referrer'},row.method==='boleto'?'Abrir boleto para baixar':row.method==='checkout'?'Abrir checkout':'Abrir pagamento Pix',icon('arrow')));copy('Link de pagamento',u.href);}}catch(_){}}
            return information;
        };
        async function load(){
            const ticket=++sequence;
            try{
                const {items:rows}=await api('payments/receivables?installment_id='+part.id);
                if(!valid()||ticket!==sequence)return;
                const canCreate=part.remaining_cents>0&&can('finance_manage')&&!rows.some(row=>!['test_paid','failed'].includes(row.state));
                const openRow=rows.find(pending);
                const header=el('div',{class:'aerp-charge-context'},el('span',{},'Saldo desta parcela'),el('strong',{},money(rows.some(row=>row.state==='completed')?0:part.remaining_cents)));
                content.replaceChildren(...[header,...rows.map(display),
                    canCreate?el('section',{class:'aerp-charge-methods'},el('h3',{},'Como cobrar'),el('div',{class:'aerp-charge-method-buttons'},
                        button([icon('cash'),'Pix'],()=>newCharge('pix'),'is-primary'),
                        button([icon('receipt'),'Boleto'],()=>newCharge('boleto')),
                        button([icon('link'),'Link de pagamento'],()=>newCharge('checkout')))):null,
                    openRow&&can('finance_manage')?button('Consultar gateway',async()=>{await api('payments/receivables/'+openRow.id+'/refresh','POST',{});await load();},'is-small'):null
                ].filter(Boolean));
                schedule(rows);
                if(rows.some(row=>row.state==='completed')&&!announced){announced=true;done?.();}
            }catch(e){if(valid()&&ticket===sequence){content.replaceChildren(el('p',{role:'alert'},errorMessage(e)),button('Tentar novamente',()=>load()));if(watch)throw e;}}
        }
        async function newCharge(requested){
            const profiles=(await api('finance/gateways')).items.filter(p=>p.enabled&&p.configured&&p.methods.includes(requested));if(!valid())return;
            if(!profiles.length){
                modal('Meio de pagamento indisponível',el('div',{class:'aerp-setup-actions'},el('p',{},'Habilite um gateway compatível com este meio e vincule a conta de repasse desta empresa.'),can('company_settings')?ui.pageLink('Abrir configurações da empresa','settings'):null));
                return;
            }
            const provider=select('provider',profiles.map(profile=>[profile.provider,names[profile.provider]])),payer=el('div',{class:'aerp-wide aerp-fields'}),payerNodes={};
            const fields=[['email','E-mail do pagador','email'],['first_name','Nome','text'],['last_name','Sobrenome','text'],['document','CPF/CNPJ','text'],['zip_code','CEP','text'],['street_name','Rua','text'],['street_number','Número','text'],['neighborhood','Bairro','text'],['city','Cidade','text'],['state','UF','text']];
            const drawPayer=()=>{payer.replaceChildren();for(const key of Object.keys(payerNodes))delete payerNodes[key];if(provider.value!=='mercado_pago')return;for(const [key,label,type]of fields.filter(([key])=>requested==='boleto'||key==='email')){const node=input(key,'',type,{required:true,maxlength:key==='state'?2:key==='zip_code'?9:key==='document'?20:120,autocomplete:'off',...(key==='zip_code'?{pattern:'[0-9]{5}-?[0-9]{3}',inputmode:'numeric'}:key==='state'?{pattern:'[A-Z]{2}'}:{})});if(key==='state')node.addEventListener('input',()=>node.value=node.value.toUpperCase());payerNodes[key]=node;payer.append(field(label,node));}};
            const delivery=el('p',{class:'aerp-wide aerp-charge-delivery'}),mode=el('span',{class:'aerp-pill'});
            const sync=()=>{
                drawPayer();
                mode.textContent=profiles.find(profile=>profile.provider===provider.value)?.mode==='test'?'Modo de teste · sem baixa real':'Cobrança real';
                delivery.textContent=provider.value==='stripe'
                    ?'O pagador abre a página da Stripe para gerar '+(requested==='pix'?'o código Pix.':'o boleto e baixar a guia.')
                    :provider.value==='infinitepay'?'A InfinitePay mostra as opções de pagamento no checkout.'
                        :requested==='pix'?'O código e o QR serão exibidos quando o Mercado Pago disponibilizar a cobrança.':'O boleto será aberto pelo link seguro do Mercado Pago.';
            };
            provider.addEventListener('change',sync);sync();
            const label={pix:'Gerar Pix',boleto:'Gerar boleto',checkout:'Gerar link de pagamento'}[requested];
            formModal(label,[field('Gateway',provider,true),el('div',{class:'aerp-wide'},mode),delivery,payer,el('p',{class:'aerp-wide'},'O gateway confirma o pagamento. O valor entra primeiro na conta de repasses.')],v=>api('payments/receivables','POST',{installment_id:part.id,version:part.version,provider:v.provider,method:requested,payer:Object.fromEntries(Object.entries(payerNodes).map(([key,node])=>[key,node.value.trim()]))}),{wide:true,refresh:false,submitLabel:label,onSuccess:()=>load()});
        }
        await load();
    }

    async function chargeTitle(id,done){
        const current=epoch,title=await api('finance/titles/'+id);
        if(current!==epoch||title.direction!=='income'||title.status!=='active')return;
        const due=title.installments.filter(part=>part.remaining_cents>0);
        if(due.length===1)return titleCharges(due[0],done);
        if(!due.length)return;
        const choice=select('part',due.map(part=>[part.id,'Parcela '+part.sequence+' · '+day(part.due_on)+' · '+money(part.remaining_cents)]));
        const popup=modal('Selecione a parcela para cobrar',el('div',{class:'aerp-charge-choose'},field('Parcela',choice),button('Continuar',()=>{const part=due.find(row=>String(row.id)===choice.value);if(!part)return;popup.close();return titleCharges(part,done);},'is-primary')));
    }
    async function editManualTitle(title,done){
        const current=epoch;
        const [categories,centers]=await Promise.all([
            api('finance/categories?'+new URLSearchParams({direction:title.direction,per_page:100})),
            api('finance/centers?per_page=100')
        ]);
        if(current!==epoch)return;
        const existing=(items,id,name)=>items.some(item=>item.id===id)||!id?items:[{id,name},...items];
        const category=select('category_id',existing(categories.items,title.category_id,title.category_name).map(item=>[item.id,item.name]),String(title.category_id));
        const centerOptions=existing(centers.items,title.cost_center_id,title.cost_center_name).map(item=>[item.id,item.name]);
        const center=select('cost_center_id',[[0,'Selecione o centro de custo'],...centerOptions],String(title.cost_center_id||0));
        const installmentRows=title.installments.map((part,index)=>el('fieldset',{class:'aerp-fields'},
            el('legend',{},'Parcela '+part.sequence),
            field('Vencimento',input('due_'+index,String(part.due_on).slice(0,10),'date',{required:true})),
            field('Valor (R$)',input('amount_'+index,(part.amount_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'}))));
        return formModal('Editar título',[
            field('Descrição',input('label',title.label,'text',{required:true,maxlength:190}),true),
            field('Referência do documento',input('document_ref',title.document_ref||'','text',{maxlength:100})),
            field('Competência',input('competence_on',String(title.competence_on).slice(0,10),'date',{required:true})),
            field('Operação financeira',category),field('Centro de custo',center),
            el('section',{class:'aerp-wide aerp-title-edit-installments'},el('h3',{},'Parcelas'),...installmentRows),
            field('Motivo da alteração',input('reason','','text',{required:true,maxlength:190}),true)
        ],values=>api('finance/titles/'+title.id,'PUT',{
            version:title.version,label:values.label.trim(),document_ref:values.document_ref.trim(),competence_on:values.competence_on,
            category_id:integer(values.category_id),cost_center_id:integer(values.cost_center_id,0),reason:values.reason.trim(),
            installments:title.installments.map((part,i)=>({id:part.id,version:part.version,due_on:values['due_'+i],amount_cents:cents(values['amount_'+i])}))
        }),{refresh:false,success:'Título atualizado.',submitLabel:'Salvar alterações',onSuccess:done});
    }

    async function titleDetail(id,installmentId=null,onClose=null){
        const current=epoch;let popup;const content=el('div',{class:'aerp-order-detail aerp-title-detail'}),documents=el('div',{class:'aerp-title-documents'});
        const load=async(page=1)=>{const title=await api('finance/titles/'+id+'?'+new URLSearchParams({page,per_page:25}));if(current!==epoch || (popup && !popup.dialog.isConnected))return;
            const remaining=title.installments.reduce((sum,p)=>sum+p.remaining_cents,0);
            const installments=installmentId===null?title.installments:[...title.installments].sort((a,b)=>Number(b.id===installmentId)-Number(a.id===installmentId));
            const parts=table(['Parcela','Vencimento','Valor','Em aberto',''],installments.map(part=>[part.sequence,el('div',{},day(part.due_on),title.status==='active'&&part.remaining_cents>0&&String(part.due_on).slice(0,10)<today()?el('small',{class:'aerp-cell-note aerp-overdue'},'Vencida'):null),money(part.amount_cents),money(part.remaining_cents),el('div',{class:'aerp-row-actions'},title.status==='active' && part.remaining_cents>0 && can('finance_manage')?button(title.direction==='income'?'Receber':'Pagar',()=>settleForm(title,part,load),'is-small is-primary'):null,title.direction==='income'?button([icon('link'),part.remaining_cents>0?'Cobrar':'Ver cobrança'],()=>titleCharges(part,load),'is-small'):null)]));
            if(installments[0]?.id===installmentId){
                parts.querySelector('tbody tr')?.classList.add('aerp-calendar-origin');
            }
            const history=table(['Data','Conta','Principal','Desconto','Juros (R$)','Multa (R$)','Taxa da operadora / banco','Valor líquido','Situação',''],title.settlements.map(settle=>[day(settle.posted_on),el('div',{},settle.account_name,paymentLabels[settle.payment_method]?el('small',{class:'aerp-cell-note'},paymentLabels[settle.payment_method]):null,settle.note?el('small',{class:'aerp-cell-note'},settle.note):null),money(settle.principal_cents),money(settle.discount_cents),money(settle.interest_cents),money(settle.penalty_cents||0),money(settle.fee_cents),money(settle.cash_cents),el('span',{class:'aerp-pill '+(settle.status==='active'?'is-success':'')},settle.status==='active'?'Registrada':'Estornada'),settle.status==='active' && settle.on_behalf!==undefined ? (ui.openOnBehalf&&settle.on_behalf.payer_company_id?button([icon('bank'),'Abrir na conta que pagou'],()=>ui.openOnBehalf(settle.on_behalf),'is-small'):muted('Pagamento por terceiro · corrija pela conta que pagou.')) : settle.status==='active' && can('finance_manage') ? el('div',{class:'aerp-row-actions'},title.manual_correction?button('Corrigir',()=>settleForm(title,title.installments.find(p=>p.id===settle.installment_id),()=>load(page),settle),'is-small'):null,button('Estornar',()=>formModal('Estornar baixa',[field('Data',input('posted_on',today(),'date',{required:true,min:String(settle.posted_on).slice(0,10),max:today()}),false,{tooltip:'Dia do estorno. Deve ser igual ou posterior ao registro original, sem ser futuro.'}),field('Motivo',input('reason','','text',{required:true,maxlength:190}),true,{tooltip:'Explique por que o registro precisa ser cancelado ou estornado. O histórico será preservado.'})],async values=>{await api('finance/settlements/'+settle.id+'/void','POST',{posted_on:values.posted_on,reason:values.reason.trim()});await load();},{refresh:false,success:'Baixa estornada.'}),'is-small')) : null]));
            history.classList.add('aerp-settlement-history');history.classList.remove('is-responsive-list');
            const controls=el('div',{class:'aerp-form-actions'});if(title.status==='active' && remaining===title.total_cents && can('finance_manage'))controls.append(button('Cancelar conta',()=>formModal('Cancelar conta',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true,{tooltip:'Explique por que o registro precisa ser cancelado ou estornado. O histórico será preservado.'})],async values=>{await api('finance/titles/'+id+'/void','POST',{version:Number(title.version),reason:values.reason.trim()});await load();},{refresh:false,success:'Conta cancelada.'}),'is-danger'));
            if(!title.cost_center_id&&title.status==='active'&&can('finance_manage'))controls.prepend(button('Definir centro de custo',async()=>{const list=await api('finance/centers?active=1&per_page=100');return formModal('Centro de custo deste título',[field('Centro de custo',select('cost_center_id',[[0,'Selecione'],...list.items.map(c=>[c.id,c.name])],list.items.length===1?list.items[0].id:0),true)],v=>api('finance/titles/'+title.id+'/classification','PUT',{version:title.version,cost_center_id:integer(v.cost_center_id)}),{refresh:false,submitLabel:'Classificar título',onSuccess:()=>load(page)});},'is-small is-positive'));
            if(title.manual_correction&&title.status==='active'&&remaining===title.total_cents&&can('finance_manage')){
                controls.prepend(button('Editar título',()=>editManualTitle(title,()=>load(page)), 'is-small'));
            }
            if(title.status==='active'&&can('finance_manage')&&can('contracts_manage')){
                controls.prepend(button(title.contract_name?'Alterar contrato':'Vincular contrato',async()=>{
                    const selector=await contractSelect(title.contract_register_id||0,title.contract_name);
                    if(current!==epoch||!popup?.dialog.open||!selector)return;
                    formModal('Vincular contrato',[field('Contrato',selector,true)],v=>api('finance/titles/'+id+'/contract','PUT',{
                        version:title.version,contract_register_id:integer(v.contract_register_id,0)
                    }),{refresh:false,onSuccess:()=>load(page)});
                },'is-small'));
            }
            if(popup)popup.dialog.querySelector('.aerp-dialog-head h2').textContent=title.label;
            content.replaceChildren(...[el('div',{class:'aerp-metrics'},card('Valor total',money(title.total_cents)),card('Em aberto',title.status==='active'?money(remaining):'Cancelada'),card('Data de competência',day(title.competence_on)),card('Operação financeira',title.category_name)),el('p',{class:'aerp-section-hint'},'Centro de custo: '+(title.cost_center_name||'Não informado')+(title.payment_method?' · '+({pix:'Pix',boleto:'Boleto',cash:'Dinheiro',transfer:'Transferência',debit:'Cartão de débito',credit:'Cartão de crédito',other:'Outra forma'})[title.payment_method]+(title.card_name?' · '+title.card_name:''):'')+(title.document_ref?' · Documento: '+title.document_ref:'')+(title.issued_on?' · Emissão: '+day(title.issued_on):'')),...(title.status==='cancelled'?[el('p',{class:'aerp-finance-cancelled'},title.void_reason)]:[]),title.contract_name?el('p',{},'Contrato: '+title.contract_name):null,panel('Parcelas',parts),attachments?documents:null,...(title.settlements_total?[panel('Pagamentos e estornos',history,paging({total:title.settlements_total,page:title.settlements_page,per_page:title.settlements_per_page},load))]:[]),controls].filter(Boolean));
            if(!popup){popup=modal(title.label,content,true);if(attachments){attachments('title',id,can('finance_manage')).then(box=>{if(current===epoch&&popup.dialog.open)documents.replaceChildren(box);}).catch(error=>{if(current===epoch&&popup.dialog.open)documents.replaceChildren(muted(errorMessage(error)));});}popup.dialog.addEventListener('close',()=>{if(current!==epoch)return;if(onClose)Promise.resolve(onClose()).catch(error=>toast(errorMessage(error),true));else if(['receivables','payables','reports','financial_movements'].includes(state.view))renderView();});}
        };await load();
    }
    async function quickSettle(id,done){
        const current=epoch,title=await api('finance/titles/'+id+'?per_page=1');
        if(current!==epoch)return;
        const unpaid=title.status==='active'?title.installments.filter(part=>part.remaining_cents>0):[];
        if(!unpaid.length){toast('Esta conta não possui saldo em aberto. Atualize a consulta.');return;}
        await settleForm(title,unpaid[0],async()=>{if(current===epoch)await done();});
    }
    function periodControls(value='month',future=false){
        const now=today(),period=select('period',[['all','Todas as datas'],['1','Hoje'],['month','Este mês'],['30','Últimos 30 dias'],['90','Últimos 90 dias'],['custom','Escolher datas']],value);
        const from=input('from',now,'date',{required:true}),to=input('to',now,'date',{required:true});
        const dates=el('div',{class:'aerp-finance-dates'},field('De',from),field('Até',to));
        const sync=(allowFuture=future)=>{future=allowFuture;const custom=period.value==='custom';from.disabled=to.disabled=!custom;window.AERP_MOTION?.visible(dates,custom);if(!future){from.max=now;to.max=now;}else{from.removeAttribute('max');to.removeAttribute('max');}};
        const query=()=>{if(period.value==='all')return {};if(period.value==='custom')return {from:from.value,to:to.value};if(period.value==='month')return {from:now.slice(0,8)+'01',to:future?new Date(Date.UTC(Number(now.slice(0,4)),Number(now.slice(5,7)),0)).toISOString().slice(0,10):now};return {days:period.value};};
        dates.hidden=period.value!=='custom';return {period,from,to,dates,sync,query};
    }
    function animateResult(node){charts.motion(node);motionCleanup();const current=epoch;requestAnimationFrame(()=>{if(current!==epoch||!node.isConnected)return;motionCleanup=window.AERP_MOTION?.reveal(node)||(()=>{});});}
    async function titles(direction){
        const current=epoch,view=direction==='income'?'receivables':'payables',filters=Object.assign(saved[direction],ui.workspaceState?.get(direction==='income'?'receivables':'payables')||{});let sequence=0,controller=null;
        const [cats,centers,accounts]=await Promise.all([api('finance/categories?'+new URLSearchParams({direction,per_page:100})),api('finance/centers?per_page=100'),api('finance/accounts?per_page=100')]);if(current!==epoch)return el('div');
        if(categorySeed&&categorySeed.direction===direction&&!cats.items.some(item=>item.id===categorySeed.id))cats.items.push(categorySeed);
        const status=select('status',[['open','Pendentes'],['active','Todas ativas'],['partial','Parciais'],['overdue','Vencidas'],['paid',direction==='income'?'Recebidas':'Pagas'],['cancelled','Canceladas'],['all','Todas']],filters.status);
        const basis=select('basis',[['due','Vencimento'],['competence','Competência'],['posted',direction==='income'?'Recebimento':'Pagamento']],filters.basis),period=periodControls(filters.period,basis.value!=='posted');
        period.from.value=filters.from||today();period.to.value=filters.to||today();
        const category=remotePicker('finance/categories','direction='+direction,'category_id',cats.items,'Todas as operações',filters.category_id),center=remotePicker('finance/centers','','cost_center_id',centers.items,'Todos os centros',filters.cost_center_id),account=remotePicker('finance/accounts','options=1','account_id',accounts.items,'Todas as contas',filters.account_id);
        const accountField=field('Conta do pagamento',account.node,false,{tooltip:'Disponível ao consultar pagamentos ou recebimentos realizados.'});
        const search=input('search',filters.search,'search',{placeholder:'Descrição ou documento','aria-label':'Buscar descrição ou documento',maxlength:100}),results=el('div',{class:'aerp-async-result'}),note=el('p',{class:'aerp-section-hint'});
        let lastQuery=null;
        if(can('finance_manage'))getActions().append(button(el('span',{class:'aerp-button-content'},icon(direction==='income'?'moneyIn':'moneyOut'),direction==='income'?term('new_income','Adicionar valor a receber'):term('new_expense','Adicionar conta a pagar')),()=>titleForm(direction),'is-primary'));
        if(feature('reports')&&can('report_read'))getActions().append(button(el('span',{},icon('reports'),'Relatório por período'),()=>openFinanceReport(direction==='income'?'finance_income':'finance_expense',lastQuery||{}),'aerp-page-link'));
        const sync=()=>{const posted=basis.value==='posted';status.disabled=posted;accountField.hidden=!posted;if(posted){status.value='all';note.textContent='Baixas válidas pela data em que o dinheiro foi recebido ou pago. Os valores abaixo somam todo o filtro.';}else{note.textContent='Parcelas selecionadas pela data indicada. Quitado e em aberto mostram a posição atual, somando todo o filtro.';account.select.value='0';}period.sync(!posted);};
        const load=async(page=1)=>{
            sync();Object.assign(filters,{status:status.value,search:search.value.trim(),basis:basis.value,period:period.period.value,from:period.from.value,to:period.to.value,category_id:category.select.value,cost_center_id:center.select.value,account_id:account.select.value});
            ui.workspaceState?.set(view,{...filters,page});
            const query={direction,status:filters.status,basis:filters.basis,search:filters.search,category_id:filters.category_id,cost_center_id:filters.cost_center_id,...(basis.value==='posted'?{account_id:filters.account_id}:{}),...period.query()};lastQuery=query;
            controller?.abort();controller=new AbortController();const seq=++sequence;results.setAttribute('aria-busy','true');results.replaceChildren(skeleton('reports'));
            try{const data=await api('finance/titles?'+new URLSearchParams({...query,page,per_page:25}),'GET',undefined,false,{signal:controller.signal});if(current!==epoch||seq!==sequence)return;
                const posted=data.basis==='posted',s=data.summary;
                results.replaceChildren(el('div',{class:'aerp-metrics'},...(posted?[card(direction==='income'?'Recebido no período':'Pago no período',money(s.cash_cents)),card('Principal quitado',money(s.settled_cents)),card('Baixas',number(s.total)),card('Contas',number(s.titles_total))]:[card('Valor das parcelas',money(s.amount_cents)),card('Em aberto',money(s.remaining_cents)),card('Principal quitado',money(s.settled_cents)),card('Vencido',money(s.overdue_cents))])),...(!posted?[charts.bars({title:'Principal das parcelas selecionadas',note:'Principal quitado inclui descontos. O dinheiro efetivamente movimentado aparece na consulta por pagamento ou recebimento. Canceladas são excluídas.',items:[{label:'Em aberto',value:s.remaining_cents,tone:'pending'},{label:'Principal quitado',value:s.settled_cents,tone:'income'}]})]:[]),table(['Descrição','Operação',posted?(direction==='income'?'Recebimento':'Pagamento'):basis.value==='due'?'Vencimento':'Competência',posted?'Principal quitado':'Valor das parcelas',posted?'Valor líquido':'Em aberto','Situação','Ações'],data.items.map(title=>[el('div',{},el('strong',{},title.label),title.document_ref?el('small',{class:'aerp-cell-note'},title.document_ref):null,title.cost_center_name!=='Sem centro'?el('small',{class:'aerp-cell-note'},title.cost_center_name):null),title.category_name,day(title.selected_on),money(title.selected_total_cents),money(posted?title.cash_cents:title.remaining_cents),posted?el('span',{class:'aerp-pill is-success'},direction==='income'?'Recebimento registrado':'Pagamento registrado'):titleStatus(title),el('div',{class:'aerp-finance-row-actions'},!posted&&title.status==='active'&&title.remaining_cents>0&&can('finance_manage')?button(direction==='income'?'Receber':'Pagar',()=>quickSettle(title.id,()=>load(page)),'is-small is-primary'):null,!posted&&direction==='income'&&title.status==='active'&&title.remaining_cents>0&&can('finance_manage')?button([icon('link'),'Cobrar'],()=>chargeTitle(title.id,()=>load(page)),'is-small'):null,button('Detalhes',()=>titleDetail(title.id),'is-small'))])),paging(data,load));animateResult(results);
            }catch(error){if(current!==epoch||seq!==sequence||error.name==='AbortError')return;results.replaceChildren(el('div',{class:'aerp-empty'},el('h2',{},'Consulta indisponível'),muted(errorMessage(error)),button('Tentar novamente',()=>load(page))));}
            finally{if(current===epoch&&seq===sequence)results.removeAttribute('aria-busy');}
        };
        const advanced=el('details',{class:'aerp-finance-optional'},el('summary',{},'Mais filtros: categoria, centro e conta'),el('div',{class:'aerp-fields'},field('Operação',category.node),field('Centro de custo',center.node),accountField));
        const form=el('form',{class:'aerp-finance-filters'},el('div',{class:'aerp-finance-filter-main'},field('Situação',status),field('Data de referência',basis,false,{tooltip:'Vencimento mostra o previsto. Competência mostra a referência gerencial. Pagamento mostra baixas já realizadas.'}),field('Período',period.period),search,el('button',{type:'submit',class:'aerp-button'},'Filtrar')),period.dates,advanced);
        form.addEventListener('submit',event=>{event.preventDefault();load();});[status,basis,period.period,category.select,center.select,account.select].forEach(node=>node.addEventListener('change',()=>{if(node===basis&&basis.value!=='posted'&&status.value==='all')status.value='open';load();}));
        await load(filters.page||1);return el('div',{},form,note,results);
    }
    function movementTimeline(items){
        if(!items.length)return el('div',{class:'aerp-empty'},icon('bank'),el('h3',{},'Nenhuma movimentação neste filtro'));
        const groups=new Map();
        for(const item of items){
            const key=String(item.posted_on).slice(0,10);
            if(!groups.has(key))groups.set(key,[]);
            groups.get(key).push(item);
        }
        const types={settle_penalty:'Multa',settle_fee:'Tarifa',settle_interest:'Juros',transfer_in:'Transferência',transfer_out:'Transferência'};
        return el('div',{class:'aerp-movements-timeline'},...[...groups].map(([key,rows])=>
            el('section',{class:'aerp-movement-day'},el('h3',{},key===today()?'Hoje · '+day(key):day(key)),
                el('ul',{},...rows.map(item=>{
                    const credit=item.amount_cents>0,direction=credit?'Entrada':'Saída';
                    const reason=String(item.kind).startsWith('void_')?'Estorno':types[item.kind]||direction;
                    return el('li',{class:'aerp-movement-item '+(credit?'is-credit':'is-debit')},
                        el('span',{class:'aerp-movement-dot','aria-hidden':'true'},icon(credit?'bank':'arrow')),
                        el('div',{class:'aerp-movement-copy'},el('strong',{},item.history||item.category_name||reason),
                            el('span',{},[item.account_name,item.category_name].filter(Boolean).join(' · '))),
                        el('div',{class:'aerp-movement-amount'},el('strong',{},(credit?'+ ':'− ')+money(Math.abs(item.amount_cents))),el('span',{},reason)),
                        item.transfer_id?button([icon('edit'),'Transferência'],()=>transferDetail(item.transfer_id),'is-small aerp-movement-open'):item.title_id?button([icon('edit'),can('finance_manage')?'Corrigir':'Detalhes'],()=>editMovement(item),'is-small aerp-movement-open',{'aria-label':'Abrir lançamento da movimentação'}):null);
                })))));
    }
    async function activity(){
        const current=epoch,seed=activitySeed;
        activitySeed=null;
        let movement=seed?.movement||0;
        const [accounts,categories,centers]=await Promise.all([api('finance/accounts?options=1&per_page=30'),api('finance/categories?per_page=30'),api('finance/centers?per_page=30')]);if(current!==epoch)return el('div');
        const period=periodControls(seed?'custom':'month'),account=remotePicker('finance/accounts','options=1','account_id',accounts.items,'Todas as contas',0),category=remotePicker('finance/categories','','category_id',categories.items,'Todas as operações',0,item=>item.name+' · '+(item.direction==='income'?'Entrada':'Saída')),center=remotePicker('finance/centers','','cost_center_id',centers.items,'Todos os centros',0),direction=select('direction',[['all','Entradas e saídas'],['income','Apenas entradas'],['expense','Apenas saídas']]),results=el('div',{class:'aerp-async-result'});
        const restricted=Array.isArray(state.session.account_ids);
        if(restricted&&accounts.items.length){account.select.value=String(accounts.items[0].id);account.select.dispatchEvent(new Event('change',{bubbles:true}));}
        if(seed)period.from.value=period.to.value=seed.day;
        period.period.querySelector('[value=all]').remove();
        let sequence=0,controller=null,query=null;
        if(can('finance_manage'))getActions().append(
            button(el('span',{class:'aerp-button-content'},icon('moneyIn'),term('entry_income','Registrar entrada')),()=>entryForm('income'),'is-primary'),
            button(el('span',{class:'aerp-button-content'},icon('moneyOut'),term('entry_expense','Registrar saída')),()=>entryForm('expense'),'aerp-action-soft',{'data-tone':'outgoing'}),button([icon('bank'),'Transferências'],transferList,'is-small')
        );
        const reportLink=feature('reports')&&can('report_read')?button(el('span',{class:'aerp-button-content'},icon('reports'),'Relatório deste período',icon('arrow')),()=>openFinanceReport('finance_cash',query||{}),'is-small aerp-page-link'):null;
        const load=async(page=1)=>{period.sync();
            if(reportLink)reportLink.hidden=restricted||Boolean(movement);
            query={...period.query(),account_id:account.select.value,category_id:category.select.value,cost_center_id:center.select.value,direction:direction.value,...(movement?{movement_id:movement}:{})};
            controller?.abort();controller=new AbortController();const seq=++sequence;results.replaceChildren(skeleton('reports'));results.setAttribute('aria-busy','true');
            try{const data=await api('finance/activity?'+new URLSearchParams({...query,page,per_page:25}),'GET',undefined,false,{signal:controller.signal});if(current!==epoch||seq!==sequence)return;const s=data.summary,b=data.balance;
                const balance=el('section',{class:'aerp-movement-overview'},
                    el('div',{class:'aerp-movement-current'},icon('bank'),el('span',{},'Saldo ao final'),el('strong',{},money(b.closing_cents))),
                    el('div',{class:'aerp-movement-stats'},card('Saldo inicial',money(b.opening_cents)),card('Entradas',money(s.entries_cents)),card('Saídas',money(s.exits_cents))));
                const explain=data.balance_filtered?'Saldos incluem todos os movimentos das contas selecionadas. Os valores de entrada e saída seguem o filtro.':'';
                results.replaceChildren(...[balance,explain?el('p',{class:'aerp-finance-balance-note'},explain):null,b.adjustment_cents?el('p',{class:'aerp-finance-balance-note'},'Ajuste de saldo no período · '+money(b.adjustment_cents)):null,
                    el('div',{class:'aerp-movement-heading'},
                        el('h2',{},movement?'Movimentação selecionada':'Extrato de movimentações'),el('span',{},number(data.total)+' registros'),
                        movement?button('Ver todas do dia',()=>{movement=0;return load();},'is-small'):null),
                    movementTimeline(data.items),paging(data,load)].filter(Boolean));animateResult(results);
            }catch(error){if(current!==epoch||seq!==sequence||error.name==='AbortError')return;results.replaceChildren(el('div',{class:'aerp-empty'},el('h2',{},'Histórico indisponível'),muted(errorMessage(error)),button('Tentar novamente',()=>load(page))));}finally{if(current===epoch&&seq===sequence)results.removeAttribute('aria-busy');}
        };
        const form=el('form',{class:'aerp-finance-filters'},el('div',{class:'aerp-finance-filter-main'},field('Período',period.period),field('Conta ou banco',account.node),field('Tipo',direction),el('button',{type:'submit',class:'aerp-button'},'Filtrar')),period.dates,el('details',{class:'aerp-finance-optional'},el('summary',{},'Operação e centro de custo'),el('div',{class:'aerp-fields'},field('Operação',category.node),field('Centro de custo',center.node))));
        const caption=el('span',{},period.period.selectedOptions[0]?.textContent||'Período');
        const filters=el('details',{class:'aerp-movement-filters'},el('summary',{},icon('settings'),'Filtros',caption),form);
        period.period.addEventListener('change',()=>{caption.textContent=period.period.selectedOptions[0]?.textContent||'Período';});
        form.addEventListener('submit',event=>{event.preventDefault();movement=0;load();});
        [period.period,account.select,direction,category.select,center.select].forEach(node=>node.addEventListener('change',()=>{movement=0;load();}));
        await load();
        return el('div',{},el('div',{class:'aerp-movement-query'},filters,reportLink),results);
    }
    async function shareAccount(account){
        const current=epoch,data=await api('finance/share-targets');if(current!==epoch)return;
        if(!data.items.length){toast('Não há outra empresa ativa da mesma organização sob sua responsabilidade.');return;}
        return formModal('Compartilhar '+account.name,[el('div',{class:'aerp-wide aerp-cash-share-object'},el('span',{class:'aerp-cash-box','aria-hidden':'true'},icon(account.kind==='cash'?'cash':'bank')),el('div',{},el('strong',{},account.name),el('small',{},account.kind==='cash'?'Caixa financeiro · parcelas por empresa':'Conta bancária · parcelas por empresa'))),companyContext(),field('Empresa que utilizará a conta',select('target_company_id',data.items.map(item=>[item.id,item.name])),true),field('Saldo inicial atribuído a essa empresa (R$)',input('opening','0.00','text',{required:true,inputmode:'decimal'})),field('Data inicial',input('opening_on',today(),'date',{required:true,max:today()})),el('p',{class:'aerp-wide aerp-inline-warning'},'Informe apenas a parcela inicial desta empresa. O responsável com acesso a todas verá o saldo conjunto atualizado. Cada empresa mantém seus próprios movimentos. Não repita o saldo total em cada empresa. O saldo conjunto não libera o uso do dinheiro atribuído a outra empresa.')],values=>api('finance/accounts/'+account.id+'/share','POST',{target_company_id:integer(values.target_company_id),opening_cents:signedCents(values.opening),opening_on:values.opening_on}),{success:'Conta disponível para a empresa selecionada.'});
    }
    async function receiptDownload(id){const blob=await api('finance/receipts/'+id+'/pdf','GET',undefined,true),url=URL.createObjectURL(blob);const link=el('a',{href:url,download:'recibo-'+id+'.pdf'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
    function receiptForm(done=()=>{}){return formModal('Criar recibo avulso',[companyContext(),field('Recebido de',input('received_from','','text',{required:true,maxlength:190}),true),field('CPF/CNPJ de quem pagou',input('payer_document','','text',{maxlength:30,autocomplete:'off'})),field('Responsável pelo recebimento',input('signer_name',state.session.user.name,'text',{maxlength:190})),field('CPF/CNPJ do responsável',input('signer_document','','text',{maxlength:30,autocomplete:'off'})),field('Formato da impressão',select('orientation',[['landscape','Horizontal (meia A4)'],['portrait','Vertical (meia A4)']])),field('Referente a',input('description','','text',{required:true,maxlength:190}),true),field('Valor recebido (R$)',input('amount','','text',{required:true,inputmode:'decimal'})),field('Data',input('issued_on',today(),'date',{required:true,max:today()})),el('p',{class:'aerp-wide aerp-inline-warning'},'O PDF tem tamanho A5, equivalente a meia folha A4. Não registra entrada financeira. Registre o recebimento no Financeiro quando necessário.')],async values=>{const result=await api('finance/receipts','POST',{payer_document:values.payer_document.trim(),signer_name:values.signer_name.trim(),signer_document:values.signer_document.trim(),orientation:values.orientation,received_from:values.received_from.trim(),description:values.description.trim(),amount_cents:cents(values.amount),issued_on:values.issued_on});try{await done();await receiptDownload(result.id);}catch(error){toast('Recibo #'+result.id+' criado. Reabra a lista e use PDF · A5 para baixar.',true);}},{refresh:false,success:'Recibo criado. Disponível em Recibos avulsos.',submitLabel:'Criar e baixar PDF'});}
    async function linkReceipt(row,done){
        const [result,centers]=await Promise.all([api('finance/categories?per_page=100'),api('finance/centers?active=1&per_page=100')]),kind=select('direction',[['income','Entrada / valor a receber'],['expense','Despesa / conta a pagar']],'income'),category=select('category_id',[]);
        const update=()=>category.replaceChildren(...result.items.filter(item=>item.status==='active'&&item.direction===kind.value).map(item=>el('option',{value:item.id},item.name)));kind.addEventListener('change',update);update();
        return formModal('Vincular recibo ao financeiro',[field('Este recibo representa',kind,true),field('Operação financeira',category,true),field('Centro de custo',select('cost_center_id',[[0,'Selecione o centro'],...centers.items.map(c=>[c.id,c.name])],centers.items.length===1?centers.items[0].id:0),true),field('Competência',input('competence_on',String(row.issued_on).slice(0,10),'date',{required:true})),field('Vencimento',input('due_on',today(),'date',{required:true})),el('p',{class:'aerp-wide aerp-inline-warning'},'Confirme a natureza da operação. Será criado um único título no valor do recibo, sem baixa automática. Não registre novamente um valor que já existe no financeiro.')],values=>api('finance/receipts/'+row.id+'/title','POST',{version:row.version,direction:values.direction,cost_center_id:integer(values.cost_center_id),category_id:integer(values.category_id),competence_on:values.competence_on,due_on:values.due_on}),{refresh:false,submitLabel:'Criar título vinculado',onSuccess:()=>done()});
    }
    async function receiptList(){const current=epoch,content=el('div',{class:'aerp-order-detail'}),popup=modal('Recibos avulsos',content,true);const load=async(page=1)=>{const data=await api('finance/receipts?'+new URLSearchParams({page,per_page:25}));if(current!==epoch||!popup.dialog.isConnected)return;content.replaceChildren(...(can('finance_manage')?[button('Criar recibo avulso',()=>receiptForm(()=>load()),'is-primary')]:[]),table(['Recibo','Data','Valor','Situação',''],data.items.map(row=>['#'+row.id,day(row.issued_on),money(row.amount_cents),row.status==='active'?'Emitido':'Cancelado',el('div',{class:'aerp-row-actions'},button('PDF · A5',()=>receiptDownload(row.id),'is-small'),row.financial_title_id?button('Ver título vinculado',()=>titleDetail(row.financial_title_id),'is-small'):row.status==='active'&&can('finance_manage')?button('Registrar no financeiro',()=>linkReceipt(row,()=>load(page)),'is-small'):null,row.status==='active'&&can('finance_manage')?button('Cancelar',async()=>{if(!window.confirm('Cancelar este recibo? O histórico será preservado.'))return;await api('finance/receipts/'+row.id+'/void','POST',{version:row.version});await load(page);},'is-small'):null)])),paging(data,load));};await load();}
    async function posRoutesForm(){
        const current=epoch,[routes,registers,accounts,categories,centers]=await Promise.all([api('finance/pos-routes'),api('registers'),api('finance/accounts?per_page=100'),api('finance/categories?direction=income&per_page=100'),api('finance/centers?active=1&per_page=100')]);if(current!==epoch)return;
        const methods=[['cash','Dinheiro'],['card','Cartão'],['pix','Pix manual'],['other','Outro']],names=Object.fromEntries(methods),content=el('div',{class:'aerp-order-detail'}),popup=modal('Contas de recebimento do PDV',content,true);
        const draw=()=>content.replaceChildren(el('p',{class:'aerp-section-hint'},'Autorize a conta de cada caixa e meio de pagamento. Para cartão, use Repasses a receber enquanto a operadora não liquidar. A venda registra o valor na conta escolhida; o ERP não confirma captura nem crédito no banco.'),table(['Caixa','Meio','Conta de destino','Operação',''],routes.items.map(route=>[route.register_name,names[route.method],route.account_name,route.category_name,button('Retirar destino',async()=>{await api('finance/pos-routes/'+route.id+'/void','POST',{version:route.version});routes.items=routes.items.filter(item=>item.id!==route.id);draw();},'is-small')])),button('Autorizar conta de destino',()=>{if(!registers.items?.length||!accounts.items.length||!categories.items.length){toast('Cadastre caixa, conta financeira e operação de receita antes de autorizar.',true);return;}return formModal('Autorizar destino do PDV',[field('Caixa',select('register_id',registers.items.map(row=>[row.id,row.name]))),field('Meio de pagamento',select('method',methods)),field('Conta de destino',ui.accountSelect('account_id',accounts.items.filter(row=>row.status==='active'))),field('Centro de custo',select('cost_center_id',[[0,'Selecione o centro'],...centers.items.map(c=>[c.id,c.name])],centers.items.length===1?centers.items[0].id:0)),field('Operação financeira de recebimento',select('category_id',categories.items.filter(row=>row.status==='active').map(row=>[row.id,row.name])),true,{tooltip:'Use a mesma operação para todos os destinos do caixa.'})],async values=>{await api('finance/pos-routes','POST',{register_id:integer(values.register_id),method:values.method,account_id:integer(values.account_id),cost_center_id:integer(values.cost_center_id),category_id:integer(values.category_id)});const data=await api('finance/pos-routes');routes.items=data.items;draw();},{refresh:false,success:'Destino autorizado.'});},'is-primary'));
        draw();
    }
    async function accountDetails(account){const content=el('div',{class:'aerp-order-detail'}),popup=modal(account.name,content,true);const load=async(page=1)=>{const data=await api('finance/movements?'+new URLSearchParams({account_id:account.id,page,per_page:25}));if(!popup.dialog.isConnected)return;const names={settle_base:'Pagamento registrado',settle_interest:'Juros',settle_penalty:'Multa',settle_fee:'Tarifa',void_base:'Estorno de pagamento',void_interest:'Estorno de juros',void_penalty:'Estorno de multa',void_fee:'Estorno de tarifa',transfer_in:'Transferência recebida',transfer_out:'Transferência enviada'};content.replaceChildren(el('div',{class:'aerp-account-identity'},account.bank_code?el('img',{src:ui.bankLogo(account.bank_code),alt:'',width:42,height:42}):icon('bank'),el('h3',{},account.name)),card('Saldo registrado',money(account.balance_cents)),muted('Saldo inicial: '+money(account.opening_cents)+' em '+day(account.opening_on)),table(['Data','Lançamento','Entrada (+)','Saída (−)'],data.items.map(move=>[day(move.posted_on),names[move.kind] || move.kind,move.amount_cents>0?el('span',{class:'aerp-credit'},money(move.amount_cents)):'—',move.amount_cents<0?el('span',{class:'aerp-debit'},money(-move.amount_cents)):'—'])),paging(data,load));};await load();}
    async function editMovement(item,onChanged=null){
        if(!item.title_id)return;const current=epoch;
        if(!can('finance_manage')||!item.settlement_id)return titleDetail(item.title_id,null,onChanged);
        const title=await api('finance/titles/'+item.title_id+'?per_page=100');if(current!==epoch)return;
        const settlement=title.settlements.find(row=>row.id===item.settlement_id);
        if(title.manual_correction&&settlement?.status==='active')return settleForm(title,title.installments.find(row=>row.id===settlement.installment_id),()=>onChanged?onChanged():renderView(),settlement);
        return titleDetail(item.title_id,null,onChanged);
    }
    function undoTransfer(row,done){
        return formModal('Desfazer transferência',[
            el('p',{class:'aerp-wide'},'Registrar no extrato do ERP a volta de '+money(row.amount_cents)+' de '+row.destination_name+' para '+row.source_name+'. O histórico original será preservado.'),
            field('Data do estorno',input('posted_on',today(),'date',{required:true,min:String(row.posted_on).slice(0,10),max:today()})),
            field('Motivo',input('reason','','text',{required:true,maxlength:190}),true),
            field('Arquivar após desfazer',input('archive','1','checkbox'),true)
        ],values=>api('finance/transfers/'+row.id+'/void','POST',{version:row.version,posted_on:values.posted_on,reason:values.reason.trim(),archive:values.archive==='1'}),
        {refresh:false,submitLabel:'Confirmar estorno',success:'Transferência desfeita no ERP.',onSuccess:done});
    }
    async function correctTransfer(row,done){
        const current=epoch,accounts=(await api('finance/accounts?options=1&per_page=100')).items.filter(a=>a.status==='active');if(current!==epoch)return;
        for(const [id,name,bank_code]of [[row.source_id,row.source_name,row.source_bank_code],[row.destination_id,row.destination_name,row.destination_bank_code]])if(!accounts.some(account=>account.id===id))accounts.push({id,name,bank_code:bank_code||''});
        return formModal('Corrigir transferência',[
            el('p',{class:'aerp-wide'},'O registro original no ERP será estornado e um novo registro será criado na mesma confirmação.'),
            field('Origem',ui.accountSelect('source_id',accounts,row.source_id)),field('Destino',ui.accountSelect('destination_id',accounts,row.destination_id)),
            field('Valor correto',input('amount',(row.amount_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),
            field('Data do novo registro',input('posted_on',today(),'date',{required:true,max:today()})),
            field('Descrição',input('reason',row.reason,'text',{required:true,maxlength:190}),true),
            field('Data do estorno original',input('reversal_on',today(),'date',{required:true,min:String(row.posted_on).slice(0,10),max:today()})),
            field('Motivo da correção',input('correction_reason','','text',{required:true,maxlength:190}),true)
        ],values=>api('finance/transfers/'+row.id+'/correct','POST',{version:row.version,source_id:integer(values.source_id),destination_id:integer(values.destination_id),amount_cents:cents(values.amount),posted_on:values.posted_on,reason:values.reason.trim(),reversal_on:values.reversal_on,correction_reason:values.correction_reason.trim()}),
        {refresh:false,submitLabel:'Confirmar correção',success:'Transferência corrigida.',onSuccess:done});
    }
    async function transferDetail(id,onChanged=null){
        const current=epoch,box=el('div',{class:'aerp-transfer-detail'});let popup,changed=false;
        const load=async()=>{
            const row=await api('finance/transfers/'+id);if(current!==epoch)return;
            const done=async()=>{changed=true;await load();await onChanged?.();};
            box.replaceChildren(...[el('div',{class:'aerp-transfer-route'},el('div',{},icon('bank'),el('small',{},'Origem'),el('strong',{},row.source_name)),icon('arrow'),el('div',{},icon('bank'),el('small',{},'Destino'),el('strong',{},row.destination_name))),
                el('div',{class:'aerp-metrics'},card('Valor registrado',money(row.amount_cents)),card('Data',day(row.posted_on)),card('Situação',row.reversal_of_id?'Estorno de #'+row.reversal_of_id:row.status==='voided'?'Desfeita':'Registrada')),
                el('p',{},row.reason),row.void_reason?el('p',{class:'aerp-transfer-audit'},'Estorno em '+day(row.voided_on)+' · '+row.void_reason):null,
                row.blocking_reason?el('p',{class:'aerp-inline-warning'},row.blocking_reason):null,
                can('finance_manage')&&row.bank_matches?.length?el('section',{class:'aerp-transfer-resolve'},el('strong',{},'1. Desfaça os vínculos do extrato'),el('p',{},'Depois, escolha Corrigir ou Desfazer a transferência. O extrato original fica preservado.'),...row.bank_matches.map(link=>el('div',{class:'aerp-row-actions'},el('span',{},link.account_name+' · '+day(link.posted_on)+' · '+money(link.amount_cents)),button([icon('undo'),'Desfazer vínculo'],()=>formModal('Desfazer vínculo do extrato',[el('p',{class:'aerp-wide'},link.account_name+' · '+money(link.amount_cents)+'. Esta ação remove a conciliação; o lançamento financeiro continua registrado.'),field('Motivo',input('reason','','text',{required:true,maxlength:190}),true)],v=>api('finance/bank-transactions/'+link.id+'/unmatch','POST',{version:link.version,reason:v.reason.trim()}),{refresh:false,submitLabel:'Desfazer vínculo',success:'Vínculo desfeito.',onSuccess:done}),'is-small is-warning')))):null,
                el('div',{class:'aerp-row-actions'},row.reversal_of_id?button('Ver transferência original',()=>transferDetail(row.reversal_of_id),'is-small'):null,row.replacement_id?button('Ver registro corrigido',()=>transferDetail(row.replacement_id),'is-small'):null,row.corrects_id?button('Ver registro anterior',()=>transferDetail(row.corrects_id),'is-small'):null,row.can_reverse?button([icon('edit'),'Corrigir'],()=>correctTransfer(row,done),'is-primary'):null,
                    row.can_reverse?button([icon('undo'),'Desfazer'],()=>undoTransfer(row,done),'is-danger'):null,
                    can('finance_manage')&&row.status==='voided'&&!row.reversal_of_id?button([icon('archive'),Number(row.archived)?'Restaurar na lista':'Arquivar'],async()=>{await api('finance/transfers/'+row.id+'/archive','POST',{version:row.version,archived:!Number(row.archived)});await done();},'is-small'):null),
                el('small',{class:'aerp-muted'},'Alterações registradas no ERP não enviam ou devolvem dinheiro pelo banco.')].filter(Boolean));
        };
        await load();if(current!==epoch)return;popup=modal('Transferência #'+id,box,true);
        popup.dialog.addEventListener('close',()=>{if(changed&&!onChanged&&current===epoch)void renderView();},{once:true});
    }
    async function transferList(){
        const current=epoch,search=input(null,'','search',{placeholder:'Descrição ou conta',maxlength:100}),archived=input(null,'1','checkbox'),result=el('div'),box=el('div',{class:'aerp-transfer-list'},el('div',{class:'aerp-finance-period'},field('Buscar transferência',search),field('Arquivadas',archived)),result);let popup,controller,timer,changed=false,sequence=0;
        const load=async(page=1)=>{
            controller?.abort();controller=new AbortController();const seq=++sequence;
            try{const data=await api('finance/transfers?'+new URLSearchParams({page,per_page:20,search:search.value.trim(),archived:archived.checked?1:0}),'GET',undefined,false,{signal:controller.signal});if(current!==epoch||seq!==sequence||!popup?.dialog.open)return;
                result.replaceChildren(data.items.length?table(['Data','Origem → destino','Valor','Situação',''],data.items.map(row=>[day(row.posted_on),el('div',{},el('strong',{},row.source_name+' → '+row.destination_name),el('small',{class:'aerp-cell-note'},row.reason)),money(row.amount_cents),el('span',{class:'aerp-pill '+(row.status==='active'?'is-success':'')},row.status==='active'?'Registrada':'Desfeita'),button([icon('edit'),'Abrir'],()=>transferDetail(row.id,async()=>{changed=true;await load(page);}), 'is-small')])):el('div',{class:'aerp-empty'},icon('bank'),el('h3',{},'Nenhuma transferência neste filtro')),paging(data,load));
            }catch(error){if(error.name!=='AbortError'&&current===epoch)result.replaceChildren(el('p',{role:'alert'},errorMessage(error)));}
        };
        search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>load(),300);});archived.addEventListener('change',()=>load());
        popup=modal('Transferências entre contas',box,true);popup.dialog.addEventListener('close',()=>{clearTimeout(timer);controller?.abort();if(changed&&current===epoch)void renderView();},{once:true});await load();
    }
    async function transferForm(accounts=null,options={}){if(!accounts)accounts=(await api('finance/accounts?per_page=100')).items;const active=accounts.filter(a=>a.status==='active');if(active.length<2){toast('Cadastre ao menos duas contas para transferir.',true);return;}return formModal('Transferência entre contas',[field('Origem',ui.accountSelect('source_id',active),false,{tooltip:'Conta ou caixa de onde saiu o valor registrado.'}),field('Destino',ui.accountSelect('destination_id',active,active[1].id),false,{tooltip:'Conta ou caixa que recebeu o valor. Deve ser diferente da origem e pertencer à mesma empresa.'}),field('Valor',input('amount','','text',{required:true,inputmode:'decimal'}),false,{tooltip:'Valor que saiu da origem e entrou no destino. O registro não cria receita ou despesa.'}),field('Data',input('posted_on',today(),'date',{required:true,max:today()}),false,{tooltip:'Dia da transferência registrada. Não pode ser futuro.'}),field('Descrição',input('reason','','text',{required:true,maxlength:190}),true,{tooltip:'Identifique a transferência para localizá-la depois. Esse registro não envia dinheiro ao banco.'})],values=>api('finance/transfers','POST',{source_id:integer(values.source_id),destination_id:integer(values.destination_id),amount_cents:cents(values.amount),posted_on:values.posted_on,reason:values.reason.trim()}),{refresh:false,success:'Transferência registrada.',onSuccess:async result=>{const actor=state.session;if(options.onSuccess){await options.onSuccess(result);return;}await renderView();if(actor===state.session)getActions().append(button([icon('undo'),'Desfazer última transferência'],async()=>{const row=await api('finance/transfers/'+result.id);if(!row.can_reverse){toast(row.blocking_reason||'A transferência já foi desfeita.',true);return transferDetail(result.id);}return undoTransfer(row,()=>renderView());},'is-small'));}});}
    const accountKind=account=>({bank:'Banco',cash:'Caixa financeiro',clearing:'Repasses a receber'})[account.kind];
    function balanceChart(accounts){
        const visible=[...accounts].filter(account=>Number.isSafeInteger(account.balance_cents)).sort((a,b)=>Math.abs(b.balance_cents)-Math.abs(a.balance_cents)).slice(0,8);
        const largest=Math.max(1,...visible.map(account=>Math.abs(account.balance_cents)));
        const tiles=visible.map(account=>{
            const amount=account.balance_cents,tone=amount<0?'negative':amount>0?'positive':'zero';
            const bar=el('span',{class:'aerp-account-balance-fill'});bar.style.width=(Math.abs(amount)/largest*100).toFixed(2)+'%';
            return button([
                el('span',{class:'aerp-account-balance-name'},bankIdentity(account),icon('arrow')),
                el('strong',{class:'aerp-account-balance-value'},money(amount)),
                el('span',{class:'aerp-account-balance-track','aria-hidden':'true'},bar)
            ],()=>feature('reports')&&can('report_read')?openStatement(account.id):accountDetails(account),'aerp-account-balance is-balance-'+tone,{'aria-label':account.name+': '+money(amount)+'. Saldo registrado nesta empresa. Ver '+(feature('reports')&&can('report_read')?'extrato.':'lançamentos.')});
        });
        return el('section',{class:'aerp-card aerp-account-balances'},el('header',{},el('h2',{},'Saldos por conta'),el('span',{},'Nesta empresa',helpIcon('Saldos por conta','Até 8 maiores saldos, em valor absoluto, entre as contas exibidas. As barras comparam a magnitude dos saldos; vermelho indica saldo negativo. Contas compartilhadas mostram aqui somente a parcela desta empresa. Valores registrados no ERP: confira com o banco.'))),tiles.length?ui.progressiveList(el('div',{class:'aerp-account-balance-grid'},tiles),{label:'contas'}):ui.empty('Acompanhe seus saldos aqui','Cadastre uma conta bancária ou caixa para organizar as movimentações.',state.view==='financial_accounts'?(bankCatalogWrite()?button([icon('plus'),'Cadastrar conta'],()=>accountForm(),'is-primary'):null):pageLink('Abrir contas e bancos','financial_accounts','is-primary')));
    }
    async function accounts(){
        const current=epoch,data=await api('finance/accounts?per_page=100');if(current!==epoch)return el('div');
        if(bankCatalogWrite())getActions().append(button('Adicionar conta financeira',()=>accountForm(),'is-primary'),button('Registrar transferência',()=>transferForm(data.items||[]),'',{disabled:(data.items||[]).length<2}),button([icon('bank'),'Transferências'],transferList,'is-small'));
        if(!data.items.length)return balanceChart([]);
        const accountTable=items=>table(['Conta','Tipo','Saldo inicial','Saldo registrado',''],items.map(account=>[el('div',{},bankIdentity(account),account.status==='archived'?el('span',{class:'aerp-pill'},'Arquivada'):null,account.shared?el('small',{class:'aerp-cell-note'},'Conta compartilhada'):null),accountKind(account),money(account.opening_cents),el('div',{},el('strong',{class:account.balance_cents<0?'aerp-debit':'aerp-credit'},money(account.shared_balance_cents??account.balance_cents)),Number.isSafeInteger(account.shared_balance_cents)?el('small',{class:'aerp-cell-note'},'Saldo compartilhado · parcela desta empresa: '+money(account.balance_cents)):null),el('div',{class:'aerp-row-actions'},!account.investment_id&&account.status==='active'&&bankCatalogWrite()?button('Saldo inicial',()=>formModal('Alterar saldo inicial',[companyContext(),field('Saldo inicial em '+day(account.opening_on),input('opening',(account.opening_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),field('Motivo',input('reason','','text',{required:true,maxlength:190})),field('Conferi que este é o saldo de abertura. Os saldos históricos e atuais serão recalculados.',input('confirmed','1','checkbox',{required:true}),true)],v=>api('finance/accounts/'+account.id+'/opening','PUT',{version:account.version,opening_cents:signedCents(v.opening),reason:v.reason.trim(),confirmed:!!v.confirmed}),{success:'Saldo inicial atualizado.'}),'is-small'):null,!account.investment_id&&bankCatalogWrite()&&(account.status==='archived'||!account.shared&&account.balance_cents===0)?button(account.status==='archived'?'Restaurar':'Arquivar',()=>archiveRecord('account',account),account.status==='archived'?'is-small':'is-small is-danger'):null,!account.investment_id&&account.kind==='bank'&&bankCatalogWrite()?button('Instituição',()=>formModal('Identificar banco',[field('Instituição',ui.bankSelect(select('bank_code',banks,account.bank_code||''),value=>value),true)],values=>api('finance/accounts/'+account.id+'/institution','PUT',{version:account.version,bank_code:values.bank_code}),{success:'Identificação atualizada.'}),'is-small'):null,!account.investment_id&&state.session?.role==='owner'&&account.status==='active'&&['bank','cash'].includes(account.kind)?button('Compartilhar',()=>shareAccount(account),'is-small'):null,!Array.isArray(state.session.account_ids)&&feature('reports')&&can('report_read')?button(el('span',{},'Ver extrato ',icon('arrow')),()=>openStatement(account.id),'is-small aerp-page-link'):button('Ver lançamentos',()=>accountDetails(account),'is-small'))]));
        const page=el('div',{},bankCatalogWrite()&&feature('pos')&&can('cash_all')?button('Contas de recebimento do PDV',posRoutesForm,'is-small'):null,balanceChart(data.items),el('section',{class:'aerp-card aerp-panel'},el('h2',{},'Contas bancárias e de caixa'),accountTable(data.items.filter(account=>!account.investment_id))),
            data.items.some(account=>account.investment_id)?el('section',{class:'aerp-card aerp-panel'},el('h2',{},'Aplicações financeiras'),accountTable(data.items.filter(account=>account.investment_id)),pageLink('Abrir aplicações financeiras','investments')):null,data.total>100?muted('As primeiras 100 contas estão exibidas. O gráfico usa somente este conjunto.'):null);
        animateResult(page);return page;
    }
    function operationSymbol(category){
        const name=String(category.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        const themes=[[/salario|funcionario|folha|beneficio|pro.labore/,'team','violet'],[/imposto|tribut|irrf|iof|taxa/,'reports','amber'],[/banco|juro|emprestimo|tarifa|aplicacao/,'bank','blue'],[/agua|saneamento/,'layers','cyan'],[/energia|eletric|combustivel/,'sync','amber'],[/aluguel|imovel|condominio/,'company','teal'],[/frete|entrega|transporte/,'purchases','cyan'],[/seguro|manutencao/,'settings','violet'],[/marketing|publicidade|internet|telefone/,'chat','rose'],[/mercadoria|insumo|estoque|material/,'products','teal']];
        const match=themes.find(([pattern])=>pattern.test(name));let hash=0;for(const char of name)hash=(hash*31+char.codePointAt(0))>>>0;
        const symbol=match?.[1]||(category.direction==='income'?'moneyIn':'moneyOut'),tone=match?.[2]||['blue','violet','teal','amber','cyan','rose'][hash%6];
        return el('span',{class:'aerp-operation-symbol tone-'+tone,'aria-hidden':'true'},icon(symbol));
    }
    async function categories(){
        const remembered=ui.workspaceState?.get('financial_categories')||{};
        const current=epoch,company=state.session.company.id,results=el('div',{class:'aerp-finance-tree'}),search=input('operation_search',remembered.search||'','search',{placeholder:'Buscar operação financeira',maxlength:100,'aria-label':'Buscar operação financeira'});
        const status=el('p',{class:'aerp-muted',role:'status'});
        const tabs=ui.segmented([['income','+ Receitas'],['expense','− Despesas']],remembered.direction||'income',value=>choose(value),'Natureza das operações','aerp-operations-segment');
        let categoryStatus=remembered.status==='archived'?'archived':'active';const openGroups=new Map(remembered.groups||[]);
        const archiveToggle=button(categoryStatus==='active'?'Arquivados':'Ver ativos',()=>{categoryStatus=categoryStatus==='active'?'archived':'active';archiveToggle.textContent=categoryStatus==='active'?'Arquivados':'Ver ativos';return load();},'is-small');if(bankCatalogWrite())getActions().append(archiveToggle);
        let direction=remembered.direction==='expense'?'expense':'income',sequence=0,controller=null,items=[],page=Math.min(20,remembered.page||1),total=0,timer=null,defaultsChecked=false;
        const remember=()=>ui.workspaceState?.set('financial_categories',{direction,status:categoryStatus,search:search.value,page,groups:[...openGroups]});
        const allowedGroups=()=>dreGroups.filter(([key])=>key==='unclassified'||(direction==='income'?['excluded','revenue','financial_income','other_income'].includes(key):['excluded','deduction','cost','operating_expense','financial_expense','tax','other_expense','depreciation','amortization'].includes(key)));
        const save=async(category,values)=>{await api('finance/categories/'+category.id,'PUT',{version:category.version,...values});await load();};
        const archiveOperation=category=>formModal(category.status==='archived'?'Restaurar operação':'Arquivar operação',[el('p',{},category.name+' · O histórico será preservado.')],()=>api('finance/archive','POST',{kind:'category',id:category.id,version:category.version,archived:category.status!=='archived'}),{refresh:false,onSuccess:()=>load()});
        const rename=category=>formModal('Editar operação financeira',[
            field('Nome da operação',input('name',category.name,'text',{required:true,maxlength:100}),true),
            field('Linha do DRE',select('dre_group',allowedGroups(),category.dre_group),true),
            field('Detalhamento da linha · opcional',input('dre_label',category.dre_label||'','text',{maxlength:100}),true),
            el('p',{class:'aerp-wide aerp-muted'},'Alterações de classificação valem para novos lançamentos. Os anteriores mantêm a versão registrada.'),
            field('Fixa ou variável',select('cost_behavior',[['unspecified','Não definida'],['fixed','Fixa'],['variable','Variável']],category.cost_behavior)),
            field('Atividade na DFC',select('dfc_group',dfcGroups,category.dfc_group||'unclassified'))
        ],values=>save(category,{name:values.name.trim(),cost_behavior:values.cost_behavior,dfc_group:values.dfc_group,dre_group:values.dre_group,dre_label:values.dre_label.trim()}),{refresh:false,success:'Operação atualizada.'});
        const move=category=>formModal('Mover '+category.name,[
            el('div',{class:'aerp-wide aerp-dre-destinations'},allowedGroups().map(([id,label])=>el('label',{},input('dre_group',id,'radio',{checked:id===(category.dre_group||'unclassified'),required:true}),icon('reports'),el('span',{},label))))
        ],values=>save(category,{dre_group:values.dre_group}),{refresh:false,submitLabel:'Mover operação',success:'Grupo atualizado.'});
        const draw=()=>{
            results.replaceChildren(...allowedGroups().map(([id,label])=>{
                const children=items.filter(item=>(item.dre_group||'unclassified')===id),body=el('div',{class:'aerp-finance-tree-children'});
                children.forEach(category=>body.append(el('div',{class:'aerp-finance-tree-operation','data-operation-id':String(category.id),tabindex:-1},el('span',{class:'aerp-finance-tree-branch','aria-hidden':'true'}),operationSymbol(category),el('span',{class:'aerp-finance-tree-copy'},el('strong',{},category.name),el('small',{},'DRE · '+(dreGroups.find(([id])=>id===category.dre_group)?.[1]||'Não classificado')+(category.dre_label?' · '+category.dre_label:'')+' · '+({fixed:'Fixa',variable:'Variável',unspecified:'Comportamento não definido'})[category.cost_behavior]+' · DFC '+(dfcGroups.find(([key])=>key===category.dfc_group)?.[1]||'Não classificada'))),bankCatalogWrite()?(category.status==='archived'?button('Restaurar',()=>archiveOperation(category),'is-small'):el('div',{class:'aerp-row-actions'},button(icon('edit'),()=>rename(category),'aerp-icon-button',{'aria-label':'Editar '+category.name}),button(icon('arrow'),()=>move(category),'aerp-icon-button',{'aria-label':'Mover '+category.name+' para outro grupo'}),button(icon('archive'),()=>archiveOperation(category),'aerp-icon-button is-danger',{'aria-label':'Arquivar '+category.name}))):null)));
                if(!children.length)body.append(el('p',{class:'aerp-finance-tree-empty'},search.value?'Nenhuma operação encontrada neste grupo.':'Adicione operações neste grupo.'));
                const details=el('details',{class:'aerp-finance-tree-group','data-operation-group':id,open:openGroups.get(id)??true},el('summary',{},icon('chevron'),el('strong',{},label),el('span',{class:'aerp-pill'},children.length)),body);
                if(bankCatalogWrite()&&categoryStatus==='active')body.append(button(el('span',{class:'aerp-button-content'},icon('plus'),'Adicionar operação em '+label),()=>categoryForm(direction,null,id,{fixedDirection:true,refresh:false,onSuccess:async created=>{
                    if(current!==epoch||company!==state.session?.company?.id||state.view!=='financial_categories')return;
                    const position=window.scrollY;await load();
                    if(current!==epoch||company!==state.session?.company?.id)return;
                    requestAnimationFrame(()=>{if(!results.isConnected)return;window.scrollTo({top:position,behavior:'instant'});const row=[...results.querySelectorAll('[data-operation-id]')].find(node=>node.dataset.operationId===String(created.id));if(row){row.classList.add('is-just-created');row.focus({preventScroll:true});window.AERP_MOTION?.enter(row);}});
                }}),'aerp-finance-tree-add is-small'));
                details.addEventListener('toggle',()=>{openGroups.set(id,details.open);remember();if(details.open)window.AERP_MOTION?.appear(body);});return details;
            }));
            if(items.length<total)results.append(button('Carregar mais operações',()=>load(true),'is-small'));
            status.textContent=items.length+' de '+total+' operações';
        };
        const load=async(more=false)=>{
            remember();const position=window.scrollY;
            controller?.abort();controller=new AbortController();activeReads.add(controller);const own=controller,ticket=++sequence;
            results.setAttribute('aria-busy','true');status.textContent='Consultando operações…';
            const next=more?page+1:1;
            try{
                const data=await api('finance/categories?'+new URLSearchParams({page:next,per_page:100,direction,status:categoryStatus,search:search.value.trim()}),'GET',undefined,false,{signal:own.signal});
                if(current!==epoch||ticket!==sequence)return;
                if(!defaultsChecked&&data.default_catalog_version===0&&bankCatalogWrite()){
                    status.textContent='Preparando operações de despesas…';
                    await api('finance/categories/defaults','POST',{catalog_version:1});
                    if(current!==epoch||ticket!==sequence)return;
                    defaultsChecked=true;return load();
                }
                if(data.dre_lines)dreGroups=dreGroups.map(([id,label])=>[id,data.dre_lines[id]||label]);
                defaultsChecked=true;
                let gathered=data.items,last=next;
                if(!more&&page>1){for(let i=2;i<=Math.min(page,Math.ceil(data.total/100),20);i++){const chunk=await api('finance/categories?'+new URLSearchParams({page:i,per_page:100,direction,status:categoryStatus,search:search.value.trim()}),'GET',undefined,false,{signal:own.signal});if(current!==epoch||ticket!==sequence)return;gathered.push(...chunk.items);last=i;}}
                items=more?[...items,...gathered]:gathered;page=last;total=data.total;remember();draw();requestAnimationFrame(()=>{if(current===epoch&&results.isConnected)window.scrollTo({top:position,behavior:'instant'});});
            }catch(error){if(current===epoch&&ticket===sequence&&error.name!=='AbortError'){results.replaceChildren(el('p',{role:'alert'},errorMessage(error)),button('Tentar novamente',()=>load()));status.textContent='Consulta indisponível.';}}
            finally{activeReads.delete(own);if(ticket===sequence)results.removeAttribute('aria-busy');}
        };
        const choose=value=>{
            if(!['income','expense'].includes(value)||value===direction)return;
            clearTimeout(timer);direction=value;page=1;
            // Do not display the previous nature's rows while its replacement is loading.
            results.replaceChildren(skeleton());return load();
        };
        search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{page=1;if(current===epoch&&search.isConnected)load();},250);});
        await load();return el('section',{},el('div',{class:'aerp-finance-tree-toolbar'},tabs,search),status,results);
    }

    async function centers(){const current=epoch;const data=await api('finance/centers?active=0&per_page=100');if(current!==epoch)return el('div');if(bankCatalogWrite())getActions().append(button('Adicionar centro',()=>centerForm(),'is-primary'));return el('div',{},el('p',{class:'aerp-section-hint'},'Use o mesmo código nas empresas que devem entrar juntas na DRE por centro de custo.'),table(['Centro de custo','Situação','Código de consolidação',''],data.items.map(center=>[center.name,center.status==='active'?'Ativo':'Inativo',center.consolidation_code||'—',bankCatalogWrite()?el('div',{class:'aerp-row-actions'},button('Editar código',()=>centerForm(center),'is-small'),button(center.status==='active'?'Arquivar':'Restaurar',()=>archiveRecord('center',center),center.status==='active'?'is-small is-danger':'is-small')):null])),data.total>100?muted('Exibindo os primeiros 100 centros. Busque por nome no cadastro de contas a pagar ou a receber.'):null);}
    function flowCharts(data){
        const note='Valores diários do período '+day(data.period.from)+' a '+day(data.period.to)+' · calendário BRT.';
        return el('div',{class:'aerp-finance-chart-grid'},charts.trend({title:'Entradas e saídas realizadas',period:data.period,rows:data.realized,series:[{key:'income_cents',label:'Entradas registradas',tone:'income'},{key:'expense_cents',label:'Saídas registradas',tone:'expense'}],note:note+' Transferências internas são excluídas.'}),charts.trend({title:'Vencimentos ainda em aberto',period:data.period,rows:data.forecast,series:[{key:'income_cents',label:'A receber',tone:'income'},{key:'expense_cents',label:'A pagar',tone:'expense'}],note:note+' Principal aberto na posição atual. Não é saldo projetado do banco.'}));
    }
    const loanReplace=(node,...children)=>node.replaceChildren(...children.filter(child=>child!==null&&child!==undefined&&child!==false));
    const loanPartPayments=(loan,sequence)=>(loan.payments||[]).filter(p=>p.sequence===sequence&&p.status==='active');
    const loanMetric=(label,value,tone,symbol)=>el('article',{class:'aerp-loan-metric is-'+tone},
        el('span',{class:'aerp-loan-metric-label'},icon(symbol),label),
        el('strong',{class:'aerp-loan-figure'},money(value||0))
    );
    const loanMetrics=(...metrics)=>{
        const visible=metrics.filter(Boolean);
        return el('div',{class:'aerp-loan-dashboard-metrics has-'+visible.length},...visible);
    };
    const loanBreakdown=(summary,historical=false)=>!summary.pending_cents||summary.unallocated_pending_cents===summary.pending_cents?el('section',{class:'aerp-card aerp-loan-no-breakdown'},icon('bank'),el('div',{},el('h3',{},historical?'Composição registrada':'Composição a pagar'),el('p',{},summary.pending_cents?'Capital e encargos ainda não discriminados.':'Nenhum valor em aberto.')),summary.pending_cents?el('strong',{},money(summary.pending_cents)):null):charts.donut({title:historical?'Composição registrada':'Composição a pagar',items:[{label:'Capital',value:summary.capital_pending_cents,tone:'sales'},{label:'Juros',value:summary.interest_pending_cents,tone:'expense'},{label:'Encargos',value:summary.charges_pending_cents,tone:'expense'},{label:'Sem composição',value:summary.unallocated_pending_cents,tone:'other'}].filter(i=>i.value>0)});
    function loanOperationShortcut(key,control){
        const labels={capital:'Amortização de empréstimos',interest:'Juros de empréstimos',charges:'Encargos de empréstimos'},current=epoch;let addedName=labels[key];
        return button([icon('plus'),'Cadastrar operação'],()=>formModal('Operação do empréstimo',[field('Nome da operação',input('name',labels[key],'text',{required:true,maxlength:100}),true),el('p',{class:'aerp-wide'},key==='capital'?'Capital: movimento patrimonial fora da DRE e financiamento na DFC.':'Despesa financeira na DRE e financiamento na DFC. Revise a classificação com sua contabilidade.')],v=>{addedName=v.name.trim();return api('finance/categories','POST',{name:addedName,direction:'expense',dre_group:key==='capital'?'excluded':'financial_expense',dfc_group:'financing'});},{refresh:false,onSuccess:result=>{if(current===epoch&&control.isConnected){control.append(el('option',{value:result.id},addedName));control.value=String(result.id);}}}),'is-small');
    }
    async function loanPaymentForm(loan,sequence,done,prior=null){
        const part=loan.installments[sequence-1],paid=loanPartPayments(loan,sequence).filter(p=>p!==prior);
        const remaining=part.amount_cents-paid.reduce((sum,p)=>sum+p.amount_cents,0),scheduled=part.capital_cents!==undefined;
        const capitalOnly=scheduled&&part.capital_cents===part.amount_cents;
        const balance=key=>scheduled?part[key+'_cents']-paid.reduce((sum,p)=>sum+(p.components?.[key]??part[key+'_cents']),0):0;
        const mode=select('mode',prior?[['ledger','Registrar saída no extrato']]:[['ledger','Registrar saída no extrato'],['historical','Somente histórico']], 'ledger');
        const current=epoch;
        const [accounts,categories,centers]=await Promise.all([api('finance/accounts?active=1&per_page=100'),api('finance/categories?direction=expense&per_page=100'),api('finance/centers?per_page=100')]);
        if(current!==epoch)return;
        const cash=(name,value)=>input(name,(value/100).toFixed(2),'text',{inputmode:'decimal'});
        const amount=cash('amount',prior?(prior.cash_cents??prior.amount_cents)-(prior.additional_interest_cents??0)-(prior.additional_charges_cents??0):remaining),discount=cash('discount',prior?.discount_cents??0),
            interest=cash('interest',prior?.components?.interest??balance('interest')),charges=cash('charges',prior?.components?.charges??balance('charges'));
        const additional=cash('additional_interest',prior?.additional_interest_cents??0);
        const extraFees=cash('additional_charges',prior?.additional_charges_cents??0);
        const previewValues=['Capital','Débito no banco','Saldo da parcela'].map(label=>[
            label,el('strong',{class:'aerp-loan-figure'})
        ]);
        const preview=el('dl',{class:'aerp-loan-pay-preview'},...previewValues.map(([label,value])=>
            el('div',{},el('dt',{},label),el('dd',{},value))
        ));
        const guidance=el('p',{class:'aerp-loan-pay-guidance',hidden:true});
        const result=el('div',{class:'aerp-wide',role:'status','aria-atomic':'true'},preview,guidance);
        const competence=input('competence_on',part.due_on,'date',{required:true});
        const accountFields=el('div',{class:'aerp-wide aerp-fields aerp-loan-pay-accounts'},
            field('Conta do débito',ui.accountSelect('account_id',accounts.items.filter(a=>!a.investment_id),loan.details?.bank_account_id||0,[[0,'Selecione']])),
            field('Competência',competence));
        const extra=el('div',{class:'aerp-wide aerp-fields'},accountFields);
        const ops={},kinds=['capital','interest','charges'];
        for(const key of kinds){
            const choices=categories.items.filter(c=>key==='capital'?c.dre_group==='excluded'&&c.dfc_group==='financing':key==='interest'?c.dre_group==='financial_expense':true);
            const control=select('cat_'+key,[[0,'Selecione'],...choices.map(c=>[c.id,c.name])],choices.length===1?choices[0].id:0);
            const label={capital:'Capital',interest:'Juros',charges:'Encargos'}[key];
            const center=select('center_'+key,[[0,'Selecione'],...centers.items.map(c=>[c.id,c.name])],centers.items.length===1?centers.items[0].id:0);
            const wrap=el('section',{class:'aerp-wide aerp-loan-posting','data-component':key},el('h4',{},label),
                el('div',{class:'aerp-fields'},
                    field(key==='capital'?'Operação · fora da DRE':'Operação financeira',el('div',{class:'aerp-loan-category-select'},control,loanOperationShortcut(key,control))),
                    field('Centro de custo',center)));
            extra.append(wrap);ops[key]={control,center,wrap};
        }
        const amountOf=node=>node.value.trim()?cents(node.value):0;
        function split(){
            const net=amountOf(amount),off=amountOf(discount),applied=net+off,extraInterest=capitalOnly?amountOf(additional):0,extraCharges=capitalOnly?amountOf(extraFees):0;
            const components={interest:amountOf(interest),charges:amountOf(charges)};
            components.capital=applied-components.interest-components.charges;
            if(net+extraInterest+extraCharges<=0||components.capital<off||applied>remaining)throw Error('Confira o débito, o desconto e a composição da parcela.');
            if(scheduled&&kinds.some(key=>components[key]>balance(key)))throw Error('O valor excede o saldo de um componente da parcela.');
            return {applied,off,components,extraInterest,extraCharges,debited:net+extraInterest+extraCharges};
        }
        function update(){
            extra.hidden=competence.disabled=mode.value!=='ledger';
            try{
                const {applied,components,extraInterest,extraCharges,debited}=split();
                const values=[components.capital,debited,remaining-applied];
                previewValues.forEach(([,node],i)=>{node.textContent=money(values[i]);});
                preview.hidden=false;
                guidance.hidden=true;
                kinds.forEach(key=>ops[key].wrap.hidden=!(components[key]||(key==='interest'&&extraInterest)||(key==='charges'&&extraCharges)));
            }catch(error){
                preview.hidden=true;
                guidance.textContent=error.message;
                guidance.hidden=false;
            }
        }
        [amount,discount,interest,charges,additional,extraFees].forEach(node=>node.addEventListener('input',update));
        mode.addEventListener('change',update);update();
        const confirm=prior?input('confirm_no_existing_debit','1','checkbox',{required:true}):null;
        const section=(title,...fields)=>el('fieldset',{class:'aerp-wide aerp-loan-pay-section'},
            el('legend',{},title),el('div',{class:'aerp-fields'},...fields));
        const payment=formModal((prior?'Lançar pagamento histórico · parcela ':'Pagamento da parcela ')+sequence,[
            el('div',{class:'aerp-wide'},loanMetric('Saldo da parcela',remaining,'pending','cash')),
            section('Composição do pagamento',
                field(capitalOnly?'Capital pago (R$)':'Valor debitado (R$)',amount),field('Desconto no capital (R$)',discount),
                capitalOnly?field('Juros apurados na baixa (R$)',additional):field('Juros pagos (R$)',interest),
                field('Encargos pagos (R$)',capitalOnly?extraFees:charges),
                el('div',{class:'aerp-wide aerp-loan-pay-shortcuts'},button([icon('clock'),'Usar só o valor de juros'],()=>{
                    amount.value=capitalOnly?'0,00':interest.value;
                    discount.value=charges.value=extraFees.value='0,00';
                    [amount,discount,charges].forEach(control=>control.dispatchEvent(new Event('input',{bubbles:true})));
                },'is-small')),
                result),
            section('Registro',
                field('Como registrar',mode),
                field('Data do pagamento',input('posted_on',prior?.posted_on||today(),'date',{required:true,max:today(),readOnly:!!prior})),
                confirm?el('label',{class:'aerp-wide aerp-screen-choice'},confirm,'Conferi o extrato do ERP e este débito ainda não foi lançado.'):null,
                extra,field('Observação',input('note','','text',{maxlength:250}),true))
        ],v=>{
            const {applied,off,components,extraInterest,extraCharges}=split(),ledger=v.mode==='ledger';
            const posted=kinds.filter(key=>components[key]||(key==='interest'&&extraInterest)||(key==='charges'&&extraCharges));
            const metadata=ledger?{account_id:integer(v.account_id),competence_on:v.competence_on,
                categories:Object.fromEntries(posted.map(key=>[key,integer(ops[key].control.value)])),
                cost_centers:Object.fromEntries(posted.map(key=>[key,integer(ops[key].center.value)]))}:{};
            const classify=ledger||scheduled||off||components.interest||components.charges;
            return api('finance/loans/'+loan.id+'/payments','POST',{version:loan.version,sequence,mode:v.mode,posted_on:v.posted_on,
                amount_cents:applied,discount_cents:off,...(extraInterest?{additional_interest_cents:extraInterest}:{}),...(extraCharges?{additional_charges_cents:extraCharges}:{}),...(classify?{components}:{}),note:v.note,...metadata,
                ...(prior?{replace_historical_id:loan.payments.indexOf(prior)+1,confirm_no_existing_debit:confirm.checked}:{})});
        },{wide:true,refresh:false,submitLabel:'Confirmar pagamento',onSuccess:done});
        payment.dialog.classList.add('aerp-loan-pay-dialog');
        return payment;
    }
    async function loanDisbursement(loan,done){
        const current=epoch;
        const [accounts,operations,centers]=await Promise.all([api('finance/accounts?kind=bank&active=1&per_page=100'),api('finance/categories?direction=income&per_page=100'),api('finance/centers?per_page=100')]);
        if(current!==epoch)return;
        const categories=operations.items.filter(c=>c.dre_group==='excluded'&&c.dfc_group==='financing');
        if(!categories.length){
            toast('Cadastre uma operação de receita fora da DRE com DFC de financiamento para registrar a liberação.',true);
            return;
        }
        return formModal('Registrar liberação do empréstimo',[
            field('Valor recebido (R$)',input('amount',(loan.principal_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),
            field('Data da entrada',input('posted_on',loan.details?.released_on||today(),'date',{required:true,max:today()})),
            field('Conta que recebeu',ui.accountSelect('account_id',accounts.items.filter(a=>!a.investment_id),loan.details?.bank_account_id||0,[[0,'Selecione']])),
            field('Operação de financiamento',select('category_id',categories.map(c=>[c.id,c.name]))),
            field('Centro de custo',select('cost_center_id',[[0,'Selecione'],...centers.items.map(c=>[c.id,c.name])]))
        ],v=>api('finance/loans/'+loan.id+'/disbursement','POST',{version:loan.version,amount_cents:cents(v.amount),
            posted_on:v.posted_on,account_id:integer(v.account_id),category_id:integer(v.category_id),cost_center_id:integer(v.cost_center_id)
        }),{refresh:false,onSuccess:done,submitLabel:'Registrar entrada no extrato'});
    }
    async function loanDetail(id){
        const current=epoch,content=el('div',{class:'aerp-loan-detail'},skeleton()),popup=modal('Empréstimo',content,true);let ticket=0,tab='overview';
        const load=async()=>{const seq=++ticket;try{
            const loan=await api('finance/loans/'+id);if(current!==epoch||seq!==ticket||!popup.dialog.open)return;
            const summary=loan.summary||{},details=loan.details||{},editable=can('finance_manage'),open=editable&&loan.status==='active',panel=el('div',{class:'aerp-loan-panel'});
            const refresh=async()=>{await load();};
            const draw=()=>{
                if(tab==='overview'){
                    const pairs=[['Principal contratado',money(loan.principal_cents)],['Contratação',day(loan.contracted_on)],['Contrato',details.contract_number||'—'],['Operação',details.operation_type||'—'],['Sistema',({sac:'SAC',price:'Price',bullet:'Capital no final',custom:'Conforme contrato'})[details.amortization]||'Não informado'],['Prazo / carência',(details.term_months??'—')+' / '+(details.grace_months??'—')+' meses'],['Taxa contratada',details.rate_bps!==undefined?(details.rate_bps/100).toLocaleString('pt-BR')+'% '+({monthly:'ao mês',annual:'ao ano',daily:'ao dia'})[details.rate_period||'monthly']:'—'],['CET informado',details.cet_bps!==undefined?(details.cet_bps/100).toLocaleString('pt-BR')+'% '+(details.cet_period==='monthly'?'ao mês':'ao ano'):'—'],['Taxa combinada indicativa',summary.combined_rate_bps!==undefined?(summary.combined_rate_bps/100).toLocaleString('pt-BR')+'% no mesmo período':'—'],['Indexador',details.indexer||'—'],['Saldo informado pelo credor',details.balance_cents!==undefined?money(details.balance_cents)+' · '+day(details.balance_on):'—'],['IOF informado',details.iof_cents!==undefined?money(details.iof_cents):'—'],['Tarifas contratuais',details.fees_cents!==undefined?money(details.fees_cents):'—'],['Multa contratual',details.penalty_bps!==undefined?(details.penalty_bps/100).toLocaleString('pt-BR')+'%':'—'],['Parcelas pagas',String(summary.paid_count||0)+' de '+loan.installments.length],['Próximo vencimento',day(summary.next_due_on)]];
                    loanReplace(panel,el('dl',{class:'aerp-loan-facts'},...pairs.filter(([,value])=>value!=='—'&&!String(value).includes('— / —')).map(([a,b])=>el('div',{},el('dt',{},a),el('dd',{},b)))),el('div',{class:'aerp-finance-chart-grid aerp-loan-charts'},loanBreakdown(summary,loan.status==='closed'),el('section',{class:'aerp-card'},el('h3',{},loan.status==='closed'?'Saldo registrado por ano':'Parcelas em aberto por ano'),...Object.entries(summary.by_year||{}).map(([year,value])=>el('div',{class:'aerp-loan-year'},el('strong',{},year),el('progress',{max:Math.max(1,...Object.values(summary.by_year||{})),value,'aria-label':year}),el('strong',{},money(value)))))),details.notes?el('p',{class:'aerp-loan-notice'},details.notes):null);
                }else if(tab==='parts'){
                    loanReplace(panel,el('div',{class:'aerp-loan-schedule'},...loan.installments.map((part,i)=>{
                        const payments=loanPartPayments(loan,i+1),paid=payments.reduce((sum,p)=>sum+p.amount_cents,0),remaining=part.amount_cents-paid,late=remaining>0&&part.due_on<today();
                        const history=payments.map(payment=>el('div',{class:'aerp-loan-payment-row'},el('span',{},money(payment.cash_cents??payment.amount_cents)+' · '+day(payment.posted_on)+' · '+(payment.mode==='ledger'?'No extrato':'Histórico sem lançamento'),payment.additional_interest_cents?el('small',{class:'aerp-cell-note'},'Juros apurados: '+money(payment.additional_interest_cents)):null),payment.mode==='historical'&&open?button('Lançar no extrato',()=>loanPaymentForm(loan,i+1,refresh,payment),'is-small'):null,...(payment.entries||[]).map(entry=>button('Ver lançamento',()=>titleDetail(entry.title_id),'is-small')),open?button('Estornar',()=>formModal('Estornar pagamento',[field('Motivo',input('reason','','text',{required:true,maxlength:190}),true),field('Data do estorno',input('posted_on',today(),'date',{required:true,max:today(),min:payment.posted_on}))],v=>api('finance/loans/'+loan.id+'/payments/void','POST',{version:loan.version,payment_id:loan.payments.indexOf(payment)+1,reason:v.reason,posted_on:v.posted_on}),{refresh:false,submitLabel:'Confirmar estorno',onSuccess:refresh}),'is-small is-danger'):null));
                        const details=el('details',{class:'aerp-loan-row-details'},el('summary',{},'Detalhes'), 
                            el('p',{},part.capital_cents===undefined?'Composição não informada':part.capital_cents===part.amount_cents?'Capital previsto '+money(part.capital_cents)+' · Juros informados na baixa':'Capital '+money(part.capital_cents)+' · Juros '+money(part.interest_cents)+' · Encargos '+money(part.charges_cents)),
                            paid&&remaining?el('p',{},'Saldo da parcela '+money(remaining)):null,part.note?el('p',{},part.note):null,...history);
                        const variable=part.capital_cents===part.amount_cents;
                        const paidTotals=[
                            ['Capital aplicado',paid],
                            ['Juros apurados',payments.reduce((sum,p)=>sum+(p.additional_interest_cents??0),0)],
                            ['Encargos apurados',payments.reduce((sum,p)=>sum+(p.additional_charges_cents??0),0)],
                            ['Débito total',payments.reduce((sum,p)=>sum+(p.cash_cents??p.amount_cents),0)]
                        ];
                        const paidFacts=variable&&payments.length?paidTotals.map(([label,value])=>
                            el('div',{},el('dt',{},label),el('dd',{},money(value)))):[];
                        const amounts=paidFacts.length?el('dl',{class:'aerp-loan-paid-components'},...paidFacts):null;
                        return el('article',{class:'aerp-loan-schedule-row'+(late?' is-overdue':''),'data-sequence':i+1},
                            el('div',{},el('strong',{},'Parcela '+(i+1)),el('span',{},day(part.due_on))),
                            el('div',{},el('strong',{},money(part.amount_cents)),el('span',{class:'aerp-pill'+(!remaining?' is-success':'')},!remaining?'Paga':paid?'Parcial':late?'Vencida':'Em aberto')),
                            open&&remaining?button([icon('check'),'Registrar pagamento'],()=>loanPaymentForm(loan,i+1,refresh),'is-positive is-small'):null,amounts,details);
                    })),loan.payments?.some(p=>p.status==='voided')?el('details',{},el('summary',{},'Pagamentos estornados'),...loan.payments.filter(p=>p.status==='voided').map(p=>el('p',{},'Parcela '+p.sequence+' · '+money(p.amount_cents)+' · '+day(p.voided_on)+' · '+p.void_reason))):null);
                }else{loanReplace(panel,...(details.guarantors||[]).map(g=>el('article',{class:'aerp-card aerp-loan-guarantor'},el('strong',{},'Avalista · '+g.name),g.document?el('span',{},'Documento cadastrado'):null)),loan.guarantees?.length?el('div',{class:'aerp-loan-guarantees'},...loan.guarantees.map(g=>el('article',{class:'aerp-card'},el('strong',{},g.kind),el('p',{},g.description),el('span',{class:'aerp-pill'},g.status),g.value_cents!==undefined?el('strong',{},money(g.value_cents)):null))):muted('Nenhuma garantia cadastrada.'));if(attachments)attachments('loan',loan.id,editable).then(files=>{if(current===epoch&&popup.dialog.open&&tab==='guarantees')panel.append(files);}).catch(e=>{if(current===epoch&&popup.dialog.open&&tab==='guarantees')panel.append(muted(errorMessage(e)));});}
                window.AERP_MOTION?.enter(panel);
            };
            const tabs=ui.segmented([['overview','Contrato e indicadores'],['parts','Parcelas e pagamentos'],['guarantees','Garantias e documentos']],tab,value=>{tab=value;draw();},'Detalhes do empréstimo','aerp-segmented-wide');
            const metrics=loanMetrics(
                loanMetric(loan.status==='active'?'Parcelas a pagar':'Saldo registrado ao encerrar',summary.pending_cents,'pending','cash'),
                loan.status==='active'?loanMetric('Vencidas',summary.overdue_cents,'overdue','clock'):null,
                loanMetric('Pagamentos registrados',summary.paid_cents,'paid','check')
            );
            loanReplace(content,el('header',{class:'aerp-loan-hero'},el('span',{class:'aerp-loan-status is-'+(loan.status==='active'?'active':loan.renegotiated_to?'replaced':'closed')},loan.status==='active'?'Em acompanhamento':loan.renegotiated_to?'Renegociado':'Encerrado'),el('h2',{},loan.label),el('span',{},loan.lender)),metrics,tabs,panel,el('div',{class:'aerp-row-actions'},
                loan.disbursement?.status==='active'?button('Ver liberação',()=>titleDetail(loan.disbursement.title_id),'is-small'):open&&!loan.renegotiated_from?button('Registrar liberação',()=>loanDisbursement(loan,refresh),'is-small'):null,
                loan.disbursement?.status==='active'&&editable?button('Estornar liberação',()=>formModal('Estornar liberação',[
                    field('Motivo',input('reason','','text',{required:true,maxlength:190}),true),
                    field('Data do estorno',input('posted_on',today(),'date',{required:true,min:loan.disbursement.posted_on,max:today()}))
                ],v=>api('finance/loans/'+loan.id+'/disbursement/void','POST',{version:loan.version,reason:v.reason,posted_on:v.posted_on}),{refresh:false,onSuccess:refresh}),'is-small is-danger'):null,
                open?button('Renegociar',()=>{popup.close();return loanForm(loan,true);},'is-positive'):null,loan.renegotiated_to?button('Abrir renegociação',()=>{popup.close();loanDetail(loan.renegotiated_to);}):null,loan.renegotiated_from?button('Contrato anterior',()=>{popup.close();loanDetail(loan.renegotiated_from);}):null,open?button([icon('edit'),'Editar contrato'],()=>{popup.close();return loanForm(loan);}):null,editable?button(loan.status==='active'?'Encerrar acompanhamento':'Reabrir acompanhamento',()=>formModal('Situação do acompanhamento',[el('p',{class:'aerp-wide'},'A situação do acompanhamento não quita parcelas nem altera o extrato.')],()=>api('finance/loans/'+loan.id+'/close','POST',{version:loan.version,closed:loan.status==='active'}),{refresh:false,onSuccess:refresh}),'is-small'):null));draw();
        }catch(e){if(current===epoch&&popup.dialog.open)loanReplace(content,el('p',{role:'alert'},errorMessage(e)),button('Tentar novamente',load));}};load();
    }
    async function loanForm(loan=null,renegotiating=false){
        const current=epoch;
        const [accounts,properties]=await Promise.all([api('finance/accounts?kind=bank&active=1&per_page=100'),api('finance/registers?area=assets&kind=property&per_page=100')]);
        if(current!==epoch)return;
        const d=loan?.details||{},locked=!!loan?.payments?.length&&!renegotiating;
        const section=(heading,...children)=>el('section',{class:'aerp-loan-form-section aerp-wide'},el('h3',{},heading),el('div',{class:'aerp-fields'},...children));
        const cash=(name,value,required=false,readOnly=false)=>input(name,value===undefined?'':(value/100).toFixed(2),'text',{required,readOnly,inputmode:'decimal',...(['rate','cet','indexer_rate','penalty'].includes(name)?{'data-unit':'percent'}:{}),...(['principal','loan_value','value'].includes(name)?{min:'0.01'}:{})});
        const principal=cash('principal',renegotiating?loan.summary.principal_remaining_cents:loan?.principal_cents,true,locked);
        const schedule=el('div',{class:'aerp-loan-parts'}),guarantees=el('div',{class:'aerp-loan-guarantee-fields'}),guarantors=el('div',{class:'aerp-loan-guarantors'});
        const add=(part={})=>{
            if(schedule.childElementCount>=120)return;
            if(!part.amount_cents||part.capital_cents===part.amount_cents){
                const due=input('loan_due',part.due_on||'','date',{required:true,readOnly:locked});
                const capital=cash('loan_value',part.amount_cents,true,locked);
                const note=input('part_note',part.note||'','text',{maxlength:250,readOnly:locked});
                const row=el('article',{class:'aerp-loan-part'},field('Vencimento',due),field('Capital (R$)',capital),
                    locked?null:button([icon('close'),'Remover'],()=>row.remove(),'is-small is-danger'),
                    el('details',{class:'aerp-wide'},el('summary',{},'Observação'),field('Observação',note,true)));
                row.amount=()=>cents(capital.value);
                row.suggest=part.suggested?value=>{if(!row.edited)capital.value=ui.formatMoneyInput(value);}:null;
                capital.addEventListener('input',()=>{row.edited=true;});
                row.read=()=>{
                    const amount=row.amount();
                    return {due_on:due.value,amount_cents:amount,capital_cents:amount,
                        interest_cents:0,charges_cents:0,...(note.value?{note:note.value}:{})};
                };
                schedule.append(row);
                return;
            }
            const due=input('loan_due',part.due_on||'','date',{required:true,readOnly:locked}),amount=cash('loan_value',part.amount_cents,true,locked),split=input('split','1','checkbox',{checked:part.capital_cents!==undefined,disabled:locked}),nodes={};
            const components=el('div',{class:'aerp-fields',hidden:!split.checked});
            ['capital','interest','charges'].forEach(key=>{nodes[key]=cash('part_'+key,part[key+'_cents']??0,false,locked);components.append(field({capital:'Capital amortizado (R$)',interest:'Juros (R$)',charges:'Encargos (R$)'}[key],nodes[key]));nodes[key].addEventListener('input',()=>{if(amount.closest('.aerp-loan-part'))amount.closest('.aerp-loan-part').edited=true;try{amount.value=ui.formatMoneyInput(Object.values(nodes).reduce((sum,node)=>sum+cents(node.value),0));}catch(_){}});});
            split.addEventListener('change',()=>{components.hidden=!split.checked;amount.readOnly=locked||split.checked;window.AERP_MOTION?.appear(components);});amount.readOnly=locked||split.checked;
            const note=input('part_note',part.note||'','text',{maxlength:250,readOnly:locked});
            const row=el('article',{class:'aerp-loan-part'},field('Vencimento',due),field('Parcela (R$)',amount),locked?null:button([icon('close'),'Remover'],()=>row.remove(),'is-small is-danger'),el('details',{class:'aerp-wide'},el('summary',{},'Capital, juros e observação'),
                locked?null:button('Usar valor como capital previsto',()=>{
                    const total=cents(amount.value);
                    nodes.capital.value=ui.formatMoneyInput(total);
                    nodes.interest.value=nodes.charges.value='0,00';
                    split.checked=true;
                    split.dispatchEvent(new Event('change'));
                },'is-small'),field('Informar composição',split),components,field('Observação',note,true)));
            row.amount=()=>cents(amount.value);
            row.suggest=part.suggested?value=>{
                if(row.edited)return;
                amount.value=ui.formatMoneyInput(value);
                if(split.checked)nodes.capital.value=amount.value;
            }:null;
            amount.addEventListener('input',()=>{row.edited=true;});
            split.addEventListener('change',()=>{row.edited=true;});
            row.read=()=>({due_on:due.value,amount_cents:cents(amount.value),...(split.checked?Object.fromEntries(Object.entries(nodes).map(([key,node])=>[key+'_cents',cents(node.value)])):{}),...(note.value?{note:note.value}:{})});schedule.append(row);
        };
        if(!renegotiating)loan?.installments.forEach(add);
        const addGuarantee=(g={})=>{
            if(guarantees.childElementCount>=20)return;
            const choices=[...properties.items];
            if(g.property_id&&!choices.some(p=>p.id===g.property_id))choices.push({id:g.property_id,name:g.description});
            const property=select('gproperty',[[0,'Garantia informada manualmente'],...choices.map(p=>[p.id,p.name])],g.property_id||0);
            const kind=input('gkind',g.kind||'','text',{required:true,maxlength:80}),description=input('gdescription',g.description||'','text',{required:true,maxlength:500}),value=cash('gvalue',g.value_cents),status=input('gstatus',g.status||'Vigente','text',{required:true,maxlength:80});
            const kindField=field('Tipo de garantia',kind),descriptionField=field('Descrição',description,true);
            const sync=()=>{kind.disabled=description.disabled=property.value!=='0';kindField.hidden=descriptionField.hidden=kind.disabled;};
            property.addEventListener('change',sync);sync();
            const row=el('article',{class:'aerp-fields aerp-loan-guarantee-row'},field('Imóvel cadastrado',property,true),kindField,field('Situação',status),descriptionField,field('Valor estimado (R$)',value),button('Remover',()=>row.remove(),'is-small is-danger'));
            row.read=()=>({kind:kind.value,description:description.value,status:status.value,...(property.value!=='0'?{property_id:integer(property.value)}:{}),...(value.value?{value_cents:cents(value.value)}:{})});
            guarantees.append(row);
        };
        loan?.guarantees?.forEach(addGuarantee);
        const addGuarantor=(g={})=>{if(guarantors.childElementCount>=10)return;const name=input('guarantor_name',g.name||'','text',{required:true,maxlength:120,autocomplete:'off'}),document=input('guarantor_document',g.document||'','text',{maxlength:20,autocomplete:'off'}),row=el('article',{class:'aerp-fields aerp-loan-guarantee-row'},field('Nome do avalista',name),field('CPF/CNPJ · opcional',document),button('Remover avalista',()=>row.remove(),'is-small is-danger'));row.read=()=>({name:name.value.trim(),document:document.value.trim()});guarantors.append(row);};d.guarantors?.forEach(addGuarantor);
        const equal=(value,n,i)=>Math.floor(value/n)+(i<value%n?1:0);
        const updateCapital=()=>{
            const totalNode=schedule.parentElement?.querySelector('[data-capital-total]');
            if(!totalNode)return;
            try{
                const total=[...schedule.children].reduce((sum,row)=>sum+row.amount(),0);
                const gap=cents(principal.value)-total;
                totalNode.textContent='Distribuído: '+money(total)+(gap>0?' · Falta distribuir '+money(gap):gap<0?' · Excede '+money(-gap):' · Capital completo');
            }catch(_){totalNode.textContent='Informe o capital e o valor de cada parcela.';}
        };
        schedule.addEventListener('input',updateCapital);
        new MutationObserver(updateCapital).observe(schedule,{childList:true});
        principal.addEventListener('input',()=>{
            const rows=[...schedule.children],automatic=rows.filter(row=>row.suggest&&!row.edited);
            updateCapital();
            if(!automatic.length)return;
            try{
                const total=cents(principal.value)-rows.filter(row=>!automatic.includes(row)).reduce((sum,row)=>sum+row.amount(),0);
                if(total<automatic.length)return;
                automatic.forEach((row,i)=>row.suggest(equal(total,automatic.length,i)));
                updateCapital();
            }catch(_){}
        });
        const generate=()=>{
            if(schedule.childElementCount){toast('Para preservar as alterações manuais, remova as parcelas que deseja substituir antes de gerar um novo cronograma.',true);return;}
            const count=input('count',12,'number',{min:1,max:120,required:true}),first=input('first',today(),'date',{required:true}),estimate=el('strong',{class:'aerp-wide',role:'status'});
            const suggest=()=>{try{const n=integer(count.value),total=cents(principal.value);if(n>120||total<n)throw Error();estimate.textContent=money(equal(total,n,n-1))+' de capital por parcela'+(total%n?' · centavos restantes nas primeiras parcelas':'');}catch(_){estimate.textContent='Confira o principal e a quantidade de parcelas.';}};
            count.addEventListener('input',suggest);suggest();
            return formModal('Parcelas mensais',[field('Quantidade',count),field('Primeiro vencimento',first),estimate],v=>{
                const n=integer(v.count),capital=cents(principal.value);
                if(n>120||capital<n||!v.first)throw Error('Confira o principal, a quantidade e o vencimento.');
                for(let i=0;i<n;i++){
                    const share=equal(capital,n,i);
                    add({due_on:monthlyDate(v.first,i),amount_cents:share,capital_cents:share,
                        interest_cents:0,charges_cents:0,suggested:true});
                }
                return {};
            },{refresh:false,submitLabel:'Preencher parcelas'});
        };
        const bankOptions=banks.filter(([code])=>code),bankCode=d.lender_bank_code||bankOptions.find(([,name])=>name===loan?.lender)?.[0]||'';
        const lenderSelect=select('lender_bank_code',[...bankOptions,['','Outro']],bankCode),lenderOther=input('lender_other',bankCode?'':loan?.lender||'','text',{maxlength:120}),lenderExtra=field('Nome do credor',lenderOther,true),lenderLogo=el('span',{class:'aerp-loan-lender-logo'});
        const lenderSync=()=>{lenderExtra.hidden=!!lenderSelect.value;lenderOther.required=!lenderSelect.value;lenderLogo.replaceChildren(lenderSelect.value?el('img',{src:ui.bankLogo(lenderSelect.value),alt:'',width:40,height:40}):icon('bank'));};lenderSelect.addEventListener('change',lenderSync);lenderSync();
        const methods=[['direct_debit','Débito em conta'],['boleto','Boleto'],['pix','Pix'],['transfer','Transferência'],['card','Cartão'],['cash','Dinheiro'],['other','Outra forma']];
        const method=select('payment_method',methods,methods.some(([id])=>id===d.payment_method)?d.payment_method:d.payment_method?'other':'direct_debit'),methodOther=input('payment_other',methods.some(([id])=>id===d.payment_method)?'':d.payment_method||'','text',{maxlength:80}),methodExtra=field('Qual forma de pagamento?',methodOther,true);
        const methodSync=()=>{methodExtra.hidden=method.value!=='other';methodOther.required=!methodExtra.hidden;};method.addEventListener('change',methodSync);methodSync();
        const opt=(label,name,value='',type='text',attrs={})=>field(label,input(name,value,type,attrs));
        const rate=cash('rate',d.rate_bps),contractInterest=cash('contract_interest',d.contract_interest_cents);
        const ratePeriod=select('rate_period',[['monthly','Ao mês'],['annual','Ao ano'],['daily','Ao dia']],d.rate_period||'monthly');
        const benchmark=el('div',{class:'aerp-wide',role:'status'});
        let benchmarkSequence=0,benchmarkRate=null;
        lenderSelect.addEventListener('change',()=>{++benchmarkSequence;benchmarkRate=null;rate.placeholder='';benchmark.replaceChildren();});
        ratePeriod.addEventListener('change',()=>{rate.placeholder=ratePeriod.value==='monthly'&&benchmarkRate!==null?(benchmarkRate/100).toFixed(2).replace('.',','):'';});
        const benchmarkButton=button('Consultar médias no Banco Central',async()=>{
            if(!lenderSelect.value){benchmark.textContent='Selecione uma instituição cadastrada.';return;}
            const seq=++benchmarkSequence;benchmarkRate=null;rate.placeholder='';benchmark.textContent='Consultando referência do Banco Central…';benchmarkButton.disabled=true;
            try{
                const result=await api('finance/loan-benchmarks?'+new URLSearchParams({bank_code:lenderSelect.value}));
                if(current!==epoch||seq!==benchmarkSequence||!benchmark.isConnected)return;
                if(!result.available){benchmark.textContent='A referência do Banco Central está indisponível no momento. Você pode informar a taxa do contrato manualmente e consultar novamente depois.';return;}
                if(!result.items.length){benchmark.textContent='Não há observações disponíveis para este credor no período consultado. Informe a taxa do contrato.';return;}
                const choices=select('bcb_rate',result.items.map((r,i)=>[i,r.segment+' · '+r.modality+' · '+(r.monthly_bps/100).toFixed(2).replace('.',',')+'% ao mês · '+day(r.period_end)]));
                const reference=el('div',{class:'aerp-bcb-reference'});
                const drawReference=()=>{
                    const selected=result.items[Number(choices.value)];if(!selected)return;
                    benchmarkRate=selected.monthly_bps;rate.placeholder=ratePeriod.value==='monthly'?(selected.monthly_bps/100).toFixed(2).replace('.',','):'';
                    const trend=['down','up','stable'].includes(selected.trend)?selected.trend:'unavailable';
                    const label={down:'↓ Média em queda',up:'↑ Média em alta',stable:'→ Média estável',unavailable:'Sem período anterior para comparar'}[trend];
                    reference.dataset.trend=trend;
                    reference.replaceChildren(el('strong',{},(selected.monthly_bps/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+'% ao mês'),el('span',{},label),el('small',{},'Período até '+day(selected.period_end)+(selected.previous_period_end?' · anterior: '+(selected.previous_monthly_bps/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+'% em '+day(selected.previous_period_end):'')),el('small',{},'Média pública para comparação. A taxa contratada continua sendo a informada por você.'));
                };
                choices.addEventListener('change',drawReference);drawReference();
                benchmark.replaceChildren(field('Médias divulgadas pelo BCB',choices,true),reference,button('Usar esta referência no campo de taxa',()=>{
                    const selected=result.items[Number(choices.value)];if(!selected)return;
                    rate.value=(selected.monthly_bps/100).toFixed(2);ratePeriod.value='monthly';drawReference();rate.dispatchEvent(new Event('input',{bubbles:true}));
                },'is-small'));
            }catch(error){if(seq===benchmarkSequence&&current===epoch)benchmark.textContent=errorMessage(error);}
            finally{benchmarkButton.disabled=false;}
        },'is-small');
        lenderSelect.addEventListener('change',()=>{if(lenderSelect.value&&!benchmarkButton.disabled&&benchmark.isConnected)benchmarkButton.click();});
        const optional=(title,...children)=>el('details',{class:'aerp-wide aerp-loan-conditions'},
            el('summary',{},title),el('div',{class:'aerp-loan-editor-optional'},...children));
        const conditions=optional('Taxas, prazos e condições',
            section('Modalidade e prazo',
                opt('Modalidade','operation_type',d.operation_type||'','text',{maxlength:100}),
                field('Amortização',select('amortization',[['unspecified','Não informada'],['sac','SAC'],['price','Price'],['bullet','Capital no final'],['custom','Conforme contrato']],d.amortization||'unspecified')),
                opt('Prazo (meses)','term_months',d.term_months??'','number',{min:0,max:600}),
                opt('Carência (meses)','grace_months',d.grace_months??'','number',{min:0,max:600}),
                field('Periodicidade',select('periodicity',[['monthly','Mensal'],['annual','Anual'],['weekly','Semanal'],['custom','Conforme contrato']],d.periodicity||'monthly'))),
            section('Juros e custo efetivo',
                field('Taxa contratada (%)',rate),field('Período da taxa',ratePeriod),
                field('CET (%)',cash('cet',d.cet_bps)),field('Período do CET',select('cet_period',[['annual','Ao ano'],['monthly','Ao mês']],d.cet_period||'annual')),
                field('Juros totais informados (R$)',contractInterest),
                el('div',{class:'aerp-loan-editor-benchmark'},benchmarkButton),benchmark),
            section('Indexador, encargos e tributos',
                opt('Indexador','indexer',d.indexer||'','text',{maxlength:80}),
                field('Taxa do indexador (%)',cash('indexer_rate',d.indexer_rate_bps)),
                field('Composição das taxas',select('rate_composition',[['separate','Taxas separadas'],['compound','Compor no mesmo período']],d.rate_composition||'separate')),
                field('Multa (%)',cash('penalty',d.penalty_bps)),field('IOF (R$)',cash('iof',d.iof_cents)),field('Tarifas (R$)',cash('fees',d.fees_cents))));
        const lenderBalance=optional('Saldo informado pelo credor',el('div',{class:'aerp-fields'},
            field('Saldo (R$)',cash('balance',renegotiating?undefined:d.balance_cents)),
            opt('Data de referência','balance_on',renegotiating?'':d.balance_on||'','date',{max:today()})));
        lenderBalance.open=!renegotiating&&d.balance_cents!==undefined;
        const editor=formModal(renegotiating?'Renegociar empréstimo':loan?'Editar empréstimo':'Registrar empréstimo',[
            companyContext(),
            section('Contrato e credor',
                opt('Nome do contrato','label',renegotiating?(loan.label+' · renegociação').slice(0,120):loan?.label||'','text',{required:true,maxlength:120}),
                opt('Número do contrato','contract_number',renegotiating?'':d.contract_number||'','text',{maxlength:100}),
                field('Credor',el('div',{class:'aerp-lender-picker'},lenderLogo,lenderSelect)),
                field('Principal contratado (R$)',principal),lenderExtra,
                opt('Contratação','contracted_on',renegotiating?today():loan?.contracted_on.slice(0,10)||today(),'date',{required:true,max:today(),readOnly:locked}),
                opt('Liberação','released_on',renegotiating?'':d.released_on||'','date',{max:today()})),
            section('Forma de pagamento',field('Forma de pagamento',method),
                field('Conta de pagamento',ui.accountSelect('bank_account_id',accounts.items,d.bank_account_id||0,[[0,'Não definida']])),methodExtra),
            section('Parcelas',el('p',{class:'aerp-wide'},locked?'O histórico de pagamentos preserva este cronograma.':'Distribua o capital entre as parcelas. Informe juros e encargos quando registrar o pagamento.'),
                el('div',{class:'aerp-wide aerp-loan-editor-schedule'},
                    locked?null:el('div',{class:'aerp-row-actions'},
                        button('Preencher parcelas mensais',generate,'is-primary'),
                        button([icon('plus'),'Adicionar parcela'],()=>add(),'is-small')),
                    (!loan||renegotiating)?el('output',{'data-capital-total':'',class:'aerp-loan-capital-total'},'Informe o valor contratado para distribuir o capital.'):null,
                    schedule)),
            conditions,lenderBalance,
            optional('Garantias e avalistas',
                section('Garantias',el('div',{class:'aerp-wide'},guarantees,button([icon('plus'),'Adicionar garantia'],()=>addGuarantee(),'is-small'))),
                section('Avalistas',el('div',{class:'aerp-wide'},guarantors,button([icon('plus'),'Adicionar avalista'],()=>addGuarantor(),'is-small')))),
            optional('Observações',field('Observações',input('notes',d.notes||'','text',{maxlength:1500}),true)),
            renegotiating?field('Motivo da renegociação',input('reason','','text',{required:true,maxlength:500}),true):null,
            renegotiating?el('p',{class:'aerp-wide aerp-loan-notice'},'O novo contrato preserva os pagamentos anteriores.'):null
        ],v=>{
            const details={lender_kind:v.lender_bank_code?'bank':'other',lender_bank_code:v.lender_bank_code,guarantors:[...guarantors.children].map(r=>r.read()),payment_method:v.payment_method==='other'?v.payment_other.trim():v.payment_method};
            for(const key of ['contract_number','operation_type','indexer','notes','released_on','balance_on','amortization','periodicity','rate_period','cet_period','rate_composition'])if(v[key])details[key]=v[key];
            for(const key of ['term_months','grace_months','bank_account_id'])if(v[key]!==undefined&&v[key]!=='')details[key]=integer(v[key],0);
            for(const [key,target]of [['rate','rate_bps'],['contract_interest','contract_interest_cents'],['cet','cet_bps'],['indexer_rate','indexer_rate_bps'],['balance','balance_cents'],['iof','iof_cents'],['fees','fees_cents'],['penalty','penalty_bps']])if(v[key]!==undefined&&v[key]!=='')details[target]=cents(v[key]);
            if((v.balance!=='')!==!!v.balance_on)throw Error('Informe o saldo do credor e sua data juntos.');
            const installmentRows=[...schedule.children].map(r=>r.read());
            const capitalOnly=!loan||renegotiating;
            if(capitalOnly&&installmentRows.length&&installmentRows.reduce((sum,row)=>sum+row.capital_cents,0)!==cents(v.principal))throw Error('Confira a soma do capital das parcelas. Ela deve ser igual ao principal contratado.');
            return api(renegotiating?'finance/loans/'+loan.id+'/renegotiate':loan?'finance/loans/'+loan.id:'finance/loans',loan&&!renegotiating?'PUT':'POST',{...(loan?{version:loan.version}:{}),...(renegotiating?{reason:v.reason.trim()}:{}),label:v.label.trim(),lender:v.lender_bank_code?bankOptions.find(([code])=>code===v.lender_bank_code)[1]:v.lender_other.trim(),principal_cents:cents(v.principal),contracted_on:v.contracted_on,details,guarantees:[...guarantees.children].map(r=>r.read()),installments:installmentRows,...(capitalOnly?{capital_only:true}:{})});
        },{wide:true,refresh:false,success:renegotiating?'Renegociação registrada.':'Empréstimo salvo.',onSuccess:async result=>{await renderView();if(state.view==='loans')await loanDetail(result.id);}});
        editor.dialog.classList.add('aerp-loan-editor');
        editor.dialog.addEventListener('invalid',event=>{
            for(let node=event.target.parentElement;node&&node!==editor.dialog;node=node.parentElement){
                if(node.tagName==='DETAILS')node.open=true;
            }
        },true);
        return editor;
    }
    function loans(){
        if(can('finance_manage'))getActions().append(button([icon('plus'),'Registrar empréstimo'],()=>loanForm(),'is-primary'));
        const result=el('div',{class:'aerp-async-result aerp-loans-result'});
        const current=epoch;
        let sequence=0,status='active',request=null;
        const tabs=ui.segmented([['active','Em acompanhamento'],['closed','Encerrados'],['all','Todos']],status,next=>{
            status=next;
            load();
        },'Situação dos empréstimos','aerp-loan-tabs');
        function tile(loan){
            const active=loan.status==='active';
            const tone=active?'active':loan.renegotiated?'replaced':'closed';
            const logo=loan.lender_bank_code&&ui.bankLogo(loan.lender_bank_code);
            const due=loan.summary?.next_due_on;
            const description=active?'Parcelas a pagar':'Total registrado em pagamentos';
            const amount=active?loan.summary?.pending_cents:loan.summary?.paid_cents;
            return button(el('span',{class:'aerp-loan-card-content'},
                el('span',{class:'aerp-loan-card-top'},
                    el('span',{class:'aerp-loan-bankmark'},logo?el('img',{src:logo,alt:'',width:30,height:30,loading:'lazy',decoding:'async'}):icon('bank')),
                    el('span',{class:'aerp-loan-status is-'+tone},icon(active?'clock':loan.renegotiated?'link':'check'),
                        active?'Em acompanhamento':loan.renegotiated?'Renegociado':'Encerrado')),
                el('strong',{class:'aerp-loan-card-title'},loan.label),
                el('span',{class:'aerp-loan-card-meta'},[loan.lender,loan.operation_type].filter(Boolean).join(' · ')),
                el('span',{class:'aerp-loan-card-amount'},el('span',{},description),el('strong',{},money(amount||0))),
                el('span',{class:'aerp-loan-open'},active&&due?'Próxima parcela '+day(due):'Ver contrato',icon('next'))
            ),()=>loanDetail(loan.id),'aerp-loan-tile is-'+tone);
        }
        async function load(page=1){
            const ticket=++sequence;
            request?.abort();
            request=new AbortController();
            activeReads.add(request);
            const controller=request;
            result.setAttribute('aria-busy','true');
            loanReplace(result,skeleton());
            try{
                const data=await api('finance/loans?'+new URLSearchParams({status,page,per_page:25}),'GET',undefined,false,{signal:controller.signal});
                if(current!==epoch||ticket!==sequence)return;
                const open=data.active_summary||{};
                const creditors=Object.entries(data.active_creditors||{}).sort((a,b)=>b[1]-a[1]);
                const metrics=loanMetrics(
                    status!=='closed'?loanMetric('Parcelas a pagar',open.pending_cents,'pending','cash'):null,
                    status!=='closed'?loanMetric('Vencidas',open.overdue_cents,'overdue','clock'):null,
                    loanMetric('Pagamentos registrados',data.summary?.paid_cents,'paid','check')
                );
                const groups=status==='all'?[
                    ['Em acompanhamento',data.items.filter(loan=>loan.status==='active')],
                    ['Encerrados',data.items.filter(loan=>loan.status==='closed')]
                ]:[[status==='closed'?'Encerrados':'Em acompanhamento',data.items]];
                const sections=groups.filter(([,items])=>items.length).map(([label,items])=>
                    el('section',{class:'aerp-loan-shelf'},el('h2',{},label),el('div',{class:'aerp-loan-grid'},...items.map(tile))));
                const chart=creditors.length?el('div',{class:'aerp-finance-chart-grid aerp-loan-charts'},loanBreakdown(open),
                    el('section',{class:'aerp-card aerp-loan-creditors'},el('h3',{},'A pagar por credor'),...creditors.map(([name,value])=>
                        el('div',{class:'aerp-loan-year'},el('span',{},name),el('progress',{max:creditors[0][1],value,'aria-label':name}),el('strong',{},money(value)))))):null;
                loanReplace(result,
                    data.items.length?metrics:null,
                    data.total>25?muted('Indicadores e gráficos referentes a esta página.'):null,
                    ...(sections.length?sections:[ui.empty('Nenhum empréstimo nesta situação','Acompanhe capital, parcelas e encargos em um único lugar.',can('finance_manage')?button([icon('plus'),'Registrar empréstimo'],()=>loanForm(),'is-primary'):null)]),
                    chart,data.total>25?paging(data,load):null);
                window.AERP_MOTION?.enter(result);
            }catch(e){
                if(current===epoch&&ticket===sequence&&e.name!=='AbortError'){
                    loanReplace(result,muted(errorMessage(e)),button('Tentar novamente',()=>load(page)));
                }
            }finally{
                activeReads.delete(controller);
                if(ticket===sequence)result.removeAttribute('aria-busy');
            }
        }
        load();
        return el('div',{class:'aerp-loans-workspace'},tabs,result);
    }

    async function flow(){
        const current=epoch,from=input('from',today(),'date',{required:true}),to=input('to',today(new Date(Date.now()+29*86400000)),'date',{required:true}),result=el('div',{class:'aerp-async-result'});let sequence=0,controller=null,lastPeriod=null;
        const load=async()=>{
            controller?.abort();controller=new AbortController();const seq=++sequence;result.replaceChildren(skeleton('reports'));result.setAttribute('aria-busy','true');
            try{const data=await api('finance/flow?'+new URLSearchParams({from:from.value,to:to.value}),'GET',undefined,false,{signal:controller.signal});if(current!==epoch||seq!==sequence)return;lastPeriod=data.period;
                const dates=new Set([...data.realized.map(row=>row.date),...data.forecast.map(row=>row.date)]),real=new Map(data.realized.map(row=>[row.date,row])),expected=new Map(data.forecast.map(row=>[row.date,row]));
                const rows=[...dates].sort().map(value=>{const r=real.get(value)||{},e=expected.get(value)||{};return [day(value),money(r.income_cents),money(r.expense_cents),money(e.income_cents),money(e.expense_cents)];});
                result.replaceChildren(el('div',{class:'aerp-metrics'},accountMetric('A receber',data.summary.receivable_cents,'income'),accountMetric('A pagar',data.summary.payable_cents,'expense'),accountMetric('Recebimentos vencidos',data.summary.overdue_income_cents,'income','overdue'),accountMetric('Pagamentos vencidos',data.summary.overdue_expense_cents,'expense','overdue')),el('p',{class:'aerp-section-hint'},'Os indicadores acima mostram a posição atual de todos os títulos. Os gráficos e o detalhamento seguem o período escolhido.'),flowCharts(data),dimensionCharts(data),panel('Detalhamento por dia',table(['Data','Entradas realizadas','Saídas realizadas','A receber em aberto','A pagar em aberto'],rows)),charts.bars({title:'Operações por competência',note:'Até 8 maiores categorias no período, por valor nominal de títulos ativos. Não é lucro nem caixa realizado.',items:[...data.competence].sort((a,b)=>b.amount_cents-a.amount_cents).slice(0,8).map(row=>({label:row.name+' · '+(row.direction==='income'?'Receita':'Despesa'),value:row.amount_cents,tone:row.direction==='income'?'income':'expense',action:()=>{categorySeed={id:row.id,name:row.name,direction:row.direction};saved[row.direction]={...baseFilters,status:'active',basis:'competence',period:'custom',from:data.period.from,to:data.period.to,category_id:String(row.id)};navigate(row.direction==='income'?'receivables':'payables');}}))}),panel('Todas as operações por competência',table(['Operação financeira','Tipo','Valor nominal'],data.competence.map(row=>[row.name,row.direction==='income'?'Receita':'Despesa',money(row.amount_cents)]))));animateResult(result);
            }catch(error){if(current===epoch&&seq===sequence&&error.name!=='AbortError'){lastPeriod=null;result.replaceChildren(el('div',{class:'aerp-empty'},el('h2',{},'Fluxo indisponível'),muted(errorMessage(error)),button('Tentar novamente',load)));}}finally{if(current===epoch&&seq===sequence)result.removeAttribute('aria-busy');}
        };
        const report=feature('reports')&&can('report_read')?button(el('span',{class:'aerp-button-content'},icon('reports'),'Relatório do fluxo',icon('arrow')),()=>{if(lastPeriod)openFinanceReport('finance_flow',{from:lastPeriod.from,to:lastPeriod.to});},'is-small aerp-page-link'):null;
        const form=el('form',{class:'aerp-finance-period'},field('De',from),field('Até',to),report);const apply=()=>{if(form.checkValidity()&&from.value<=to.value)load();};form.addEventListener('submit',event=>{event.preventDefault();apply();});[from,to].forEach(node=>node.addEventListener('change',apply));await load();return el('div',{},form,result);
    }
    function financialPosition(data){
        const summary=data.summary;
        const dateFrom=today();
        const dateTo=today(new Date(Date.now()+7*86400000));
        const dateWindow={period:'custom',from:dateFrom,to:dateTo};
        const row=(direction,label,value,status='open',dates={})=>button([
            el('span',{},label),el('strong',{},money(value)),icon('arrow')
        ],()=>{
            saved[direction]={...baseFilters,status,...dates};
            navigate(direction==='income'?'receivables':'payables');
        },'aerp-dashboard-due-line',{'aria-label':label+' · '+money(value)+' · Ver títulos'});
        const lane=(direction,label,open)=>el('article',{class:'aerp-dashboard-due is-'+direction},
            el('header',{},button([
                el('span',{},icon(direction==='income'?'cash':'receipt'),label),
                el('strong',{},money(open)),
                icon('arrow')
            ],()=>{
                saved[direction]={...baseFilters};
                navigate(direction==='income'?'receivables':'payables');
            },'aerp-dashboard-due-total',{'aria-label':'Ver todos · '+label+' · '+money(open)})),
            row(direction,'Vencidos',summary['overdue_'+direction+'_cents'],'overdue'),
            row(direction,'Hoje e próximos 7 dias',summary['upcoming_'+direction+'_cents']??0,'open',dateWindow));
        return el('section',{class:'aerp-dashboard-agenda'},el('h2',{},'Agenda financeira'),
            el('div',{class:'aerp-dashboard-agenda-grid'},
                lane('income',term('receivables','A receber'),summary.receivable_cents),
                lane('expense',term('payables','A pagar'),summary.payable_cents)));
    }
    function dimensionCharts(data){
        const buckets=['A vencer ou vencendo hoje','Vencido · 1 a 30 dias','Vencido · 31 a 60 dias','Vencido · 61 a 90 dias','Vencido · mais de 90 dias'];
        return el('div',{class:'aerp-finance-chart-grid aerp-dimension-charts'},el('div',{class:'aerp-aging-composition'},['income','expense'].map(direction=>charts.donut({title:direction==='income'?'Valores a receber por prazo':'Contas a pagar por prazo',note:'Participação no principal atualmente em aberto. A vencer inclui hoje.',items:(data.aging||[]).filter(row=>row.direction===direction).map(row=>({label:buckets[Number(row.bucket)],value:row.amount_cents}))}))),
            charts.bars({title:term('centers_title','Centros de custo por competência'),note:'Oito maiores combinações de centro e natureza no período. Valor nominal de títulos ativos; valores sem centro permanecem identificados.',items:(data.cost_centers||[]).map(row=>({label:row.name+' · '+(row.direction==='income'?'Receita':'Despesa'),value:row.amount_cents,tone:row.direction==='income'?'income':'expense',action:row.id?()=>{saved[row.direction]={...baseFilters,status:'active',basis:'competence',period:'custom',from:data.period.from,to:data.period.to,cost_center_id:String(row.id)};navigate(row.direction==='income'?'receivables':'payables');}:null}))}));
    }
    function openActivity(day,movement=0){
        const seed={day,movement};
        activitySeed=seed;
        const transition=navigate('financial_activity');
        if(!transition&&activitySeed===seed)activitySeed=null;
        return transition;
    }
    function topProducts(data){
        let value=false;
        const result=el('div',{class:'aerp-home-rank-result'}),tabs=ui.segmented([['quantity','Quantidade'],['revenue','Receita']],'quantity',next=>{value=next==='revenue';draw();},'Ordenar produtos mais vendidos','aerp-bank-tabs');
        const draw=()=>{
            const items=(value?(data.top_products_revenue||data.top_products):data.top_products);
            if(!items.length){result.replaceChildren(muted('Nenhum produto vendido no período.'));return;}
            const read=item=>value?item.total_cents:item.quantity,maximum=Math.max(1,...items.map(read));
            const list=el('ol',{class:'aerp-home-product-ranks'},items.map((item,index)=>{
                const amount=read(item),bar=el('i',{'aria-hidden':'true'});
                bar.style.width=Math.max(0,Math.min(100,amount/maximum*100))+'%';
                return el('li',{},el('span',{class:'aerp-rank-index','aria-hidden':'true'},String(index+1).padStart(2,'0')),
                    el('div',{class:'aerp-rank-name'},el('strong',{},item.name),el('span',{'aria-hidden':'true'},bar)),
                    el('b',{},value?money(amount):number(amount)+' un.'));
            }));
            result.replaceChildren(ui.progressiveList?ui.progressiveList(list,{label:'produtos'}):list);
            window.AERP_MOTION?.stagger(list.querySelectorAll('li:not([hidden])'),{step:34,duration:330});
        };
        draw();
        return el('section',{class:'aerp-card aerp-home-products','data-screen-section':'products','data-avante-enter':''},
            el('header',{class:'aerp-finance-section-head'},el('h2',{},icon('products'),'Produtos mais vendidos'),tabs),result);
    }
    async function overview(calendar=null){
        const home=state.view==='dashboard',current=epoch,period=home?null:periodControls('30'),result=el('div',{class:'aerp-async-result'});
        let sequence=0,controller=null,lastData=null,homeDays='30';
        period?.period.querySelector('[value=all]').remove();
        const customize=el('div',{class:'aerp-finance-customize'});
        const indicatorSlot=home?el('div',{class:'aerp-home-indicator-slot'}):null;
        const homeSummary=home?el('div',{class:'aerp-painel-summary',hidden:true}):null;
        const recent=home?el('article',{class:'aerp-painel-card aerp-painel-recent','data-home-recent':''}):null;
        let pref=null;
        const widget=(key,node)=>{node.dataset.screenSection=key;return node;};
        const workflows=can('finance_manage')?el('div',{class:'aerp-finance-workflows'},el('section',{},el('h2',{},term('quick_realized','Movimentações realizadas')),el('div',{class:'aerp-finance-shortcuts'},button(el('span',{class:'aerp-button-content'},icon('plus'),term('entry_income','Registrar entrada')),()=>entryForm('income'),'is-income'),button(el('span',{class:'aerp-button-content'},icon('arrow'),term('entry_expense','Registrar saída')),()=>entryForm('expense'),'is-outgoing'),button(el('span',{class:'aerp-button-content'},icon('bank'),'Transferência'),()=>transferForm(),'is-small'),button('Recibos avulsos',receiptList,'is-small'))),el('section',{},el('h2',{},term('quick_pending','Contas a receber e a pagar')),el('div',{class:'aerp-finance-shortcuts'},button(term('new_expense','Adicionar conta a pagar'),()=>titleForm('expense')),button(term('new_income','Adicionar valor a receber'),()=>titleForm('income'))))):null;
        const inspect=day=>openActivity(day);
        const disclosure=(label,symbol,tone,content=null)=>el('details',{class:'aerp-dashboard-deeper aerp-home-disclosure','data-tone':tone},
            el('summary',{},el('span',{class:'aerp-home-disclosure-icon','aria-hidden':'true'},icon(symbol)),
                el('span',{},label),icon('chevron')),content);
        const quick=workflows?disclosure('Registrar movimentações e títulos','plus','violet',workflows):null;
        const load=async()=>{
            controller?.abort();controller=new AbortController();activeReads.add(controller);const own=controller,seq=++sequence;lastData=null;
            result.setAttribute('aria-busy','true');result.replaceChildren(skeleton('reports'));
            try{
                const commercial=['sales','catalog','reports'].every(feature)&&['order_all','order_read','product_read','product_cost_read','product_profit_read','report_read'].every(can);
                const [data,preferences]=await Promise.all([
                    api('finance/flow?'+new URLSearchParams({...(home?{days:homeDays}:period.query()),...(commercial&&!pref?.hidden.includes('products')?{highlights:'1'}:{})}),'GET',undefined,false,{signal:own.signal}),
                    pref||ui.screens?.get('finance_dashboard',{signal:own.signal})
                ]);
                if(current!==epoch||seq!==sequence)return;lastData=data;pref=preferences;
                const totals=data.indicators||{};
                const historyChart=charts.trend({
                    premium:true,columns:true,title:'Evolução das entradas e saídas',period:data.period,rows:data.realized,
                    series:[{key:'income_cents',label:'Entradas',tone:'income'},{key:'expense_cents',label:'Saídas',tone:'expense'}],
                    note:'Movimentos e estornos no período. Transferências internas excluídas. Calendário BRT.',onInspect:inspect,
                    totals:home?[
                        {label:'Entradas',value:totals.income_cents},
                        {label:'Saídas',value:totals.expense_cents},
                        {label:'Variação líquida',value:totals.net_cents,highlight:true}
                    ]:[]
                });
                const cash=el('section',{class:'aerp-dashboard-cash'},el('h2',{},'Fluxo do período'),
                    el('div',{class:'aerp-dashboard-cash-kpis'},
                        card(term('income_realized','Entradas realizadas'),money(totals.income_cents)),
                        card(term('expense_realized','Saídas realizadas'),money(totals.expense_cents)),
                        card(term('net_change','Variação líquida'),money(totals.net_cents))));
                const drilldown=disclosure('Detalhar prazos e centros de custo','reports','blue');
                drilldown.addEventListener('toggle',()=>{
                    if(drilldown.open&&drilldown.children.length===1){
                        const content=dimensionCharts(data);
                        drilldown.append(content);
                        charts.motion?.(content);
                    }
                });
                const metricTile=(label,value,route,symbol,tone,section,meta=null)=>{
                    const tile=pageLink('',route);
                    tile.className='aerp-painel-card aerp-painel-kpi '+tone;
                    tile.replaceChildren(el('span',{class:'aerp-painel-kpi-top'},el('strong',{},label),icon(symbol)),
                        el('p',{class:'aerp-painel-value'},money(value)));
                    if(meta)tile.append(meta);
                    return widget(section,tile);
                };
                const upcoming=(direction)=>el('div',{class:'aerp-painel-kpi-meta'},'Vencidos ',el('b',{},money(data.summary['overdue_'+direction+'_cents']||0)));
                const indicators=home?el('section',{class:'aerp-painel-section'},
                    el('header',{class:'aerp-painel-section-head'},el('h2',{},'Indicadores principais'),muted(day(data.period.from)+' a '+day(data.period.to)),customize),
                    el('div',{class:'aerp-painel-kpis','data-screen-row':''},
                        metricTile('Entradas realizadas',totals.income_cents,'financial_activity','cash','is-brand','history'),
                        metricTile(term('receivables','Contas a receber'),data.summary.receivable_cents,'receivables','moneyIn','is-home-income','position',upcoming('income')),
                        metricTile(term('payables','Contas a pagar'),data.summary.payable_cents,'payables','moneyOut','is-home-outgoing','position',upcoming('expense')),
                        metricTile('Saídas realizadas',totals.expense_cents,'financial_activity','reports','is-ink','history'))):null;
                if(homeSummary){
                    const overdue=[['income','receivables','Recebimentos vencidos'],['expense','payables','Pagamentos vencidos']]
                        .filter(([direction])=>data.summary['overdue_'+direction+'_cents']>0);
                    homeSummary.dataset.homeMood=overdue.length?'overdue':totals.net_cents>0?'ahead':'neutral';
                    homeSummary.dispatchEvent(new CustomEvent('aerp-home-finance',{bubbles:true,detail:homeSummary.dataset.homeMood}));
                    homeSummary.hidden=!overdue.length;
                    homeSummary.replaceChildren(...overdue.map(([direction,view,label])=>{
                        const link=pageLink(label+' · '+money(data.summary['overdue_'+direction+'_cents']),view,'is-small');
                        link.addEventListener('click',()=>showOverdue(direction),{capture:true});
                        return link;
                    }));
                }
                if(indicatorSlot){
                    indicatorSlot.replaceChildren(indicators);
                    if(pref)ui.screens.apply(indicatorSlot,pref);
                    window.AERP_MOTION?.stagger(indicators.querySelectorAll('.aerp-painel-kpi:not([hidden])'),{step:45,duration:360});
                }
                const balances=widget('balances',balanceChart(data.accounts));
                const tasks=el('div',{class:'aerp-home-disclosures','data-screen-row':''},widget('dimensions',drilldown),quick);
                result.replaceChildren(...[
                    home?widget('history',historyChart):
                        el('div',{class:'aerp-dashboard-lead','data-screen-row':''},widget('position',financialPosition(data)),widget('history',cash)),
                    el('div',{class:'aerp-finance-chart-grid aerp-overview-pair','data-screen-row':''},
                        home?balances:widget('history',historyChart),home?recent:balances),
                    data.ticket?widget('ticket',el('div',{class:'aerp-metrics'},card('Ticket médio',money(data.ticket.average_ticket_cents)),card('Vendas no período',number(data.ticket.orders_count)),card('Valor vendido',money(data.ticket.revenue_cents)))):null,
                    el('div',{class:'aerp-home-operations','data-screen-row':''},data.top_products?topProducts(data):null,tasks)
                ].filter(Boolean));
                if(pref){ui.screens.apply(result,pref);customize.replaceChildren(ui.screens.control(pref,()=>load()));}
                animateResult(result);
            }catch(error){if(current===epoch&&seq===sequence&&error.name!=='AbortError')result.replaceChildren(el('div',{class:'aerp-empty'},el('h2',{},'Posição financeira indisponível'),muted(errorMessage(error)),button('Tentar novamente',load)));}
            finally{activeReads.delete(own);if(current===epoch&&seq===sequence)result.removeAttribute('aria-busy');}
        };
        const openPeriodReport=()=>{
            if(current!==epoch)return;
            if(!lastData){toast('Aguarde o período carregar.');return;}
            return openFinanceReport('finance_flow',{from:lastData.period.from,to:lastData.period.to});
        };
        const report=!home&&feature('reports')&&can('report_read')?button(el('span',{class:'aerp-button-content'},icon('reports'),'Relatório do período'),openPeriodReport,'is-small aerp-page-link'):null;
        const presets=home?ui.segmented([['1','Hoje'],['7','7 dias'],['30','30 dias'],['90','90 dias']],homeDays,next=>{
            homeDays=next;
            return load();
        },'Período do painel','aerp-insights-periods aerp-period-presets'):null;
        const form=home
            ?el('div',{class:'aerp-insights-toolbar'},presets)
            :el('form',{class:'aerp-finance-filters'},el('div',{class:'aerp-finance-filter-main'},field('Período dos indicadores',period.period),report,customize),period.dates);
        if(period){
            form.addEventListener('submit',event=>{event.preventDefault();load();});
            period.period.addEventListener('change',()=>{period.sync();if(period.period.value!=='custom')load();});
            period.dates.addEventListener('change',()=>{if(form.checkValidity())load();});
        }
        load();
        const page=el('div',{class:'aerp-finance-overview aerp-dashboard-062'+(home?' aerp-finance-home':'')},
            form,homeSummary,el('div',{'data-home-routines':''}),recent?el('div',{hidden:true},recent):null,indicatorSlot,calendar,result);
        if(home)page.openPeriodReport=openPeriodReport;
        return page;
    }
    async function render(calendar=null){if(filterCompany!==state.session?.company?.id){saved.income={...baseFilters};saved.expense={...baseFilters};categorySeed=null;filterCompany=state.session?.company?.id;}const view={fixed_assets:()=>fixedAssets.render(),payroll:()=>registers.render('people'),contracts:()=>registers.render('contracts'),properties:()=>registers.render('assets'),investments:()=>investments.render('investments'),consortia:()=>investments.render('consortia'),card_terminals:()=>instruments.render('terminal'),company_cards:()=>instruments.render('card'),bank_reconciliation:()=>banking.render(),loans,financial_activity:activity,receivables:()=>titles('income'),payables:()=>titles('expense'),financial_accounts:accounts,financial_categories:categories,financial_centers:centers,finance_flow:flow};const content=await (view[state.view]||(()=>overview(calendar)))();return el('div',{class:'aerp-finance-page'},content);}
    function showOverdue(direction){
        if(!['income','expense'].includes(direction))return;
        filterCompany=state.session?.company?.id;
        saved[direction]={...baseFilters,status:'overdue'};ui.workspaceState?.set(direction==='income'?'receivables':'payables',{...saved[direction],page:1});
    }
    return {prepareBank:query=>banking.prepare(query),render,dispose,reset,titleForm,titleDetail,receiptForm,showOverdue,openActivity};
};
