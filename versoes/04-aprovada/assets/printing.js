window.AERP_PRINTING=function(ui){
    'use strict';
    const {state,api,el,button,input,select,field,muted,modal,can,toast,browserPrint,preferences}=ui;
    const labels={queued:'Na fila — aguardando o aplicativo',claimed:'Em processamento — aguarde',submitted:'Aceito pelo Windows — confira o papel',uncertain:'Resultado incerto — confira a impressora',failed:'Não enviado à impressora',cancelled:'Envio cancelado ou expirado'};
    async function open(){
        const company=state.session.company.id;
        const body=el('div',{class:'aerp-print-setup'}),popup=modal('Impressoras do caixa',body);
        let deviceSequence=0;
        body.append(el('p',{},'Use o aplicativo Windows para imprimir sem abrir a janela do navegador.'),button('Papel e impressão automática',preferences));
        if(!can('company_settings')){body.append(muted('O responsável pela empresa conecta as impressoras. Você pode imprimir as vendas do seu caixa.'));return;}
        async function draw(){
            if(!popup.dialog.open||state.session?.company?.id!==company)return;
            const sequence=++deviceSequence,data=await api('printing/devices');if(sequence!==deviceSequence||!popup.dialog.open||state.session?.company?.id!==company)return;
            const list=el('div',{class:'aerp-print-devices'});
            for(const d of data.items){
                const row=el('section',{class:'aerp-print-device'},el('strong',{},d.name),muted(d.register_name+' · '+({pending:'Aguardando conexão',active:'Conectado',revoked:'Revogado'}[d.status]||d.status)));
                if(d.status==='active')row.append(muted(d.last_seen_at?'Último contato: '+new Date(d.last_seen_at.replace(' ','T')+'Z').toLocaleString('pt-BR'):'Sem contato recente'));
                if(d.status==='pending')row.append(button('Ver código de conexão',()=>pair(d.public_id)));
                if(d.status!=='revoked')row.append(button('Desconectar',async()=>{if(!window.confirm('Desconectar este aplicativo? Impressões pendentes serão interrompidas.'))return;await api('printing/revoke','POST',{device_id:d.public_id});await draw();},'is-small'));
                list.append(row);
            }
            body.querySelector('.aerp-print-devices')?.remove();body.append(list);
        }
        async function pair(id){
            const data=await api('printing/pairing-code?device_id='+encodeURIComponent(id));
            const code=input('pairing',data.code,'text',{readonly:true,'aria-label':'Código temporário de conexão',autocomplete:'off',spellcheck:'false'});
            const endpoint=input('endpoint',data.endpoint,'url',{readonly:true,'aria-label':'Endereço de conexão'});
            const p=modal('Conectar o aplicativo Windows',el('div',{class:'aerp-print-setup'},el('ol',{},el('li',{},'Abra ERP-PDV Impressoras no computador do caixa.'),el('li',{},'Escolha a impressora instalada e a largura do papel.'),el('li',{},'Cole o endereço e o código abaixo. Clique em Conectar.')),field('Endereço do servidor',endpoint),field('Código válido por 5 minutos, de uso único',code),button('Copiar código',async()=>{await navigator.clipboard.writeText(data.code);toast('Código copiado.');}),muted('Não compartilhe o código. Ele conecta um computador ao caixa escolhido.')));
            p.dialog.addEventListener('close',()=>{code.value='';endpoint.value='';draw().catch(()=>{});},{once:true});
        }
        const registers=await api('registers?per_page=100');
        const name=input('name','Computador do caixa','text',{required:true,maxlength:100});
        const register=select('register_id',registers.items.map(r=>[r.id,r.name]));
        body.append(el('div',{class:'aerp-print-device'},field('Nome deste computador',name),field('Caixa que ele poderá imprimir',register),button('Conectar computador',async()=>{const d=await api('printing/devices','POST',{name:name.value.trim(),register_id:Number(register.value)});await draw();await pair(d.device_id);},'is-primary')));
        await draw();
        const stop=ui.autoRead?.(draw,{interval:15000,valid:()=>popup.dialog.open&&state.session?.company?.id===company,ready:()=>!body.contains(document.activeElement)})||(()=>{});
        popup.dialog.addEventListener('close',stop,{once:true});
    }
    async function print(order,automatic=false){
        if(!window.AERP_FISCAL)throw new Error('Atualize o painel para conferir a impressão fiscal.');
        if(await window.AERP_FISCAL(ui).print(order,automatic))return;
        if(automatic&&!state.session.preferences?.auto_print)return;
        const company=state.session.company.id;
        const data=await api('printing/devices?order_id='+order.id);
        if(state.session?.company?.id!==company)return;
        const active=data.items.filter(d=>d.status==='active');
        if(!active.length){
            modal('Imprimir recibo',el('div',{class:'aerp-print-setup'},muted('Este caixa ainda não tem um aplicativo de impressão conectado.'),button('Imprimir pelo navegador',()=>browserPrint(order),'is-primary'),button('Configurar impressora',open)));
            return;
        }
        const d=active[0],box=el('div',{class:'aerp-print-setup'}),popup=modal('Recibo da venda #'+order.id,box);
        box.append(el('strong',{},d.name),muted('Recibo gerencial. Não substitui a NFC-e.'),muted('Você pode fechar esta janela; o envio continua.'));
        const status=el('p',{role:'status','aria-live':'polite'}),controls=el('div',{class:'aerp-form-actions'});box.append(status,controls);
        let job,stop=()=>{};
        const valid=()=>popup.dialog.open&&state.session?.company?.id===company;
        const draw=()=>{
            status.textContent=job?(labels[job.state]||'Confira o estado do envio.'):'Pronto para enviar.';controls.replaceChildren();
            if(!job)controls.append(button('Enviar para impressora',()=>send(false),'is-primary'));
            else if(!['queued','claimed'].includes(job.state))controls.append(button('Solicitar outra via',()=>{
                const reason=input('reason','','text',{required:true,maxlength:190,placeholder:'Ex.: papel acabou'});
                const review=modal('Conferir antes de reimprimir',el('div',{class:'aerp-print-setup'},muted('Confira o papel e a fila do Windows. Uma segunda via pode duplicar a impressão anterior.'),field('Motivo da segunda via',reason),button('Conferi — enviar outra via',async()=>{if(!reason.value.trim()){reason.reportValidity();return;}await send(true,reason.value.trim());review.close();},'is-primary')));
            }));
        };
        async function refresh(){
            if(!valid())return;const jobs=await api('printing/jobs?order_id='+order.id);if(!valid())return;
            job=jobs.items[0];draw();
        }
        async function send(reprint,reason){if(!valid())return;job=await api('printing/jobs','POST',{device_id:d.public_id,order_id:Number(order.id),...(reprint?{reprint:true,reason}:{})});if(!valid())return;draw();await refresh();}
        popup.dialog.addEventListener('close',()=>stop(),{once:true});
        // A repeated click returns the original job; only an explicit reviewed second copy creates a new one.
        await send(false);
        stop=ui.autoRead?.(async()=>{try{await refresh();}catch(error){if(valid())status.textContent='Consulta indisponível. Aguardando conexão para conferir o envio.';throw error;}},{interval:5000,valid,ready:()=>Boolean(job&&['queued','claimed'].includes(job.state))})||(()=>{});
    }
    return {open,print};
};
