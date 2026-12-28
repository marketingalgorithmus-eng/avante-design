/* Grupo empresarial da cópia: empresas, contas, títulos e extratos fictícios.
   Os totais do painel e dos relatórios são somados daqui, então batem com as listas. */
'use strict';
const fs=require('fs');
const HOJE='2026-12-12',INICIO='2026-11-13';
const clone=v=>JSON.parse(JSON.stringify(v));
const dt=d=>d+' 00:00:00',dia=s=>String(s||'').slice(0,10);
const soma=(l,f)=>l.reduce((s,i)=>s+Number(f(i)||0),0);
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const mais=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};

// [direção, descrição, categoria, centro, vencimento, valor em centavos, dia em que foi pago ou null]
const EMPRESAS=[
  {id:9,name:'Sua Empresa Matriz',appearance:{icon:'auto',color:'auto'},kind:'company',contas:[['Conta principal','001',4200000],['Conta de recebimentos','237',1850000]],titulos:[
    ['income','Venda #318 · balcão','Vendas','Vendas','2026-11-18',486000,'2026-11-18'],['income','Venda #326 · parcela 1','Vendas','Vendas','2026-11-25',312500,'2026-11-25'],['income','Contrato mensal de atendimento','Vendas','Administrativo','2026-12-01',240000,'2026-12-01'],['income','Venda #341 · balcão','Vendas','Vendas','2026-12-09',398000,'2026-12-10'],['income','Venda #326 · parcela 2','Vendas','Vendas','2026-12-15',312500,null],['income','Venda #349 · parcela única','Vendas','Vendas','2026-12-22',178000,null],['income','Venda #302 · parcela 3','Vendas','Vendas','2026-12-05',96500,null],
    ['expense','Aluguel da matriz','Aluguel','Administrativo','2026-12-05',350000,'2026-12-04'],['expense','Energia elétrica','Energia elétrica','Administrativo','2026-11-20',64300,'2026-11-20'],['expense','Reposição de mercadorias','Fornecedores','Vendas','2026-11-27',482000,'2026-11-27'],['expense','Serviço de contabilidade','Contabilidade','Administrativo','2026-12-10',89000,'2026-12-10'],['expense','Reposição de mercadorias · parcela 2','Fornecedores','Vendas','2026-12-18',241000,null],['expense','Internet e telefone','Internet e telefone','Administrativo','2026-12-20',32900,null],['expense','Manutenção da fachada','Manutenção','Administrativo','2026-12-08',74500,null]]},
  {id:11,name:'Sua Empresa Filial Centro',appearance:{icon:'auto',color:'auto'},kind:'company',contas:[['Conta da filial','341',1580000]],titulos:[
    ['income','Venda #112 · balcão','Vendas','Vendas','2026-11-21',214000,'2026-11-21'],['income','Venda #119 · balcão','Vendas','Vendas','2026-12-02',287500,'2026-12-02'],['income','Venda #124 · balcão','Vendas','Vendas','2026-12-11',165000,'2026-12-11'],['income','Venda #127 · parcela 1','Vendas','Vendas','2026-12-19',143000,null],
    ['expense','Aluguel da filial','Aluguel','Administrativo','2026-12-05',220000,'2026-12-05'],['expense','Material de embalagem','Materiais','Vendas','2026-11-30',48700,'2026-11-30'],['expense','Energia elétrica','Energia elétrica','Administrativo','2026-12-14',41200,null],['expense','Reposição de mercadorias','Fornecedores','Vendas','2026-12-21',198000,null]]},
  {id:12,name:'Sua Empresa Distribuidora',appearance:{icon:'products',color:'auto'},kind:'company',contas:[['Conta operacional','756',3150000],['Conta de fornecedores','104',920000]],titulos:[
    ['income','Pedido #58 · revenda','Vendas','Vendas','2026-11-19',892000,'2026-11-19'],['income','Pedido #61 · revenda','Vendas','Vendas','2026-12-03',1047000,'2026-12-03'],['income','Pedido #64 · parcela 1','Vendas','Vendas','2026-12-17',523500,null],['income','Pedido #64 · parcela 2','Vendas','Vendas','2027-01-16',523500,null],['income','Pedido #55 · parcela 2','Vendas','Vendas','2026-12-07',268000,null],
    ['expense','Compra de insumos','Fornecedores','Logística','2026-11-24',734000,'2026-11-24'],['expense','Frete de entregas','Fretes','Logística','2026-12-01',126800,'2026-12-01'],['expense','Aluguel do galpão','Aluguel','Administrativo','2026-12-10',480000,'2026-12-10'],['expense','Compra de insumos · parcela 2','Fornecedores','Logística','2026-12-24',367000,null],['expense','Revisão do veículo','Manutenção','Logística','2026-12-16',92000,null]]},
  {id:13,name:'Cadastro pessoal (exemplo)',appearance:{icon:'auto',color:'auto'},kind:'person',contas:[['Conta pessoal','341',860000]],titulos:[
    ['income','Retirada mensal','Outras receitas','','2026-12-01',650000,'2026-12-01'],
    ['expense','Condomínio','Moradia','','2026-12-05',98000,'2026-12-05'],['expense','Plano de saúde','Saúde','','2026-12-10',74200,'2026-12-10'],['expense','Escola','Educação','','2026-12-15',128000,null]]}
];
// Linhas do extrato do banco que ainda não têm lançamento no Avante: [empresa, conta, dia, valor, descrição]
const SEM_VINCULO=[[9,0,'2026-12-11',-1890,'TARIFA PACOTE DE SERVICOS'],[9,1,'2026-12-11',54000,'PIX RECEBIDO'],[9,1,'2026-12-09',21500,'RENDIMENTO DA APLICACAO'],[9,0,'2026-12-10',-89000,'PAGAMENTO CONTABILIDADE'],[9,1,'2026-12-10',398000,'PIX RECEBIDO VENDA'],[11,0,'2026-12-10',-3500,'ESTACIONAMENTO'],[12,0,'2026-12-10',-480000,'PAGAMENTO ALUGUEL GALPAO'],[12,0,'2026-12-11',-7800,'POSTO DE COMBUSTIVEL'],[12,1,'2026-12-08',132000,'TED RECEBIDA']];
const CENTROS=['Administrativo','Vendas'],ATIVIDADES=['Atividades operacionais','Atividades de investimento','Atividades de financiamento','Não classificado'];

function semente(){
  let n=20000;const id=()=>++n,g={id:2,name:'Grupo Sua Empresa',description:'Matriz, filial e distribuidora em uma só visão.',version:3,contract_id:9,status:'active',user_ids:[15],notes:[],companies:[]};
  for(const e of EMPRESAS){
    const c={id:e.id,name:e.name,appearance:e.appearance,kind:e.kind,vinculada:true,accounts:[],categories:[],centers:[],titles:[],bank:[]};
    c.accounts=e.contas.map(([name,bank_code,opening_cents])=>({id:id(),system_key:null,company_id:e.id,name,bank_code,kind:'bank',opening_cents,opening_on:dt('2026-11-01'),status:'active',version:1,created_at:dt('2026-11-01'),investment_id:null,bank_bound:true,shared:false}));
    const centro=nome=>{if(!nome)return null;let x=c.centers.find(k=>k.name===nome);if(!x)c.centers.push(x={id:id(),company_id:e.id,name:nome,consolidation_code:CENTROS.includes(nome)&&e.kind==='company'?'grupo-'+norm(nome):null,status:'active',version:1,created_at:dt('2026-11-01')});return x;};
    const categoria=(name,direction)=>{let x=c.categories.find(k=>k.name===name&&k.direction===direction);if(!x)c.categories.push(x={id:id(),system_key:null,company_id:e.id,name,direction,cost_behavior:'unspecified',dre_group:direction==='income'?'revenue':'operating_expense',dfc_group:name==='Outras receitas'?'unclassified':'operating',status:'active',version:1,created_at:dt('2026-11-01'),dre_label:direction==='income'?'Receita bruta':'Despesas operacionais'});return x;};
    e.titulos.forEach(([direction,label,cat,cen,due,valor,pago],i)=>{
      const k=categoria(cat,direction),z=centro(cen),t={consortium_id:null,loan_id:0,instrument_id:0,payment_method:'',id:id(),company_id:e.id,user_id:15,direction,label,contact_id:0,category_id:k.id,cost_center_id:z?.id||0,document_ref:'',issued_on:null,competence_on:dt(due<INICIO?due:mais(due,due>HOJE?-12:0)),total_cents:valor,origin_type:null,origin_id:null,status:'active',version:1,created_at:dt('2026-11-10'),void_reason:'',category_name:k.name,cost_center_name:z?.name||'',manual_correction:true,card_name:null,contract_name:null,installments:[],settlements:[]};
      t.installments=[{id:id(),company_id:e.id,title_id:t.id,sequence:1,due_on:dt(due),amount_cents:valor,settled_cents:0,version:1,remaining_cents:valor}];c.titles.push(t);
      if(pago){const conta=c.accounts[i%c.accounts.length];baixar(c,t,t.installments[0],{principal_cents:valor,account_id:conta.id,posted_on:pago,payment_method:'pix'},id);
        // Os pagamentos até o dia 5 já foram conferidos no extrato.
        const s=t.settlements[0];if(pago<='2026-12-05')c.bank.push(linhaBanco(c,conta,pago,direction==='income'?valor:-valor,direction==='income'?'PIX RECEBIDO':'PAGAMENTO EFETUADO',id(),s));}
    });
    for(const [emp,conta,d,v,desc] of SEM_VINCULO)if(emp===e.id)c.bank.push(linhaBanco(c,c.accounts[conta],d,v,desc,id()));
    g.companies.push(c);
  }
  g.notes=[{id:id(),company_id:11,text:'Enviar o comprovante do aluguel da filial para conferência.',version:1},{id:id(),company_id:12,text:'Confirmar a data de entrega do próximo pedido de insumos.',version:1}];
  return{n,g};
}
function linhaBanco(c,conta,d,v,description,id,s=null){return{id,company_id:c.id,account_id:conta.id,import_id:13,unstable_id:0,possible_duplicate:0,posted_on:dt(d),amount_cents:v,duplicate_of:null,status:s?'matched':'pending',version:1,reviewed_by:s?15:null,reviewed_at:s?dt(d):null,created_at:dt(d),account_name:conta.name,account_kind:'bank',bank_code:conta.bank_code,description,note:'',has_allocation:false,review_status:s?'matched':'pending',review_reason:'',title_match:Boolean(s),duplicate_candidate:false,source:'bank',settlement_id:s?.id||null,title_id:s?.title_id||null};}
function baixar(c,t,p,b,id){
  const v=Number(b.principal_cents)||0,liquido=v-(b.discount_cents||0)+(b.interest_cents||0)+(b.penalty_cents||0)+(t.direction==='income'?-1:1)*(b.fee_cents||0),conta=c.accounts.find(a=>a.id===Number(b.account_id))||c.accounts[0];
  if(v<=0||v>p.remaining_cents)return{erro:'Informe um valor até o saldo da parcela.'};
  p.settled_cents+=v;p.remaining_cents=p.amount_cents-p.settled_cents;p.version++;
  const s={id:id(),title_id:t.id,installment_id:p.id,posted_on:dt(dia(b.posted_on)),account_id:conta.id,account_name:conta.name,payment_method:b.payment_method||'',principal_cents:v,discount_cents:b.discount_cents||0,interest_cents:b.interest_cents||0,penalty_cents:b.penalty_cents||0,fee_cents:b.fee_cents||0,cash_cents:liquido,net_cents:liquido,note:b.note||'',status:'active',version:1};
  t.settlements.unshift(s);return{id:s.id,version:1};
}

module.exports=({arquivo,capturas})=>{
  let st;const salvar=()=>fs.writeFileSync(arquivo,JSON.stringify(st));
  try{st=JSON.parse(fs.readFileSync(arquivo,'utf8'));}catch{st=semente();}
  const novo=()=>++st.n,G=()=>st.g,erro=m=>({erro:m});
  const emp=id=>G().companies.find(c=>c.id===Number(id)),ativas=()=>G().companies.filter(c=>c.vinculada);
  const periodo=q=>{const from=dia(q.from)||INICIO,to=dia(q.to)||HOJE;return{from,to,since:dt(from),until:dt(mais(to,1)),days:Math.round((new Date(to)-new Date(from))/864e5)+1,timezone:'America/Sao_Paulo'};};
  // Tudo o que entrou e saiu das contas de uma empresa.
  const movimentos=c=>c.titles.flatMap(t=>t.settlements.filter(s=>s.status==='active').map(s=>({s,t,d:dia(s.posted_on),v:t.direction==='income'?s.cash_cents:-s.cash_cents})));
  const saldoAte=(c,d,conta=0)=>soma(c.accounts.filter(a=>!conta||a.id===conta),a=>a.opening_cents)+soma(movimentos(c).filter(m=>m.d<=d&&(!conta||m.s.account_id===conta)),m=>m.v);
  const resumo=(c,p)=>{const m=movimentos(c).filter(x=>x.d>=p.from&&x.d<=p.to);return{income_cents:soma(m.filter(x=>x.v>0),x=>x.v),expense_cents:-soma(m.filter(x=>x.v<0),x=>x.v),balance_cents:saldoAte(c,p.to),bank_codes:[...new Set(c.accounts.map(a=>a.bank_code))]};};
  const pagina=(l,q,padrao=25)=>{const per=Number(q.per_page)||padrao,pg=Number(q.page)||1;return{items:l.slice((pg-1)*per,pg*per),total:l.length,page:pg,per_page:per};};

  function lista(){const g=G(),usadas=G().companies.length;
    return{items:g.companies.map(c=>({id:c.id,name:c.name,appearance:c.appearance,kind:c.kind,contract_id:9,logo_id:null})),creation:[{id:9,name:'Sua Empresa Matriz',limit:6,used:usadas,remaining:Math.max(0,6-usadas)}],
      groups:{items:g.status==='active'?[{id:g.id,name:g.name,contract_id:9,version:g.version,status:'active',can_manage:true,company_ids:ativas().map(c=>c.id)}]:[],creation:[{id:9,name:'Sua Empresa Matriz',limit:2,remaining:1,archived_count:g.status==='active'?0:1}],preferred:g.status==='active'?g.id:null,status:'active',archived_available:g.status!=='active'},account:{name:'Responsável'}};}
  function painel(q){const g=G(),p=periodo(q),fin=['overview','companies',undefined].includes(q.view),cs=ativas().map(c=>({id:c.id,name:c.name,finance:fin?resumo(c,p):null,can_finance_read:true,can_finance_manage:true,can_report:true}));
    return{id:g.id,name:g.name,description:g.description,version:g.version,contract_id:9,can_manage:true,companies:cs,totals:fin?Object.fromEntries(['income_cents','expense_cents','balance_cents'].map(k=>[k,soma(cs,c=>c.finance[k])])):null,financial_companies:cs.length,period:p,notes:g.notes,generated_at:dt(HOJE),basis:'Caixa e bancos · valores gerenciais das empresas visíveis, sem eliminações intragrupo',user_ids:g.user_ids};}

  const linhaTitulo=(t,q)=>{const hoje=HOJE,ab=t.installments.filter(i=>i.remaining_cents>0),rem=t.status==='void'?0:soma(ab,i=>i.remaining_cents),prox=(ab[0]||t.installments[0])?.due_on;
    const{installments,settlements,consortium_id,loan_id,instrument_id,payment_method,company_id,manual_correction,card_name,contract_name,...r}=t;
    return{...r,selected_total_cents:t.total_cents,remaining_cents:rem,settled_cents:soma(t.installments,i=>i.settled_cents),overdue_cents:t.status==='void'?0:soma(ab.filter(i=>dia(i.due_on)<hoje),i=>i.remaining_cents),cash_cents:soma(settlements,s=>s.cash_cents),next_due_on:prox,selected_on:q.basis==='competence'?t.competence_on:prox};};
  function titulos(c,q){const s=q.status||'open';let l=c.titles.map(t=>linhaTitulo(t,q)).filter(t=>(!q.direction||t.direction===q.direction)
      &&(s==='all'||(s==='void'||s==='cancelled'?t.status==='void':t.status!=='void'&&(s==='open'?t.remaining_cents>0:/paid|settled/.test(s)?t.remaining_cents===0:s==='overdue'?t.overdue_cents>0:true)))
      &&(!Number(q.category_id)||t.category_id===Number(q.category_id))&&(!Number(q.cost_center_id)||t.cost_center_id===Number(q.cost_center_id))
      &&(!q.search||norm(t.label+' '+t.document_ref).includes(norm(q.search)))&&(!q.from||dia(t.selected_on)>=q.from)&&(!q.to||dia(t.selected_on)<=q.to));
    l.sort((a,b)=>dia(a.selected_on).localeCompare(dia(b.selected_on)));const sit={open:'em aberto',paid:'quitados',settled:'quitados',overdue:'vencidos',all:'todas'}[s]||s;
    return{...pagina(l,q),summary:{total:l.length,titles_total:String(l.length),amount_cents:soma(l,t=>t.selected_total_cents),remaining_cents:soma(l,t=>t.remaining_cents),settled_cents:soma(l,t=>t.settled_cents),overdue_cents:soma(l,t=>t.overdue_cents),cash_cents:soma(l,t=>t.cash_cents),cancelled_cents:0},basis:q.basis||'due',period:q.from?periodo(q):null,selection:{basis:q.basis||'due',status:s,account_id:0,category_id:Number(q.category_id)||0,cost_center_id:Number(q.cost_center_id)||0,search:q.search||''},filters:['Data: '+(q.basis==='competence'?'competência':'vencimento'),'Situação: '+sit,'Conta: Todas','Operação: Todas','Centro de custo: Todos']};}

  // Movimento registrado no Avante, no formato das linhas do extrato.
  const linhaErp=(c,m)=>{const a=c.accounts.find(x=>x.id===m.s.account_id);return{id:m.s.id,account_id:a.id,account_name:a.name,account_kind:'bank',bank_code:a.bank_code,posted_on:m.s.posted_on,amount_cents:m.v,kind:'settle_base',title_id:m.t.id,settlement_id:m.s.id,transfer_id:null,bank_id:null,principal_cents:m.s.principal_cents,interest_cents:0,penalty_cents:0,discount_cents:0,fee_cents:0,source:'erp',status:'pending',description:m.t.label,note:'',version:1,has_allocation:false,title_match:false,company_id:c.id,import_id:0,unstable_id:0,possible_duplicate:0,duplicate_of:null,reviewed_by:null,reviewed_at:null,created_at:m.s.posted_on,paid_on_behalf:false,review_status:'pending',review_reason:'',duplicate_candidate:false};};
  function extrato(c,q){const p=periodo(q),conta=Number(q.account_id)||0,na=x=>dia(x.posted_on)>=p.from&&dia(x.posted_on)<=p.to&&(!conta||x.account_id===conta);
    const banco=c.bank.filter(na),ligados=new Set(c.bank.map(b=>b.settlement_id).filter(Boolean)),mv=movimentos(c).filter(m=>na(m.s)),erp=mv.filter(m=>!ligados.has(m.s.id)).map(m=>linhaErp(c,m));
    const pend=banco.filter(b=>b.status==='pending'),conf=banco.filter(b=>b.status!=='pending'),s=q.status||'all';
    const l=(s==='pending'?[...pend,...erp]:s==='all'?[...banco.filter(b=>b.status!=='ignored'),...erp]:conf).sort((a,b)=>dia(b.posted_on).localeCompare(dia(a.posted_on))||b.id-a.id);
    const ent=x=>soma(x.filter(i=>i.amount_cents>0),i=>i.amount_cents),sai=x=>-soma(x.filter(i=>i.amount_cents<0),i=>i.amount_cents),r=mv.map(m=>({amount_cents:m.v}));
    return{...pagina(l,q),visible_totals:{entries_cents:ent(l),exits_cents:sai(l),net_cents:ent(l)-sai(l)},balance:{opening_cents:saldoAte(c,mais(p.from,-1),conta),adjustment_cents:0,entries_cents:ent(r),exits_cents:sai(r),closing_cents:saldoAte(c,p.to,conta)},summary:{income_cents:ent(banco),expense_cents:sai(banco),matched_count:conf.filter(b=>b.status==='matched').length,allocated_count:0,pending_count:pend.length+erp.length,ignored_count:conf.filter(b=>b.status==='ignored').length,confirmed_duplicate_count:0,erp_income_cents:ent(r),erp_expense_cents:sai(r)},period:p,account:{id:conta,name:conta?c.accounts.find(a=>a.id===conta)?.name||'':'Todas as contas',kind:null},daily_notes:[],import_review:null};}
  // Lançamentos do Avante que ainda não estão ligados a uma linha do extrato.
  const livres=(c,b,busca='')=>movimentos(c).filter(m=>(m.v>0)===(b.amount_cents>0)&&!c.bank.some(x=>x.settlement_id===m.s.id)&&(!busca||norm(m.t.label).includes(norm(busca))||(Math.abs(m.v)/100).toFixed(2).replace('.',',').includes(busca))).map(m=>({id:m.s.id,label:m.t.label,date:m.s.posted_on,amount_cents:m.v,movement_ids:[m.s.id],title_id:m.t.id}));
  const linhaDetalhe=(c,b,q)=>{const l=b.status==='pending'?livres(c,b):[];return{...b,allocations:[],duplicates:[],matches:l.filter(x=>x.amount_cents===b.amount_cents),available_movements:l,available:q.search===undefined?undefined:livres(c,b,q.search),limited:false,candidate_limit:false,target_company_id:c.id,links:movimentos(c).filter(m=>m.s.id===b.settlement_id).map(m=>({id:m.s.id,label:m.t.label,date:m.s.posted_on,amount_cents:m.v,title_id:m.t.id})),history:[]};};

  function centros(){const cs=ativas();return{version:G().version,items:cs.flatMap(c=>c.centers.map(z=>({id:String(z.id),company_id:String(c.id),name:z.name,consolidation_code:z.consolidation_code,version:String(z.version)}))),companies:cs.map(c=>({id:c.id,name:c.name}))};}
  function relatorio(q){
    const p=periodo(q),ids=String(q.company_ids||'').split(',').map(Number),cs=ativas().filter(c=>ids.includes(c.id)),tipo=q.type,code=q.center_code||'';
    const r={type:tipo,title:'',period:p,sources:cs.map(c=>({id:c.id,name:c.name})),selection:{center_code:code},columns:[],rows:[],positions:[],cash_position:null,activities:[],generated_at:dt(HOJE),notes:'Valores gerenciais das empresas selecionadas, sem eliminações intragrupo. A DFC mostra caixa registrado; o fluxo previsto considera parcelas atualmente abertas. Não substitui demonstração contábil consolidada.',cash_bridge:[],activity_components:[],quality_findings:[],reconciliation_coverage:null,group:{id:G().id,name:G().name,version:G().version},snapshot:'lab'};
    const dentro=d=>d>=p.from&&d<=p.to;
    if(/^finance_group_center/.test(tipo)){
      const pagos=tipo==='finance_group_center_payments';r.columns=['Empresa','Centro de custo','Entradas','Saídas','Resultado'];r.title=pagos?'Pagamentos e recebimentos por centro de custo':'Resultado por centro de custo · competência';
      r.notes=pagos?'Baixas ativas por data do pagamento/recebimento, incluindo pagamentos por terceiros na empresa beneficiada uma única vez. Não é uma DFC. Estornos conhecidos até a geração são considerados.':'Títulos ativos por competência, atribuídos à empresa e ao centro responsáveis. Valores gerenciais, não uma consolidação contábil.';
      for(const c of cs){const m=new Map();const pôr=(t,v)=>{const z=c.centers.find(k=>k.id===t.cost_center_id);if(code&&z?.consolidation_code!==code)return;const k=z?.name||'Sem centro',a=m.get(k)||[0,0];a[t.direction==='income'?0:1]+=v;m.set(k,a);};
        if(pagos)movimentos(c).filter(x=>dentro(x.d)).forEach(x=>pôr(x.t,Math.abs(x.v)));else c.titles.filter(t=>t.status!=='void'&&dentro(dia(t.competence_on))).forEach(t=>pôr(t,t.total_cents));
        for(const [k,[e,s]] of [...m].sort((a,b)=>a[0].localeCompare(b[0])))r.rows.push([c.name,k,e,s,e-s]);}
      r.center_totals={income_cents:soma(r.rows,x=>x[2]),expense_cents:soma(r.rows,x=>x[3]),net_cents:soma(r.rows,x=>x[4])};return r;}
    if(tipo==='finance_flow'){
      r.title='Fluxo previsto e realizado do grupo';r.columns=['Empresa','Data','Entradas registradas','Saídas registradas','Receber em aberto','Pagar em aberto'];
      for(const c of cs){const m=new Map(),l=d=>{if(!m.has(d))m.set(d,[0,0,0,0]);return m.get(d);};movimentos(c).filter(x=>dentro(x.d)).forEach(x=>l(x.d)[x.v>0?0:1]+=Math.abs(x.v));
        c.titles.filter(t=>t.status!=='void').forEach(t=>t.installments.filter(i=>i.remaining_cents>0&&dentro(dia(i.due_on))).forEach(i=>l(dia(i.due_on))[t.direction==='income'?2:3]+=i.remaining_cents));
        for(const d of [...m.keys()].sort())r.rows.push([c.name,d,...m.get(d)]);}return r;}
    if(tipo!=='finance_dfc')return null;
    r.title='DFC gerencial do grupo · método direto';r.columns=['Empresa','Atividade','Operação','Natureza','Valor líquido'];
    const comp=()=>Object.fromEntries(ATIVIDADES.map(a=>[a,{income_cents:0,expense_cents:0}])),tot=comp();let ini=0,fim=0;
    const ponte=(a,z,k)=>[{label:'Caixa no início do período',value_cents:a,kind:'total'},...ATIVIDADES.map(n=>({label:n,value_cents:k[n].income_cents-k[n].expense_cents,kind:'activity'})),{label:'Variação do período',value_cents:z-a,kind:'subtotal'},{label:'Caixa no fim do período',value_cents:z,kind:'total'}].map(x=>({income_cents:0,expense_cents:0,...x}));
    for(const c of cs){const k=comp(),linhas=new Map(),a=saldoAte(c,mais(p.from,-1)),z=saldoAte(c,p.to);let sem=0;
      for(const m of movimentos(c).filter(x=>dentro(x.d))){const cat=c.categories.find(x=>x.id===m.t.category_id),at=cat?.dfc_group==='operating'?ATIVIDADES[0]:ATIVIDADES[3],campo=m.v>0?'income_cents':'expense_cents';if(at===ATIVIDADES[3])sem++;for(const x of [k,tot])x[at][campo]+=Math.abs(m.v);const key=at+'|'+(cat?.name||'Sem operação')+'|'+(m.v>0?'Entrada':'Saída');linhas.set(key,(linhas.get(key)||0)+m.v);}
      for(const [key,v] of linhas)r.rows.push([c.name,...key.split('|'),v]);
      if(sem)r.quality_findings.push({company:c.name,message:'Há valores sem classificação de atividade.'});
      const lig=new Set(c.bank.map(b=>b.settlement_id).filter(Boolean)),falta=movimentos(c).filter(x=>dentro(x.d)&&!lig.has(x.s.id)).length;if(falta)r.quality_findings.push({company:c.name,message:'Há movimentos registrados sem vínculo no extrato.',count:falta});
      r.positions.push({id:c.id,company:c.name,values:ponte(a,z,k),cash_position:{opening_cents:a,opening_adjustment_cents:0,closing_cents:z,difference_cents:0}});ini+=a;fim+=z;}
    r.cash_position={opening_cents:ini,closing_cents:fim,difference_cents:0,opening_adjustment_cents:0};r.activities=Object.fromEntries(ATIVIDADES.map(n=>[n,tot[n].income_cents-tot[n].expense_cents]));r.activity_components=tot;r.cash_bridge=ponte(ini,fim,tot);return r;
  }

  function financeiro(c,metodo,p,q,b,base){let m;
    if(metodo==='GET'){
      if(p==='session'){const s=clone(capturas['GET bootstrap'].body.session);return{company:{id:c.id,name:c.name,currency:'BRL'},role:'owner',permissions:s.permissions,features:s.features,account_ids:null,experience:[]};}
      if(p==='finance/accounts')return pagina(c.accounts.filter(a=>q.active!=='1'||a.status==='active').map(a=>({...a,balance_cents:a.opening_cents+soma(movimentos(c).filter(x=>x.s.account_id===a.id),x=>x.v)})),q,100);
      if(p==='finance/categories'){const x=capturas['GET finance/categories?direction=expense&per_page=100'].body;return{...x,...pagina(c.categories.filter(k=>!q.direction||k.direction===q.direction).filter(k=>!q.search||norm(k.name).includes(norm(q.search))),q,100)};}
      if(p==='finance/centers')return pagina(c.centers.filter(k=>!q.search||norm(k.name).includes(norm(q.search))),q,100);
      if(p==='finance/group-centers')return centros();
      if(p==='finance/titles')return titulos(c,q);
      if((m=/^finance\/titles\/(\d+)$/.exec(p))){const t=c.titles.find(x=>x.id===+m[1]);return t?{...t,settlements_total:t.settlements.length,settlements_page:1,settlements_per_page:25}:null;}
      if(p==='finance/bank-transactions')return extrato(c,q);
      if((m=/^finance\/bank-transactions\/(\d+)$/.exec(p))){const x=c.bank.find(k=>k.id===+m[1]);return x?linhaDetalhe(c,x,q):null;}
      if(p==='finance/bank-allocation-options'){const x=emp(q.company_id)||c;return{companies:ativas().map(k=>({id:k.id,name:k.name})),centers:x.centers.map(k=>({id:k.id,name:k.name})),operations:x.categories.filter(k=>k.direction===q.direction).map(k=>({id:k.id,name:k.name}))};}
      if(p==='finance/share-targets')return{items:[]};
      if(p==='finance/bank-imports')return{items:[],total:0,page:1,per_page:25};
      return base.ler(p,q);
    }
    if(p==='finance/titles'){const parc=b.installments||[],total=soma(parc,i=>i.amount_cents);if(!b.label||!total)return erro('Informe a descrição e o valor.');
      const k=c.categories.find(x=>x.id===Number(b.category_id)),z=c.centers.find(x=>x.id===Number(b.cost_center_id)),t={consortium_id:null,loan_id:0,instrument_id:0,payment_method:b.payment_method||'',id:novo(),company_id:c.id,user_id:15,direction:b.direction,label:b.label,contact_id:b.contact_id||0,category_id:k?.id||0,cost_center_id:z?.id||0,document_ref:b.document_ref||'',issued_on:b.issued_on||null,competence_on:dt(dia(b.competence_on)||HOJE),total_cents:total,origin_type:null,origin_id:null,status:'active',version:1,created_at:dt(HOJE),void_reason:'',category_name:k?.name||'',cost_center_name:z?.name||'',manual_correction:true,card_name:null,contract_name:null,installments:[],settlements:[]};
      t.installments=parc.map((i,n)=>({id:novo(),company_id:c.id,title_id:t.id,sequence:n+1,due_on:dt(dia(i.due_on)),amount_cents:Number(i.amount_cents),settled_cents:0,version:1,remaining_cents:Number(i.amount_cents)}));c.titles.push(t);return{id:t.id,version:1,total_cents:total};}
    if((m=/^finance\/installments\/(\d+)\/settlements$/.exec(p)))for(const t of c.titles){const i=t.installments.find(x=>x.id===+m[1]);if(i)return baixar(c,t,i,b,novo);}
    if((m=/^finance\/titles\/(\d+)\/void$/.exec(p))){const t=c.titles.find(x=>x.id===+m[1]);if(!t)return erro('Título não encontrado.');Object.assign(t,{status:'void',void_reason:b.reason||'',version:t.version+1});return{id:t.id,version:t.version};}
    if((m=/^finance\/bank-transactions\/(\d+)\/(match|record|ignore|unmatch|note)$/.exec(p))){
      const x=c.bank.find(k=>k.id===+m[1]),ligar=(s,t,situacao)=>Object.assign(x,{settlement_id:s,title_id:t,status:situacao,review_status:situacao,title_match:Boolean(s),reviewed_at:situacao==='pending'?null:dt(HOJE),version:x.version+1});if(!x)return erro('Movimento não encontrado.');
      if(['match','record'].includes(m[2])&&b.target_company_id&&Number(b.target_company_id)!==c.id)return erro('Conciliar em outra empresa não funciona na cópia de teste.');
      if(m[2]==='match'){const l=livres(c,x).find(k=>k.id===Number(b.movement_ids?.[0]));if(!l)return erro('Escolha o lançamento.');if(l.amount_cents!==x.amount_cents)return erro('O valor do lançamento é diferente do extrato.');ligar(l.id,l.title_id,'matched');}
      else if(m[2]==='record'){const d=dia(x.posted_on),v=Math.abs(x.amount_cents),r=financeiro(c,'POST','finance/titles',{},{direction:x.amount_cents>0?'income':'expense',label:b.label||x.description,category_id:b.category_id,cost_center_id:b.cost_center_id,competence_on:b.competence_on,installments:[{due_on:d,amount_cents:v}]}),t=c.titles.find(k=>k.id===r.id),z=baixar(c,t,t.installments[0],{principal_cents:v,account_id:x.account_id,posted_on:d},novo);ligar(z.id,t.id,'matched');}
      else if(m[2]==='ignore')ligar(null,null,x.status==='ignored'?'pending':'ignored');else if(m[2]==='unmatch')ligar(null,null,'pending');else{x.note=b.note||'';x.version++;}
      return{id:x.id,version:x.version,status:x.status};}
    if(p==='finance/group-centers'){
      const src=b.source_center_id&&ativas().flatMap(x=>x.centers).find(z=>z.id===Number(b.source_center_id)),nome=src?src.name:String(b.name||'').trim();if(!nome)return erro('Informe o nome do centro.');
      const code=src?.consolidation_code||'grupo-'+norm(nome).replace(/[^a-z0-9]+/g,'-');for(const x of ativas()){const z=x.centers.find(k=>norm(k.name)===norm(nome));if(z)z.consolidation_code=code;else x.centers.push({id:novo(),company_id:x.id,name:nome,consolidation_code:code,status:'active',version:1,created_at:dt(HOJE)});}G().version++;return{ok:true};}
    return erro('Esta ação não funciona na cópia de teste. O visual dela pode ser alterado normalmente.');
  }

  function rota(metodo,p,q,b,base){let m;const g=G();
    if(p==='companies'&&metodo==='GET')return lista();
    if(p==='session/company')return emp(b.company_id)?(st.empresa=Number(b.company_id),{selected:st.empresa}):erro('Empresa não encontrada.');
    if(p==='companies'&&metodo==='POST'){const nome=String(b.name||'').trim();if(!nome)return erro('Informe o nome da empresa.');const id=novo(),conta=novo();g.companies.push({id,name:nome,appearance:{icon:'auto',color:'auto'},kind:'company',vinculada:true,accounts:[{id:conta,system_key:null,company_id:id,name:'Conta principal',bank_code:'001',kind:'bank',opening_cents:0,opening_on:dt(HOJE),status:'active',version:1,created_at:dt(HOJE),investment_id:null,bank_bound:true,shared:false}],categories:clone(emp(9).categories).map(k=>({...k,id:novo(),company_id:id})),centers:[],titles:[],bank:[]});return{id,company_id:id,name:nome};}
    if(p==='groups')return metodo==='GET'?(q.status==='archived'?{items:g.status==='archived'?[{id:g.id,name:g.name,contract_id:9,version:g.version,status:'archived',can_manage:true}]:[],creation:lista().groups.creation,status:'archived',archived_available:g.status==='archived'}:lista().groups):erro('Na cópia existe um grupo só. Use Configurar para mudar o nome e as empresas dele.');
    if(/^groups\/options\/\d+$/.test(p))return{companies:g.companies.map(c=>({id:c.id,name:c.name,currency:'BRL',plan:'starter'})),users:[{id:15,name:'Responsável'},{id:16,name:'Equipe financeira (exemplo)'}],self:15};
    if(!(m=/^groups\/(\d+)(?:\/(.+))?$/.exec(p)))return undefined;
    if(+m[1]!==g.id)return null;const r=m[2]||'';
    if(!r&&metodo==='GET')return g.status==='active'?painel(q):null;
    if(!r&&metodo==='PUT'){const ids=(b.company_ids||[]).map(Number);if(!ids.length)return erro('Escolha pelo menos uma empresa.');g.companies.forEach(c=>c.vinculada=ids.includes(c.id));Object.assign(g,{name:b.name,description:b.description||'',status:b.status||'active',user_ids:b.user_ids||[15],version:g.version+1});return{id:g.id,version:g.version,status:g.status};}
    if(r==='open')return{ok:true};
    if(r==='restore'){g.status='active';g.version++;return{id:g.id,version:g.version};}
    if(r==='notes'){g.notes.push({id:novo(),company_id:Number(b.company_id),text:b.text,version:1});return{ok:true};}
    if(r==='done'){g.notes=g.notes.filter(n=>n.id!==Number(b.note_id));return{ok:true};}
    if(r==='reports')return relatorio(q);
    if(r==='report-export')return{arquivo:relatorio(q),formato:q.format};
    if((m=/^assistant\/(\d+)\/(session|status)$/.exec(r))){const k=emp(+m[1]);if(!k)return null;if(m[2]==='status')return base.ler('assistant/status',{});const s=structuredClone(base.ler('bootstrap',{}).session);return{...s,group_id:g.id,company:{...s.company,id:k.id,name:k.name}};}
    if(/^assistant\//.test(r))return erro('A Hera não responde nesta cópia de teste. O visual dela pode ser alterado normalmente.');
    if((m=/^finance\/(\d+)\/(.+)$/.exec(r))){const c=emp(m[1]);return c&&c.vinculada?financeiro(c,metodo,m[2],q,b,base):null;}
    return null;
  }
  return{
    // undefined: o assunto não é do grupo, segue o simulador comum.
    responder(metodo,p,q,b,base){const r=rota(metodo,p,q,b||{},base);if(metodo!=='GET'&&r&&!r.erro)salvar();return r;},
    ajustar(p,corpo){const c=emp(st.empresa||9);if(p==='bootstrap'){corpo.directory=lista();corpo.session.company={...corpo.session.company,id:c.id,name:c.name};}else if(p==='session')corpo.company={...corpo.company,id:c.id,name:c.name};
      // As capturas são da Matriz: a resposta precisa dizer a empresa aberta, senão a tela avisa que a empresa mudou.
      else if(corpo&&typeof corpo==='object'&&!Array.isArray(corpo)&&Number(corpo.company_id)>0)return{...corpo,company_id:c.id};
      return corpo;},
    zerar(){st=semente();salvar();}
  };
};
