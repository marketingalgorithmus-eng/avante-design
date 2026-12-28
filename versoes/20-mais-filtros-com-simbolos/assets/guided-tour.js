/* First-use guidance is presentation only, scoped to member/company/role. */
window.AERP_GUIDED_TOUR=function(ui){
    'use strict';
    const {cfg,state,api,el,button,icon,can,feature}=ui,workspace=cfg.view==='pdv'?'pdv':'erp',reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let dialog=null,card=null,copy=null,stage=null,ring=null,steps=[],index=0,busy=false,moving=false,epoch=0,checked='',previousFocus=null,pointing=false;
    const scenario=()=>state.view==='onboarding'?'setup':workspace;
    const animations=new Set(),context=()=>state.session?.company&&state.session?.role?'guide_'+scenario()+'_'+state.session.role+'_v1':'';
    const motion=(node,frames,options)=>{if(reduced.matches||document.hidden||!node?.animate)return Promise.resolve();const a=node.animate(frames,options);animations.add(a);return a.finished.catch(()=>{}).finally(()=>{animations.delete(a);a.cancel();});};
    function cancel(){animations.forEach(a=>a.cancel());animations.clear();}
    function close(){++epoch;cancel();dialog?.close();dialog?.remove();dialog=null;card=null;pointing=false;busy=false;moving=false;const focus=document.querySelector('.aerp-pos-search input')||previousFocus;if(focus?.isConnected)focus.focus({preventScroll:true});}
    function dispose(){checked='';close();}
    const topic=(key,symbol,title,text,target,hint)=>({key,symbol,title,text,target,hint});
    function topics(){
        if(scenario()==='setup')return [
            topic('company','company','Sua empresa em poucos passos','Preencha a identificação e o endereço. Cada etapa é salva para você continuar de onde parou.','','Empresa e endereço'),
            topic('operation','bank','Prepare a operação','Escolha como começar o financeiro e o caixa. Depois, cadastre seus produtos e crie um acesso individual para cada pessoa.','','Equipe, financeiro e caixa'),
            topic('integration','check','Conecte quando estiver pronto','Revise a configuração antes de começar. As integrações de pagamento e emissão fiscal mostram seu estado e podem ser concluídas depois.','','Revisão da configuração')
        ];
        const shortcut=action=>state.session?.preferences?.shortcuts?.[action]||'Sem atalho';
        if(workspace==='pdv')return [
            topic('cash','cash','Comece pelo seu caixa','Abra o turno em Meu caixa e informe o dinheiro inicial. Suas movimentações e seu fechamento ficam ligados ao seu acesso.','[data-view="cash"]',shortcut('register')+' · Meu caixa'),
            topic('search','products','Encontre e leia os produtos','Leia o código de barras ou pesquise pelo nome e SKU. O carrinho aparece à direita e a busca volta ao foco após adicionar um item.','.aerp-pos-search, [data-view="pdv"]',shortcut('search')+' · Pesquisar'),
            topic('payment','card','Confira o total e receba','Selecione o método, informe o valor recebido e confira o troco. Uma venda em espera pode ser retomada antes do pagamento.','[data-view="pdv"]',shortcut('payment')+' · Pagamento'),
            topic('close','check','Encerre seu turno com a conferência','Em Meu caixa, compare o dinheiro contado com o esperado. Em Vendas, você encontra o histórico que seu perfil pode consultar.','[data-view="cash"]',shortcut('close_register')+' · Fechar caixa'),
            topic('account','keyboard','Escolha seus atalhos','Abra seu nome no canto superior para ajustar o perfil, os atalhos e a impressão. Cada conta tem suas próprias preferências.','.aerp-user-menu','Atalhos personalizados')
        ];
        const items=[];
        if(state.session.role==='owner'&&can('company_settings'))items.push(topic('setup','company','Prepare os dados da empresa','Escolha suas rotinas, identifique a empresa e prepare a operação. Dados fiscais e integrações podem ficar para depois.','[data-view="settings"]','Configuração em 4 etapas'));
        if(feature('catalog')&&can('product_read'))items.push(topic('products','products','Produtos e estoque no mesmo lugar',can('product_manage')?'Cadastre produtos e ajuste SKU, preço e disponibilidade direto na tabela. As contagens ficam dentro de Produtos.':'Consulte os produtos e as ações de estoque permitidas para seu perfil.','[data-nav-group="catalog"], [data-view="products"]','Busca e filtros'));
        if(can('team_manage'))items.push(topic('team','team','Um acesso para cada pessoa','Em Equipe, crie a conta de cada pessoa e escolha o perfil. O Caixa trabalha no PDV; a senha é definida pela própria pessoa.','[data-view="team"]','Contas individuais'));
        if(feature('finance')&&can('finance_read'))items.push(topic('finance','bank','Pagar, receber e conferir','Financeiro reúne contas a pagar, contas a receber e fluxo de caixa. A leitura indica se usa competência, vencimento ou baixa.','[data-nav-group="finances"]','Data-base sempre visível'));
        if(feature('reports')&&can('report_read'))items.push(topic('reports','reports','Abra o detalhe do resultado','Em Relatórios, escolha o período e o tipo de análise. PDF e Excel usam o escopo autorizado da consulta.','[data-nav-group="analysis"], [data-view="reports"]','Prévia e exportação'));
        if(!items.length)items.push(topic('account','customers','Use as tarefas do seu perfil','Os itens do menu mostram as áreas liberadas pela empresa. Seu perfil e suas preferências ficam no menu do seu nome.','.aerp-user-menu','Preferências pessoais'));
        return items;
    }
    function illustration(){
        const side=el('div',{class:'aerp-guide-mini-side'},...steps.map((s,i)=>el('i',{'data-mini':String(i)},icon(s.symbol))));
        const bars=el('div',{class:'aerp-guide-mini-bars'},...[0,1,2,3,4,5].map(i=>el('i',{class:'guide-bar-'+i})));
        return el('div',{class:'aerp-guide-board'},el('div',{class:'aerp-guide-mini-top'},el('strong',{},workspace==='pdv'?'Ponto de venda':'ERP-PDV')),el('div',{class:'aerp-guide-mini-body'},side,el('div',{class:'aerp-guide-mini-work'},el('div',{class:'aerp-guide-mini-cards'},el('i'),el('i'),el('i')),bars,el('div',{class:'aerp-guide-mini-rows'},el('i'),el('i'),el('i')))));
    }
    function measure(){
        if(!dialog||!pointing)return;const target=document.querySelector(steps[index].target);if(!target){ring.hidden=true;return;}
        const b=target.getBoundingClientRect();ring.hidden=!b.width||!b.height||b.bottom<0||b.top>innerHeight;
        if(!ring.hidden)Object.assign(ring.style,{left:Math.max(3,b.left-7)+'px',top:Math.max(3,b.top-7)+'px',width:Math.min(innerWidth-6,b.width+14)+'px',height:b.height+14+'px'});
    }
    async function change(next){
        if(moving||busy||!dialog)return;moving=true;const generation=epoch,direction=next>=index?1:-1;
        await motion(copy,[{opacity:1,transform:'none'},{opacity:0,transform:`translate3d(${-direction*28}px,-8px,0)`}],{duration:170,easing:'ease-in'});
        if(generation!==epoch||!dialog){moving=false;return;}index=next;pointing=false;ring.hidden=true;card.classList.remove('is-pointing');const s=steps[index];
        copy.replaceChildren(el('span',{class:'aerp-guide-eyebrow'},'PRIMEIROS PASSOS · '+(index+1)+' DE '+steps.length),el('h2',{id:'aerp-guide-title',tabindex:'-1'},s.title),el('p',{},s.text),el('span',{class:'aerp-guide-hint'},icon(s.symbol),s.hint));
        stage.querySelectorAll('[data-mini]').forEach((node,i)=>node.classList.toggle('is-active',i===index));
        stage.querySelectorAll('.aerp-guide-tile').forEach((tile,i)=>{tile.classList.toggle('is-set',i<=index);if(i===index)motion(tile,[{opacity:.2,transform:'translate3d(-70px,-65px,110px) rotate(24deg) scale(.7)'},{opacity:1,transform:'translate3d(3px,2px,0) rotate(-3deg)',offset:.82},{opacity:1,transform:'none'}],{duration:820,easing:'cubic-bezier(.18,.85,.25,1)'});});
        card.querySelector('[data-next]').textContent=index===steps.length-1?(scenario()==='setup'?'Configurar empresa':'Começar a usar'):'Próximo';card.querySelector('[data-prev]').disabled=index===0;
        card.querySelector('.aerp-guide-locate').hidden=!s.target;
        card.querySelector('.aerp-guide-dots').replaceChildren(...steps.map((_,i)=>el('i',{class:i<=index?'is-complete':''})));
        await motion(copy,[{opacity:0,transform:`translate3d(${direction*35}px,10px,0) scale(.985)`},{opacity:1,transform:'translate3d(0,-2px,0)',offset:.85},{opacity:1,transform:'none'}],{duration:460,easing:'cubic-bezier(.16,1,.3,1)'});
        if(generation!==epoch)return;copy.querySelector('h2')?.focus({preventScroll:true});moving=false;
    }
    async function finish(){
        if(busy||moving||!dialog)return;busy=true;const generation=epoch,screen=context(),buttons=[...dialog.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
        try{await api('screen-options','POST',{screen,hidden:['welcome'],per_page:25});if(generation!==epoch)return;checked=screen;close();}
        catch(error){if(generation!==epoch)return;busy=false;buttons.forEach(b=>b.disabled=false);card.querySelector('[data-prev]').disabled=index===0;dialog.querySelector('[data-error]').textContent=error.message;}
    }
    async function open(){
        if(dialog||state.busy||document.querySelector('dialog[open],.aerp-company-menu[open],.aerp-user-menu[open]')||!context()||(workspace==='erp'&&state.session.role==='cashier'))return;
        steps=topics();previousFocus=document.activeElement;index=0;
        copy=el('div',{class:'aerp-guide-copy'});stage=el('div',{class:'aerp-guide-stage','aria-hidden':'true'},illustration(),...steps.map((s,i)=>el('div',{class:'aerp-guide-tile guide-tile-'+i},icon(s.symbol))));
        const locate=button('Mostrar onde fica',()=>{if(moving)return;pointing=!pointing;card.classList.toggle('is-pointing',pointing);measure();},'aerp-guide-locate');
        const footer=el('div',{class:'aerp-guide-footer'},button('Depois',finish,'aerp-guide-later'),el('div',{class:'aerp-guide-dots'}),el('div',{},button('Voltar',()=>change(index-1),'aerp-guide-prev',{'data-prev':''}),button('Próximo',()=>index===steps.length-1?finish():change(index+1),'aerp-guide-next',{'data-next':''})));
        card=el('section',{class:'aerp-guide-card'},el('header',{},el('strong',{},workspace==='pdv'?'Ponto de venda':'Primeiros passos'),button('×',finish,'aerp-guide-close',{'aria-label':'Continuar depois'})),el('div',{class:'aerp-guide-body'},stage,el('div',{class:'aerp-guide-content'},copy,locate,el('p',{'data-error':'',role:'status',class:'aerp-guide-error'}))),footer);
        ring=el('div',{class:'aerp-guide-pointer',hidden:true,'aria-hidden':'true'});dialog=el('dialog',{class:'aerp-guide-dialog','aria-labelledby':'aerp-guide-title'},ring,card);document.getElementById('aerp-app').append(dialog);dialog.showModal();
        dialog.addEventListener('cancel',event=>{event.preventDefault();if(!busy&&!moving)finish();});dialog.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='ArrowRight'&&!moving&&!busy&&index<steps.length-1){event.preventDefault();change(index+1);}if(event.key==='ArrowLeft'&&!moving&&!busy&&index>0){event.preventDefault();change(index-1);}});
        await change(0);motion(card,[{opacity:0,transform:'translate3d(0,45px,0) scale(.93) rotateX(7deg)'},{opacity:1,transform:'translate3d(0,-3px,0) scale(1.004)',offset:.83},{opacity:1,transform:'none'}],{duration:650,easing:'cubic-bezier(.16,1,.3,1)'});
    }
    async function auto(){
        // Setup already guides each action. An automatic modal would interrupt the same task.
        if(state.view==='onboarding'||state.session?.workspace?.setup_required)return;
        const screen=context();if(!screen||screen===checked)return;checked=screen;const generation=epoch;
        try{const result=await api('screen-options?screen='+encodeURIComponent(screen));if(generation!==epoch||context()!==screen)return;if(!result.hidden.includes('welcome'))await open();}catch(_){/* Guidance cannot block authorized work. */}
    }
    window.addEventListener('resize',measure);window.addEventListener('scroll',measure,true);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});reduced.addEventListener('change',()=>{if(reduced.matches)cancel();});
    return {open,auto,dispose};
};
