/* Avante: fixed commands, live server allowlist, per-user/company presentation. */
window.AERP_QUICK_CREATE = function (ui) {
    'use strict';
    const {state, api, el, button, input, icon, cue, formModal, toast, handlers, ready, openRecent, date} = ui;
    const cues = {
        product:['products','catalog'],service:['clock','catalog'],customer:['customers','people'],vendor:['vendors','buying'],
        quote:['note','brand'],sale:['receipt','brand'],payable:['moneyOut','outgoing'],receivable:['moneyIn','income'],receipt:['receipt','bank'],period_report:['reports','insight'],
        purchase:['purchases','buying'],catalog:['search','catalog'],recipes:['recipes','catalog'],banking:['link','bank'],titles:['orders','bank']
    };
    const groups=[['Vendas',['sale','quote']],['Financeiro',['payable','receivable','receipt']],['Cadastros e compras',['customer','product','service','vendor','purchase']]];
    let host, trigger, panel, sequence = 0, attached = false,  hoverOpen,hoverClose,homeEpoch=0,homeRead=null;
    let openedByHover=false;
    const known = id => id==='period_report'||Object.hasOwn(handlers, id);
    let cache=null,pending=null,cacheGeneration=0;
    const contextKey=()=>JSON.stringify([state.session?.company?.id,state.session?.user?.id,state.session?.role,state.session?.permissions,state.session?.features,state.session?.experience?.production_enabled]);
    function invalidate(){cache=null;pending=null;++cacheGeneration;}
    function close(focus = false) {
        clearTimeout(hoverOpen);clearTimeout(hoverClose);
        ++sequence;
        openedByHover=false;
        if (!panel) return;
        panel.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        if (focus && trigger.isConnected) trigger.focus();
    }
    function outside(event) { if (host && !event.composedPath().includes(host)) close(); }
    function keyboard(event) {
        if (!panel || panel.hidden) return;
        if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
        if (event.key === 'Tab') return;
        if (!host.contains(document.activeElement) || !['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const items = [...panel.querySelectorAll('[data-routine-item]:not(:disabled)')];
        if (!items.length) return;
        const index = items.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length-1 :
            index<0?(event.key==='ArrowUp'?items.length-1:0):(index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
        items[next].focus();
    }
    async function preference(force=false) {
        const key=contextKey();if(force)invalidate();
        if(cache?.key===key)return cache.value;
        if(pending?.key===key)return pending.promise;
        const generation=cacheGeneration;
        const promise=(async()=>{
            const pref=await api('screen-options?screen=quick_create');
            if(key!==contextKey()||generation!==cacheGeneration)throw new Error('Seu acesso mudou. Abra novamente.');
            if(!pref||!pref.fields||!Array.isArray(pref.hidden))throw new Error('Não foi possível carregar seus atalhos.');
            const fields=Object.fromEntries(Object.entries(pref.fields).filter(([id,label])=>known(id)&&typeof label==='string'&&label.length<=190));
            const value={...pref,fields,hidden:pref.hidden.filter(id=>Object.hasOwn(fields,id))};
            cache={key,value};return value;
        })();
        pending={key,promise};try{return await promise;}finally{if(pending?.promise===promise)pending=null;}
    }
    async function customize(reload=null) {
        const pref = await preference(true);
        if (!host?.isConnected || !ready()) return;
        close();
        const choices = Object.entries(pref.fields).map(([id,label]) => el('label',{class:'aerp-screen-choice'},input('quick_'+id,'1','checkbox',{checked:!pref.hidden.includes(id)}),el('span',{},label)));
        return formModal('Personalizar suas rotinas',[
            el('p',{class:'aerp-wide aerp-muted'},'Escolha até seis atalhos. A seleção vale para você nesta empresa.'),
            el('div',{class:'aerp-wide aerp-screen-choices'},choices),
        ], async values => {
            const hidden = Object.keys(pref.fields).filter(id => values['quick_'+id] !== '1');
            if (Object.keys(pref.fields).length-hidden.length > 6) throw new Error('Escolha até seis atalhos.');
            return api('screen-options','POST',{screen:'quick_create',hidden,per_page:25});
        },{refresh:false,submitLabel:'Salvar rotinas',success:'Rotinas atualizadas.',onSuccess:()=>{invalidate();reload?.();}});
    }
    function draw(pref) {
        const entry=(id,label)=>button([cue(...cues[id]),el('span',{},label),icon('next')],async () => {
                if (!ready()) return;
                // Cached presentation grants no authority; command endpoints revalidate membership and capabilities.
                const current = await preference();
                if (!host?.isConnected || !Object.hasOwn(current.fields,id)) { close(); throw new Error('Seu acesso mudou. Atualize a página.'); }
                if (!ready()) return;
                close();
                return handlers[id]();
            },'aerp-create-item',{'data-routine-item':''});
        panel.replaceChildren();
        for (const [label,ids] of groups) {
            const items=ids.filter(id=>Object.hasOwn(pref.fields,id));
            if(items.length)panel.append(el('section',{class:'aerp-create-group','aria-label':label},el('h3',{},label),items.map(id=>entry(id,pref.fields[id]))));
        }
        if (!panel.childElementCount) panel.append(el('p',{class:'aerp-create-empty'},'Nenhum cadastro disponível para seu acesso.'));
        window.AERP_MOTION?.stagger(panel.children,{step:42,duration:205});
    }
    async function load(){
        const ticket=++sequence;
        panel.replaceChildren(el('p',{class:'aerp-create-empty',role:'status'},'Carregando…'));
        try{
            const pref=await preference();
            if(ticket!==sequence||!host?.isConnected)return;
            draw(pref);
        }catch(error){
            if(ticket===sequence&&host?.isConnected)panel.replaceChildren(el('p',{class:'aerp-create-empty',role:'status'},error.message),button('Tentar novamente',load,'aerp-create-customize',{'data-routine-item':''}));
        }
    }
    async function toggle(focus=true) {
        clearTimeout(hoverOpen);clearTimeout(hoverClose);
        if (!panel.hidden) {
            if(focus&&openedByHover){openedByHover=false;panel.querySelector('[data-routine-item]')?.focus();return;}
            close();return;
        }
        if (!ready()) return;
        openedByHover=!focus;
        panel.hidden = false; trigger.setAttribute('aria-expanded','true');
        window.AERP_MOTION?.popover(panel);
        const ticket=sequence+1;
        await load();
        if(sequence===ticket&&!openedByHover&&panel&&!panel.hidden)panel.querySelector('[data-routine-item]')?.focus();
    }
    function attach(container) {
        dispose();
        if (!state.session?.company || state.session?.workspace?.setup_required) return;
        // Keep focus on the trigger while its read is in flight; generic async buttons disable themselves.
        trigger = button([icon('plus'),el('span',{},'Criar')],()=>{toggle().catch(error=>toast(error.message,true));},'aerp-create-trigger',{'aria-expanded':'false','aria-controls':'aerp-create-menu','aria-label':'Criar novo registro'});
        panel = el('div',{id:'aerp-create-menu',class:'aerp-create-menu',role:'region','aria-label':'Ações rápidas',hidden:true});
        host = el('div',{class:'aerp-quick-create'},trigger,panel);
        const hover=matchMedia('(hover:hover) and (pointer:fine)');
        host.addEventListener('pointerenter',event=>{clearTimeout(hoverClose);if(hover.matches&&event.pointerType==='mouse'&&panel.hidden)hoverOpen=setTimeout(()=>{if(panel?.hidden)toggle(false);},320);});
        host.addEventListener('pointerleave',()=>{clearTimeout(hoverOpen);if(openedByHover&&!host.contains(document.activeElement))hoverClose=setTimeout(()=>close(),220);});
        host.addEventListener('focusout',()=>setTimeout(()=>{if(host&&!host.contains(document.activeElement))close();},0));
        container.prepend(host);
        document.addEventListener('click',outside); document.addEventListener('keydown',keyboard);
        trigger.addEventListener('keydown',event => { if (event.key === 'ArrowDown' && panel.hidden) {event.preventDefault();toggle();} });
        attached = true;
    }
    function dispose() {
        close();
        clearHome();
        if (attached) {document.removeEventListener('click',outside);document.removeEventListener('keydown',keyboard);}
        attached = false; host?.remove(); host = null;
    }
    function clearHome(){++homeEpoch;homeRead?.abort();homeRead=null;}
    function home(recentCard=null,periodReport=null){
        clearHome();const generation=homeEpoch,company=state.session?.company?.id;
        if(!company||state.session?.workspace?.setup_required)return null;
        const routines=el('div',{class:'aerp-home-routines'}),recent=el('div',{class:'aerp-home-recent'}),status=el('p',{role:'status',class:'aerp-home-status'},'Carregando suas rotinas…');
        const recentSlot=el('div',{class:'aerp-home-recent-slot'},recent);
        const recentBlock=el('div',{class:'aerp-home-recent-block'},
            el('header',{},el('h3',{},'Últimas ações'),icon('clock')),recentSlot);
        if(recentCard)recentCard.append(recentBlock);
        const content=el('section',{class:'aerp-home-workspace'+(recentCard?' is-painel-shortcuts':''),'data-avante-enter':'','aria-label':'Atalhos rápidos'},
            el('div',{class:'aerp-home-routine-block'},el('header',{},el('h2',{},'Atalhos rápidos'),button([icon('settings'),'Personalizar'],()=>customize(load),'is-small')),routines),
            recentCard?null:recentBlock,status);
        const valid=()=>generation===homeEpoch&&company===state.session?.company?.id;
        async function load(){
            homeRead?.abort();homeRead=new AbortController();const signal=homeRead.signal;
            const result=await Promise.allSettled([preference(),api('activity/recent','GET',undefined,false,{signal})]);
            if(!valid()||signal.aborted)return;
            routines.replaceChildren();recent.replaceChildren();status.textContent='';
            if(recentCard&&ui.posAvailable())routines.append(button([cue('pdv','brand'),el('span',{},'Abrir PDV'),icon('next')],()=>valid()&&ready()?ui.openPos():null,'aerp-home-routine is-pos'));
            if(result[0].status==='fulfilled'){
                const pref=result[0].value;
                Object.entries(pref.fields).filter(([id])=>!pref.hidden.includes(id)&&(id!=='period_report'||periodReport)).slice(0,6).forEach(([id,label])=>routines.append(button([cue(...cues[id]),el('span',{},label),icon('next')],async()=>{
                    if(!valid()||!ready())return;const latest=await preference();if(!valid()||!ready())return;
                    if(!Object.hasOwn(latest.fields,id))throw new Error('Seu acesso mudou. Atualize a página.');
                    return id==='period_report'?periodReport():handlers[id]();
                },'aerp-home-routine')));
                if(!routines.children.length)routines.append(button([icon('plus'),'Escolher rotinas'],()=>customize(load),'is-small'));
            }else status.textContent='Não foi possível consultar suas rotinas.';
            const labels={product:'Produto',quote:'Orçamento',order:'Venda',title:'Título'};
            if(result[1].status==='fulfilled'){
                for(const item of (result[1].value.items||[]).slice(0,6)){
                    if(!Object.hasOwn(labels,item.type)||!Number.isSafeInteger(item.id)||item.id<1)continue;
                    recent.append(button([icon(item.type==='product'?'products':item.type==='title'?'cash':'receipt'),el('span',{},item.label,el('small',{},labels[item.type]+' #'+item.id+' · '+date(item.created_at))),icon('chevron')],()=>{if(valid()&&ready())return openRecent(item);},'aerp-home-recent-item'));
                }
                if(!recent.children.length)recent.append(el('p',{class:'aerp-home-empty'},'Nenhuma ação recente nesta empresa.'));
            }else status.textContent+=' Últimas ações indisponíveis.';
            recentSlot.replaceChildren(ui.progressiveList(recent,{initial:3,step:3,label:'ações recentes'}));
            if(status.textContent)status.append(button('Tentar novamente',load,'is-small'));
            window.AERP_MOTION?.stagger(routines.children,{step:58,duration:300});
        }
        load();return content;
    }
    return {attach,dispose,home,clearHome,invalidate};
};
