/* Private operational inbox. Polling is read-only; the server authorizes every snapshot. */
window.AERP_NOTIFICATIONS = function (ui) {
    'use strict';
    const {workspace,modal,state, api, el, button, icon, money, openAction} = ui;
    const shown=new Set();
    const dismissWelcome=()=>{const own=welcome;if(!own)return;welcome=null;own.dialog.dataset.dirty='0';own.dialog.close();own.dialog.remove();};
    let host=null, trigger=null, popup=null, list=null, status=null, mark=null, badge=null, count=null, feedback=null;
    let hoverTimer=null,pinned=false,suppressFocus=false;let pageReady=false,announced=false,welcome=null;let epoch=0, read=null, pending=null, writing=false, data=null, staged=null, loadedAt=0,retryAt=0,failures=0, signature='',cleanup=()=>{},stopAuto=()=>{};
    const receiptSeen=new Map();
    let receiptReady=false,receiptBanner=null,receiptTimer=null;
    function clearReceipt(){
        clearTimeout(receiptTimer);
        if(receiptBanner){receiptBanner.remove();receiptBanner=null;}
    }
    function showReceipts(items){
        if(!Array.isArray(items)||items.length>10)return;
        const now=Date.now(),newItems=[];
        for(const [key,seen] of receiptSeen)if(now-seen>240000)receiptSeen.delete(key);
        for(const item of items){
            if(typeof item?.key!=='string'||!/^[a-f0-9]{64}$/.test(item.key)||!Number.isSafeInteger(item.amount_cents)||item.amount_cents<1||receiptSeen.has(item.key))continue;
            receiptSeen.set(item.key,now);
            newItems.push(item.amount_cents);
        }
        const fresh=receiptReady;receiptReady=true;
        if(!fresh||!newItems.length||document.hidden||workspace==='pdv')return;
        clearReceipt();
        receiptBanner=el('div',{class:'aerp-gateway-receipt',role:'status',popover:'manual'},el('span',{class:'aerp-gateway-receipt-icon','aria-hidden':'true'},icon('check')),el('div',{},el('span',{},newItems.length===1?'Pagamento confirmado no gateway':newItems.length+' pagamentos confirmados no gateway'),el('strong',{},money(newItems.reduce((total,value)=>total+value,0)))));
        host.append(receiptBanner);
        try {
            if(typeof receiptBanner.showPopover==='function')receiptBanner.showPopover();
            else receiptBanner.removeAttribute('popover');
        }catch(_){receiptBanner.removeAttribute('popover');}
        receiptTimer=setTimeout(clearReceipt,6500);
    }
    const labels={income_today:'Ver valores a receber',expense_today:'Ver contas a pagar',stock_low:'Ver produtos',income_overdue:'Ver valores a receber',expense_overdue:'Ver contas a pagar',cash_shift_due:'Ver turnos de caixa',stock_review:'Conferir contagens',pix_review:'Conferir Pix'};
    const symbols={income_today:'reports',expense_today:'bank',stock_low:'stock',income_overdue:'reports',expense_overdue:'bank',cash_shift_due:'cash',stock_review:'check',pix_review:'cash'};
    const close=(focus=false)=>{clearTimeout(hoverTimer);pinned=false;if(!popup)return;popup.hidden=true;trigger.setAttribute('aria-expanded','false');if(staged){data=staged;staged=null;draw();}if(focus){suppressFocus=true;trigger.focus();queueMicrotask(()=>suppressFocus=false);}};
    function dispose(){clearTimeout(hoverTimer);pinned=false;clearReceipt();receiptReady=false;dismissWelcome();pageReady=false;announced=false;++epoch;read?.abort();read=null;stopAuto();stopAuto=()=>{};cleanup();cleanup=()=>{};host?.remove();host=popup=trigger=null;data=staged=null;pending=null;loadedAt=retryAt=failures=0;signature='';writing=false;}
    const valid=(generation,company)=>generation===epoch&&host?.isConnected&&state.session?.company?.id===company;
    function draw(animate=false){
        if(!host)return;
        host.classList.toggle('has-snapshot',Boolean(data));
        const unread=data?.unread||0;trigger.classList.toggle('has-pending',Boolean(data?.items?.length||data?.automation_pending||data?.radar_signals?.length));trigger.classList.toggle('is-unknown',!data);
        badge.textContent=String(unread);badge.hidden=!unread;
        trigger.setAttribute('aria-label',data?'Radar · '+(data.items.length||data.automation_pending||data.radar_signals?.length?'há pendências':'tudo em dia'):'Radar · consultando');
        mark.hidden=!data?.items?.length||!unread;mark.disabled=writing;
        const pendingCount=(data?.items?.length||0)+(data?.automation_pending||0)+(data?.radar_signals?.length||0);count.textContent=pendingCount?pendingCount+' '+(pendingCount===1?'pendência':'pendências'):'Tudo em dia';
        popup.dataset.signal=!data?'unknown':pendingCount?'attention':'clear';
        if(!data)return;
        const next=JSON.stringify([data.items,data.radar_signals||[],data.automation_pending||0]);
        if(signature!==next){signature=next;list.replaceChildren(...data.items.map(item=>el('article',{class:'aerp-notice is-'+item.tone+(item.read?' is-read':'')},
            el('span',{class:'aerp-notice-symbol','aria-hidden':true},icon(symbols[item.type])),
            el('div',{class:'aerp-notice-copy'},el('div',{class:'aerp-notice-heading'},el('h3',{},item.title),!item.read?el('span',{class:'aerp-notice-new'},'Novo'):null),
                el('p',{},item.description),Number.isSafeInteger(item.amount_cents)?el('strong',{class:'aerp-notice-amount'},money(item.amount_cents)):null,Object.hasOwn(labels,item.action)?button([labels[item.action],icon('next')],()=>{close();return openAction(item.action);},'aerp-notice-link'):null))));
        for(const signal of data.radar_signals||[])list.append(el('article',{class:'aerp-notice is-danger'},el('div',{class:'aerp-notice-copy'},el('h3',{},signal.title),el('p',{},signal.description),button([signal.id==='documents'?'Revisar arquivos':'Abrir produção',icon('next')],()=>{close();return ui.navigate(signal.id==='documents'?'settings':'production');},'aerp-notice-link'))));
        if(!data.items.length&&!data.radar_signals?.length)list.append(el('div',{class:'aerp-notifications-empty'},el('span',{'aria-hidden':true},icon(data.automation_pending?'radar':'check')),el('strong',{},data.automation_pending?'Rotinas aguardando revisão':'Nenhum sinal de atenção'),el('p',{},data.automation_pending?'Abra o Radar para conferir os próximos passos.':'Nenhuma pendência nesta consulta.')));
        if(animate&&!popup.hidden)window.AERP_MOTION?.stagger?.(list.querySelectorAll('.aerp-notice'));
        }
        const time=new Date(data.generated_at);
        status.textContent=Number.isNaN(time.getTime())?'Atualização automática':'Atualização automática · '+time.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'Etc/GMT+3'});
    }
    function presentWelcome(ready=false){
        pageReady=pageReady||ready;
        const summary=data?.entry_summary;
        const key=data?.entry_summary_key;
        if(workspace==='pdv'||state.view==='onboarding'||!pageReady||announced||!summary||!host?.isConnected||state.session?.preferences?.due_summary===false||document.querySelector('dialog[open]'))return;
        if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key))return;
        // Opaque, non-authorizing marker only: no balances, user IDs or company names in storage.
        const storageKey='avante:summary:'+key;
        try{if(sessionStorage.getItem(storageKey)){announced=true;return;}}catch(_){}
        if(shown.has(key)){announced=true;return;}
        for(const direction of ['income','expense']){
            if(!summary[direction]||['amount_cents','today_cents','overdue_cents'].some(key=>!Number.isSafeInteger(summary[direction][key])||summary[direction][key]<0))return;
        }
        const target=document.getElementById('aerp-main');if(!target)return;
        const rows=['income','expense'].map(direction=>{
            const value=summary[direction];
            return button([
                el('span',{class:'aerp-welcome-symbol','aria-hidden':'true'},icon('arrow')),
                el('span',{class:'aerp-welcome-total'},el('small',{},direction==='income'?'A receber':'A pagar'),el('strong',{},money(value.amount_cents))),
                el('span',{class:'aerp-welcome-dates'},el('span',{},'Hoje ',el('b',{},money(value.today_cents))),el('span',{class:value.overdue_cents?'is-overdue':''},'Em atraso ',el('b',{},money(value.overdue_cents))))
            ],()=>{const own=welcome;own.dialog.addEventListener('close',()=>openAction(direction+'_today'),{once:true});return own.close();},'aerp-welcome-amount tone-'+direction,{'aria-label':(direction==='income'?'A receber':'A pagar')+' em aberto: '+money(value.amount_cents)+'. Hoje: '+money(value.today_cents)+'. Em atraso: '+money(value.overdue_cents)+'. Ver títulos.'});
        });
        const content=el('div',{class:'aerp-due-popup'},el('p',{class:'aerp-due-company'},state.session.company.name),el('div',{class:'aerp-welcome-values'},rows));
        welcome=modal('Hoje na sua empresa',content);welcome.dialog.classList.add('aerp-due-dialog');
        content.append(el('div',{class:'aerp-form-actions'},button('Continuar',()=>welcome?.close(),'is-primary')));
        welcome.dialog.addEventListener('close',()=>{welcome=null;},{once:true});announced=true;shown.add(key);
        try{for(let i=sessionStorage.length-1;i>=0;i--){const name=sessionStorage.key(i);if(name?.startsWith('avante:summary:')&&Number(sessionStorage.getItem(name))<Date.now()-86400000)sessionStorage.removeItem(name);}sessionStorage.setItem(storageKey,String(Date.now()));}catch(_){}
    }
    async function load(background=false){
        if(pending)return pending;
        if(!host||writing||Date.now()<retryAt)return;
        const current=epoch,company=state.session?.company?.id;
        read=new AbortController();const own=read;let timedOut=false;const timeout=setTimeout(()=>{timedOut=true;own.abort();},12000);if(!data){status.textContent='Consultando avisos…';list.setAttribute('aria-busy','true');}
        const task=(async()=>{
            try{
                const result=await api('notifications','GET',undefined,false,{signal:own.signal});
                if(!valid(current,company))return;
                // Keep navigation to a fixed local allowlist even if a response is malformed.
                if(!result||!Array.isArray(result.items)||result.items.length>8||new Set(result.items.map(item=>item?.type)).size!==result.items.length||result.items.some(item=>!item||!Object.hasOwn(labels,item.action)||item.type!==item.action||!['warning','danger','info'].includes(item.tone)||typeof item.title!=='string'||item.title.length>120||typeof item.description!=='string'||item.description.length>300||typeof item.read!=='boolean'||typeof item.has_more!=='boolean'||!Number.isInteger(item.count)||item.count<1||item.count>10000000||typeof item.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(item.fingerprint)||(item.amount_cents!==undefined&&(!Number.isSafeInteger(item.amount_cents)||item.amount_cents<0)))||result.unread!==result.items.filter(item=>!item.read).length||typeof result.generated_at!=='string'||!Number.isFinite(Date.parse(result.generated_at)))throw new Error('Avisos indisponíveis.');
                if(result.radar_signals!==undefined&&(!Array.isArray(result.radar_signals)||result.radar_signals.length>2||result.radar_signals.some(s=>!['documents','production'].includes(s?.id)||typeof s.title!=='string'||s.title.length>100||typeof s.description!=='string'||s.description.length>200||s.tone!=='danger')))throw new Error('Sinais do Radar indisponíveis.');
                if(result.automation_pending!==undefined&&(!Number.isSafeInteger(result.automation_pending)||result.automation_pending<0||result.automation_pending>10000000))throw new Error('Sinais do Radar indisponíveis.');
                loadedAt=Date.now();failures=retryAt=0;showReceipts(result.gateway_receipts||[]);
                // Do not remove the focused/hovered action while somebody is reading it.
                if(data&&JSON.stringify([result.items,result.radar_signals||[],result.automation_pending||0])!==signature&&!popup.hidden&&(popup.contains(document.activeElement)||popup.matches(':hover'))){staged=result;status.textContent='Novos dados serão exibidos ao reabrir.';}
                else{data=result;staged=null;draw(!background);presentWelcome();}
            }catch(error){
                if(error.name==='AbortError'&&!timedOut||!valid(current,company))return;
                failures=Math.min(failures+1,4);retryAt=Date.now()+Math.max(error.retryAfter||0,Math.min(600000,30000*2**failures));
                staged=null;data=null;signature='';loadedAt=0;popup.dataset.signal='unknown';host.classList.remove('has-snapshot');trigger.classList.add('is-unknown');trigger.classList.remove('has-pending');badge.hidden=true;mark.hidden=true;count.textContent='Consulta indisponível';trigger.setAttribute('aria-label','Avisos · consulta indisponível');
                list.replaceChildren(el('div',{class:'aerp-notifications-error'},icon('bell'),el('strong',{},'Não foi possível consultar agora'),el('p',{},'A conexão será verificada automaticamente.')));
                status.textContent='Consulta indisponível. Tentaremos novamente.';if(background){if(timedOut)throw new Error('Consulta indisponível.');throw error;}
            }finally{clearTimeout(timeout);if(valid(current,company)){list.removeAttribute('aria-busy');if(read===own)read=null;pending=null;}}
        })();pending=task;return task;
    }
    async function markRead(){
        if(writing||pending||!data?.unread)return;
        const current=epoch,company=state.session?.company?.id,items=data.items.filter(item=>!item.read).map(({type,fingerprint})=>({type,fingerprint}));
        writing=true;mark.disabled=true;feedback.textContent=status.textContent='Registrando leitura…';
        try{
            await api('notifications/read','POST',{items});
            if(!valid(current,company))return;
            staged=null;data.items.forEach(item=>{if(items.some(seen=>seen.type===item.type&&seen.fingerprint===item.fingerprint))item.read=true;});data.unread=0;draw();feedback.textContent=status.textContent='Avisos marcados como lidos. As pendências continuam visíveis.';
        }catch(error){if(valid(current,company)){feedback.textContent=status.textContent=error.status===409?'Os avisos mudaram. Consultando novamente…':'Não foi possível registrar a leitura. Você pode tentar novamente.';if(error.status===409)loadedAt=0;}}
        finally{if(valid(current,company)){writing=false;mark.disabled=false;if(!loadedAt)load();}}
    }
    function attach(parent){
        dispose();if(!state.session?.company||state.session.workspace?.setup_required)return;
        badge=el('span',{class:'aerp-notifications-badge',hidden:true,'aria-hidden':true});
        const openPopup=(focus=false)=>{clearTimeout(hoverTimer);if(!popup)return;if(staged){data=staged;staged=null;draw();}const fresh=popup.hidden;popup.hidden=false;trigger.setAttribute('aria-expanded','true');if(focus)popup.querySelector('h2').focus({preventScroll:true});if(fresh)window.AERP_MOTION?.popover(popup);if(!loadedAt||Date.now()-loadedAt>=60000)load();};
        trigger=button([el('span',{class:'aerp-radar-mini','aria-hidden':'true'},el('i'),el('b'),el('em')),badge],()=>{if(!popup.hidden&&pinned){close();return;}pinned=true;openPopup(true);},'aerp-icon-button aerp-notifications-trigger aerp-radar-trigger is-unknown',{'aria-label':'Abrir Radar','aria-expanded':'false','aria-controls':'aerp-notifications-panel','aria-haspopup':'dialog'});
        status=el('p',{class:'aerp-notifications-status'},'Consultando avisos…');feedback=el('span',{class:'aerp-notifications-feedback',role:'status','aria-live':'polite'});list=el('div',{class:'aerp-notifications-list'});count=el('span',{class:'aerp-notifications-count'},'Consultando');
        mark=button('Marcar como lidos',markRead,'is-small',{hidden:true});
        popup=el('section',{id:'aerp-notifications-panel',class:'aerp-notifications-panel aerp-radar-popover aerp-glass-popover',role:'dialog','aria-labelledby':'aerp-notifications-title',hidden:true},
            el('header',{class:'aerp-notifications-head'},el('span',{class:'aerp-notifications-heading-symbol','aria-hidden':true},el('span',{class:'aerp-radar-mini','aria-hidden':'true'},el('i'),el('b'))),el('div',{},el('h2',{id:'aerp-notifications-title',tabindex:'-1'},'Radar'),el('small',{},'Monitoramento da empresa')),button(icon('close'),()=>close(true),'aerp-icon-button',{'aria-label':'Fechar avisos'})),
            el('div',{class:'aerp-notifications-context'},count,el('span',{},'Empresa atual')),list,el('footer',{},el('span',{class:'aerp-notifications-live','aria-hidden':true}),status,mark,button([icon('expand'),'Ir para o Radar'],()=>{close();return ui.navigate('radar');},'is-small'),feedback));
        host=el('div',{class:'aerp-notifications'},trigger,popup);parent.insertBefore(host,parent.querySelector('.aerp-user'));
        const hover=event=>{if(event.pointerType==='mouse')openPopup();};const leave=()=>{if(!pinned&&!host.contains(document.activeElement))hoverTimer=setTimeout(()=>close(),220);};host.addEventListener('pointerenter',hover);host.addEventListener('pointerleave',leave);trigger.addEventListener('focus',()=>{if(!suppressFocus)openPopup();});
        const outside=event=>{if(host&&!host.contains(event.target))close();};
        const keyboard=event=>{if(event.key==='Escape'&&popup&&!popup.hidden){event.preventDefault();event.stopPropagation();close(true);}};
        const focusout=event=>{if(host&&event.relatedTarget&&!host.contains(event.relatedTarget))close();};
        const afterDialog=()=>queueMicrotask(()=>presentWelcome());
        const visibility=()=>{host?.classList.toggle('is-suspended',document.hidden);if(document.hidden)clearReceipt();};
        document.addEventListener('visibilitychange',visibility);
        document.addEventListener('close',afterDialog,true);
        document.addEventListener('pointerdown',outside);document.addEventListener('keydown',keyboard);host.addEventListener('focusout',focusout);
        cleanup=()=>{document.removeEventListener('visibilitychange',visibility);document.removeEventListener('close',afterDialog,true);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',keyboard);host?.removeEventListener('focusout',focusout);};
        const generation=epoch,company=state.session.company.id;
        stopAuto=ui.autoRead?.(()=>load(true),{valid:()=>valid(generation,company),ready:()=>!pending&&!writing,interval:workspace==='erp'&&ui.can?.('finance_read')?30000:60000,changes:true})||(()=>{});
        load();
    }
    const resume=parent=>{if(parent&&!host?.isConnected)attach(parent);};
    return {attach,dispose,presentWelcome,resume,openAction};
};
