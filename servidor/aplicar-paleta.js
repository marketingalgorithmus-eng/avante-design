// Troca as cores fixas dos estilos originais pelas variáveis da paleta e remove os degradês.
// Parte sempre de versoes/01-original, então pode rodar quantas vezes precisar. Uso: node servidor/aplicar-paleta.js
'use strict';
const fs=require('fs'),path=require('path');const DE=path.join(__dirname,'../versoes/01-original/assets'),PARA=path.join(__dirname,'../app/assets');
const FORA=new Set(['design-tokens.css','meu-design.css','paleta-avante.css','receipt.css']);
const conta={cores:0,degrades:0};
const num=(v,m)=>/%$/.test(v)?parseFloat(v)/100*m:parseFloat(v);
function cor(t){t=t.toLowerCase();
  if(t==='white')return[255,255,255,1];if(t==='black')return[0,0,0,1];
  if(t[0]==='#'){let h=t.slice(1);if(h.length<5)h=[...h].map(c=>c+c).join('');return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).concat(h.length===8?parseInt(h.slice(6),16)/255:1);}
  const p=t.replace(/^\w+\(|\)$/g,'').split(/[\s,/]+/).filter(Boolean);if(p.length<3||p.some(x=>isNaN(parseFloat(x))))return null;const a=p[3]===undefined?1:num(p[3],1);
  if(/^rgb/.test(t))return[num(p[0],255),num(p[1],255),num(p[2],255),a];
  const h=parseFloat(p[0]),s=parseFloat(p[1])/100,l=parseFloat(p[2])/100,f=n=>{const k=(n+h/30)%12;return 255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)));};return[f(0),f(8),f(4),a];}
const lin=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};
function papel(tipo,[r,g,b,a],escuro){
  const L=.2126*lin(r)+.7152*lin(g)+.0722*lin(b),mx=Math.max(r,g,b),mn=Math.min(r,g,b),c=(mx-mn)/255;
  let h=0;if(c)h=mx===r?((g-b)/(mx-mn)*60+360)%360:mx===g?(b-r)/(mx-mn)*60+120:(r-g)/(mx-mn)*60+240;
  const fam=c<.035?'n':h<18||h>335?'erro':h<66?'aviso':h<190?'sucesso':h<236?'azul':'info';const claroNeutro=fam==='n'||(fam==='azul'&&c<(L>.7?.07:.2))||(fam==='info'&&c<.05)||(fam==='aviso'&&c<.05)||(fam==='sucesso'&&c<.035);
  const st=f=>f==='azul'?'acao':f;
  if(a<.95){if(tipo==='fundo'&&!escuro&&a>=.6&&L>.85)return['cartao',a];return null;}
  if(tipo==='fundo'){
    if(!escuro){if(L>.72)return[claroNeutro?(L>.96?'cartao':L>.8?'recuo':'neutro-fundo'):fam==='azul'?'selecao':fam+'-fundo'];
      if(L>.35)return claroNeutro?['linha']:null;if(claroNeutro)return[L>.06?'texto-2':'menu'];if(L<.035&&(fam==='azul'||fam==='info'))return['menu'];return[fam==='azul'?'acao':fam+'-solido'];}
    if(L<.012)return['fundo'];if(L<.1)return[claroNeutro?(L<.026?'cartao':'recuo'):fam==='azul'?'selecao':fam+'-fundo'];if(L>.6&&claroNeutro)return['cartao'];return[claroNeutro?'recuo':fam==='azul'?'acao':fam+'-solido'];}
  if(tipo==='texto'){
    if(!escuro){if(L>.6)return null;if(claroNeutro||(L<.02&&fam!=='erro'))return[L<.045?'texto':'texto-2'];return[fam==='azul'?'link':fam];}
    if(L<.06)return['acao-texto'];if(claroNeutro)return[L>.55?'texto':'texto-2'];return[fam==='azul'?'link':fam];}
  if(tipo==='linha'){
    if(claroNeutro||(!escuro&&L>.6&&fam==='azul'))return[escuro?(L<.14?'linha':'linha-campo'):(L>.5?'linha':'linha-campo')];
    if(!escuro&&L>.6)return['linha'];if(escuro&&L<.1)return['linha'];return[st(fam)];}
  return null;}
// O verde da marca antiga só fica onde significa algo (pago, entrada, sucesso). No resto vira neutro ou azul.
const VERDE_COM_SENTIDO=/success|income|positive|credit|paid|settled|is-ok|ready|complete|done|confirmed|balanced|saving|connected|received|gain|finished|approved|won\b/i;
const ESCOLHIDO=/active|selected|pressed|checked|focus|hover|current|is-on/i;
let SELETOR='';
function semVerde(p){if(!p||!p[0].startsWith('sucesso')||VERDE_COM_SENTIDO.test(SELETOR))return p;const on=ESCOLHIDO.test(SELETOR),t=p[0];
  const novo=t==='sucesso-fundo'?(on?'selecao':'recuo'):t==='sucesso-solido'?'acao':TIPO==='linha'?(on?'acao':'linha'):on?'link':'texto-2';return[novo,p[1]];}
let TIPO='';
const COR=/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\([^()]*\)|(?<![\w-])(?:white|black)(?![\w-])/gi;
const ESPECIAIS={'#355c83':'var(--cor-menu)','#3768a6':'var(--cor-acao)','#102760':'var(--cor-pdv)'};
const troca=(v,tipo,esc)=>v.replace(COR,t=>{const e=ESPECIAIS[t.toLowerCase()];if(e&&tipo!=='sombra'){conta.cores++;return e;}const c=cor(t);if(!c)return t;TIPO=tipo;const p=semVerde(papel(tipo,c,esc));if(!p)return t;conta.cores++;return p[1]?`color-mix(in srgb,var(--cor-${p[0]}) ${Math.round(p[1]*100)}%,transparent)`:`var(--cor-${p[0]})`;});
const tipoDe=(p,v)=>/^(background|--[\w-]*(bg|surface|card|canvas|soft|background))/.test(p)?'fundo':/^(color|fill|stroke|caret-color|-webkit-text-fill-color|accent-color|--[\w-]*(text|ink|muted|color))/.test(p)?'texto':/^(border|outline|column-rule|text-decoration|--[\w-]*(line|border))/.test(p)?'linha':/shadow|filter/.test(p)?'sombra':'';
// Separa por vírgula fora de parênteses.
const partes=v=>{const o=[];let n=0,i=0;[...v].forEach((c,k)=>{if(c==='(')n++;if(c===')')n--;if(c===','&&!n){o.push(v.slice(i,k));i=k+1;}});o.push(v.slice(i));return o;};
// Tira as misturas color-mix(...) inteiras, com parênteses internos.
const semMistura=v=>{let o='',i=0;while(i<v.length){if(v.startsWith('color-mix(',i)){let n=0;do{if(v[i]==='(')n++;if(v[i]===')')n--;i++;}while(n&&i<v.length||v[i-1]!==')');continue;}o+=v[i++];}return o;};
function degrade(v,esc){ // cor sólida que fica no lugar do degradê
  if(/var\(--av-card/.test(v))return'var(--av-card)';
  if(/color-mix/.test(v))v=semMistura(v);
  for(const m of v.matchAll(COR)){const c=cor(m[0]);if(!c||c[3]<.7)continue;const t=troca(m[0],'fundo',esc);return t;}
  const x=/var\(--[\w-]+\)/.exec(v);return x?x[0]:null;}
function declaracao(p,v,esc){
  const imp=/\s*!important\s*$/.test(v)?'!important':'';const corpo=v.replace(/\s*!important\s*$/,'');
  if(/gradient\(/.test(corpo)&&!/mask/.test(p)){
    const desenho=/conic-gradient/.test(corpo)||/transparent\s+(4[5-9]|5\d)%/.test(corpo); // anel de progresso e setinhas: cortes secos, não é degradê visível
    if(!desenho){conta.degrades++;
      if(p==='border-image')return'border-image:none'+imp;
      const c=degrade(corpo,esc),resto=partes(corpo).filter(x=>!/gradient\(/.test(x)&&/url\(/.test(x)).map(x=>x.trim());
      if(p==='background-image')return'background-image:'+(resto.join(',')||'none')+imp+(c&&!resto.length?';background-color:'+c+imp:'');
      if(p==='background')return'background:'+(resto.join(',')+' '+(c||(resto.length?'':'transparent'))).trim()+imp;
      return p+':'+(c||'transparent')+imp;}
    return p+':'+troca(corpo,'fundo',esc)+imp;}
  const t=tipoDe(p,corpo);return p+':'+(t&&t!=='sombra'?troca(corpo,t,esc):corpo)+imp;}
function estilo(css){let out='',buf='',pilha=[],n=0,q='';
  const fecha=()=>{const m=/^(\s*(?:\/\*[\s\S]*?\*\/\s*)*)([\w-]+)\s*:([\s\S]*)$/.exec(buf);if(m&&pilha.length&&!pilha[pilha.length-1].startsWith('@font')){SELETOR=pilha[pilha.length-1];const esc=pilha.some(s=>/theme=["']?dark/.test(s)&&!/:not\([^)]*dark/.test(s));out+=m[1]+declaracao(m[2].toLowerCase().startsWith('--')?m[2]:m[2].toLowerCase(),m[3].trim(),esc);}else out+=buf;buf='';};
  for(let i=0;i<css.length;i++){const c=css[i];
    if(!q&&c==='/'&&css[i+1]==='*'){const j=css.indexOf('*/',i+2);buf+=css.slice(i,j+2);i=j+1;continue;}
    if(q){if(c===q&&css[i-1]!=='\\')q='';buf+=c;continue;}if(c==='"'||c==="'"){q=c;buf+=c;continue;}
    if(c==='(')n++;if(c===')')n--;
    if(!n&&c==='{'){pilha.push(buf.replace(/\/\*[\s\S]*?\*\//g,'').trim());out+=buf+c;buf='';continue;}
    if(!n&&c===';'){fecha();out+=c;continue;}if(!n&&c==='}'){fecha();out+=c;pilha.pop();continue;}buf+=c;}
  return out+buf;}
for(const f of fs.readdirSync(DE).filter(f=>f.endsWith('.css')&&!FORA.has(f)))fs.writeFileSync(path.join(PARA,f),estilo(fs.readFileSync(path.join(DE,f),'utf8')));
console.log(conta);
