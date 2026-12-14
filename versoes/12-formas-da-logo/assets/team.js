window.AERP_TEAM=function(ui){
    'use strict';
    const {state,api,el,button,input,field,select,muted,icon,formModal,table,paging,getActions,modal}=ui;
    let policy=null;
    const groups=[['Catálogo e estoque',['product_read','product_manage','product_cost_read','product_profit_read','stock_manage','stock_count','stock_approve','purchase_manage']],
        ['Clientes e fornecedores',['contact_read','contact_manage','vendor_read','vendor_manage']],['Vendas e produção',['quote_read','quote_manage','sale_manual','sale_create','sale_discount','order_read','order_all','order_attach','sale_refund','counter_send','counter_receive']],
        ['Caixa e financeiro',['cash_read','cash_totals_read','cash_manage','cash_all','finance_read','finance_manage','expense_manage']],['Pessoas e contratos',['contracts_read','contracts_manage','payroll_read','payroll_manage']],['Análises e configurações',['report_read','audit_read','company_settings']]];
    function editor(member=null,initialRole='cashier',initialMode='new'){
        if(!policy)return;
        const company=state.session?.company?.id;let invitation=false;
        const mode=member?null:select('account_mode',[['new','Criar conta nova'],['invite','Convidar conta existente']],initialMode);
        const role=select('role',Object.entries(policy.roles),member?.role||initialRole),checks=new Map();
        let accessDetails;const counter=el('span',{class:'aerp-access-count'}),grid=el('div',{class:'aerp-capability-grid'});
        const confirmation=input('confirm_owner','1','checkbox',{required:true});
        const warning=el('div',{class:'aerp-wide aerp-owner-warning'},icon('team'),el('p',{},'Um proprietário pode alterar configurações, acessar os recursos do plano e gerir outros usuários desta empresa.'),field('Confirmo o acesso de proprietário ou a alteração deste proprietário',confirmation,true));
        for(const [label,keys] of groups){
            const section=el('section',{class:'aerp-capability-group'},el('h3',{},label));
            for(const key of keys){
                const control=input('cap_'+key,'1','checkbox');checks.set(key,control);
                section.append(el('label',{class:'aerp-capability-option'},control,el('span',{},policy.permissions[key])));
                control.addEventListener('change',()=>{
                    if(control.checked){const add=cap=>{for(const dep of policy.dependencies[cap]||[]){if(!checks.get(dep)?.checked){checks.get(dep).checked=true;add(dep);}}};add(key);}
                    else{let changed;do{changed=false;for(const [cap,deps]of Object.entries(policy.dependencies))if(checks.get(cap)?.checked&&deps.some(d=>!checks.get(d)?.checked)){checks.get(cap).checked=false;changed=true;}}while(changed);}
                    updateCount();
                });
            }
            grid.append(section);
        }
        function updateCount(){counter.textContent=[...checks.values()].filter(c=>c.checked).length+' permissões';}
        function setRole(first=false){
            const custom=role.value==='custom',allowed=first&&member?member.permissions:policy.presets[role.value]||[];
            for(const [key,control]of checks){if(!custom||first)control.checked=allowed.includes(key);control.disabled=!custom;}
            warning.hidden=role.value!=='owner'&&member?.role!=='owner';confirmation.disabled=warning.hidden;confirmation.checked=false;
            updateCount();if(accessDetails)accessDetails.open=custom;
        }
        role.addEventListener('change',()=>setRole());setRole(true);
        accessDetails=el('details',{class:'aerp-wide aerp-access-editor'},el('summary',{},icon('lock'),el('strong',{},'Revisar acessos'),counter),el('p',{class:'aerp-section-hint'},'Use um cargo pronto ou escolha Personalizado para ajustar cada acesso.'),grid);
        accessDetails.open=role.value==='custom';const content=accessDetails;
        const accountantNote=el('p',{class:'aerp-wide aerp-accountant-note'},'Contador começa com consulta ao financeiro e relatórios autorizados. Folha, contratos, clientes, estoque, configurações e alterações exigem concessão específica.');
        const syncAccountant=()=>accountantNote.hidden=role.value!=='accountant';role.addEventListener('change',syncAccountant);syncAccountant();
        const recovery=button([icon('mail'),'Convidar esta conta com o cargo selecionado'],()=>{mode.value='invite';syncMode();},'is-small aerp-action-detail',{hidden:true});
        const fields=member?[field('Pessoa',el('div',{class:'aerp-access-person'},icon('team'),el('div',{},el('strong',{},member.name),muted(member.email))),true)]:[
            field('Nome',input('name','','text',{required:true,maxlength:190})),field('E-mail de acesso',input('email','','email',{required:true,maxlength:190}))];
        if(mode)fields.unshift(field('Tipo de acesso',mode,true));
        function syncMode(){const invited=mode?.value==='invite';const name=fields.flatMap(node=>[...node.querySelectorAll('input[name=name]')])[0];if(name){name.disabled=invited;name.required=!invited;name.closest('label').hidden=invited;}recovery.hidden=true;}
        mode?.addEventListener('change',syncMode);
        fields.push(recovery,field('Cargo',role),...(member?[field('Acesso à empresa',select('status',[['active','Ativo'],['revoked','Suspenso']],member.status))]:[]),accountantNote,warning,content);
        const popup=formModal(member?'Acesso da equipe':'Adicionar usuário',fields,values=>{
            const payload={role:values.role,...(member?{version:Number(member.version),status:values.status}:{...(values.account_mode==='invite'?{}:{name:values.name.trim()}),email:values.email.trim()})};
            if(values.role==='custom')payload.permissions=[...checks.keys()].filter(key=>values['cap_'+key]==='1');
            else if(member&&values.role===member.role&&values.role!=='owner')payload.denied_permissions=JSON.parse(member.denied_permissions_json||'[]');
            if(values.confirm_owner==='1')payload.confirm_owner=true;
            invitation=!member&&values.account_mode==='invite';
            if(invitation)delete payload.name;
            return api(member?'team/'+member.id:invitation?'team/invitations':'team',member?'PUT':'POST',payload);
        },{wide:true,submitLabel:member?'Salvar acesso':'Confirmar acesso',success:member?'Acesso atualizado.':false,onError:error=>{if(!member&&error.status===409){recovery.hidden=false;}},onSuccess:async result=>{if(invitation)await showInvitationCode(result.id,company);else if(!member)ui.toast('Conta criada. Use o e-mail de acesso ou Recuperar senha para definir a senha.');}});
        syncMode();return popup;
    }
        async function showInvitationCode(id,company){
            const data=await api('team/invitations/'+id+'/code');if(state.session?.company?.id!==company)return;
            const code=input(null,data.code,'text',{readonly:true,autocomplete:'off','aria-label':'Código privado do convite'}),status=el('p',{role:'status'});
            const copy=button([icon('copy'),'Copiar código'],async()=>{try{await navigator.clipboard.writeText(code.value);status.textContent='Código copiado.';}catch(_){code.focus();code.select();status.textContent='Selecione e copie o código.';}},'is-primary');
            const popup=modal('Convite privado para a equipe',el('div',{class:'aerp-invitation-code'},icon('lock'),muted('Envie este código à pessoa por um canal privado. Na conta dela: Equipe → Aceitar convite. O código só funciona para o e-mail informado e vence em três dias.'),code,copy,status));
            popup.dialog.addEventListener('close',()=>{code.value='';},{once:true});
        }

    async function render(){
        const company=state.session.company.id,container=el('div');
        async function load(page=1){
            const data=await api('team?'+new URLSearchParams({page,per_page:25}));if(state.session?.company?.id!==company)return;
            policy=data;
            const body=data.items.length?table(['Pessoa','Cargo','Permissões','Acesso',''],data.items.map(member=>[
                el('div',{},el('strong',{},member.name),el('small',{class:'aerp-cell-note'},member.email)),
                el('span',{class:'aerp-role-pill'},data.roles[member.role]||'Acesso restrito'),String(member.permissions.length),
                el('span',{class:'aerp-pill '+(member.status==='active'?'is-success':'')},member.status==='active'?'Ativo':'Suspenso'),
                member.id===state.session.user.id?muted('Seu acesso'):button([icon('edit'),'Alterar acesso'],()=>editor(member),'is-small')])):el('section',{class:'aerp-empty'},icon('team'),el('h2',{},'Uma equipe, acessos individuais'),muted('Adicione uma pessoa e defina o que ela pode consultar e realizar.'),button('Adicionar usuário',()=>editor(),'is-primary'));
            const invitations=el('section',{class:'aerp-team-invitations'},el('header',{},icon('mail'),el('h3',{},'Convites da equipe')));
            for(const invite of data.invitations||[])invitations.append(el('div',{class:'aerp-team-invitation'},el('div',{},el('strong',{},invite.email),muted(data.roles[invite.role]||'Contador · consulta'),muted('Válido até '+new Date(invite.expires_at+'Z').toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}))),el('div',{class:'aerp-row-actions'},button('Ver código',()=>showInvitationCode(invite.id,company),'is-small'),button('Revogar',async()=>{await api('team/invitations/'+invite.id+'/revoke','POST',{version:invite.version});await load();},'is-small is-danger'))));
            invitations.hidden=!(data.invitations||[]).length;
            container.replaceChildren(body,paging(data,load),invitations);
        }
        await load();
        getActions().append(button([icon('mail'),'Aceitar convite'],ui.acceptInvitation,'is-small aerp-team-accept'),button([icon('plus'),'Adicionar pessoa'],()=>editor(),'is-primary'));
        return el('div',{class:'aerp-team-workspace'},el('section',{class:'aerp-team-intro'},icon('team'),el('div',{},el('h2',{},'Pessoas e permissões'),muted('Use um cargo pronto ou personalize os acessos desta empresa.'))),container);
    }
    return {render};
};
