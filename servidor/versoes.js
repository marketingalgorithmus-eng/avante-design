// Versões do design: cada pasta em versoes/ guarda os arquivos de tela (html, css, js) daquele momento.
// Uso: node servidor/versoes.js guardar "nome"  |  voltar "pasta"  |  listar
'use strict';
const fs=require('fs'),path=require('path');const RAIZ=path.join(__dirname,'..'),APP=path.join(RAIZ,'app'),DIR=path.join(RAIZ,'versoes');
const textos=d=>fs.readdirSync(path.join(d,'assets')).filter(f=>/\.(css|js)$/.test(f)).map(f=>'assets/'+f).concat('index.html');
const listar=()=>fs.existsSync(DIR)?fs.readdirSync(DIR).filter(f=>fs.existsSync(path.join(DIR,f,'index.html'))).sort():[];
const existe=v=>listar().includes(v);
const igual=v=>{const a=textos(APP),b=textos(path.join(DIR,v));return a.length===b.length&&a.every(f=>fs.existsSync(path.join(DIR,v,f))&&fs.readFileSync(path.join(APP,f)).equals(fs.readFileSync(path.join(DIR,v,f))));};
function guardar(nome){
  const n=listar().reduce((m,v)=>Math.max(m,parseInt(v,10)||0),0)+1;
  const limpo=String(nome||'versao').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase().slice(0,40)||'versao';
  const v=String(n).padStart(2,'0')+'-'+limpo,d=path.join(DIR,v);fs.mkdirSync(path.join(d,'assets'),{recursive:true});
  for(const f of textos(APP))fs.copyFileSync(path.join(APP,f),path.join(d,f));return v;
}
function voltar(v){
  if(!existe(v))throw new Error('Versão não encontrada: '+v);
  const salva=listar().some(igual)?null:guardar('antes de voltar'); // nunca perde o que estava em uso
  const novos=new Set(textos(path.join(DIR,v)));
  for(const f of textos(APP))if(!novos.has(f))fs.unlinkSync(path.join(APP,f));
  for(const f of novos)fs.copyFileSync(path.join(DIR,v,f),path.join(APP,f));return{versao:v,salva};
}
module.exports={listar,guardar,voltar,existe,DIR};
if(require.main===module){const[,,a,b]=process.argv;console.log(a==='guardar'?guardar(b):a==='voltar'?voltar(b):listar().join('\n'));}
