window.AERP_ACCOUNT=function(ui){
    'use strict';
    const {state,api,el,input,field,select,formModal,keys}=ui;
    const labels={counter_orders:'Receber pedido do balcão',search:'Buscar produto ou ler código',customer:'Identificar cliente por CPF',new_sale:'Abrir outra venda',held:'Retomar venda em espera',register:'Abrir meu caixa',close_register:'Conferir e fechar meu turno',payment:'Ir para pagamento',payment_method:'Trocar meio de pagamento',confirm_payment:'Confirmar pagamento ou gerar Pix',hold_sale:'Guardar venda em espera',clear_sale:'Limpar venda',discount:'Aplicar desconto',offline_drafts:'Abrir rascunhos offline',fullscreen:'Alternar tela cheia',shortcuts:'Personalizar atalhos',production:'Receber ordem pronta',cart_focus:'Editar quantidades do carrinho',split_payment:'Dividir pagamento',remove_payment:'Remover meio de pagamento',payment_account:'Escolher conta de recebimento',save_offline:'Guardar rascunho offline',pix_payments:'Retomar ou conferir cobranças Pix',print_receipt:'Imprimir recibo da venda'};
    async function apply(){const pref=await api('me/preferences');state.session.preferences=pref;if(pref.due_summary===false)document.querySelectorAll('.aerp-due-welcome').forEach(node=>node.remove());state.session.user.name=pref.profile.name;const display=state.session.user.account_name||pref.profile.name;document.querySelectorAll('.aerp-user-name,.aerp-user-menu-name').forEach(node=>node.textContent=display);document.querySelectorAll('.aerp-user .aerp-avatar').forEach(node=>node.textContent=display.slice(0,1));keys.refresh();}
    async function open(section='profile'){
        if(state.busy)return;
        if(section==='digest'){
            const current=await api('me/daily-digest');
            const enabled=input('enabled','1','checkbox',{checked:current.enabled});
            const statuses={accepted:'Aceito pelo serviço de e-mail; a entrega depende do provedor.',failed:'O serviço não aceitou o último envio.',unknown:'Não foi possível confirmar o último envio.',processing:'Envio em processamento.'};
            return formModal('Resumo diário por e-mail',[
                el('p',{class:'aerp-wide aerp-form-context'},'Empresa: '+state.session.company.name+' · Destino: '+current.email_masked),
                el('label',{class:'aerp-wide aerp-screen-choice'},enabled,el('span',{},'Receber resumo financeiro desta empresa')),
                field('Horário de envio',input('send_time',current.send_time,'time',{required:true}),false,{tooltip:'Horário no fuso selecionado. A execução depende do agendador da hospedagem.'}),
                field('Fuso horário',select('timezone',current.timezones.map(zone=>[zone,zone.replaceAll('_',' ')]),current.timezone)),
                field('Conteúdo do resumo',select('period',[['previous','Dia anterior completo'],['today','Dia atual · posição até o envio']],current.period),true),
                el('p',{class:'aerp-wide aerp-settlement-note'},'Entradas, saídas e variação líquida do financeiro, sem nomes de clientes, documentos ou anexos. Transferências entre contas são excluídas. As datas financeiras seguem o registro do ERP (UTC).'),
                current.recipient_changed?el('p',{class:'aerp-wide aerp-inline-warning'},'O e-mail da conta mudou. Confira o destino antes de reativar.'):null,
                current.last_delivery?el('p',{class:'aerp-wide aerp-muted'},statuses[current.last_delivery.state]||'Consulte o estado do último envio.'):null
            ],values=>api('me/daily-digest','PUT',{version:current.version,enabled:Boolean(values.enabled),send_time:values.send_time,timezone:values.timezone,period:values.period}),{refresh:false,submitLabel:'Salvar preferência',success:'Preferência de resumo atualizada.'});
        }
        const pref=await api('me/preferences');const fields=[];
        if(section==='alerts')fields.push(el('label',{class:'aerp-wide aerp-screen-choice'},input('due_summary','1','checkbox',{checked:pref.due_summary!==false}),el('span',{},'Mostrar resumo de títulos a pagar e a receber ao entrar nesta empresa')),el('p',{class:'aerp-wide aerp-muted'},'O Radar continua disponível quando este resumo está desligado.'));
        if(section==='profile')fields.push(field('Nome de exibição',input('name',pref.profile.name,'text',{required:true,maxlength:100}),true),field('Telefone',input('phone',pref.profile.phone,'tel',{maxlength:30}),true),el('p',{class:'aerp-wide aerp-muted'},'Seu nome e telefone são usados no perfil desta empresa.'));
        if(section==='keyboard')Object.entries(labels).forEach(([action,label])=>fields.push(field(label,select(action,pref.keys.map(key=>[key,key||'Sem atalho']),pref.shortcuts[action]),true)));
        if(section==='printing')fields.push(field('Largura do papel térmico',select('receipt_width',[[80,'80 mm'],[58,'58 mm']],pref.receipt_width),true),el('label',{class:'aerp-wide aerp-screen-choice'},input('auto_print','1','checkbox',{checked:pref.auto_print}),el('span',{},'Abrir impressão ao concluir a venda')),el('p',{class:'aerp-wide aerp-muted'},'Escolha a mesma largura configurada no driver da impressora.'));
        const popup=formModal(section==='profile'?'Meu perfil':section==='keyboard'?'Atalhos do teclado':section==='alerts'?'Avisos na entrada':'Impressão de recibos',fields,async values=>{
            await api('me/preferences','PUT',{version:Number(pref.version),name:section==='profile'?values.name.trim():pref.profile.name,phone:section==='profile'?values.phone.trim():pref.profile.phone,receipt_width:section==='printing'?Number(values.receipt_width):Number(pref.receipt_width),due_summary:section==='alerts'?Boolean(values.due_summary):pref.due_summary!==false,auto_print:section==='printing'?Boolean(values.auto_print):Boolean(pref.auto_print),shortcuts:section==='keyboard'?Object.fromEntries(Object.keys(labels).map(action=>[action,values[action]])):pref.shortcuts});await apply();
        },{refresh:false,success:section==='profile'?'Perfil atualizado.':section==='keyboard'?'Atalhos atualizados.':section==='alerts'?'Resumo de entrada atualizado.':'Preferência de impressão salva.'});if(section==='keyboard')popup.dialog.classList.add('aerp-keyboard-dialog');return popup;
    }
    return {open};
};
