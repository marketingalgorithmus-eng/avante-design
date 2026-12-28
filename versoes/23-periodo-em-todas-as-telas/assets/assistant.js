/* Session-scoped conversation and guided inventory tasks. Both require a server
 * review and a separate confirmation; model responses never commit changes. */
window.AERP_ASSISTANT=function(ui){
    'use strict';
    const {cfg,state,api,el,button,input,field,icon,money,cents,integer,can,feature,toast,refreshAfterMutation=()=>Promise.resolve(),openReport,isScanning=()=>false}=ui;
    const labels={'product.create':'Criar produto','product.update':'Alterar produto','stock.adjust':'Entrada ou saída','stock.set':'Corrigir contagem'};
    Object.assign(labels,{'cadastrar-produto':'Criar produto','alterar-produto':'Alterar produto','ajustar-estoque':'Entrada ou saída','definir-estoque':'Corrigir contagem'});
    let drawer=null,content=null,trigger=null,read=null,generation=0,pending=false,uncertain=false,style=null,animations=new Set();
    let providerConfigured=false,chatMode=false,sending=false,chatControl=null,sendControl=null,providerNote=null,chatThread=null,chatToken=null,currentPanel=null;
    let providerIssue='',statusUnavailable=false,localAvailable=false,diagnosticsAllowed=false,readTools=[],toolMenu=null,connectionControl=null;
    let activeThread=null,historyEnabled=false,approvalDock=null,approval=null,mood="idle";
    const mediaRequests=new Set(),mediaUrls=new Set();
    const ambience=new Set();let companionRun=0,lastPose=null;let chatExpires=0,motionPaused=false,hintsEnabled=true;
    let historyToken=null,conversationVersion=2,reportActions=false,indicatorGroups=[],researchAvailable=false,researchMode=false,researchControl=null;
    const configurationMessages={
        missing_url:'Defina AERP_ASSISTANT_V3_WORKER_URL na configuração protegida do ERP.',
        invalid_url:'O endereço configurado para o serviço é inválido.',
        invalid_path:'A configuração aponta para uma versão de conversa diferente.',
        missing_secret:'No ERP, mantenha AERP_ASSISTANT_V3_SHARED_SECRET. Na Cloudflare, o nome é AERP_V3_SHARED_SECRET.',
        invalid_secret:'A credencial V3 deve ter 64 caracteres hexadecimais minúsculos e ser diferente da V2. Confira os valores apenas nos servidores.'
    };
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const docked=matchMedia('(min-width: 1100px)');
    let layoutEvents=null,layoutRoot=null,divider=null,preferredWidth=440,closing=false;
    const principal=()=>Number.isSafeInteger(state.session?.user?.id)&&state.session.user.id>0&&Number.isSafeInteger(state.session?.company?.id)&&state.session.company.id>0?state.session.user.id+':'+state.session.company.id:null;
    const historyKey=()=>principal()?'avante:assistant:v3:'+principal():null;
    function hintPreference(value){try{const actor=principal();if(!actor)return true;const key='avante:assistant:hints:'+actor;if(value===undefined)return sessionStorage.getItem(key)!=='0';sessionStorage.setItem(key,value?'1':'0');}catch{}return true;}
    function savedHistory(value){
        try{
            const key=historyKey();if(!key)return null;
            // Discard the previous company-only reference. Tokens are encrypted
            // and server-bound; never migrate a reference to another principal.
            sessionStorage.removeItem('avante:assistant:v3:'+state.session.company.id);
            if(value===undefined)return sessionStorage.getItem(key);
            if(value===null)sessionStorage.removeItem(key);
            else sessionStorage.setItem(key,value);
        }catch{}
        return null;
    }
    function sizePanel(value=preferredWidth){
        const width=Math.round(Math.max(360,Math.min(Number.isFinite(value)?value:440,Math.min(640,innerWidth-680))));
        if(drawer){drawer.style.setProperty('--aerp-assistant-width',width+'px');divider?.setAttribute('aria-valuenow',String(width));divider?.setAttribute('aria-valuemax',String(Math.min(640,innerWidth-680)));}
        layoutRoot?.style.setProperty('--aerp-assistant-width',width+'px');return width;
    }
    function syncLayout(){
        if(!drawer)return;const focused=document.activeElement;sizePanel();
        const dock=docked.matches;layoutRoot?.classList.toggle('has-assistant',dock);
        const modal=drawer.matches(':modal');
        if(!drawer.open||modal===dock){drawer.close();dock?drawer.show():drawer.showModal();if(drawer.contains(focused))focused.focus({preventScroll:true});}
        drawer.setAttribute('aria-modal',String(!dock));if(divider)divider.hidden=!dock;
    }
    function installLayout(){
        layoutRoot=document.getElementById('aerp-app');layoutEvents=new AbortController();const options={signal:layoutEvents.signal};
        window.addEventListener('resize',syncLayout,options);docked.addEventListener('change',syncLayout,options);
        document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented&&drawer&&!drawer.contains(event.target)&&!document.querySelector('dialog:modal')){event.preventDefault();void close();}},options);
        divider.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();preferredWidth=sizePanel(event.key==='Home'?360:event.key==='End'?640:preferredWidth+(event.key==='ArrowLeft'?24:-24));},options);
        let pointer=null,startX=0,startWidth=0;
        const finish=event=>{if(pointer!==event.pointerId)return;pointer=null;layoutRoot?.classList.remove('is-assistant-resizing');};
        divider.addEventListener('pointerdown',event=>{if(event.button!==0||!docked.matches)return;pointer=event.pointerId;startX=event.clientX;startWidth=sizePanel();divider.setPointerCapture(pointer);layoutRoot?.classList.add('is-assistant-resizing');event.preventDefault();},options);
        divider.addEventListener('pointermove',event=>{if(pointer===event.pointerId)preferredWidth=sizePanel(startWidth+startX-event.clientX);},options);
        divider.addEventListener('pointerup',finish,options);divider.addEventListener('pointercancel',finish,options);divider.addEventListener('lostpointercapture',finish,options);syncLayout();
    }
    const available=()=>Boolean(state.session?.company&&((feature('catalog')&&can('product_read')&&(cfg.assistantChat||can('product_manage')||(feature('inventory')&&can('stock_manage'))))||
        (cfg.assistantReports&&feature('reports')&&can('report_read'))||(cfg.assistantIndicators&&feature('finance')&&can('finance_read'))));
    function motion(node,frames,duration=240,delay=0){
        if(reduced.matches||document.hidden||!node?.animate)return Promise.resolve();
        const animation=node.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'});animations.add(animation);
        return animation.finished.catch(()=>{}).finally(()=>{animations.delete(animation);animation.cancel();});
    }
    const stop=(except=null)=>{for(const animation of animations)if(animation.effect?.target!==except){animation.cancel();animations.delete(animation);}};
    function syncMotion(){++companionRun;for(const animation of ambience)animation.cancel();ambience.clear();const mode=reduced.matches||document.hidden||motionPaused?'off':'on';if(mode==='off')stop();if(drawer)drawer.dataset.motion=mode;if(layoutRoot)layoutRoot.dataset.assistantMotion=mode;setMood(mood);}
    reduced.addEventListener('change',syncMotion);document.addEventListener('visibilitychange',syncMotion);
    // Original companion, made entirely of local inert DOM and CSS.
    function mark(){return el('span',{class:'aerp-assistant-mark hera-companion','aria-hidden':'true'},
        el('span',{class:'hera-companion-halo'}),el('span',{class:'hera-polar-body'}),el('span',{class:'hera-headset'}),el('span',{class:'hera-companion-ear is-left'}),el('span',{class:'hera-companion-ear is-right'}),el('span',{class:'hera-companion-face'},el('i',{},el('em')),el('i',{},el('em')),el('span',{class:'hera-plush-cheek is-left'}),el('span',{class:'hera-plush-cheek is-right'}),el('span',{class:'hera-polar-muzzle'},el('span',{class:'hera-polar-nose'})),el('b')),el('span',{class:'hera-plush-paw is-left'}),el('span',{class:'hera-plush-paw is-right'}));}
    function setMood(value){
        if(!drawer)return;const changed=mood!==value;mood=value;drawer.dataset.mood=value;
        if(!changed&&ambience.size)return;
        for(const animation of ambience)animation.cancel();ambience.clear();
        if(reduced.matches||document.hidden||motionPaused)return;
        const active=['thinking','research','approving'].includes(value);
        for(const [i,node] of [...drawer.querySelectorAll('.hera-aurora')].entries()){
            const points=Array.from({length:5},()=>({transform:'translate3d('+((Math.random()-.5)*(active?28:12))+'%,'+((Math.random()-.5)*18)+'%,0) rotate('+((Math.random()-.5)*45)+'deg) scale('+(1+Math.random()*.18)+')',opacity:active?.42+Math.random()*.18:.16+Math.random()*.12}));
            const animation=node.animate(points,{duration:(active?3400:14500)+i*900,iterations:Infinity,direction:'alternate',easing:'ease-in-out'});ambience.add(animation);
        }
        void companionSequence(++companionRun,value).catch(()=>{});
    }
    async function companionSequence(run,value){
        const creature=drawer?.querySelector('.aerp-assistant-identity .hera-companion'),face=creature?.querySelector('.hera-companion-face');
        if(!face?.animate)return;
        const active=['thinking','research','approving'].includes(value);
        while(drawer&&face.isConnected&&run===companionRun&&!reduced.matches&&!document.hidden&&!motionPaused){
            const pool=value==='research'?['scan','peek','focus']:active?['ponder','scan','look-up']:value==='happy'?['smile','nod','peek']:['breathe','peek','nod','smile'];
            const choices=pool.filter(pose=>pose!==lastPose),pose=choices[Math.floor(Math.random()*choices.length)];lastPose=pose;
            face.dataset.expression=pose;drawer.dataset.companionPose=pose;
            const duration=active?2800+Math.random()*900:4200+Math.random()*2200;
            const lean=pose==='nod'?0:pose==='ponder'?-7:pose==='peek'?5:0;
            const frames=[{transform:'translate3d(0,0,0) rotate(0deg)'},{transform:'translate3d(0,-2px,0) rotate('+lean+'deg)'},{transform:'translate3d(0,'+(pose==='nod'?2:-1)+'px,0) rotate('+(-lean/2)+'deg)'},{transform:'translate3d(0,0,0) rotate(0deg)'}];
            const x=pose==='scan'?3:pose==='peek'?-2:0,y=pose==='look-up'?-2:0;
            const eyes=[{offset:0,transform:'translate(0,0) scaleY(1)'},{offset:.22,transform:'translate('+x+'px,'+y+'px) scaleY(1)'},{offset:.46,transform:'translate('+(-x)+'px,'+y+'px) scaleY(1)'},{offset:.7,transform:'translate(0,0) scaleY(1)'},{offset:.73,transform:'translate(0,0) scaleY(.12)'},{offset:.77,transform:'translate(0,0) scaleY(1)'},{offset:1,transform:'translate(0,0) scaleY(1)'}];
            const fullBody=[{transform:'translate3d(0,0,0) rotate(0deg) scale(1)'},{transform:'translate3d('+(pose==='peek'?-5:3)+'px,'+(pose==='smile'?-6:-3)+'px,0) rotate('+(pose==='ponder'?-8:4)+'deg) scale(1.035)'},{transform:'translate3d(-2px,1px,0) rotate(-3deg) scale(.98,1.02)'},{transform:'translate3d(0,0,0) rotate(0deg) scale(1)'}];
            const batch=[creature.animate(fullBody,{duration,easing:'ease-in-out'}),face.animate(frames,{duration,easing:'ease-in-out'}),...Array.from(face.querySelectorAll('i'),eye=>eye.animate(eyes,{duration,easing:'ease-in-out'}))];
            for(const animation of batch)ambience.add(animation);
            await Promise.all(batch.map(animation=>animation.finished.catch(()=>{})));
            for(const animation of batch){ambience.delete(animation);animation.cancel();}
        }
    }
    // Full, readable text is in the DOM immediately. Only decorative word spans
    // move; screen readers receive one complete sentence, never token updates.
    function textMotion(text,tag='p'){
        const words=String(text).split(/(\s+)/),visual=el('span',{'aria-hidden':'true'});
        words.forEach(word=>visual.append(/^\s+$/.test(word)?document.createTextNode(word):el('span',{class:'aerp-assistant-word'},word)));
        return el(tag,{class:'aerp-assistant-animated-text'},el('span',{class:'aerp-assistant-sr'},text),visual);
    }
    function enter(node){
        const items=node.querySelectorAll('.aerp-assistant-word,.aerp-assistant-tasks>button,.aerp-assistant-form>.aerp-field,.aerp-assistant-review>div');
        [...items].slice(0,24).forEach((item,index)=>motion(item,[{opacity:0,filter:'blur(7px)',transform:'translate3d(0,12px,0)'},{opacity:1,filter:'blur(0)',transform:'none'}],450,Math.min(index,12)*38));
    }
    function busy(text){return el('div',{class:'aerp-assistant-activity',role:'status'},mark(),el('div',{},textMotion(text),el('span',{class:'aerp-assistant-dots','aria-hidden':'true'},el('i',{}),el('i',{}),el('i',{}))));}
    function typing(){return el('div',{class:'hera-typing',role:'status'},el('span',{class:'aerp-assistant-sr'},'Hera está preparando a resposta.'),el('span',{class:'hera-typing-dots','aria-hidden':'true'},el('i'),el('i'),el('i')));}
    function conversation(action,text){return el('section',{class:'aerp-assistant-conversation','aria-label':'Etapa atual da conversa'},el('div',{class:'aerp-assistant-user-message'},el('span',{class:'aerp-assistant-sr'},'Você: '),labels[action]),el('div',{class:'aerp-assistant-reply'},mark(),el('div',{},el('span',{class:'aerp-assistant-speaker'},'Hera'),textMotion(text))));}
    function dispose(){++companionRun;hintsEnabled=true;for(const task of mediaRequests)task.abort();mediaRequests.clear();for(const url of mediaUrls)URL.revokeObjectURL(url);mediaUrls.clear();localAvailable=false;readTools=[];toolMenu=null;connectionControl=null;diagnosticsAllowed=false;activeThread=null;historyEnabled=false;approvalDock=null;approval=null;chatExpires=0;for(const animation of ambience)animation.cancel();ambience.clear();mood="idle";++generation;read?.abort();read=null;stop();layoutEvents?.abort();layoutEvents=null;layoutRoot?.classList.remove('has-assistant','is-assistant-resizing');layoutRoot?.style.removeProperty('--aerp-assistant-width');if(layoutRoot)delete layoutRoot.dataset.assistantMotion;layoutRoot=divider=null;closing=false;uncertain=false;sending=false;providerConfigured=false;providerIssue='';statusUnavailable=false;chatMode=false;chatToken=historyToken=null;conversationVersion=2;reportActions=false;indicatorGroups=[];researchAvailable=researchMode=false;researchControl=chatControl=sendControl=providerNote=chatThread=currentPanel=null;if(drawer){drawer.close();drawer.remove();}drawer=content=trigger=null;}
    async function close(){if(closing||!drawer)return;if(pending){toast('Aguarde a confirmação do envio.');return;}if(uncertain&&!window.confirm('O resultado ainda não foi confirmado. Fechar descarta a tentativa de confirmação. Confira o catálogo antes de preparar outra alteração. Deseja fechar?'))return;closing=true;const node=drawer,anchor=trigger;layoutRoot?.classList.remove('has-assistant');await motion(node,[{opacity:1,transform:'none'},{opacity:0,transform:'translate3d(30px,0,0)'}],220);if(drawer===node){dispose();anchor?.isConnected&&anchor.focus();}}
    function css(){
        if(style)return style;const url=new URL('assistant.css',cfg.assets);if(url.origin!==location.origin)throw new Error('Não foi possível abrir o assistente.');url.searchParams.set('ver',cfg.version);
        style=new Promise((resolve,reject)=>{const node=el('link',{rel:'stylesheet',href:url.href});node.onload=resolve;node.onerror=()=>{node.remove();style=null;reject(new Error('Não foi possível carregar o assistente.'));};document.head.append(node);});return style;
    }
    function replace(...nodes){if(!content)return;stop(drawer);content.replaceChildren(...nodes.filter(node=>node!=null));content.scrollTop=0;enter(content);}
    function errorBox(error){return el('div',{class:'aerp-assistant-error',role:'alert'},el('p',{},error.message||'Não foi possível preparar a ação.'),error.diagnosticCode&&diagnosticsAllowed?el('small',{},'Referência: '+error.diagnosticCode):null,error.assistantContext&&diagnosticsAllowed?button('Copiar diagnóstico',()=>copyDiagnostic(error.assistantContext),'is-small'):null,error.diagnosticCode&&diagnosticsAllowed?button('Verificar conexão segura',connectionCheck,'is-small'):null);}
    async function copyDiagnostic(text){try{await navigator.clipboard.writeText(text);toast('Diagnóstico copiado.');}catch{toast('Não foi possível copiar o diagnóstico.');}}
    function message(text){return el('p',{class:'aerp-assistant-note'},text);}
    function actionsHeader(action){return el('div',{class:'aerp-assistant-task-head'},button(el('span',{class:'aerp-button-content'},icon('arrow'),'Voltar'),home,'is-small'),el('h3',{},labels[action]));}
    async function request(path,body){
        const actor=principal();if(!actor)throw new DOMException('Acesso alterado.','AbortError');
        read?.abort();const local=new AbortController();read=local;
        const result=await api(path,'POST',body,false,{signal:local.signal});
        if(actor!==principal())throw new DOMException('Acesso alterado.','AbortError');
        return result;
    }
    async function open(event){
        if(drawer){void close();return;}
        if(!available()||state.busy||document.querySelector('dialog[open]'))return;
        if(isScanning()){toast('Aguarde a leitura dos códigos antes de abrir o assistente.');return;}
        trigger=event?.currentTarget||document.activeElement;const anchor=trigger,opening=generation;
        try{await css();if(opening!==generation||!available()||state.busy||isScanning())return;dispose();hintsEnabled=hintPreference();trigger=anchor;
            content=el('div',{class:'aerp-assistant-content'});
            const dismiss=button(icon('close'),close,'aerp-icon-button',{'aria-label':'Fechar Hera'});
            chatControl=el('textarea',{name:'assistant_message',rows:1,disabled:true,maxlength:2048,placeholder:'Descreva o que deseja fazer…','aria-label':'Mensagem para Hera','aria-describedby':'aerp-assistant-provider-state',autocomplete:'off',spellcheck:'true'});
            sendControl=button(icon('arrow'),()=>{},'is-primary',{type:'submit',disabled:true,'aria-label':'Enviar mensagem'});
            providerNote=el('p',{id:'aerp-assistant-provider-state'},'Consultando a configuração da IA…');
            researchControl=button([icon('search'),el('span',{},'Pesquisar na web')],()=>{
                researchMode=!researchMode;
                syncComposer();chatControl.focus();
            },'aerp-assistant-web',{'aria-pressed':'false',hidden:true});
            toolMenu=el('details',{class:'hera-tool-menu'},el('summary',{'aria-label':'Ferramentas da Hera'},icon('plus'),el('span',{},'Ferramentas')),el('div',{class:'hera-tool-options',role:'group','aria-label':'Consultas autorizadas'}));
            connectionControl=button(icon('settings'),connectionCheck,'aerp-icon-button',{'aria-label':'Verificar conexão da Hera',title:'Verificar conexão da Hera',hidden:true});
            approvalDock=el('div',{class:'hera-approval-dock',hidden:true,'aria-live':'polite'});
            const composer=el('form',{class:'aerp-assistant-composer','aria-label':'Conversar com Hera'},
                approvalDock,el('div',{class:'aerp-assistant-chat'},chatControl,sendControl),el('div',{class:'aerp-assistant-tools'},toolMenu,researchControl,providerNote));
            composer.addEventListener('submit',event=>{event.preventDefault();void sendChat();});
            chatControl.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();composer.requestSubmit();}});
            chatControl.addEventListener('input',()=>{chatControl.style.height='auto';chatControl.style.height=Math.min(chatControl.scrollHeight,140)+'px';});
            divider=el('div',{class:'aerp-assistant-divider',role:'separator',tabindex:'0','aria-orientation':'vertical','aria-label':'Largura do assistente','aria-valuemin':'360','aria-valuenow':'440','aria-valuemax':'640',title:'Arraste para ajustar · setas para redimensionar'});
            drawer=el('dialog',{class:'aerp-assistant-drawer','aria-labelledby':'aerp-assistant-title'},el('div',{class:'hera-atmosphere','aria-hidden':'true'},el('i',{class:'hera-aurora'}),el('i',{class:'hera-aurora'}),el('i',{class:'hera-aurora'})),divider,el('header',{class:'aerp-assistant-head'},el('div',{class:'aerp-assistant-identity'},mark(),el('div',{},el('h2',{id:'aerp-assistant-title'},'Hera'),el('p',{},state.session.company.name))),el('div',{class:'aerp-assistant-head-actions'},connectionControl,dismiss)),content,composer);
            drawer.addEventListener('cancel',event=>{event.preventDefault();close();});
            // The ERP and PDV own document-level shortcuts. Typing in this
            // modal must not open a second dialog or trigger an underlying task.
            drawer.addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();void close();}});
            drawer.addEventListener('click',event=>{if(event.target===drawer){const rect=drawer.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)close();}});
            document.body.append(drawer);installLayout();syncMotion();dismiss.focus();motion(drawer,[{opacity:0,transform:'translate3d(44px,0,0)'},{opacity:1,transform:'none'}],350);
            await refreshStatus();

        }catch(error){if(error.name!=='AbortError'){if(drawer)replace(errorBox(error),button('Tentar novamente',()=>{dispose();open();}));else toast(error.message,true);}}
    }
    async function refreshStatus(){
        if(!drawer||pending||uncertain||sending)return;
        const stamp=++generation;
        read?.abort();
        const statusRead=read=new AbortController();
        replace(busy('Consultando a configuração da IA…'));
        try{
            const status=await api('assistant/status','GET',undefined,false,{signal:statusRead.signal});
            if(stamp!==generation||!drawer)return;
            providerConfigured=status.provider?.status==='configured';
            providerIssue=status.provider?.configuration_issue||'';
            conversationVersion=status.conversation_version===3?3:2;drawer.dataset.protocol=String(conversationVersion);
            localAvailable=status.local_chat===true;readTools=Array.isArray(status.tools)?status.tools:[];diagnosticsAllowed=status.diagnostics===true;connectionControl.hidden=!diagnosticsAllowed;
            fillTools();historyEnabled=status.threads===true;
            reportActions=status.reports===true;
            indicatorGroups=Array.isArray(status.indicators)?status.indicators:[];
            researchAvailable=status.research===true;
            statusUnavailable=false;
            drawer.dataset.actions=Object.keys(status.actions).join(' ');
        }catch(error){
            if(stamp!==generation||!drawer||error.name==='AbortError')return;
            providerConfigured=false;
            providerIssue='';
            statusUnavailable=true;
        }
        home();
        if(conversationVersion===3)await resumeConversation();
    }
    async function resumeConversation(){
        if(!drawer||!historyEnabled)return;const stamp=++generation;
        sending=true;syncComposer();
        try{
            const result=await request('assistant/threads',{operation:'resume'});
            if(stamp!==generation||!drawer)return;
            chatToken=historyToken=null;chatExpires=0;activeThread=result.thread;savedHistory(null);
            if(result.messages?.length){
                chatThread=newThread();
                for(const item of result.messages){
                    const node=item.role==='user'?el('div',{class:'aerp-assistant-user-message'},item.content):el('section',{class:'aerp-assistant-response'},replyHeader());
                    if(item.role!=='user'){answerText(node,item.content);replyActions(node,item.content);bubbleReply(node);}chatThread.append(node);
                }
                replace(chatThread);scrollChat();
            }
        }catch(error){
            if(error.name!=='AbortError'&&stamp===generation&&drawer)content.append(errorBox(error));
        }finally{if(stamp===generation&&drawer){sending=false;syncComposer();}}
    }
    function suggestionsRail(examples){
        const group=el('div',{class:'hera-suggestion-group',role:'group','aria-label':'Sugestões'});
        const copy=el('div',{class:'hera-suggestion-group hera-suggestion-copy','aria-hidden':'true'});
        const viewport=el('div',{class:'hera-suggestion-viewport'},el('div',{class:'hera-suggestion-track'},group,copy));
        let paused=false;
        const rail=el('section',{class:'aerp-assistant-suggestions hera-suggestion-rail','aria-label':'Sugestões para conversar com a Hera','data-paused':'0'},viewport);
        const toggle=button(icon('pause'),()=>{paused=!paused;toggle.focus({preventScroll:true});sync();},'hera-suggestions-toggle',{'aria-label':'Pausar sugestões',title:'Pausar sugestões'});
        const sync=()=>{rail.dataset.paused=paused?'1':'0';toggle.replaceChildren(icon(paused?'play':'pause'));toggle.setAttribute('aria-label',paused?'Movimentar sugestões':'Pausar sugestões');toggle.title=paused?'Movimentar sugestões':'Pausar sugestões';};
        examples.forEach(([symbol,label,text])=>{
            const pick=()=>{if(sending||pending||uncertain||!drawer)return;researchMode=false;syncComposer();chatControl.value=text;if(symbol==='reports'||symbol==='chart')void sendChat();else chatControl.focus();};
            group.append(button(el('span',{},icon(symbol),el('strong',{},label)),pick,'is-small',{'data-topic':symbol}));
            // Decorative duplicates have no keyboard/AT controls. Pointer access
            // uses the same bounded local prompt as its accessible original.
            const twin=el('span',{class:'hera-suggestion-twin'},icon(symbol),el('strong',{},label));
            twin.addEventListener('click',pick);copy.append(twin);
        });
        viewport.addEventListener('focusin',event=>{
            paused=true;sync();const target=event.target;
            requestAnimationFrame(()=>{if(rail.isConnected&&group.contains(target))target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});});
        });
        rail.append(toggle);return rail;
    }
    function home(){
        if(pending||uncertain||!drawer)return;++generation;read?.abort();read=null;
        chatMode=true;sending=false;researchMode=false;chatThread=null;chatToken=null;currentPanel=null;clearApproval();if(chatControl){chatControl.value='';chatControl.placeholder='Pergunte à Hera…';}syncComposer();
        const allowed=(drawer.dataset.actions||'').split(' '),cards=el('div',{class:'aerp-assistant-tasks'});
        const greetings=['Como posso ajudar hoje?','O que você quer descobrir?','Vamos resolver o próximo passo?','Por onde começamos?','Em que posso ajudar?'];
        const welcome=greetings[Math.floor(Math.random()*greetings.length)];
        const descriptions={'product.create':'Nome, preço e estoque inicial','product.update':'Cadastro e preços','stock.adjust':'Quantidade e motivo','stock.set':'Total contado no estoque'};
        for(const action of Object.keys(descriptions))if(allowed.includes(action))cards.append(button(el('span',{class:'aerp-assistant-task'},icon(action.startsWith('stock.')?'stock':'products'),el('span',{},el('strong',{},labels[action]),el('small',{},descriptions[action])),icon('arrow')),()=>begin(action),'',{'aria-label':labels[action]}));
        if(providerConfigured||indicatorGroups.length||localAvailable){
            const examples=[['chat','Explorar uma ideia','Me ajude a desenvolver uma ideia.']];
            if(indicatorGroups.includes('vendas'))examples.push(['chart','Faturamento do mês','Qual foi o faturamento neste mês?']);
            if(indicatorGroups.length)examples.push(['chart','Ver indicadores','Mostre os indicadores da empresa neste mês.']);
            if(reportActions)examples.push(['reports','DRE do mês passado','Abra a DRE do mês passado.'],['reports','Relatórios disponíveis','Quais relatórios estão disponíveis?']);
            if(allowed.includes('product.create'))examples.push(['products','Cadastrar produto','Quero cadastrar um produto']);
            if(allowed.includes('stock.adjust'))examples.push(['stock','Registrar saída','Preciso registrar uma saída de estoque']);
            if(allowed.includes('product.update'))examples.push(['products','Alterar preço','Quero alterar o preço de um produto']);
            replace(el('div',{class:'aerp-assistant-welcome'},mark(),textMotion(welcome,'h3')),suggestionsRail(examples),
                cards.childElementCount?el('details',{class:'aerp-assistant-guided'},el('summary',{},'Preencher por formulário',icon('chevron')),cards):null,
                conversationVersion!==3||!providerConfigured?el('div',{class:'hera-local-notice'},icon('info'),message('As ferramentas locais estão disponíveis. A conversa com a IA precisa da conexão V3.'),diagnosticsAllowed?message(conversationVersion!==3?'Ative AERP_ASSISTANT_V3_ENABLED na configuração protegida do ERP.':configurationMessages[providerIssue]||'Confira a configuração V3 no ERP e no serviço da Hera.'):null,diagnosticsAllowed?button('Verificar conexão',connectionCheck,'is-small'):null):null);
            chatControl.focus();
        }else{
            const detail=statusUnavailable?'Tente consultar novamente. A configuração ainda não pôde ser verificada.':
                Object.hasOwn(configurationMessages,providerIssue)?configurationMessages[providerIssue]:
                'Peça ao responsável pela instalação para conferir a configuração no servidor.';
            replace(el('div',{class:'aerp-assistant-welcome'},textMotion(welcome,'h3')),cards,
                el('div',{class:'aerp-assistant-provider',role:'status'},icon('info'),
                    el('div',{},el('strong',{},statusUnavailable?'Não foi possível verificar a IA':'IA ainda não configurada'),
                        el('p',{},detail),button('Verificar configuração',refreshStatus,'is-small'))));
        }
    }
    function syncComposer(){
        if(!chatControl)return;
        const busyNow=sending||pending||uncertain;
        for(const node of drawer.querySelectorAll('.hera-next-step button'))node.disabled=busyNow;
        const disabled=(!providerConfigured&&!indicatorGroups.length&&!localAvailable)||!chatMode||busyNow;
        chatControl.disabled=sendControl.disabled=disabled;sendControl.setAttribute('aria-busy',String(sending));
        researchControl.hidden=!researchAvailable||!chatMode||!providerConfigured;
        researchControl.disabled=disabled;
        researchControl.setAttribute('aria-pressed',String(researchMode));
        drawer.dataset.research=researchMode?'1':'0';
        chatControl.placeholder=researchMode?'Escreva uma pergunta pública…':'Pergunte à Hera…';
        providerNote.textContent=researchMode?'Use apenas termos públicos.':chatMode&&historyEnabled?'Privada · 30 dias':'';
        drawer.dataset.sending=sending?'1':'0';setMood(uncertain?'error':pending?'approving':sending?(researchMode?'research':'thinking'):mood==='happy'?'happy':'idle');
        if(toolMenu){for(const node of toolMenu.querySelectorAll('button'))node.disabled=disabled;toolMenu.hidden=!readTools.length||!chatMode;if(busyNow)toolMenu.open=false;}if(connectionControl)connectionControl.disabled=busyNow;

    }

    function fillTools(){
        if(!toolMenu)return;const options=toolMenu.querySelector('.hera-tool-options');options.replaceChildren();
        for(const tool of readTools){if(!tool||typeof tool.label!=='string'||typeof tool.prompt!=='string')continue;options.append(button([icon(tool.icon),el('span',{},tool.label)],()=>{if(sending||pending||uncertain)return;toolMenu.open=false;researchMode=false;syncComposer();chatControl.value=tool.prompt;void sendChat();},'hera-tool-option'));}
        const hints=button([icon('chat'),el('span',{},hintsEnabled?'Pausar sugestões rápidas':'Ativar sugestões rápidas')],()=>{hintsEnabled=!hintsEnabled;hintPreference(hintsEnabled);hints.lastElementChild.textContent=hintsEnabled?'Pausar sugestões rápidas':'Ativar sugestões rápidas';hints.setAttribute('aria-pressed',String(hintsEnabled));if(!hintsEnabled)drawer.querySelectorAll('.hera-next-step').forEach(node=>node.remove());},'hera-tool-option',{'aria-pressed':String(hintsEnabled)});options.append(hints);
        const pause=button([icon('pause'),el('span',{},'Pausar animações')],()=>{motionPaused=!motionPaused;pause.setAttribute('aria-pressed',String(motionPaused));pause.lastElementChild.textContent=motionPaused?'Retomar animações':'Pausar animações';syncMotion();},'hera-tool-option',{'aria-pressed':String(motionPaused)});options.append(pause);
        options.append(button([icon('trash'),el('span',{},'Limpar conversa atual')],async()=>{
            if(sending||pending||uncertain||!activeThread||!window.confirm('Excluir o histórico desta conversa? Isso não desfaz alterações já aprovadas.'))return;
            const stamp=++generation;sending=true;syncComposer();
            try{await request('assistant/threads',{operation:'delete',id:activeThread.id});if(stamp!==generation||!drawer)return;activeThread=null;historyToken=chatToken=null;savedHistory(null);home();}
            catch(error){if(error.name!=='AbortError'&&drawer)toast(error.message,true);}
            finally{if(drawer){sending=false;syncComposer();}}
        },'hera-tool-option'));
    }
    function toolResult(result){
        const box=el('div',{class:'hera-tool-result'},el('p',{},result.message));
        for(const item of result.items||[]){
            const target=item.target,go=async()=>{if(sending||pending||uncertain)return;const companyId=state.session?.company?.id;await close();if(companyId!==state.session?.company?.id)return;if(target?.type==='title'&&Number.isSafeInteger(target.id)&&target.id>0)ui.openTitle?.(target.id);else if(target?.type==='product'&&Number.isSafeInteger(target.id)&&target.id>0)ui.openProduct?.(target.id);else if(target?.type==='order'&&Number.isSafeInteger(target.id)&&target.id>0)ui.openOrder?.(target.id);else if(target?.type==='quote'&&Number.isSafeInteger(target.id)&&target.id>0)ui.openQuote?.(target.id);else if(target?.type==='printing')ui.openPrinting?.();else if(target?.type==='view'&&['financial_activity','orders','products','production','media','automations','quotes','settings'].includes(target.view))ui.navigate?.(target.view);};
            const copy=el('span',{class:'hera-tool-result-copy'},el('strong',{},item.label),el('small',{},item.detail));
            const amount=Number.isSafeInteger(item.amount_cents)?el('b',{class:'hera-tool-amount '+(item.direction==='expense'?'is-expense':item.direction==='income'?'is-income':'')},money(item.amount_cents)):null;
            const card=target?button([copy,amount,icon('next')],go,'hera-tool-result-item'):el('div',{class:'hera-tool-result-item'},copy,amount);
            if(Number.isSafeInteger(item.photo_id)&&item.photo_id>0){
                const visual=el('div',{class:'hera-product-image',hidden:true}),actor=principal();
                const load=button([icon('products'),'Ver foto'],async()=>{
                    if(actor!==principal()||!drawer||mediaRequests.size>=2)return;
                    const control=new AbortController();mediaRequests.add(control);load.disabled=true;
                    try{
                        const blob=await api('private-assets/'+item.photo_id+'/content','GET',undefined,true,{signal:control.signal});
                        if(actor!==principal()||!drawer||!visual.isConnected)return;
                        if(!(blob instanceof Blob)||blob.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(blob.type))throw new Error('Imagem indisponível.');
                        while(mediaUrls.size>=6){const old=mediaUrls.values().next().value;URL.revokeObjectURL(old);mediaUrls.delete(old);for(const image of drawer.querySelectorAll('.hera-product-image img'))if(image.src===old){const holder=image.parentElement;holder.hidden=true;holder.replaceChildren();const action=holder.parentElement.querySelector('.hera-photo-action');if(action){action.hidden=false;action.disabled=false;}}}
                        const url=URL.createObjectURL(blob);mediaUrls.add(url);visual.replaceChildren(el('img',{src:url,alt:item.label,decoding:'async',loading:'lazy'}));visual.hidden=false;load.hidden=true;
                    }catch(error){if(error.name!=='AbortError'&&visual.isConnected){visual.hidden=false;visual.textContent='Não foi possível abrir a foto.';load.disabled=false;}}
                    finally{mediaRequests.delete(control);}
                },'is-small hera-photo-action');
                box.append(el('div',{class:'hera-product-result'},card,load,visual));
            }else box.append(card);
        }
        if(!result.items?.length)box.append(el('p',{class:'aerp-assistant-note'},'Nenhum registro neste recorte.'));
        if(result.has_more)box.append(el('p',{class:'aerp-assistant-note'},'Há mais registros. Abra a consulta para ver todos.'));
        return box;
    }
    async function connectionCheck(){
        if(!drawer||!diagnosticsAllowed||pending||uncertain||sending)return;
        const stamp=++generation;const box=el('section',{class:'hera-connection-check',role:'status'},busy('Verificando a conversa segura…'));content.prepend(box);content.scrollTop=0;sending=true;syncComposer();
        try{
            const result=await request('assistant/diagnostic',{});if(stamp!==generation||!drawer)return;
            const summary=el('div',{},el('strong',{},result.status==='ready'?'Conexão verificada':'A conexão precisa de atenção'),el('p',{},result.message),el('small',{},'Referência: '+result.code));
            box.replaceChildren(icon(result.status==='ready'?'check':'info'),summary);box.dataset.state=result.status;
            const checks=el('div',{class:'hera-health-checks'});summary.append(checks);
            const notes=['Avante ERP '+(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(cfg.version)?cfg.version:'indisponível'),'conexão: '+(/^HERA-[A-Z-]{2,30}$/.test(result.code)?result.code:'HERA-HTTP')];
            const note=(label,code)=>{const text=label+': '+code,index=notes.findIndex(value=>value.startsWith(label+': '));if(index<0)notes.push(text);else notes[index]=text;};
            for(const [check,label] of [['history','Histórico privado'],...(feature('catalog')&&can('product_manage')?[['ncm','Referência NCM']]:[])]){
                if(stamp!==generation||!drawer)return;
                const row=el('div',{class:'hera-health-check',role:'status'},el('strong',{},label),el('small',{},'Verificando…'));checks.append(row);
                try{
                    const probe=await request('assistant/health',{check});if(stamp!==generation||!drawer)return;
                    if(probe.check!==check||!['ready','unavailable'].includes(probe.status)||!/^HERA-(?:HISTORY|NCM)-[A-Z-]{2,24}$/.test(probe.code))throw new Error('Não foi possível validar esta verificação.');
                    row.replaceChildren(icon(probe.status==='ready'?'check':'info'),el('div',{},el('strong',{},label),el('small',{},probe.message),el('small',{},probe.code)));row.dataset.state=probe.status;note(label,probe.code);
                }catch(error){if(error.name==='AbortError')throw error;row.replaceChildren(el('strong',{},label),el('small',{},error.message||'Verificação indisponível.'));row.dataset.state='unavailable';note(label,error.diagnosticCode||'HERA-HEALTH');}
            }
            if(stamp===generation&&drawer){
                const actions=el('div',{class:'hera-probe-actions'},button('Copiar diagnóstico',()=>copyDiagnostic(notes.join(' · ')),'is-small'));
                if(providerConfigured){actions.append(button('Testar conversa',()=>probe('chat','Conversa de exemplo'),'is-small'));if(feature('catalog')&&can('product_manage'))actions.append(button('Testar NCM',()=>probe('ncm_model','Recomendação de exemplo'),'is-small'));}
                summary.append(actions,el('small',{class:'hera-probe-note'},'Os testes de conversa e NCM usam exemplos públicos e uma chamada de IA cada.'));
                async function probe(check,label){
                    if(sending||pending||uncertain||!drawer||!box.isConnected)return;
                    const attempt=++generation;sending=true;syncComposer();for(const b of actions.querySelectorAll('button'))b.disabled=true;
                    const row=checks.querySelector('[data-check="'+check+'"]')||el('div',{class:'hera-health-check',role:'status','data-check':check});row.replaceChildren(el('strong',{},label),el('small',{},'Verificando…'));checks.append(row);
                    try{const result=await request('assistant/health',{check});if(attempt!==generation||!drawer)return;
                        if(result.check!==check||!['ready','unavailable'].includes(result.status)||!/^HERA-[A-Z-]{2,36}$/.test(result.code))throw new Error('Resposta de verificação inválida.');
                        row.replaceChildren(icon(result.status==='ready'?'check':'info'),el('div',{},el('strong',{},label),el('small',{},result.message),el('small',{},result.code)));row.dataset.state=result.status;note(label,result.code);
                    }catch(error){if(error.name!=='AbortError'&&attempt===generation&&drawer){row.replaceChildren(el('strong',{},label),el('small',{},error.message||'Teste indisponível.'),el('small',{},error.diagnosticCode||'HERA-HEALTH'));row.dataset.state='unavailable';note(label,error.diagnosticCode||'HERA-HEALTH');}}
                    finally{if(attempt===generation&&drawer){sending=false;syncComposer();for(const b of actions.querySelectorAll('button'))b.disabled=false;chatControl.focus();}}
                }
            }
        }
        catch(error){if(stamp===generation&&drawer)box.replaceChildren(errorBox(error));}
        finally{if(stamp===generation&&drawer){sending=false;syncComposer();chatControl.focus();}}
    }

    function scrollChat(){if(content)content.scrollTo({top:content.scrollHeight,behavior:reduced.matches?'instant':'smooth'});}
    const newThread=()=>el('section',{class:'aerp-assistant-thread','aria-label':'Conversa com o Assistente','aria-live':'polite'});
    const replyHeader=()=>el('div',{class:'aerp-assistant-reply'},el('span',{class:'aerp-assistant-speaker'},'Hera'));
    function answerText(panel,text){
        const inline=part=>part.split(/(\*\*[^*\n]{1,200}\*\*)/g)
            .map((value,index)=>index%2?el('strong',{},value.slice(2,-2)):value).filter(Boolean);
        for(const part of String(text).split(/\n{2,}/)){
            const lines=part.split('\n').filter(line=>line.trim());
            if(!lines.length)continue;
            if(lines.length>1&&lines.every(line=>/^[-•] /.test(line))){
                panel.append(el('ul',{},...lines.map(line=>el('li',{},...inline(line.slice(2))))));
            }else panel.append(el('p',{},...inline(part)));
        }
    }
    function quickSuggestion(suggestion){
        const prompts={explore_idea:'Quero desenvolver melhor essa ideia.',create_product:'Quero cadastrar um produto.',review_product:'Quero revisar o cadastro de um produto.',review_stock:'Quero conferir a contagem de um produto.',show_indicators:'Mostre os indicadores da empresa neste mês.',finance_chart:'Mostre um gráfico de entradas e saídas neste mês.',show_catalog:'Mostre os produtos mais recentes com suas fotos.',show_orders:'Mostre as vendas deste mês.',show_quotes:'Mostre os orçamentos recentes.'};
        if(!suggestion||!Object.hasOwn(prompts,suggestion.id)||typeof suggestion.label!=='string'||suggestion.label.length>100)return el('span');
        const actor=principal(),box=el('div',{class:'hera-next-step','aria-label':'Sugestão opcional da Hera'});
        const symbol=['products','chart','cart','receipt','chat'].includes(suggestion.icon)?suggestion.icon:'chat';
        box.append(button([icon(symbol),el('span',{},suggestion.label)],()=>{if(principal()!==actor||sending||pending||uncertain||state.busy||!hintsEnabled)return;box.remove();chatControl.value=prompts[suggestion.id];void sendChat();},'hera-next-step-action'),
            button(icon('close'),()=>box.remove(),'aerp-icon-button',{'aria-label':'Dispensar sugestão'}));
        return box;
    }
    function bubbleReply(panel){
        if(panel.querySelector(':scope > .hera-message-body'))return;
        const body=el('div',{class:'hera-message-body'});
        const footer=[...panel.children].filter(node=>node.matches('.hera-reply-actions,.hera-next-step'));
        for(const node of [...panel.children].slice(1))if(!footer.includes(node))body.append(node);
        panel.append(body,...footer);
    }
    function replyActions(panel,text){
        if(typeof text!=='string'||!text)return;
        panel.append(el('div',{class:'hera-reply-actions'},button(icon('copy'),async()=>{try{await navigator.clipboard.writeText(text);toast('Resposta copiada.');}catch{toast('Não foi possível copiar. Selecione o texto da resposta.');}},'aerp-icon-button',{'aria-label':'Copiar resposta da Hera',title:'Copiar resposta'})));
    }
    function sourceLinks(sources){
        return el('nav',{class:'aerp-assistant-sources hera-citations','aria-label':'Fontes da resposta'},...sources.slice(0,3).map(source=>{
            const domain=new URL(source.url).hostname.replace(/^www\./,'');
            return el('a',{href:source.url,target:'_blank',rel:'noopener noreferrer',referrerpolicy:'no-referrer',title:source.title,'aria-label':'Fonte '+source.id+': '+source.title},el('small',{},String(source.id)),domain,icon('link'));
        }));
    }
    function reportCard(report){
        const day=value=>value.split('-').reverse().join('/');
        const companyId=state.session.company.id;
        return button(el('span',{class:'aerp-assistant-report-label'},icon('reports'),
            el('span',{},el('strong',{},report.title),el('small',{},day(report.from)+' a '+day(report.to))),icon('arrow')),
            async()=>{if(sending||pending||uncertain||closing)return;await close();if(state.session?.company?.id===companyId)openReport?.(report);},'aerp-assistant-report-card');
    }
    async function sendChat(selectionToken=null,selectedName=null){
        if(!drawer||(!providerConfigured&&!indicatorGroups.length&&!localAvailable)||!chatMode||sending||pending||uncertain)return;
        const text=chatControl.value.trim();
        if(!selectionToken&&!text){chatControl.focus();return;}
        if(text&&new TextEncoder().encode(text).length>2048){toast('Use uma mensagem de até 2.048 bytes. Divida o pedido em mensagens menores.',true);return;}
        const research=researchMode&&!selectionToken;
        if(research&&new TextEncoder().encode(text).length>240){toast('Use uma pergunta pública de até 240 bytes.',true);return;}
        if(chatExpires&&Date.now()>=chatExpires){chatToken=null;chatExpires=0;}
        clearApproval('Proposta anterior substituída.');
        const stamp=++generation;if(currentPanel){if(currentPanel.dataset.step==='review')currentPanel.replaceChildren(message('Revisão anterior substituída.'));else currentPanel.remove();currentPanel=null;}
        if(!chatThread){chatThread=newThread();replace(chatThread);}
        const bubble=el('div',{class:'aerp-assistant-user-message'},research?el('span',{class:'aerp-assistant-web-marker'},icon('search'),'Pesquisa na web'):null,text||'Produto selecionado: '+selectedName),
            activity=typing();
        chatThread.append(bubble,activity);sending=true;chatControl.value='';chatControl.style.height='auto';syncComposer();scrollChat();
        const body={processing_acknowledged:true,...(conversationVersion===3?{continuity:true,allow_suggestions:hintsEnabled}:{})};if(text)body.message=text;if(chatToken)body.conversation_token=chatToken;if(selectionToken)body.selection_token=selectionToken;if(activeThread)body.thread={...activeThread};else if(historyToken)body.history_token=historyToken;
        try{
            const result=research?await request('assistant/research',{query:text,processing_acknowledged:true}):await request('assistant/message',body);
            if(stamp!==generation||!drawer)return;
            if(!research){chatToken=result.conversation_token;chatExpires=Date.now()+540000;if(result.thread)activeThread=result.thread;}
            researchMode=false;
            const panel=el('section',{class:'aerp-assistant-response','aria-label':'Resposta do assistente','data-step':result.status},replyHeader());
            if(result.status==='review'){answerText(panel,result.message||'Preparei os dados para sua revisão.');panel.append(el('p',{class:'aerp-assistant-note hera-proposal-status'},'Aguardando sua aprovação.'));chatReview(result,panel);}
            else if(result.status==='select_product'){
                panel.append(textMotion(result.message));const list=el('div',{class:'aerp-assistant-results'});
                for(const product of result.items)list.append(button(el('span',{class:'aerp-assistant-result'},el('strong',{},product.name),el('small',{},product.sku),icon('arrow')),()=>{void sendChat(product.selection_token,product.name);}));
                panel.append(list);if(result.has_more)panel.append(message('Há mais produtos. Informe um nome ou SKU mais específico.'));currentPanel=panel;
            }else if(result.status==='research_offer'){answerText(panel,result.message);researchOffer(result,panel);}
            else if(result.status==='needs_input'){for(const question of result.questions)panel.append(textMotion(question));}
            else if(result.status==='declined'||result.status==='answer')answerText(panel,result.message);
            else if(result.status==='research'){
                answerText(panel,result.message);
                if(result.sources.length)panel.append(sourceLinks(result.sources));
            }else if(result.status==='indicators'){
                panel.append(el('h3',{},result.message),...result.sections.map(section=>el('section',{class:'aerp-assistant-indicators'},
                    el('h4',{},section.title),el('dl',{},...section.metrics.map(metric=>el('div',{},el('dt',{},metric.label),
                        el('dd',{},metric.kind==='money'?money(metric.value):new Intl.NumberFormat('pt-BR').format(metric.value))))))));
            }
            if(Array.isArray(result.charts))for(const chart of result.charts)panel.append(chartCard(chart));
            if(result.status==='tool_result')panel.append(toolResult(result));
            else if(result.status==='report_link')panel.append(reportCard(result.report));
            else if(result.status==='report_list')panel.append(textMotion(result.message),
                el('div',{class:'aerp-assistant-report-list'},...result.reports.map(reportCard)));
            else if(result.status==='stock_result'){
                panel.append(textMotion(result.message));
                if(result.items.length)panel.append(el('ul',{class:'aerp-assistant-results'},...result.items.map(product=>el('li',{},
                    el('strong',{},product.name),el('small',{},' · '+product.sku+' · '+(product.quantity===null?'Sem controle de estoque':new Intl.NumberFormat('pt-BR').format(product.quantity)+' un.'))))));
                if(result.has_more)panel.append(message('Informe um nome ou SKU mais específico para filtrar os resultados.'));
            }
            else if(!['review','select_product','needs_input','declined','answer','research','research_offer','indicators'].includes(result.status))throw new Error('Não foi possível preparar uma resposta. Tente novamente.');
            if(typeof result.history_token==='string'&&result.history_token.length<=12000){
                historyToken=result.history_token;if(!activeThread)savedHistory(historyToken);
            }
            replyActions(panel,result.message);
            if(hintsEnabled&&result.status==='answer'&&result.quick_suggestion)panel.append(quickSuggestion(result.quick_suggestion));
            bubbleReply(panel);activity.replaceWith(panel);enter(panel);
        }catch(error){
            if(error.name!=='AbortError'&&stamp===generation&&drawer){
                if(['aerp_assistant_expired','aerp_assistant_token','aerp_assistant_thread_changed','aerp_assistant_thread'].includes(error.code)){chatToken=null;chatExpires=0;}
                if(['aerp_assistant_thread_changed','aerp_assistant_thread'].includes(error.code)){activeThread=null;activity.replaceWith(message('A conversa foi atualizada. Retome-a para continuar.'));sending=false;await resumeConversation();chatControl.value=text;return;}
                if(error.code==='aerp_assistant_history_expired'){historyToken=null;savedHistory(null);}
                if(text&&!selectionToken){chatControl.value=text;chatControl.style.height='auto';}
                activity.replaceWith(el('div',{class:'aerp-assistant-response'},errorBox(error)));
                if(text)chatControl.value=text;
            }
        }finally{
            if(stamp===generation&&drawer){sending=false;syncComposer();while(chatThread?.children.length>48)chatThread.firstElementChild.remove();scrollChat();chatControl.focus();}
        }
    }
    function reviewRows(proposal){
        const format=(value,type)=>value===null?'—':type==='money'?money(value):String(value),rows=el('dl',{class:'aerp-assistant-review'});
        for(const row of proposal.review.rows)rows.append(el('div',{},el('dt',{},row.label),el('dd',{},row.before!==null?el('span',{class:'aerp-assistant-before'},format(row.before,row.format),icon('arrow')):null,el('strong',{},format(row.after,row.format)))));
        return rows;
    }
    function clearApproval(note=''){
        if(approval&&note)approval.panel?.append(message(note));
        approval=null;if(approvalDock){approvalDock.replaceChildren();approvalDock.hidden=true;delete approvalDock.dataset.state;approvalDock.removeAttribute('aria-busy');}
    }
    function researchOffer(result,panel){
        clearApproval();approval={panel};approvalDock.hidden=false;
        approvalDock.append(el('div',{class:'hera-approval-summary'},icon('search'),el('div',{},el('strong',{},'Pesquisar fontes públicas'),el('p',{},result.query))),
            el('div',{class:'hera-approval-actions'},button('Pesquisar',()=>{const query=result.query;clearApproval();researchMode=true;chatControl.value=query;void sendChat();},'is-primary'),button('Agora não',()=>clearApproval('Pesquisa não enviada.'),'is-small')));
    }
    function chartCard(chart){
        // Server-owned aggregate projection, never model SVG/HTML/JS or URLs.
        if(!chart||!['money','count'].includes(chart.kind)||!Array.isArray(chart.items)||chart.items.length>12)return message('Gráfico indisponível.');
        const items=chart.items.filter(x=>typeof x.label==='string'&&x.label.length<=160&&Number.isSafeInteger(x.value));
        const max=Math.max(1,...items.map(x=>Math.abs(x.value)));
        const plot=el('div',{class:'hera-chart-plot'}),format=value=>chart.kind==='money'?money(value):new Intl.NumberFormat('pt-BR').format(value);
        for(const [index,item] of items.entries()){
            const bar=el('i',{'aria-hidden':'true'});bar.style.width=Math.max(1,Math.abs(item.value)/max*100)+'%';
            const row=button(el('span',{},el('span',{},item.label),el('strong',{},format(item.value)),el('span',{class:'hera-chart-rail'},bar)),()=>{row.classList.toggle('is-highlighted');row.setAttribute('aria-pressed',String(row.classList.contains('is-highlighted')));},'hera-chart-row',{'aria-pressed':'false','data-color':String(index%4)});plot.append(row);
        }
        const card=el('figure',{class:'hera-chart'},el('figcaption',{},icon('chart'),String(chart.title||'Indicadores')),plot,el('small',{},'Valores consultados no ERP · toque para destacar'));
        const toggle=button('Ver valores',()=>{const values=plot.classList.toggle('is-values');toggle.textContent=values?'Ver barras':'Ver valores';toggle.setAttribute('aria-pressed',String(values));},'is-small',{'aria-pressed':'false'});card.append(toggle);return card;
    }
    function chatReview(proposal,panel){
        clearApproval();const actor=principal();approval={panel};approvalDock.hidden=false;
        const amount=proposal.review.rows.find(row=>row.format==='money');
        const errors=el('div',{'aria-live':'polite'}),submit=button([icon('check'),'Aprovar'],()=>{void confirm();},'is-primary'),
            cancel=button('Recusar',()=>clearApproval('Proposta recusada. Nenhuma alteração foi salva.'),'is-small');
        const details=el('details',{class:'hera-approval-details'},el('summary',{},'Ver mais',icon('chevron')),reviewRows(proposal),message(proposal.review.notice),message('A revisão expira em até 10 minutos.'));
        approvalDock.append(el('div',{class:'hera-approval-summary'},icon('products'),el('div',{},el('strong',{},proposal.review.product_name),el('p',{},proposal.review.sku+(amount?' · '+money(amount.after):''))),el('span',{class:'hera-approval-state'},'Não salvo')),
            el('div',{class:'hera-approval-actions'},submit,cancel),details,errors);
        motion(approvalDock,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],300);
        async function confirm(){
            if(pending||sending||state.busy||!drawer||submit.disabled||actor!==principal())return;
            if(chatControl.value.trim()){toast('Envie a correção digitada ou limpe a mensagem antes de aprovar.');chatControl.focus();return;}
            pending=true;state.busy=true;submit.disabled=cancel.disabled=true;drawer.dataset.pending='1';syncComposer();const node=drawer,dock=approvalDock;let saved=false;dock.dataset.state='saving';dock.setAttribute('aria-busy','true');errors.replaceChildren(message('Registrando a alteração…'));
            try{
                const result=await api('assistant/confirm','POST',{proposal_token:proposal.proposal_token,confirmed:true,...(historyToken?{history_token:historyToken}:{}),...(activeThread?{thread:activeThread}:{})},false,{idempotencyKey:'assistant:'+proposal.request_id});
                if(drawer!==node||actor!==principal())return;uncertain=false;chatToken=result.conversation_token||null;chatExpires=Date.now()+540000;
                if(result.thread)activeThread=result.thread;
                if(result.history_token){historyToken=result.history_token;if(!activeThread)savedHistory(historyToken);}
                if(result.history_unavailable){chatToken=null;activeThread=null;historyToken=null;}
                saved=true;dock.dataset.state='saved';dock.setAttribute('aria-busy','false');errors.replaceChildren();
                dock.querySelector('.hera-approval-state').textContent='Salvo';submit.replaceChildren(icon('check'),document.createTextNode('Aprovado'));cancel.hidden=true;
                const note=panel.querySelector('.hera-proposal-status');if(note)note.textContent='Aprovado e salvo.';
                panel.append(el('div',{class:'aerp-assistant-chat-completed',role:'status'},icon('check'),el('span',{},'Salvo · '+proposal.review.product_name)));
                setMood('happy');await motion(dock,[{transform:'scale(1)',opacity:1},{transform:'scale(1.015)',opacity:1},{transform:'scale(1)',opacity:1}],460);
                if(drawer===node&&approvalDock===dock)clearApproval();
            }catch(error){
                if(drawer!==node||actor!==principal())return;uncertain=Boolean(error.retryable);dock.dataset.state=uncertain?'uncertain':'failed';dock.setAttribute('aria-busy','false');errors.replaceChildren(errorBox(error));submit.textContent=uncertain?'Confirmar o mesmo envio':'Aprovar';submit.disabled=!uncertain;cancel.disabled=uncertain;setMood('error');
            }finally{pending=false;state.busy=false;if(drawer===node){node.dataset.pending='0';syncComposer();scrollChat();if(!uncertain)chatControl.focus();if(saved&&actor===principal())void Promise.resolve(refreshAfterMutation()).catch(()=>toast('Alteração salva. Atualize a lista para conferir.'));}}
        }
    }
    async function begin(action){
        if(pending||sending||!drawer)return;chatMode=false;syncComposer();const stamp=++generation;replace(actionsHeader(action),conversation(action,'Vamos preparar esta alteração.'),busy('Preparando a solicitação…'));
        try{const ctx=await request('assistant/context',{action});if(stamp!==generation||!drawer)return;if(action==='product.create')edit(action,ctx,null);else search(action,ctx);}
        catch(error){if(error.name!=='AbortError'&&stamp===generation)replace(actionsHeader(action),errorBox(error),button('Tentar novamente',()=>begin(action)));}
    }
    function search(action,ctx){
        const query=input('query','','search',{required:true,minlength:2,maxlength:100,placeholder:'Nome, SKU ou código de barras',autocomplete:'off'}),results=el('div',{class:'aerp-assistant-results','aria-live':'polite'}),submit=button('Buscar produto',()=>{},'is-primary',{type:'submit'}),form=el('form',{class:'aerp-assistant-search'},field('Qual produto?',query,true),submit);
        replace(actionsHeader(action),conversation(action,'Busque e selecione o produto que deseja alterar.'),form,results);
        form.addEventListener('submit',async event=>{event.preventDefault();if(!form.reportValidity())return;const stamp=generation;submit.disabled=true;results.replaceChildren(message('Buscando…'));try{const response=await request('assistant/products',{context_token:ctx.context_token,query:query.value.trim()});if(stamp!==generation||!drawer)return;results.replaceChildren(...response.items.map(product=>button(el('span',{class:'aerp-assistant-result'},el('strong',{},product.name),el('small',{},product.sku+' · '+product.stock+' em estoque'),icon('arrow')),()=>edit(action,ctx,product))));if(!response.items.length)results.append(message('Nenhum produto encontrado. Confira o nome ou o SKU.'));if(response.has_more)results.append(message('Há mais resultados. Digite um nome ou SKU mais específico.'));}catch(error){if(error.name!=='AbortError'&&stamp===generation)results.replaceChildren(errorBox(error));}finally{submit.disabled=false;}});query.focus();
    }
    function edit(action,ctx,product,draft=null){
        const form=el('form',{class:'aerp-assistant-form'}),errors=el('div',{'aria-live':'polite'}),controls={};
        const add=(name,label,value='',attrs={},parent=form)=>{const control=input(name,String(value??''),'text',attrs);controls[name]=control;parent.append(field(label,control,true));return control;};
        if(action.startsWith('product.')) {
            add('name','Nome · obrigatório',product?.name||'',{required:true,maxlength:190});add('sku','SKU · obrigatório',product?.sku||'',{required:true,maxlength:100});
            add('price','Preço de venda · obrigatório',product?(product.price_cents/100).toFixed(2):'',{required:true,inputmode:'decimal',placeholder:'0,00'});
            const details=el('details',{class:'aerp-assistant-details'},el('summary',{},'Mais dados do produto',icon('chevron'))),extra=el('div',{});details.append(extra);form.append(details);
            add('barcode','Código de barras',product?.barcode||'',{maxlength:100},extra);add('category','Categoria',product?.category||'',{maxlength:100},extra);add('cost','Custo',product?.cost_cents!==undefined?(product.cost_cents/100).toFixed(2):'',{inputmode:'decimal',placeholder:'0,00'},extra);
            if(action==='product.create'&&feature('inventory')&&can('stock_manage')){add('stock','Estoque inicial','',{inputmode:'numeric',placeholder:'0'},extra);add('min_stock','Estoque mínimo','',{inputmode:'numeric',placeholder:'0'},extra);}
        }else {
            form.append(el('div',{class:'aerp-assistant-selected'},icon('products'),el('div',{},el('strong',{},product.name),el('small',{},product.sku+' · '+product.stock+' em estoque'))));
            add('quantity',action==='stock.adjust'?'Quantidade · positiva para entrada, negativa para saída':'Quantidade total após a contagem','',{required:true,inputmode:action==='stock.adjust'?'text':'numeric',placeholder:action==='stock.adjust'?'Ex.: 5 ou -2':'Ex.: 12'});
            add('reason','Motivo · obrigatório','',{required:true,maxlength:190});
            if(action==='stock.set')form.append(message('Informe o total contado, não a diferença. Para receber uma compra com documento, use o recebimento de compras.'));
        }
        const review=button(el('span',{class:'aerp-button-content'},'Revisar alteração',icon('arrow')),()=>{},'is-primary',{type:'submit'});form.append(errors,review);replace(actionsHeader(action),conversation(action,action==='product.create'?'Preencha os dados do novo produto. Você confere tudo antes de salvar.':action==='product.update'?'Altere os campos necessários. Os demais dados serão preservados.':'Informe a quantidade e o motivo. Vou mostrar como ficará o estoque.'),form);
        const original=Object.fromEntries(Object.entries(controls).map(([key,node])=>[key,node.value]));
        if(draft)for(const [key,value] of Object.entries(draft))if(controls[key])controls[key].value=value;
        form.addEventListener('submit',async event=>{
            event.preventDefault();if(!form.reportValidity())return;const stamp=generation;review.disabled=true;errors.replaceChildren(busy('Preparando a revisão…'));
            try {
                let payload={};
                if(action.startsWith('product.')){
                    const values={name:controls.name.value.trim(),sku:controls.sku.value.trim(),price_cents:cents(controls.price.value),barcode:controls.barcode.value.trim()||null,category:controls.category.value.trim()};
                    if(controls.cost.value.trim()!=='')values.cost_cents=cents(controls.cost.value);
                    if(action==='product.create'){payload=values;for(const key of ['stock','min_stock'])if(controls[key]?.value.trim())payload[key]=integer(controls[key].value,0);}
                    else {
                        const map={name:'name',sku:'sku',price:'price_cents',barcode:'barcode',category:'category',cost:'cost_cents'},changes={};
                        for(const [field,key] of Object.entries(map))if(controls[field].value!==original[field]){if(field==='cost'&&controls.cost.value.trim()==='')throw new Error('Para zerar o custo, informe 0.');changes[key]=values[key];}
                        if(!Object.keys(changes).length)throw new Error('Altere pelo menos um campo antes de revisar.');
                        payload={product_ref:product.product_ref,version:product.version,changes};
                    }
                }else payload={product_ref:product.product_ref,version:product.version,[action==='stock.adjust'?'delta':'stock']:integer(controls.quantity.value,action==='stock.adjust'?-1000000:0),reason:controls.reason.value.trim()};
                const draft=Object.fromEntries(Object.entries(controls).map(([key,node])=>[key,node.value]));
                const response=await request('assistant/propose',{context_token:ctx.context_token,proposal:{...ctx.envelope,payload}});if(stamp!==generation||!drawer)return;showReview(response,()=>edit(action,ctx,product,draft));
            }catch(error){if(error.name!=='AbortError'&&stamp===generation){errors.replaceChildren(errorBox(error));for(const node of form.querySelectorAll('details'))node.open=true;}}
            finally{review.disabled=false;}
        });controls.name?.focus();
    }
    function showReview(proposal,editAgain){
        const rows=reviewRows(proposal);
        // Own the disabled state here. The shared async-button helper must not
        // re-enable a receipt after a definitive refusal from the server.
        const errors=el('div',{'aria-live':'polite'}),submit=button(el('span',{class:'aerp-button-content'},icon('check'),'Confirmar alteração'),()=>{void confirm();},'is-primary'),editButton=button('Editar proposta',editAgain,'is-small');
        replace(conversation(proposal.action,'Confira os dados abaixo. A alteração será registrada quando você confirmar.'),el('div',{class:'aerp-assistant-review-title'},el('span',{class:'aerp-assistant-eyebrow'},'REVISÃO'),el('h3',{},proposal.review.title),el('p',{},proposal.review.product_name+' · '+proposal.review.sku)),rows,message(proposal.review.notice),errors,el('div',{class:'aerp-assistant-confirm-actions'},submit,editButton),message('A revisão expira em até 10 minutos. O estoque será conferido novamente ao confirmar.'));
        async function confirm(){
            if(pending||state.busy||!drawer||submit.disabled)return;pending=true;state.busy=true;drawer.dataset.pending='1';submit.disabled=editButton.disabled=true;const node=drawer,actor=principal();let saved=false;errors.replaceChildren(busy('Registrando a alteração…'));submit.textContent='Confirmando…';
            try{
                await api('assistant/confirm','POST',{proposal_token:proposal.proposal_token,confirmed:true},false,{idempotencyKey:'assistant:'+proposal.request_id});
                if(drawer!==node||actor!==principal())return;saved=true;uncertain=false;node.dataset.pending='0';
                const completed=el('div',{class:'aerp-assistant-chat-completed',role:'status'},icon('check'),el('div',{},el('strong',{},'Alteração registrada'),el('p',{},proposal.review.product_name)));
                if(providerConfigured){
                    chatMode=true;if(!chatThread)chatThread=newThread();chatThread.append(completed);replace(chatThread);scrollChat();
                }else{
                    replace(completed,button('Preparar outra ação',home,'is-primary'));
                }
                
            }catch(error){
                if(drawer!==node)return;uncertain=Boolean(error.retryable);errors.replaceChildren(errorBox(error));if(!uncertain)errors.append(button('Voltar às ações',home,'is-small'));submit.textContent=error.retryable?'Tentar confirmar o mesmo envio':'Confirmar alteração';submit.disabled=!error.retryable;editButton.disabled=Boolean(error.retryable);
            }finally{pending=false;state.busy=false;if(drawer===node){node.dataset.pending='0';syncComposer();if(chatMode)chatControl.focus();if(saved&&actor===principal())void Promise.resolve(refreshAfterMutation()).catch(()=>toast('Alteração salva. Atualize a lista para conferir os dados.'));}}
        }
    }
    return {available,open,dispose,hasPending:()=>pending||uncertain};
};
