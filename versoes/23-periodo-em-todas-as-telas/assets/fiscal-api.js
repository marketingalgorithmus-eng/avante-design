window.AERP_FISCAL = function (ui) {
    'use strict';
    const {api, el, button, modal, state, toast} = ui;
    function card(data) {
        return el('div', {class:'aerp-fiscal-api-setup'},
            el('div',{class:'aerp-fiscal-connection'},el('strong',{},data.configured?'Estabelecimento cadastrado':'Conexão não configurada'),
                el('span',{class:'aerp-pill is-warning'},data.activation_blocked===false?'Laboratório':'Ativação bloqueada')),
            el('p',{},data.configured?'Conclua a revisão fiscal e a homologação antes de emitir.':'Solicite ao responsável a configuração fiscal desta empresa.'),
            data.configured?el('small',{class:'aerp-muted'},'Modelos: '+(data.models||[]).join(', ')+(data.environment==='homologacao'?' · Homologação':' · Produção bloqueada')):null,
            el('div',{class:'aerp-fiscal-certificate'},el('strong',{},'Certificado digital A1'),
                el('p',{},'Custódia do emissor. O protocolo de envio ainda precisa ser aprovado.'),
                el('button',{type:'button',class:'aerp-button is-small',disabled:true},'Envio do A1 indisponível')));
    }
    async function print(order,automatic=false,entry=false) {
        if(order.items?.some(item=>item.item_kind==='service')){
            if(automatic)return true;
            const content=el('div',{class:'aerp-order-detail'},el('p',{},'Esta venda contém serviços. A emissão de NFS-e ainda precisa ser integrada e configurada. O comprovante gerencial não substitui a nota fiscal.'));
            const popup=modal('Documento de serviços',content);
            if(ui.browserPrint)content.append(button('Imprimir comprovante gerencial',()=>{popup.close();return ui.browserPrint(order);},'is-primary'));
            return true;
        }
        const company = state.session?.company?.id;
        const endpoint='fiscal/'+(entry?'purchases':'orders')+'/'+order.id;
        const value=await api(endpoint);
        if(state.session?.company?.id!==company)return true;
        if(!value.required&&!entry)return false;
        const body=el('div',{class:'aerp-fiscal-workflow'}),p=modal((entry?'NF-e de entrada #':'Documento fiscal da venda #')+order.id,body);
        let busy=false,current=value,feedback='';
        const valid=()=>p.dialog.open&&state.session?.company?.id===company;
        const labels={
            management:'A empresa usa o controle gerencial. Para emitir, revise o modo de operação nas configurações.',
            not_issued:'Documento ainda não enviado. A preparação depende das regras fiscais revisadas.',
            unconfigured:'Solicite ao responsável a configuração fiscal desta empresa.',
            prepared:'Rascunho preparado. O recebimento pelo emissor ainda não foi confirmado.',
            receipt_unknown:'O recebimento não foi confirmado. Recupere a referência do envio antes de qualquer nova tentativa.',
            accepted:'Solicitação recebida pelo emissor. Isso ainda não confirma autorização da SEFAZ.',
            queued:'Na fila do emissor.',preparing:'Preparando o documento.',dispatching:'Aguardando o resultado da transmissão.',
            unknown:'O resultado ainda é desconhecido. Consulte a mesma chave para verificar a autorização.',
            reconcile_pending:'Consulta solicitada. Atualize a situação antes de repetir.',reconcile_queued:'Consulta na fila.',reconciling:'Consultando a mesma chave fiscal.',
            authorized:'Documento autorizado e XML conferido. O DANFE ainda depende da integração de impressão.',
            rejected:'Documento rejeitado. Solicite a revisão fiscal.',blocked:'Processamento bloqueado. Solicite a conferência ao responsável.',
            cancelled:'Documento cancelado. A impressão fiscal está bloqueada.'
        };
        function lock(){body.setAttribute('aria-busy','true');body.querySelectorAll('button').forEach(node=>node.disabled=true);}
        async function run(op){
            if(busy||!valid())return;
            busy=true;feedback='';lock();
            try{const next=await api(endpoint+'/'+op,'POST',{});if(valid())current=next;}
            catch(error){if(valid())feedback=error.message||'Não foi possível confirmar a operação. Atualize a situação.';}
            finally{busy=false;if(valid())draw(current);}
        }
        async function download(){
            if(busy||!valid())return;
            busy=true;feedback='';lock();
            try{
                const blob=await api(endpoint+'/xml','GET',undefined,true);
                if(!valid())return;
                const url=URL.createObjectURL(blob),a=el('a',{href:url,download:'documento-fiscal.xml'});
                document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
            }catch(error){if(valid())feedback=error.message||'Não foi possível baixar o XML.';}
            finally{busy=false;if(valid())draw(current);}
        }
        function draw(data){
            if(!valid())return;
            const received=['accepted','queued','preparing','dispatching','unknown','reconcile_pending','reconcile_queued','reconciling','authorized','rejected','blocked','cancelled'].includes(data.state);
            const steps=['Venda registrada','Recebida pelo emissor','Autorizada'];
            body.removeAttribute('aria-busy');body.replaceChildren(
                el('ol',{class:'aerp-fiscal-progress','aria-label':'Etapas do documento fiscal'},steps.map((label,index)=>el('li',{class:(index===0||index===1&&received||index===2&&data.state==='authorized')?'is-complete':''},el('span',{'aria-hidden':'true'},String(index+1)),label))),
                el('div',{class:'aerp-fiscal-state',role:'status','aria-live':'polite'},el('strong',{},data.state==='authorized'?'Autorização confirmada':data.state==='cancelled'?'Documento cancelado':'Situação do documento'),el('p',{},labels[data.state]||'Confira a situação com o responsável.')));
            if(data.environment==='homologacao')body.append(el('p',{class:'aerp-inline-warning'},'Homologação · sem valor fiscal'));
            if(data.activation_blocked)body.append(el('p',{class:'aerp-inline-warning'},'Ativação fiscal bloqueada. O histórico foi preservado; o responsável precisa concluir a liberação.'));
            if(feedback)body.append(el('p',{class:'aerp-form-error',role:'alert'},feedback));
            const primary=el('div',{class:'aerp-fiscal-primary'}),secondary=el('div',{class:'aerp-fiscal-secondary'});
            if(data.can_download_xml)primary.append(button('Baixar XML autorizado',download,'is-primary'));
            if(data.can_prepare_order)primary.append(button('Preparar emissão de teste',()=>run('prepare'),'is-primary'));
            if(data.can_prepare_entry)primary.append(button('Preparar NF-e de entrada',()=>run('prepare'),'is-primary'));
            if(data.can_refresh!==false&&!data.activation_blocked)secondary.append(button('Consultar situação no emissor',()=>run('refresh'),'is-small'));
            if(data.can_recover_receipt)primary.append(button('Recuperar referência do envio',()=>{
                if(window.confirm('Recuperar usando exatamente o XML e a chave originais? Nenhuma nova numeração será criada pelo ERP.'))return run('recover');
            },'is-primary'));
            if(data.can_reconcile)primary.append(button('Consultar a mesma chave no emissor',()=>run('reconcile'),'is-primary'));
            body.append(primary,secondary);
            window.AERP_MOTION?.appear(body.querySelector('.aerp-fiscal-state'));
        }
        draw(value);return true;
    }
    return {card,print,purchase:purchase=>print(purchase,false,true)};
};
