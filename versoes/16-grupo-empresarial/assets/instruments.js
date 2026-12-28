/* Accounting instruments. Every read/write is scoped again by the server. */
window.AERP_INSTRUMENTS=function(ui){
    'use strict';
    const {state,api,el,button,input,field,select,icon,money,cents,integer,can,toast,modal,formModal,table,paging,skeleton}=ui;
    const today=ui.today,day=v=>String(v).slice(0,10).split('-').reverse().join('/');let epoch=0;
    const providers={other:['Outra','#475569'],mercado_pago:['Mercado Pago','#009ee3'],stone:['Stone','#008d45'],pagbank:['PagBank','#087443'],cielo:['Cielo','#0078c9'],rede:['Rede','#ef6b21'],getnet:['Getnet','#c90022'],sumup:['SumUp','#222'],ton:['Ton','#329b1d'],visa:['Visa','#173c84'],mastercard:['Mastercard','#d54b20'],elo:['Elo','#333'],amex:['American Express','#2374ac'],hipercard:['Hipercard','#a11727']};
    const logoFiles={visa:'visa.svg',mastercard:'mastercard.svg',amex:'amex.svg',mercado_pago:'mercado_pago.svg',sumup:'sumup.svg',stone:'stone.png',pagbank:'pagbank.svg',cielo:'cielo.svg',getnet:'getnet.png',ton:'ton.svg'};
    const badge=provider=>{const [name]=providers[provider]||providers.other;return el('span',{class:'aerp-instrument-brand','data-provider':provider},Object.hasOwn(logoFiles,provider)?el('img',{src:ui.assets+'payment-brands/'+logoFiles[provider],alt:''}):null,name);};
    function responsiveTable(headers,rows){const grid=table(headers,rows);grid.classList.add('aerp-instrument-table');grid.querySelectorAll('tbody tr').forEach(row=>{[...row.children].forEach((cell,index)=>{if(!cell.hasAttribute('colspan'))cell.dataset.label=headers[index]||'';});});return grid;}
    function dispose(){++epoch;}
    async function create(kind,done){
        const current=epoch,[accounts,categories,centers]=await Promise.all([api('finance/accounts?kind=bank&active=1&per_page=100'),kind==='terminal'?api('finance/categories?direction=expense&per_page=100'):Promise.resolve({items:[]}),kind==='terminal'?api('finance/centers?per_page=100'):Promise.resolve({items:[]})]);if(current!==epoch)return;
        if(!accounts.items.length)return setupNeeded('Vincule uma conta bancária',[['Contas e bancos','Cadastre a conta onde serão conferidos os pagamentos ou repasses.','financial_accounts']]);
        const provider=select('provider',Object.entries(providers).filter(([key])=>kind==='terminal'?!['visa','mastercard','elo','amex','hipercard'].includes(key):['other','visa','mastercard','elo','amex','hipercard'].includes(key)).map(([id,[name]])=>[id,name]));
        const fields=[field('Nome',input('name','','text',{required:true,maxlength:100}),true),field(kind==='terminal'?'Operadora':'Bandeira',provider),field('Banco de '+(kind==='terminal'?'repasse':'pagamento'),ui.accountSelect('bank_account_id',accounts.items)),
            ...(kind==='terminal'?[field('Operação para os descontos',select('fee_category_id',[[0,'Classificar depois'],...categories.items.map(c=>[c.id,c.name])])),field('Centro de custo dos descontos',select('fee_cost_center_id',[[0,'Usar o centro da venda'],...centers.items.map(c=>[c.id,c.name])])),field('Prazo do crédito (dias)',input('credit_days',30,'number',{min:0,max:366,required:true})),field('Prazo do débito (dias)',input('debit_days',1,'number',{min:0,max:366,required:true})),field('Taxa prevista do crédito (%)',input('credit_fee','0.00','text',{inputmode:'decimal',required:true})),field('Taxa prevista do débito (%)',input('debit_fee','0.00','text',{inputmode:'decimal',required:true}))]:[field('Últimos quatro dígitos',input('last_four','','text',{minlength:4,maxlength:4,inputmode:'numeric',pattern:'[0-9]{4}',autocomplete:'off',required:true})),field('Dia de fechamento',input('closing_day',1,'number',{min:1,max:31,required:true})),field('Dia de vencimento',input('due_day',10,'number',{min:1,max:31,required:true}))])];
        let content=fields,cardEditor=null,front=null,back=null,flipped=false,flip=null;
        const showFace=value=>{flipped=value;cardEditor.classList.toggle('is-flipped',value);front.inert=value;back.inert=!value;front.setAttribute('aria-hidden',String(value));back.setAttribute('aria-hidden',String(!value));flip.setAttribute('aria-pressed',String(value));flip.replaceChildren(icon('refresh'),value?'Dados do cartão':'Fechamento e vencimento');};
        if(kind==='card'){
            front=el('section',{class:'aerp-card-face is-front','aria-label':'Identificação do cartão'},el('div',{class:'aerp-card-face-heading'},el('span',{class:'aerp-card-chip','aria-hidden':'true'}),el('strong',{},'Cartão da empresa')),fields[0],el('div',{class:'aerp-card-number'},el('span',{'aria-hidden':'true'},'••••  ••••  ••••'),fields[3]),el('div',{class:'aerp-fields'},fields[1],fields[2]));
            back=el('section',{class:'aerp-card-face is-back','aria-label':'Ciclo da fatura'},el('div',{class:'aerp-card-stripe','aria-hidden':'true'}),el('h3',{},'Ciclo da fatura'),el('div',{class:'aerp-fields'},fields[4],fields[5]),el('p',{class:'aerp-card-cycle',role:'status'}));
            cardEditor=el('div',{class:'aerp-card-editor','data-provider':'other'},el('div',{class:'aerp-card-faces'},front,back));
            flip=button([icon('refresh'),'Fechamento e vencimento'],()=>{showFace(!flipped);(flipped?back:front).querySelector('input,select')?.focus();},'aerp-card-flip',{'aria-pressed':'false'});
            content=[el('div',{class:'aerp-wide aerp-card-config'},cardEditor,flip,el('p',{class:'aerp-card-privacy'},icon('lock'),'Somente os quatro últimos dígitos. Nunca informe número completo, senha ou código de segurança.'))];
            const sync=()=>{cardEditor.dataset.provider=Object.hasOwn(providers,provider.value)?provider.value:'other';back.querySelector('.aerp-card-cycle').textContent='Fecha dia '+fields[4].querySelector('input').value+' · Vence dia '+fields[5].querySelector('input').value;};
            provider.addEventListener('change',sync);back.addEventListener('input',sync);sync();showFace(false);
        }
        if(kind==='terminal'){
            const preview=el('div',{class:'aerp-wide aerp-terminal-setup'});
            const name=fields[0].querySelector('input');
            const draw=()=>{const device=terminalFace({provider:provider.value,name:''});device.querySelector('.aerp-terminal-screen > strong').replaceWith(fields[0]);preview.replaceChildren(device,el('div',{},el('h3',{},'Configuração de repasses'),el('p',{},'Identifique a maquininha na própria tela e escolha o destino dos repasses.')));};
            draw();
            provider.addEventListener('change',draw);
            content=[preview,...fields.slice(1)];
        }
        const popup=formModal(kind==='terminal'?'Cadastrar maquininha':'Cadastrar cartão da empresa',content,v=>api('finance/instruments','POST',{kind,name:v.name.trim(),provider:v.provider,bank_account_id:integer(v.bank_account_id),...(kind==='terminal'?{fee_category_id:integer(v.fee_category_id,0),fee_cost_center_id:integer(v.fee_cost_center_id,0),credit_days:integer(v.credit_days,0),debit_days:integer(v.debit_days,0),credit_fee_bps:cents(v.credit_fee),debit_fee_bps:cents(v.debit_fee)}:{last_four:v.last_four,closing_day:integer(v.closing_day),due_day:integer(v.due_day)})}),{refresh:false,onSuccess:done});
        if(kind==='terminal')popup.dialog.classList.add('aerp-terminal-setup-dialog');
        if(cardEditor){
            popup.dialog.classList.add('aerp-card-config-dialog');const form=popup.dialog.querySelector('form');form.noValidate=true;
            form.addEventListener('submit',event=>{const invalid=form.querySelector(':invalid');if(invalid){event.preventDefault();event.stopImmediatePropagation();showFace(back.contains(invalid));invalid.focus();invalid.reportValidity();}},true);
        }
        return popup;
    }
    function invoiceDue(card,date){
        if(!card.closing_day||!card.due_day)return '';
        const [year,month,day]=date.split('-').map(Number);let cycle=month-1+(day>Number(card.closing_day)?1:0);if(Number(card.due_day)<=Number(card.closing_day))cycle++;
        const anchor=new Date(Date.UTC(year,cycle,1)),last=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,0)).getUTCDate();return new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth(),Math.min(Number(card.due_day),last))).toISOString().slice(0,10);
    }
    function setupNeeded(title,requirements){
        return modal(title,el('div',{class:'aerp-setup-actions'},...requirements.map(([label,text,route])=>
            el('section',{},el('h3',{},label),el('p',{},text),ui.pageLink('Abrir '+label,route))
        )));
    }
    function terminalFace(item){
        const provider=Object.hasOwn(providers,item.provider)?item.provider:'other';
        const keys=['1','2','3','4','5','6','7','8','9','×','0','✓'];
        return el('div',{class:'aerp-terminal-device','data-provider':provider},
            el('span',{class:'aerp-terminal-reader','aria-hidden':'true'},el('i'),el('i'),el('i')),
            el('div',{class:'aerp-terminal-bezel'},el('div',{class:'aerp-terminal-screen'},
                el('span',{class:'aerp-terminal-screen-top'},badge(provider),el('span',{class:'aerp-card-contactless','aria-hidden':'true'})),
                el('strong',{},item.name))),
            el('span',{class:'aerp-terminal-keypad','aria-hidden':'true'},...keys.map(key=>el('i',{},key))),
            el('span',{class:'aerp-terminal-slot','aria-hidden':'true'})
        );
    }
    function cardFace(item,action=null){
        const chip=el('span',{class:'aerp-card-network'},el('span',{class:'aerp-card-chip','aria-hidden':'true'}),el('span',{class:'aerp-card-contactless','aria-hidden':'true'}));
        const cycle=el('span',{class:'aerp-card-preview-cycle'},el('span',{},'Fecha dia',el('strong',{},String(item.closing_day))),el('span',{},'Vence dia',el('strong',{},String(item.due_day))),action);
        const provider=Object.hasOwn(providers,item.provider)?item.provider:'other';
        return el('div',{class:'aerp-card-preview','data-provider':provider},
            el('span',{class:'aerp-card-preview-top'},chip,badge(provider)),
            el('strong',{},item.name),
            el('span',{class:'aerp-card-preview-number'},el('span',{'aria-hidden':'true'},'••••  ••••  ••••  '),item.last_four),
            cycle);
    }
    function rename(item,done){
        const face=item.kind==='card'?cardFace(item):terminalFace(item);face.classList.add('aerp-instrument-inline-editor');
        const control=field(item.kind==='card'?'Nome no cartão':'Nome na maquininha',input('name',item.name,'text',{required:true,maxlength:100}),true);
        face.querySelector(item.kind==='card'?':scope > strong':'.aerp-terminal-screen > strong').replaceWith(control);
        return formModal('Renomear '+(item.kind==='card'?'cartão':'maquininha'),[el('div',{class:'aerp-wide aerp-instrument-rename'},face)],v=>api('finance/instruments/'+item.id,'PUT',{version:item.version,name:v.name.trim()}),{refresh:false,onSuccess:done});
    }
    async function purchase(card,done){
        const current=epoch,source=state.session.company;
        const url='finance/cards/'+card.id+'/purchase-options';
        const initial=await api(url);if(current!==epoch)return;
        const company=select('target_company_id',[[source.id,source.name],...initial.targets.map(c=>[c.id,c.name])]);
        const category=select('category_id',[]),center=select('cost_center_id',[]);
        const vendor=ui.remotePicker('contacts','kind=vendor','contact_id',[],'Sem fornecedor');
        const vendorAllowed=ui.feature('vendors')&&can('vendor_read');
        const vendorField=field('Fornecedor da compra',vendor.node,true);
        const confirmation=input('confirmed_company_id','','checkbox');
        const approveText=el('span');
        const warning=el('label',{class:'aerp-wide aerp-cross-company'},confirmation,approveText);
        const feedback=el('div',{class:'aerp-wide',role:'status'});
        const destinationName=el('strong',{},source.name);
        const needs=el('div',{class:'aerp-wide aerp-setup-actions'});
        let options=initial,request=0,ready=false,popup;
        function apply(next){
            options=next;
            for(const [control,items,label] of [[category,next.categories,'Selecione uma operação'],[center,next.centers,'Selecione um centro']]){
                control.replaceChildren(el('option',{value:''},label),...items.map(item=>el('option',{value:item.id},item.name)));
                control.required=true;
                control.disabled=false;
            }
            ready=Boolean(next.categories.length&&next.centers.length);
            needs.replaceChildren();
            if(!ready){
                needs.append(el('p',{},'Cadastre a operação de despesa e o centro de custo na empresa da compra.'));
                if(Number(company.value)===source.id){
                    if(!next.categories.length)needs.append(ui.pageLink('Configurar operações financeiras','financial_categories'));
                    if(!next.centers.length)needs.append(ui.pageLink('Configurar centros de custo','financial_centers'));
                }
            }
            feedback.textContent='';
        }
        function resetConfirmation(){
            const other=Number(company.value)!==source.id;
            confirmation.checked=false;confirmation.required=other;confirmation.disabled=!other;
            confirmation.value=company.value;
            warning.hidden=!other;
            destinationName.textContent=company.selectedOptions[0].textContent;
            approveText.textContent='Confirmo que a compra pertence a '+destinationName.textContent+' e será lançada no cartão de '+source.name+'.';
            vendorField.hidden=other||!vendorAllowed;vendor.select.disabled=other||!vendorAllowed;
        }
        company.addEventListener('change',async()=>{
            const selected=Number(company.value),run=++request;ready=false;resetConfirmation();
            category.disabled=center.disabled=true;needs.replaceChildren();feedback.textContent='Buscando os cadastros da empresa…';
            try {
                const next=selected===source.id?initial:await api(url+'?'+new URLSearchParams({target_company_id:selected}));
                if(run===request&&current===epoch&&popup.dialog.open)apply(next);
            }catch(e){if(run===request&&current===epoch&&popup.dialog.open)feedback.textContent=e.message;}
        });
        const overview=el('div',{class:'aerp-wide aerp-purchase-company'},el('span',{},icon('company')),el('div',{},el('span',{},'Empresa da compra'),destinationName),el('div',{class:'aerp-purchase-card-id'},badge(card.provider),el('span',{},'Final '+card.last_four)));
        const competence=input('competence_on',today(),'date',{required:true});
        const due=input('due_on',invoiceDue(card,today()),'date',{required:true});let dueEdited=false;
        due.addEventListener('input',()=>{dueEdited=true;});
        competence.addEventListener('change',()=>{if(!dueEdited&&competence.value)due.value=invoiceDue(card,competence.value);});
        popup=formModal('Registrar compra',[overview,initial.targets.length?field('Alterar empresa da compra',company,true):null,feedback,needs,vendorField,field('Descrição',input('label','','text',{required:true,maxlength:190}),true),field('Valor (R$)',input('amount','','text',{required:true,inputmode:'decimal'})),field('Competência da compra',competence),field('Parcelas da compra',input('installment_count',1,'number',{min:1,max:60,required:true})),field('Primeira fatura',due),field('Operação de despesa',category),field('Centro de custo',center),warning],v=>{
            const target=Number(company.value);
            if(!ready||options.company.id!==target)throw Error('Confira os cadastros da empresa selecionada.');
            if(target!==source.id&&v.confirmed_company_id!==String(target))throw Error('Confirme a empresa escolhida.');
            return api('finance/cards/'+card.id+'/purchases','POST',{target_company_id:target,...(target!==source.id?{confirmed_company_id:target}:{}),contact_id:target===source.id?integer(v.contact_id??0,0):0,installment_count:integer(v.installment_count),label:v.label.trim(),amount_cents:cents(v.amount),competence_on:v.competence_on,due_on:v.due_on,category_id:integer(v.category_id),cost_center_id:integer(v.cost_center_id)});
        },{refresh:false,submitLabel:'Registrar conta a pagar',onSuccess:done});
        apply(initial);resetConfirmation();
        popup.dialog.classList.add('aerp-card-purchase-dialog');
        return popup;
    }
    async function classify(terminal,done){
        const current=epoch,[categories,centers]=await Promise.all([api('finance/categories?direction=expense&per_page=100'),api('finance/centers?per_page=100')]);if(current!==epoch)return;
        return formModal('Classificar descontos da operadora',[field('Operação de despesa',select('fee_category_id',[[0,'Sem classificação'],...categories.items.map(c=>[c.id,c.name])],terminal.fee_category_id||0)),field('Centro de custo',select('fee_cost_center_id',[[0,'Usar o centro da venda'],...centers.items.map(c=>[c.id,c.name])],terminal.fee_cost_center_id||0))],v=>api('finance/instruments/'+terminal.id,'PUT',{version:terminal.version,fee_category_id:integer(v.fee_category_id,0),fee_cost_center_id:integer(v.fee_cost_center_id,0)}),{refresh:false,onSuccess:done});
    }
    function importSettlements(terminal,done,items=[]){
        const file=input('file','','file',{accept:'.csv,text/csv',required:true}),preview=el('div',{class:'aerp-wide'});let rows=null;
        file.addEventListener('change',async()=>{rows=null;preview.replaceChildren();const f=file.files?.[0];if(!f||f.size>65536){preview.textContent='Selecione CSV de até 64 KB.';return;}try{const raw=await f.text();if(file.files?.[0]!==f)return;const lines=raw.replace(/^\uFEFF/,'').trim().split(/\r?\n/);if(lines.shift()!=='recebivel_id;versao;data;valor_bruto;valor_liquido'||!lines.length||lines.length>100)throw Error();rows=lines.map(line=>{const v=line.split(';');if(v.length!==5||!/^\d{4}-\d{2}-\d{2}$/.test(v[2]))throw Error();return {receivable_id:integer(v[0]),version:integer(v[1]),posted_on:v[2],principal_cents:cents(v[3]),net_cents:cents(v[4])};});preview.append(responsiveTable(['Recebível','Data','Bruto','Líquido','Desconto apurado'],rows.map(r=>['#'+r.receivable_id,day(r.posted_on),money(r.principal_cents),money(r.net_cents),money(r.principal_cents-r.net_cents)])));}catch(_){rows=null;preview.textContent='Use o cabeçalho e as cinco colunas do modelo, com valores em reais.';}});
        const model=items.length?button([icon('download'),'Baixar modelo desta página'],()=>{const text='recebivel_id;versao;data;valor_bruto;valor_liquido\n'+items.filter(r=>r.remaining_cents>0&&r.title_status==='active').map(r=>[r.id,r.version,today(),(r.remaining_cents/100).toFixed(2),''].join(';')).join('\n');const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),link=el('a',{href:url,download:'conferencia-repasses.csv'});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);},'is-small'):null;
        return formModal('Conferir repasses por CSV',[field('Arquivo CSV',file,true),model,el('p',{class:'aerp-wide'},'Cabeçalho: recebivel_id;versao;data;valor_bruto;valor_liquido · Data AAAA-MM-DD. Até 100 repasses. Confira o líquido e os descontos antes de confirmar.'),preview],()=>{if(!rows)throw Error('Confira o arquivo antes de confirmar.');return api('finance/terminals/'+terminal.id+'/settlements','POST',{records:rows});},{wide:true,refresh:false,submitLabel:'Confirmar repasses',onSuccess:done});
    }
    async function manualReceivable(terminal,mode,done){
        const current=epoch,company=state.session.company;
        const [categories,centers]=await Promise.all([
            api('finance/categories?direction=income&per_page=100'),
            api('finance/centers?per_page=100')
        ]);
        if(current!==epoch||company.id!==state.session?.company?.id)return;
        const operations=categories.items.filter(item=>item.status==='active');
        const allocations=centers.items.filter(item=>item.status==='active');
        const needs=[];
        if(!operations.length)needs.push(['Operações financeiras','Cadastre uma operação de receita.','financial_categories']);
        if(!allocations.length)needs.push(['Centros de custo','Cadastre um centro de custo para classificar a receita.','financial_centers']);
        if(needs.length)return setupNeeded('Prepare o lançamento',needs);
        const competence=input('competence_on',today(),'date',{required:true,max:today()});
        const due=input('due_on',today(),'date',{required:true,min:today()});
        const suggest=()=>{
            if(!competence.value)return;
            const anchor=new Date(competence.value+'T12:00:00Z');
            anchor.setUTCDate(anchor.getUTCDate()+Number(terminal[mode+'_days']||0));
            due.min=competence.value;
            if(!due.dataset.edited||due.value<due.min)due.value=anchor.toISOString().slice(0,10);
        };
        due.addEventListener('input',()=>{due.dataset.edited='1';});
        competence.addEventListener('change',suggest);
        suggest();
        const operationsField=select('category_id',[['','Selecione'],...operations.map(item=>[item.id,item.name])],operations.length===1?operations[0].id:'');
        const centersField=select('cost_center_id',[['','Selecione'],...allocations.map(item=>[item.id,item.name])],allocations.length===1?allocations[0].id:'');
        operationsField.required=centersField.required=true;
        return formModal('Registrar recebível da maquininha',[
            el('div',{class:'aerp-wide aerp-terminal-entry-context'},icon('company'),el('div',{},el('strong',{},company.name),el('span',{},terminal.name+' · '+(mode==='credit'?'Crédito':'Débito')))),
            field('Descrição da venda',input('label','','text',{required:true,maxlength:190}),true),
            field('Valor bruto (R$)',input('amount','','text',{required:true,inputmode:'decimal'})),
            mode==='credit'?field('Número de parcelas',input('installment_count',1,'number',{min:1,max:60,required:true})):null,
            field('Data da venda / competência',competence),
            field('Primeiro repasse previsto',due),
            field('Operação de receita',operationsField),
            field('Centro de custo',centersField),
            el('label',{class:'aerp-wide aerp-screen-choice'},input('confirmed','1','checkbox',{required:true}),'A venda foi processada na maquininha e ainda não consta no ERP.')
        ],v=>api('finance/terminals/'+terminal.id+'/receivables','POST',{
            version:terminal.version,mode,label:v.label.trim(),amount_cents:cents(v.amount),category_id:integer(v.category_id),
            cost_center_id:integer(v.cost_center_id),competence_on:v.competence_on,due_on:v.due_on,
            installment_count:integer(v.installment_count||1),confirmed:v.confirmed==='1'
        }),{refresh:false,submitLabel:'Registrar recebível',onSuccess:done});
    }

    async function detail(item,refreshGrid){
        const current=epoch,kind=item.kind,content=el('div',{class:'aerp-instrument-detail'},skeleton()),popup=modal(item.name,content,true);let mode='credit',sequence=0,target=Number(state.session.company.id),scope=null;const source=target;popup.dialog.classList.add('aerp-instrument-popup');popup.dialog.dataset.provider=Object.hasOwn(providers,item.provider)?item.provider:'other';
        const tabs=kind==='terminal'?ui.segmented([['credit','Crédito'],['debit','Débito']],mode,v=>{mode=v;load();},'Recebíveis de cartão','aerp-segmented-wide'):null;
        async function load(page=1){const seq=++sequence;try{const data=await api('finance/'+(kind==='terminal'?'terminals/':'cards/')+item.id+'?'+new URLSearchParams({...(kind==='terminal'?{mode}:target!==source?{target_company_id:target}:{}),page,per_page:25}).toString());if(current!==epoch||seq!==sequence||!popup.dialog.open)return;
            const actual=kind==='terminal'?data.terminal:data.card;
            const head=kind==='terminal'?el('section',{class:'aerp-instrument-hero is-terminal'},terminalFace(actual),
                el('div',{class:'aerp-repasses'},el('h2',{},'Visão dos repasses'),el('p',{},data.bank?.name||'Conta de repasse'),el('dl',{class:'aerp-repasse-totals'},...[
                    ['Bruto a receber',data.summary.pending_cents],['Líquido estimado',data.timing?.expected_net_cents??data.summary.pending_cents],['Líquido recebido',data.realized.net_cents],['Descontos conferidos',data.realized.fee_cents]
                ].map(([label,value])=>el('div',{},el('dt',{},label),el('dd',{},money(value))))))):
                el('section',{class:'aerp-instrument-hero is-card'},cardFace(actual),
                    el('div',{class:'aerp-card-console'},el('h2',{},'Compras e faturas'),el('span',{},'Empresa do cartão · '+state.session.company.name),
                        can('finance_manage')?button([icon('plus'),'Registrar compra'],()=>purchase(data.card,result=>{
                            target=result.company_id;
                            if(scope)scope.value=String(target);
                            return load();
                        }),'is-positive'):null));
            const tools=can('finance_manage')?el('div',{class:'aerp-instrument-tools'},
                kind==='terminal'?button([icon('plus'),'Registrar recebível'],()=>manualReceivable(actual,mode,()=>load()),'is-primary'):null,
                kind==='terminal'?button([icon('download'),'Conferir CSV'],()=>importSettlements(actual,load,data.items),'is-small'):null,
                kind==='terminal'?button('Classificar descontos',()=>classify(actual,()=>load(page)),'is-small'):null,
                button('Renomear',()=>rename(actual,result=>{item={...item,...result};popup.dialog.querySelector('.aerp-dialog-head h2').textContent=result.name;refreshGrid();load(page);}),'is-small')):null;
            const rows=data.items.map(r=>kind==='terminal'?[el('span',{},'#'+r.id+' · '+r.label,el('small',{class:'aerp-cell-note'},(r.origin_type==='order'?'Venda ERP/PDV':'Lançamento manual')+' · Recebível #'+r.id+' · versão '+r.version)),day(r.due_on),money(r.amount_cents),money(r.remaining_cents),can('finance_manage')&&r.remaining_cents>0&&r.title_status==='active'?button('Conferir repasse',()=>formModal('Conferir repasse',[field('Valor bruto (R$)',input('gross',(r.remaining_cents/100).toFixed(2),'text',{required:true,inputmode:'decimal'})),field('Líquido que entrou (R$)',input('net','','text',{required:true,inputmode:'decimal'})),field('Data do crédito',input('posted_on',today(),'date',{required:true,max:today()}))],v=>api('finance/terminals/'+item.id+'/settle','POST',{receivable_id:r.id,version:r.version,principal_cents:cents(v.gross),net_cents:cents(v.net),posted_on:v.posted_on}),{refresh:false,submitLabel:'Registrar repasse conferido',onSuccess:()=>load(page)}),'is-small'):null]:[r.status==='cancelled'?el('span',{},r.label,el('small',{class:'aerp-cell-note'},'Cancelada')):r.label,day(r.competence_on),day(r.due_on),money(r.total_cents),money(r.remaining_cents),target===source?button('Abrir conta',()=>ui.titleDetail(r.id),'is-small'):null]);
            const timing=kind==='terminal'?el('div',{class:'aerp-instrument-timing'},el('span',{},'Previsão nos próximos 7 dias',el('strong',{},money(data.timing?.next_seven_cents||0))),el('span',{class:'is-overdue'},'Prazo previsto ultrapassado',el('strong',{},money(data.timing?.overdue_cents||0)))):null;
            const archive=can('finance_manage')?button('Arquivar cadastro',()=>formModal('Arquivar cadastro financeiro',[el('p',{class:'aerp-wide'},actual.name+' · O histórico será preservado.')],()=>api('finance/archive','POST',{kind:'instrument',id:actual.id,version:actual.version}),{refresh:false,onSuccess:()=>{popup.close();ui.renderView();}}),'is-danger is-small'):null;
            const forecast=kind==='terminal'&&data.forecast?.length?el('section',{class:'aerp-instrument-forecast'},el('h3',{},'Agenda de repasses · líquido estimado'),...data.forecast.map(row=>el('div',{class:'aerp-loan-year'},el('span',{},row.month.split('-').reverse().join('/')),el('progress',{max:Math.max(1,...data.forecast.map(r=>r.net_cents)),value:row.net_cents,'aria-label':row.month}),el('strong',{},money(row.net_cents)))),el('p',{},'Estimativa pelas taxas cadastradas. Confirme o líquido no extrato da operadora.')):null;
            content.replaceChildren(head,...(tabs?[tabs]:[]),...(timing?[timing]:[]),...(forecast?[forecast]:[]),...(tools?[tools]:[]),...(scope?[field('Empresa da fatura',scope)]:[]),responsiveTable(kind==='terminal'?['Recebível','Previsto','Bruto','Em aberto','']:['Compra','Competência','Fatura','Valor da parcela','Em aberto',''],rows),paging(data,load),...(archive?[el('footer',{class:'aerp-instrument-footer'},archive)]:[]));window.AERP_MOTION?.enter(content);
        }catch(e){if(current===epoch&&seq===sequence&&popup.dialog.open)content.replaceChildren(el('p',{role:'alert'},e.message),button('Tentar novamente',load));}}
        if(kind==='card'&&state.session.role==='owner'&&can('finance_manage')){
            try{
                const {company,targets}=await api('finance/cards/'+item.id+'/purchase-options');
                if(current!==epoch||!popup.dialog.open)return;
                if(targets.length){
                    scope=select('invoice_company_id',[[company.id,company.name],...targets.map(c=>[c.id,c.name])]);
                    scope.addEventListener('change',()=>{target=Number(scope.value);load();});
                }
            }catch(_){/* The current company's card remains available. */}
        }
        load();
    }
    function instrumentTile(item,kind,action){
        const open=el('span',{class:'aerp-instrument-open'},item.status==='archived'?'Restaurar':kind==='card'?'Ver fatura':'Abrir',icon('arrow'));
        const term=key=>Number.isSafeInteger(item[key])?'D+'+item[key]:null;
        const terms=[['Crédito','credit_days'],['Débito','debit_days']].filter(([,key])=>term(key)!==null);
        const content=kind==='card'?cardFace(item,open):el('span',{class:'aerp-terminal-tile-content'},terminalFace(item),
            el('span',{class:'aerp-terminal-product-caption'},
                terms.length?el('span',{class:'aerp-terminal-terms'},...terms.map(([label,key])=>el('span',{},label,el('strong',{},term(key))))):null,
                open));
        return button(content,action,'aerp-instrument-tile'+(kind==='card'?' is-card-preview':' is-terminal-preview'),{'data-provider':Object.hasOwn(providers,item.provider)?item.provider:'other','aria-label':(item.status==='archived'?'Restaurar ':kind==='card'?'Ver fatura de ':'Abrir ')+item.name});
    }
    async function render(kind){
        const current=epoch,result=el('div',{class:'aerp-instruments'+(kind==='terminal'?' aerp-terminals':'')});let status='active',seq=0;
        const restore=item=>formModal('Restaurar cadastro',[el('p',{class:'aerp-wide'},item.name)],()=>api('finance/archive','POST',{kind:'instrument',id:item.id,version:item.version,archived:false}),{refresh:false,onSuccess:()=>load()});
        const archived=button('Arquivados',()=>{status=status==='active'?'archived':'active';archived.textContent=status==='active'?'Arquivados':'Ver ativos';return load();},'is-small');
        if(can('finance_manage'))ui.getActions().append(archived);
        async function load(page=1){
            const id=++seq,data=await api('finance/instruments?'+new URLSearchParams({kind,status,page,per_page:25}));if(current!==epoch||id!==seq)return;
            const tiles=data.items.map(item=>instrumentTile(item,kind,()=>item.status==='archived'?restore(item):detail(item,()=>load(page))));
            result.replaceChildren(...(tiles.length?[el('div',{class:kind==='terminal'?'aerp-terminal-shelf':'aerp-instrument-grid'},...tiles),paging(data,load)]:[ui.empty(status==='archived'?'Nenhum cadastro arquivado':kind==='terminal'?'Recebimentos organizados por maquininha':'Seus cartões em um só lugar',kind==='terminal'?'Acompanhe vendas, taxas e datas dos repasses.':'Cadastre somente os quatro últimos dígitos para acompanhar compras e faturas.',status==='active'&&can('finance_manage')?button([icon('plus'),kind==='terminal'?'Cadastrar maquininha':'Cadastrar cartão'],()=>create(kind,()=>load()),'is-primary'):null)]));
            if(kind==='terminal')window.AERP_MOTION?.enter(result);
        }
        if(can('finance_manage'))ui.getActions().append(button([icon('plus'),kind==='terminal'?'Cadastrar maquininha':'Cadastrar cart\u00e3o'],()=>create(kind,()=>load()),'is-primary'));
        await load();return result;
    }
    return {render,dispose};
};
