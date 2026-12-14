// Confere o contraste (WCAG AA) de todos os pares de cor da paleta. Uso: node servidor/contraste.js
const fs=require('fs'),path=require('path');const css=fs.readFileSync(path.join(__dirname,'../app/assets/paleta-avante.css'),'utf8');
const ler=t=>Object.fromEntries([...t.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map(m=>[m[1],m[2]]));
const [c,e]=css.split('.paleta-avante.escuro'),claro=ler(c),escuro={...claro,...ler(e)};
const L=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const K=(a,b)=>{a=L(a);b=L(b);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
const pares=[];for(const f of ['fundo','cartao','recuo','campo','passar','selecao'])for(const t of ['texto','texto-2','link'])pares.push([t,f,4.5]);
for(const t of ['menu-texto','menu-texto-2'])for(const f of ['menu','menu-passar','menu-desenho','pdv'])pares.push([t,f,4.5]);
pares.push(['menu-ativo-texto','menu-ativo',4.5],['acao-texto','acao',4.5],['acao-texto','acao-passar',4.5],['acao-texto','acao-apertar',4.5],['desligado-texto','desligado',3]);
for(const s of ['sucesso','aviso','erro','info','neutro'])pares.push([s,s+'-fundo',4.5],[s,'cartao',4.5]);
for(const s of ['sucesso','aviso','erro','info'])pares.push(['solido-texto',s+'-solido',4.5]);
pares.push(['linha-campo','campo',3],['linha-campo','cartao',3],['foco','cartao',3],['foco','fundo',3]);
let ruim=0;for(const [n,p] of [['claro',claro],['escuro',escuro]]){let min=99,q;for(const [t,f,m] of pares){const k=K(p['cor-'+t],p['cor-'+f]);if(k<m){ruim++;console.log('FALHA',n,t,'em',f,k.toFixed(2),'minimo',m)}if(m===4.5&&k<min){min=k;q=t+' em '+f}}console.log(n,pares.length+' pares, menor texto',min.toFixed(2),q,'| texto/cartao',K(p['cor-texto'],p['cor-cartao']).toFixed(1),'| menu',K(p['cor-menu-texto'],p['cor-menu']).toFixed(1),'| botao',K(p['cor-acao-texto'],p['cor-acao']).toFixed(1))}
process.exit(ruim?1:0);
