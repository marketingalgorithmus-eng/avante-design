/* Personal credentials never enter the generic command replay map or browser storage. */
window.AERP_MY_ACCOUNT=function(ui){
    'use strict';
    const {cfg,state,api,el,button,input,field,icon}=ui;let epoch=0;
    function dispose(){++epoch;}
    async function send(path,method,body){
        const url=new URL(String(cfg.root),location.href);
        if(url.origin!==location.origin)throw Error('Não foi possível conectar à sua conta.');
        if(url.searchParams.has('rest_route'))url.searchParams.set('rest_route',url.searchParams.get('rest_route').replace(/\/+$/,'')+'/'+path);
        else url.pathname=url.pathname.replace(/\/+$/,'')+'/'+path;
        const response=await fetch(url,{method,credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'X-WP-Nonce':cfg.nonce,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body)});
        const text=await response.text();let data={};if(text.length<=16384){try{data=JSON.parse(text);}catch(_){}}
        if(!response.ok){const error=Error(response.status>=500?'Não foi possível confirmar a alteração. Atualize o acesso.':typeof data.message==='string'&&data.message.length<=400?data.message:'Não foi possível concluir a alteração.');error.field=typeof data.data?.field==='string'?data.data.field:null;error.status=response.status;throw error;}
        if(!data||typeof data!=='object'||text.length>16384)throw Error('Não foi possível confirmar a alteração. Atualize o acesso.');
        return data;
    }
    function inlineError(form,box,error){
        form.querySelectorAll('[aria-invalid=true]').forEach(node=>node.removeAttribute('aria-invalid'));
        box.textContent=error.message;box.hidden=false;
        const control=[...form.elements].find(node=>node.name===error.field);
        if(control){control.setAttribute('aria-invalid','true');control.setAttribute('aria-describedby',box.id);control.focus();}
        else box.focus();
    }
    function acceptInvitation(){
        const code=input('invitation_code','','text',{required:true,maxlength:64,autocomplete:'off',placeholder:'Cole o código recebido','aria-label':'Código do convite'}),message=el('div',{class:'aerp-invitation-preview','aria-live':'polite'});
        let preview=null,busy=false;
        const submit=button('Conferir convite',async()=>{
            if(busy||!code.reportValidity())return;busy=true;submit.disabled=true;
            try{
                const current=code.value.trim();if(!/^[a-f0-9]{64}$/.test(current))throw Error('Confira o código de 64 caracteres.');
                const data=await send('me/team-invitation','POST',{code:current,confirm:preview===current});
                if(!popup.dialog.open)return;
                if(data.accepted){code.value='';preview=null;message.replaceChildren(el('strong',{},'Vínculo aceito com '+data.company.name+'.'),el('p',{},'Atualize o acesso para selecionar a empresa.'),button('Atualizar acesso',()=>location.reload(),'is-primary'));submit.hidden=true;code.hidden=true;}
                else{preview=current;message.replaceChildren(el('strong',{},data.company.name),el('p',{},data.role),el('ul',{},data.permissions.map(p=>el('li',{},p))));submit.textContent='Aceitar vínculo com esta empresa';}
            }catch(error){message.replaceChildren(el('p',{role:'alert',class:'aerp-form-error'},error.message));}
            finally{busy=false;submit.disabled=false;}
        },'is-primary');
        code.addEventListener('input',()=>{preview=null;message.replaceChildren();submit.textContent='Conferir convite';});
        const popup=ui.modal('Aceitar convite da equipe',el('div',{class:'aerp-invitation-code'},el('p',{},'Use a conta do e-mail que recebeu o convite. Confira a empresa e os acessos antes de aceitar.'),code,message,submit));
        popup.dialog.addEventListener('close',()=>{preview=null;code.value='';},{once:true});return popup;
    }
    async function render(){
        const current=++epoch,account=await api('me/account');if(current!==epoch)return el('div');
        let version=account.version;const name=input('name',account.name,'text',{required:true,minlength:2,maxlength:100,autocomplete:'name'});
        const nameError=el('p',{id:'aerp-account-name-error',class:'aerp-form-error',role:'alert',tabindex:-1,hidden:true});
        const nameSubmit=el('button',{class:'aerp-button is-primary',type:'submit'},'Salvar nome');
        const nameForm=el('form',{class:'aerp-account-section'},el('div',{class:'aerp-account-section-title'},icon('customers'),el('h2',{},'Seu nome')),field('Nome de exibição',name,true),nameError,el('div',{class:'aerp-account-section-actions'},nameSubmit));
        const status=el('p',{class:'aerp-account-status',role:'status',hidden:true});
        const initial=el('span',{class:'aerp-account-monogram','aria-hidden':'true'},String(account.name||'U').slice(0,1).toUpperCase());
        const heading=el('strong',{},account.name);
        const panel=el('div',{class:'aerp-my-account'},el('header',{class:'aerp-account-heading'},initial,el('div',{},heading,el('span',{},'Minha conta'))),status,nameForm);
        nameForm.addEventListener('submit',async event=>{event.preventDefault();if(nameSubmit.disabled||!nameForm.reportValidity())return;nameSubmit.disabled=true;nameSubmit.textContent='Salvando…';nameError.hidden=true;try{const data=await send('me/account','PUT',{name:name.value.trim(),version});version=data.version;if(current!==epoch)return;name.value=data.name;cfg.userName=data.name;cfg.currentAccountName=data.name;if(state.session?.user){state.session.user.name=data.name;state.session.user.account_name=data.name;}initial.textContent=data.name.slice(0,1).toUpperCase();heading.textContent=data.name;document.querySelectorAll('.aerp-user-name,.aerp-user-menu-name').forEach(node=>node.textContent=data.name);document.querySelectorAll('.aerp-user .aerp-avatar').forEach(node=>node.textContent=data.name.slice(0,1));status.textContent='Nome atualizado.';status.hidden=false;ui.onNameChange?.(data.name);}catch(error){if(current===epoch)inlineError(nameForm,nameError,error);}finally{nameSubmit.disabled=false;nameSubmit.textContent='Salvar nome';}});
        const currentPassword=input('current_password','','password',{required:true,maxlength:4096,autocomplete:'current-password'}),newPassword=input('password','','password',{required:true,minlength:15,maxlength:128,autocomplete:'new-password'}),confirm=input('confirm','','password',{required:true,minlength:15,maxlength:128,autocomplete:'new-password'});
        const passwordError=el('p',{id:'aerp-account-password-error',class:'aerp-form-error',role:'alert',tabindex:-1,hidden:true});
        const passwordSubmit=el('button',{class:'aerp-button is-primary',type:'submit'},'Alterar senha e sair');
        const passwordForm=el('form',{class:'aerp-account-section'},el('div',{class:'aerp-account-section-title'},icon('lock'),el('h2',{},'Senha de acesso')),field('Senha atual',currentPassword,true),el('div',{class:'aerp-fields'},field('Nova senha · 15 a 128 caracteres',newPassword),field('Repita a nova senha',confirm)),el('p',{class:'aerp-account-security-note'},'A alteração encerra o acesso em todos os dispositivos.'),passwordError,el('div',{class:'aerp-account-section-actions'},passwordSubmit));
        confirm.addEventListener('input',()=>confirm.setCustomValidity(''));newPassword.addEventListener('input',()=>confirm.setCustomValidity(''));
        passwordForm.addEventListener('submit',async event=>{
            event.preventDefault();if(passwordSubmit.disabled)return;confirm.setCustomValidity(confirm.value===newPassword.value?'':'Repita a mesma nova senha.');if(!passwordForm.reportValidity())return;
            passwordSubmit.disabled=true;passwordSubmit.textContent='Alterando…';passwordError.hidden=true;state.busy=true;
            try{
                const data=await send('me/account/password','POST',{current_password:currentPassword.value,password:newPassword.value,confirm:confirm.value,version});
                if(data.changed!==true||data.reauthenticate!==true)throw Error('Não foi possível confirmar a alteração. Tente entrar novamente.');
                const url=new URL(data.login_url,location.href);if(url.origin!==location.origin||!['http:','https:'].includes(url.protocol))throw Error('Sua senha foi alterada. Entre novamente.');
                panel.replaceChildren(el('section',{class:'aerp-account-complete',role:'status'},icon('lock'),el('h2',{},'Senha alterada'),el('p',{},'Entre novamente com sua nova senha.'),button('Entrar novamente',()=>location.assign(url.href),'is-primary')));
                ui.onSignedOut?.();
            }catch(error){if(current===epoch)inlineError(passwordForm,passwordError,error);}
            finally{currentPassword.value='';newPassword.value='';confirm.value='';state.busy=false;passwordSubmit.disabled=false;passwordSubmit.textContent='Alterar senha e sair';}
        });
        if(account.mfa&&typeof account.mfa.url==='string'){
            const url=new URL(account.mfa.url,location.href);
            if(url.origin===location.origin&&['https:','http:'].includes(url.protocol)){
                const active=account.mfa.enabled===true;
                const deadline=new Date(Number(account.mfa.required_at)*1000);
                const validDate=Number.isFinite(deadline.getTime());
                const label=active?'Ativada':validDate
                    ?'Obrigatória a partir de '+deadline.toLocaleString('pt-BR',{dateStyle:'long',timeStyle:'short',timeZone:'America/Sao_Paulo'})
                    :'Configure seu aplicativo autenticador.';
                panel.append(el('section',{class:'aerp-account-section'},
                    el('div',{class:'aerp-account-section-title'},icon('lock'),el('h2',{},'Autenticação em duas etapas')),
                    el('p',{class:'aerp-account-mfa-state'},label),
                    el('div',{class:'aerp-account-section-actions'},el('a',{class:'aerp-button is-primary',href:url.href},
                        active?'Trocar autenticador':'Configurar autenticador'))
                ));
            }
        }
        panel.append(passwordForm);return panel;
    }
    return {render,dispose,acceptInvitation};
};
