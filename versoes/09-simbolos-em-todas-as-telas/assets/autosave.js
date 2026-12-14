/* Serialized, versioned autosave. An uncertain write retains exactly its original body/key. */
window.AERP_AUTOSAVE=function(ui){
    'use strict';
    const {state,el,button,modal,icon}=ui;
    function open(options){
        const status=el('span',{class:'aerp-autosave-status',role:'status'},icon('check'),el('span',{},'Salva ao sair do campo'));
        const error=el('p',{class:'aerp-form-error',role:'alert',hidden:true});
        const form=el('form',{class:'aerp-form aerp-autosave-form'},el('div',{class:'aerp-fields'},options.fields),error);
        const popup=modal(options.label,form,false,options.anchor);
        const controls=[...form.querySelectorAll('input,select,textarea,button')];
        const originalDisabled=new Map(controls.map(node=>[node,node.disabled]));
        let baseline=JSON.stringify(options.initial),pending=null,inFlight=null,timer=null,conflict=false,disposed=false,failed=false;
        const retry=button('Tentar confirmar',()=>commit(),'is-small',{hidden:true});
        const discard=button('Descartar ajuste',()=>{
            if(inFlight||pending)return;
            clearTimeout(timer);disposed=true;
            popup.dialog.dataset.dirty='0';popup.beforeClose=null;popup.close();
        },'is-small',{hidden:true});
        const reload=button('Carregar estoque atual',async()=>{
            if(inFlight||disposed)return;
            try{
                await options.reload();if(disposed)return;
                baseline=JSON.stringify(options.value());conflict=false;failed=false;error.hidden=true;reload.hidden=true;discard.hidden=true;
                controls.forEach(node=>node.disabled=originalDisabled.get(node));popup.dialog.dataset.dirty='0';say('Confira o estoque atual antes de editar.');
            }catch(failure){if(!disposed)showError(failure);}
        },'is-small',{hidden:true});
        form.append(el('div',{class:'aerp-autosave-footer'},status,retry,reload,discard));
        function say(text,saved=false){status.replaceChildren(icon(saved?'check':'clock'),el('span',{},text));status.classList.toggle('is-saved',saved);}
        function showError(failure){error.textContent=failure.message;error.hidden=false;failed=true;discard.hidden=Boolean(pending);}
        function snapshot(){if(!form.reportValidity()){discard.hidden=false;return null;}return options.value();}
        function changed(){
            if(disposed||pending||conflict)return;
            popup.dialog.dataset.dirty='1';error.hidden=true;failed=false;discard.hidden=true;say('Alteração pendente');
        }
        function schedule(){clearTimeout(timer);if(!pending&&!conflict&&!disposed)timer=setTimeout(()=>commit(),160);}
        async function flush(){
            clearTimeout(timer);
            if(disposed||conflict)return false;
            if(state.busy&&!pending){say('Aguarde a outra operação e tente novamente.');return false;}
            let values,body;
            try{
                values=pending?null:snapshot();if(!pending&&!values)return false;
                if(!pending&&JSON.stringify(values)===baseline){popup.dialog.dataset.dirty='0';say('Estoque atualizado',true);return true;}
                body=pending||options.payload(values);
            }catch(failure){showError(failure);return false;}
            state.busy=true;popup.dialog.dataset.busy='1';popup.dialog.dataset.dirty='1';retry.hidden=true;say('Salvando…');error.hidden=true;
            try{
                const result=await options.save(body);
                if(disposed)return false;
                options.saved(result);pending=null;failed=false;discard.hidden=true;popup.dialog.dataset.pending='0';
                // Baseline is the submitted value, never later keystrokes.
                const {version,reason,...savedValues}=body;baseline=JSON.stringify(savedValues);
                const same=JSON.stringify(options.value())===baseline;
                popup.dialog.dataset.dirty=same?'0':'1';say(same?'Estoque atualizado':'Salvando próxima alteração…',same);
                controls.forEach(node=>node.disabled=originalDisabled.get(node));return true;
            }catch(failure){
                if(disposed)return false;
                pending=failure.retryable?body:null;conflict=failure.status===409&&failure.code==='aerp_version';
                popup.dialog.dataset.pending=pending?'1':'0';showError(failure);
                controls.forEach(node=>node.disabled=pending||conflict?true:originalDisabled.get(node));
                retry.hidden=!pending;reload.hidden=!conflict;
                say(pending?'Envio sem confirmação. Tente confirmar o mesmo ajuste.':conflict?'O estoque mudou. Carregue a posição atual.':'Não salvo. Confira o campo e tente sair novamente.');return false;
            }finally{
                popup.dialog.dataset.busy='0';state.busy=Boolean(pending)&&!disposed;
            }
        }
        async function commit(){
            if(inFlight){await inFlight;if(pending||conflict||failed)return false;}
            if(disposed)return false;
            if(!inFlight){inFlight=flush();const success=await inFlight;inFlight=null;if(!success)return false;}
            // Changes made during the request are sent in order with the new version.
            try{if(!pending&&JSON.stringify(options.value())!==baseline)return commit();}catch(failure){showError(failure);return false;}
            return true;
        }
        popup.beforeClose=()=>commit();
        form.addEventListener('input',changed);
        form.addEventListener('change',()=>{changed();schedule();});
        form.addEventListener('focusout',event=>{if(event.target.matches('input,select,textarea'))schedule();});
        form.addEventListener('submit',event=>{event.preventDefault();commit();});
        popup.dialog.addEventListener('close',()=>{disposed=true;clearTimeout(timer);options.closed?.();},{once:true});
        if(JSON.stringify(options.value())!==baseline){changed();schedule();}
        return popup;
    }
    return {open};
};
