/* Avante Lab: serve a cópia do Avante e simula o servidor. Nada sai deste computador. */
'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),APP=path.join(ROOT,'app'),PORT=Number(process.env.PORT)||5180;
const CAPS=path.join(__dirname,'capturas.json'),ESTADO=path.join(__dirname,'estado.json');
const ORIGEM='http://localhost:'+PORT;
const regras=require('./regras.js');
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const caps=JSON.parse(fs.readFileSync(CAPS,'utf8').replaceAll('__ORIGEM__',ORIGEM));
// Estado: o que o usuário cria, altera ou arquiva na cópia. Apagar estado.json volta ao início.
let st;const zero=()=>({next:9000,created:{},patched:{},options:{},docs:{},removed:{},cash:null});
try{st={...zero(),...JSON.parse(fs.readFileSync(ESTADO,'utf8'))};}catch{st=zero();}
const save=()=>fs.writeFileSync(ESTADO,JSON.stringify(st));
const grupo=require('./grupo.js')({arquivo:path.join(__dirname,'grupo.json'),capturas:caps});

// Índice das leituras capturadas.
const gets=[];
for(const [k,v] of Object.entries(caps)){const m=/^GET ([^?]*)\??(.*)$/.exec(k);if(m&&v.status<300)gets.push({path:m[1],q:Object.fromEntries(new URLSearchParams(m[2])),body:v.body});}
const ALIAS={orders:'orders/summary'};
const pattern=p=>p.replace(/\/\d+(?=\/|$)/g,'/#');
const LIVRES=new Set(['page','per_page','days','from','to','cursor','limit','period','date_from','date_to','start','end','month','search','q','_']);
function nearest(list,q){let best=null,score=-1e9;for(const g of list){let s=0;for(const k of new Set([...Object.keys(g.q),...Object.keys(q)])){const w=LIVRES.has(k)?1:6;s+=g.q[k]===q[k]?w*2:(g.q[k]===undefined||q[k]===undefined)?-w:-w*3;}if(s>score){score=s;best=g;}}return best;}
const exact=(p,q)=>gets.find(g=>g.path===p&&Object.keys(g.q).length===Object.keys(q).length&&Object.entries(q).every(([k,v])=>g.q[k]===v));

// Todos os registros conhecidos de uma lista (união das páginas capturadas + criados na cópia).
function known(coll){const all=new Map();for(const g of gets)if(g.path===coll&&Array.isArray(g.body?.items))for(const it of g.body.items)if(it&&it.id!=null&&!all.has(String(it.id)))all.set(String(it.id),clone(it));
  for(const it of st.created[coll]||[])all.set(String(it.id),clone(it));
  for(const [id,p] of Object.entries(st.patched[coll]||{}))if(all.has(id))all.set(id,{...all.get(id),...p});
  for(const id of st.removed[coll]||[])all.delete(String(id));return all;}
const touched=coll=>(st.removed[coll]||[]).length>0||(st.created[coll]||[]).length>0||Object.keys(st.patched[coll]||{}).length>0;
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function matches(it,q,coll){if(coll==='contacts'&&!q.status&&!q.archived&&it.status==='archived')return false;for(const [k,v] of Object.entries(q)){
  if(v===''||v==='all'||(v==='0'&&/_id$/.test(k)))continue;
  if(k==='search'||k==='q'){if(!norm(JSON.stringify([it.name,it.label,it.sku,it.barcode,it.document,it.email,it.document_ref,it.counterparty,it.description])).includes(norm(v)))return false;continue;}
  if(k==='active'){if(v==='1'&&it.status!==undefined&&(it.status==='active')!==(v==='1'))return false;continue;}
  if(k==='status'&&coll==='finance/titles'){const r=Number(it.remaining_cents);if(it.status==='void'?!/void|cancel/.test(v):v==='open'?r<=0:/paid|settled/.test(v)?r>0:/overdue/.test(v)?Number(it.overdue_cents)<=0:false)return false;continue;}
  if(k==='area'){const a={contract:'contracts',employee:'people'}[it.kind]||it.area||'assets';if(a!==v)return false;continue;}
  if(k==='usage'){const u=it.catalog_use||'product';if(v==='sale'?u==='material':u==='product')return false;continue;}
  if(k==='status'&&v==='open'){if(['paid','void','voided','settled','closed'].includes(it.status))return false;continue;}
  if(it[k]!==undefined&&it[k]!==null&&typeof it[k]!=='object'&&!LIVRES.has(k)&&String(it[k])!==String(v))return false;}
  return true;}
function read(p,q){
  if(p==='cash/session'&&st.cash)return{...clone(caps['LAB cash/aberto'].body),session:st.cash};
  if(p==='cash/sessions/'+st.cash?.id)return st.cash;
  if(st.docs[p])return st.docs[p];
  if(p==='bootstrap'||p==='session'){const b=clone(caps['GET '+p].body),x=p==='session'?b:b.session;if(st.docs['company/experience'])x.experience={...x.experience,...st.docs['company/experience']};if(st.docs['me/preferences'])x.preferences={...x.preferences,...st.docs['me/preferences']};if(st.options.navigation)x.navigation={...x.navigation,...st.options.navigation};return b;}
  let same=gets.filter(g=>g.path===p);for(const k of ['type','screen','kind','direction','area'])if(q[k]!==undefined){const f=same.filter(g=>g.q[k]===q[k]);if(f.length)same=f;}
  const hit=exact(p,q),near=hit||nearest(same,q);
  if(near&&Array.isArray(near.body?.items)){
    const body=clone(near.body),total=known(p);
    const busca=q.search||q.q;
    if(hit&&!touched(p)&&!(p==='cash/sessions'&&st.cash))return body;
    if(busca){const f=[...total.values()].filter(i=>matches(i,q,p));body.items=f;if('total'in body)body.total=f.length;return body;}
    const isNew=new Set((st.created[p]||[]).map(i=>String(i.id)));
    let items=body.items.map(i=>total.get(String(i?.id))||i);
    if(!hit)items=items.filter(i=>matches(i,q,p));
    else items=items.filter(i=>!(st.patched[p]||{})[String(i?.id)]||matches(i,q,p));
    const first=!q.page||q.page==='1';
    const extra=first?[...total.values()].filter(i=>(isNew.has(String(i.id))||(st.patched[p]||{})[String(i.id)])&&!items.some(x=>String(x.id)===String(i.id))&&matches(i,q,p)):[];
    const before=body.items.length,fora=new Set((st.removed[p]||[]).map(String));body.items=[...extra.reverse(),...items].filter(i=>!fora.has(String(i?.id)));
    if(p==='cash/sessions'&&st.cash&&first){const{movements,manual_tenders,cash_flow,...r}=st.cash;body.items.unshift({...r,operator_name:'Responsável',variance_cents:null});}
    resumo(p,body,before);
    if('total'in body)body.total=Math.max(body.items.length,Number(body.total)+(body.items.length-before));
    return body;
  }
  if(p==='screen-options'&&!hit)return{screen:q.screen,fields:near?.q.screen===q.screen?near.body.fields:{},hidden:[],per_page:25,...(st.options[q.screen]||{})};
  if(p==='report-data'&&near?.q.type!==q.type)return null;
  if(near){let body=clone(near.body);const m=/^(.*)\/(\d+)$/.exec(p);if(m&&(st.patched[m[1]]||{})[m[2]])body={...body,...st.patched[m[1]][m[2]]};
    if(p==='screen-options'&&st.options[q.screen])body={...body,...st.options[q.screen]};return body;}
  // Detalhe de um registro sem captura própria: usa outro do mesmo tipo como molde.
  const m=/^(.*)\/(\d+)(\/.*)?$/.exec(p);
  if(m){const like=nearest(gets.filter(g=>pattern(g.path)===pattern(p)),q),row=known(m[1]).get(m[2]);
    if(like){const b=clone(like.body);return m[3]||!b||Array.isArray(b)?b:{...b,...row,id:Number(m[2])};}
    if(row&&!m[3])return row;}
  // Listas que estavam vazias ou não foram abertas na captura: começam vazias e guardam o que você cadastrar.
  if(LISTAS.has(p)){const f=[...known(p).values()].filter(i=>matches(i,q,p)).reverse();return{items:f,total:f.length,page:1,per_page:Number(q.per_page)||25};}
  return null;
}
// Totais que acompanham as listas.
function resumo(p,b,antes){const n=b.items.length,soma=k=>b.items.reduce((s,i)=>s+Number(i[k]||0),0);
  if(p==='finance/titles'&&b.summary)Object.assign(b.summary,{titles_total:String(n),total:Math.max(Number(b.summary.total)+n-antes,n),amount_cents:soma('selected_total_cents'),remaining_cents:soma('remaining_cents'),settled_cents:soma('settled_cents'),overdue_cents:soma('overdue_cents'),cash_cents:soma('cash_cents')});
  if(p==='orders/summary'&&b.metrics)Object.assign(b.metrics,{total:n,completed:b.items.filter(i=>i.status==='completed').length,refunded:b.items.filter(i=>i.status==='refunded').length,revenue_cents:soma('total_cents')});
  if(p==='products'&&b.status_counts){const a=b.items.filter(i=>i.status==='active').length;Object.assign(b.status_counts,{all:n,active:a,archived:n-a});}
  if(p==='finance/activity'&&b.summary){const e=b.items.reduce((s,i)=>s+Math.max(0,i.amount_cents),0),x=b.items.reduce((s,i)=>s+Math.max(0,-i.amount_cents),0);Object.assign(b.summary,{total:n,entries_cents:e,exits_cents:x});if(b.balance)Object.assign(b.balance,{entries_cents:e,exits_cents:x,closing_cents:b.balance.opening_cents+(b.balance.adjustment_cents||0)+e-x});}}
const LISTAS=new Set(['finance/receipts','stock-imports','purchase-orders','purchases','finance/bank-imports','team/invitations','printing/jobs','payments/receivables','stock-movements','replenishment','finance/fixed-assets','pos/work-orders']);
const COLL={'sales/manual':'orders','finance/entries':'finance/activity'};
function write(method,p,q,body){
  const key=method+' '+p,b=body&&typeof body==='object'?body:{};
  if(!/(preview|suggestions|lookup)$/.test(p)&&p!=='pos/quote'){const r=regras({st:()=>st,caps,known,clone,price:x=>price('',x),nameOf,agora,novoId:()=>st.next++})(method,p,b);if(r!==undefined){save();return r;}}
  if(p==='screen-options'){st.options[b.screen]={hidden:b.hidden,per_page:b.per_page,...(b.order?{order:b.order}:{})};save();return{...read(p,{screen:b.screen}),...b};}
  if(p==='me/release')return{show:false};
  if(/^(products|contacts)\/suggestions$|^contacts\/lookup$/.test(p)){const coll=p.split('/')[0],t=norm(b.search||''),all=[...known(coll).values()];
    if(p==='contacts/lookup')return{items:all.filter(i=>b.id!==undefined?i.id===Number(b.id):b.document&&i.document===b.document)};
    const sel=b.selected_id;const items=all.filter(i=>sel?i.id===Number(sel):i.status!=='archived'&&(coll==='products'||!b.kind||i.kind===b.kind||(b.kind==='vendor'&&i.also_vendor))&&(!b.item_kind||i.item_kind===b.item_kind)&&(!t||norm(i.name+' '+i.sku+' '+i.document).includes(t)));
    return{items:items.map(i=>coll==='products'?{...i,similar:false}:{id:i.id,name:i.name,similar:false}),mode:sel?'selected':t?'search':'recent',has_more:false,next_cursor:null};}
  if(/(preview|suggestions|lookup|report-composition)$|^pos\/quote$/.test(p)){const c=caps[key];if(/preview$|^pos\/quote$/.test(p))return price(p,b,c?.body);if(c&&c.status<300)return clone(c.body);return{items:[],total:0};}
  const m=/^(.*?)\/(\d+)(?:\/(.+))?$/.exec(p);
  const now=agora();
  if(m){const[,coll,id,act]=m;const row=known(coll).get(id)||{};const patch={...(method==='PUT'&&!act?fields(coll,b):{}),version:(Number(row.version||b.version)||1)+1,updated_at:now};
    if(act==='archive')patch.status=b.archived===false?'active':'archived';
    else if(act==='status'&&b.status)patch.status=b.status;
    else if(act==='void')patch.status='void';
    else if(act==='close')patch.status='closed';
    (st.patched[coll]??={})[id]={...(st.patched[coll][id]||{}),...patch};save();return{id:Number(id),...patch};}
  if(p==='finance/archive'){const coll={account:'finance/accounts',category:'finance/categories',center:'finance/centers',card:'finance/instruments',terminal:'finance/instruments'}[b.kind]||'finance/'+b.kind;(st.patched[coll]??={})[b.id]={status:b.archived?'archived':'active',version:(b.version||1)+1};save();return{id:b.id,version:(b.version||1)+1};}
  if(p==='products/bulk-status'){for(const i of b.items||[])(st.patched.products??={})[i.id]={status:b.status,version:(i.version||1)+1};save();return{updated:(b.items||[]).length};}
  if(p==='products'&&method==='POST'&&b.item_kind===undefined)b.item_kind='product';
  const coll=COLL[p]||p;const pool=[...known(coll).values()];
  if(method==='POST'&&(pool.length||LISTAS.has(coll)||gets.some(g=>g.path===coll&&Array.isArray(g.body?.items)))){
    const alike=pool.find(i=>['kind','direction','area','item_kind'].every(k=>b[k]===undefined||i[k]===undefined||i[k]===b[k]))||pool[0]||{};
    const id=st.next++;const item={...blank(alike),...('photo_id' in alike?{photo_id:0,vendor_name:''}:{}),...fields(coll,b),id,version:1,created_at:now,updated_at:now};
    if('status'in alike||b.status)item.status=b.status||({'orders':alike.status,'quotes':'draft','finance/titles':'open'}[coll]??'active');
    (st.created[coll]??=[]).push(item);save();
    const ans=caps[key]&&caps[key].status<300&&caps[key].body&&!Array.isArray(caps[key].body)?clone(caps[key].body):{};
    return{...ans,...(typeof ans.id==='undefined'||true?{id}:{}),version:1,...(ans.order_id?{order_id:id}:{})};}
  const c=caps[key];if(c&&c.status<300)return clone(c.body);
  return{...b,id:st.next++,version:1,ok:true};
}
// Mantém a forma do registro-modelo sem herdar os valores dele.
function blank(o){const r={};for(const [k,v] of Object.entries(o))r[k]=typeof v==='number'?(/_cents$|count|stock|quantity|purchases/.test(k)?0:v):typeof v==='string'?(/name|label|email|phone|document|address|city|reference|notes|description|sku|barcode/.test(k)?'':v):Array.isArray(v)?[]:v&&typeof v==='object'?blank(v):v;return r;}
function nameOf(coll,id){return known(coll).get(String(id))?.name||'';}
function fields(coll,b){const f={...b};delete f.version;
  if(coll==='finance/titles'&&Array.isArray(b.installments)){const t=b.installments.reduce((s,i)=>s+Number(i.amount_cents||0),0);Object.assign(f,{total_cents:t,amount_cents:t,open_cents:t,balance_cents:t,remaining_cents:t,paid_cents:0,settled_cents:0,due_on:b.installments[0]?.due_on,installment_count:b.installments.length,category_name:nameOf('finance/categories',b.category_id),cost_center_name:nameOf('finance/centers',b.cost_center_id),contact_name:nameOf('contacts',b.contact_id)});}
  if((coll==='quotes'||coll==='orders')&&Array.isArray(b.items)){const pr=price('',b);Object.assign(f,{subtotal_cents:pr.subtotal_cents,discount_cents:pr.discount_cents,total_cents:pr.total_cents,items:pr.items,label:b.label||''});}
  if(coll==='products'){if(b.item_kind===undefined)f.item_kind='product';f.effective_price_cents=b.sale_price_cents??b.price_cents;if(b.stock!==undefined)f.available_stock=b.stock;f.catalog_use=b.catalog_use||'product';}
  return f;}
function price(p,b,base){const prods=known('products');let sub=0;const items=(b.items||[]).map(i=>{const pr=prods.get(String(i.product_id))||{},unit=Number(pr.sale_price_cents??pr.effective_price_cents??pr.price_cents??0),qty=Number(i.quantity||1),d=Number(i.discount_cents||0),line=unit*qty-d;sub+=line;return{...(base?.items?.[0]||{}),...i,item_kind:pr.item_kind,service_unit:pr.service_unit,duration_minutes:pr.duration_minutes||0,cost_cents:pr.cost_cents,name:pr.name,sku:pr.sku,unit_cents:unit,price_cents:unit,line_cents:line,total_cents:line,discount_cents:d};});const disc=Number(b.discount_cents||0);return{...clone(base||{}),items,subtotal_cents:sub,discount_cents:disc,total_cents:Math.max(0,sub-disc)};}

const agora=()=>'2026-12-12 '+new Date().toISOString().slice(11,19);
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
let IMGS={};try{IMGS=JSON.parse(fs.readFileSync(path.join(__dirname,'imagens.json'),'utf8'));}catch{}
const faltas=new Set(),VERSOES=require('./versoes.js');
http.createServer((req,res)=>{
  const host=String(req.headers.host||'');if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)){res.writeHead(403);return res.end();}
  const url=new URL(req.url,ORIGEM),imgs=IMGS,send=(c,b,t='application/json; charset=utf-8')=>{res.writeHead(c,{'Content-Type':t,'Cache-Control':'no-store'});res.end(b);};
  if(url.pathname==='/lab/zerar'&&req.method==='POST'){st=zero();save();grupo.zerar();return send(200,'{"ok":true}');}
  if(url.pathname==='/lab/teste.js')return send(200,fs.readFileSync(path.join(__dirname,'teste.js')),TYPES['.js']);
  if(url.pathname==='/lab/comparar')return send(200,fs.readFileSync(path.join(__dirname,'comparar.html')),TYPES['.html']);
  if(url.pathname==='/lab/versoes')return send(200,JSON.stringify(VERSOES.listar()));
  if(url.pathname==='/lab/versoes/voltar'&&req.method==='POST'){if(req.headers.origin!==ORIGEM)return send(403,'{"message":"Origem não permitida."}');let raw='';req.on('data',d=>raw+=d).on('end',()=>{try{send(200,JSON.stringify(VERSOES.voltar(JSON.parse(raw).versao)));}catch(e){send(400,JSON.stringify({message:e.message}));}});return;}
  if(url.pathname==='/lab/faltas')return send(200,JSON.stringify([...faltas],null,1));
  if(url.pathname.startsWith('/api/')){
    const p=decodeURIComponent(url.pathname.slice(5)).replace(/\/+$/,''),q=Object.fromEntries(url.searchParams);let raw='';
    req.on('data',d=>raw+=d).on('end',()=>{try{
      const im=/^private-assets\/(\d+)\/content$/.exec(p);if(im&&imgs[im[1]])return send(200,fs.readFileSync(path.join(__dirname,imgs[im[1]].file)),imgs[im[1]].type);
      let corpo;try{corpo=raw?JSON.parse(raw):{};}catch{corpo={};}
      if(p==='finance/transfers'&&req.method==='GET')return send(200,'{"items":[],"total":0,"page":1,"per_page":20}');
      const gr=grupo.responder(req.method,p,q,corpo,{ler:read});
      if(gr?.arquivo){const a=gr.arquivo;if(gr.formato!=='csv')return send(422,JSON.stringify({code:'lab_aviso',message:'O PDF não é gerado na cópia de teste. Use o CSV.'}));return send(200,'\ufeff'+[a.columns,...a.rows.map(l=>l.map((v,i)=>typeof v==='number'?(v/100).toFixed(2).replace('.',','):v))].map(l=>l.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n'),'text/csv; charset=utf-8');}
      if(gr!==undefined){if(gr===null){faltas.add(req.method+' '+p+url.search);return send(404,JSON.stringify({code:'lab_sem_captura',message:'Esta parte ainda não existe na cópia ('+p+').'}));}return gr.erro?send(422,JSON.stringify({code:'lab_aviso',message:gr.erro})):send(200,JSON.stringify(gr));}
      if(req.method==='GET'){const out=grupo.ajustar(p,read(p,q));if(out===null){faltas.add('GET '+p+url.search);return send(404,JSON.stringify({code:'lab_sem_captura',message:'Esta parte ainda não foi capturada na cópia ('+p+').'}));}return send(200,JSON.stringify(out));}
      let body;try{body=raw?JSON.parse(raw):{};}catch{body={};}
      if(!caps[req.method+' '+p])faltas.add(req.method+' '+p);
      const r=write(req.method,p,q,body);return r&&r.erro?send(422,JSON.stringify({code:'lab_aviso',message:r.erro})):send(200,JSON.stringify(r));
    }catch(e){console.error(p,e);send(500,JSON.stringify({code:'lab_erro',message:'Erro no servidor da cópia: '+e.message}));}});return;}
  if(url.pathname==='/'){res.writeHead(302,{Location:'/dashboard'});return res.end();}
  if(/^\/dashboard(\/(pdv|onboarding))?\/?$/.test(url.pathname)){
    // ?versao=... mostra uma versão guardada; ao trocar de página dentro dela, a versão continua a mesma.
    let ver=url.searchParams.get('versao');if(!ver)try{ver=new URL(req.headers.referer).searchParams.get('versao');if(ver&&ver!=='atual'&&VERSOES.existe(ver)){res.writeHead(302,{Location:url.pathname+'?versao='+ver});return res.end();}}catch{}
    const antiga=ver&&VERSOES.existe(ver),base=antiga?path.join(VERSOES.DIR,ver):APP;
    const v=/pdv/.test(url.pathname)?'pdv':/onboarding/.test(url.pathname)?'onboarding':'dashboard';return send(200,fs.readFileSync(path.join(base,'index.html'),'utf8').replaceAll('__ORIGEM__',ORIGEM).replaceAll('__VIEW__',v).replace('__PDV_SCRIPTS__',v==='pdv'?'<script src="/assets/offline-drafts.js" defer></script>\n<script src="/assets/pdv.js" defer></script>':'').replaceAll(antiga?'/assets/':'\0',antiga?'/versao/'+ver+'/assets/':''),TYPES['.html']);}
  const mv=/^\/versao\/([^/]+)\/(assets\/.+)$/.exec(url.pathname);
  if(mv&&VERSOES.existe(mv[1])){const g=path.normalize(path.join(VERSOES.DIR,mv[1],decodeURIComponent(mv[2])));if(g.startsWith(path.join(VERSOES.DIR,mv[1])+path.sep)&&fs.existsSync(g)&&fs.statSync(g).isFile())return send(200,fs.readFileSync(g),TYPES[path.extname(g)]);url.pathname='/'+mv[2];}
  const f=path.normalize(path.join(APP,decodeURIComponent(url.pathname)));
  if(!f.startsWith(APP+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return send(404,'Não encontrado','text/plain; charset=utf-8');
  send(200,fs.readFileSync(f),TYPES[path.extname(f)]||'application/octet-stream');
}).on('error',e=>{console.log(e.code==='EADDRINUSE'?'O Avante Lab ja esta aberto. Use o endereco '+ORIGEM+'/dashboard':e.message);process.exit(1);}).listen(PORT,'127.0.0.1',()=>console.log('Avante Lab em '+ORIGEM+'/dashboard  (deixe esta janela aberta)'));
