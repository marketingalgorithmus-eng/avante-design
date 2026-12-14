// Monta a página e as respostas da cópia a partir da captura. Uso: node importar.js <pasta-da-captura>
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');const C=process.argv[2],APP=path.join(__dirname,'..','app');
const J=f=>JSON.parse(fs.readFileSync(path.join(C,f),'utf8'));
const pg=J('pagina.json'),erp=J('erp.json'),pdv=J('pdv.json');
const caps={};const put=(k,v)=>{if(v&&v.status<300&&!/undefined/.test(k)){const body=v.body;caps[k]={status:v.status,body,...(v.req?{req:v.req}:{})};}};
for(const [k,v] of Object.entries(erp))put(k,v);
for(const [k,v] of Object.entries(pdv.fechado))if(!/^GET bootstrap|^GET contacts/.test(k)||!caps[k])put(k,v);
for(const f of ['extra.json','extra2.json'])if(fs.existsSync(path.join(C,f)))for(const [k,v] of Object.entries(J(f)))put(k,v);
caps['LAB cash/aberto']={status:200,body:pdv.aberto['GET cash/session'].body};
// Nada de segredos do sistema real: chave de rascunhos e assinaturas são trocadas por valores locais.
const walk=o=>{if(o&&typeof o==='object')for(const k of Object.keys(o)){if(/^(pricing_snapshot|quote_reference|entry_summary_key)$/.test(k))o[k]=k+'-lab';else walk(o[k]);}};walk(caps);
const ctx=caps['GET pos/drafts/context'];if(ctx)ctx.body={scope:crypto.randomBytes(32).toString('hex'),key:crypto.randomBytes(32).toString('base64'),expires_at:4102444800};
// Imagem do produto
const im=/^data:([^;]+);base64,(.+)$/s.exec(fs.readFileSync(path.join(C,'img5.txt'),'utf8'));
if(im){fs.writeFileSync(path.join(__dirname,'imagem-5.bin'),Buffer.from(im[2],'base64'));fs.writeFileSync(path.join(__dirname,'imagens.json'),JSON.stringify({5:{file:'imagem-5.bin',type:im[1]}}));}
fs.writeFileSync(path.join(__dirname,'capturas.json'),JSON.stringify(caps,null,1));
const cfg={...pg.cfg,root:'__ORIGEM__/api/',nonce:'lab',logout:'__ORIGEM__/dashboard',view:'__VIEW__'};
const nover=s=>s.replace(/\?ver=[^"']*/g,'');
const scripts=pg.scripts.map(s=>s.src.split('/').pop()).filter(f=>fs.existsSync(path.join(APP,'assets',f)));
const html=`<!doctype html>
<html lang="pt-BR" data-avante-theme="light">
<head>
${pg.head.map(nover).join('\n').replaceAll('__ORIGEM__/assets/','/assets/')}
<!-- Suas mudanças de design ficam neste arquivo: ele é carregado por último. -->
<link rel="stylesheet" href="/assets/meu-design.css">
<script>${pg.inl[0].trim()}</script>
</head>
<body>
${pg.body.join('\n')}
<script>
/* Cópia de teste: o "hoje" fica parado no dia da captura, para os dados continuarem fazendo sentido. */
(()=>{const R=Date,dia=R.UTC(2026,11,12,23,45),ini=R.now(),agora=()=>dia+(R.now()-ini)%9e5;
window.Date=class extends R{constructor(...a){a.length?super(...a):super(agora());}static now(){return agora();}};})();
window.AERP=${JSON.stringify(cfg)};
</script>
__PDV_SCRIPTS__
${scripts.map(f=>`<script src="/assets/${f}" defer></script>`).join('\n')}
</body>
</html>
`;
fs.writeFileSync(path.join(APP,'index.html'),html);
const css=path.join(APP,'assets','meu-design.css');if(!fs.existsSync(css))fs.writeFileSync(css,'/* Avante Lab: escreva aqui as mudanças de design. Vazio = idêntico ao Avante atual. */\n');
console.log('capturas',Object.keys(caps).length,'scripts',scripts.length);
