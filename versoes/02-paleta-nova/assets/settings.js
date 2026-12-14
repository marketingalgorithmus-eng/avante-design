window.AERP_SETTINGS=function(ui){
    'use strict';
    const {state,feature,api,el,button,input,field,select,icon,can,formModal,navigate,renderView}=ui;
    const issuerUi=window.AERP_FISCAL?.(ui);
    const fiscalFields=[
        ['legal_name','Razão social ou nome completo',190],['trade_name','Nome fantasia',190],['cnpj','CNPJ',20],
        ['state_registration','Inscrição estadual',20],['municipal_registration','Inscrição municipal',30],
        ['uf','UF',2],['city','Município',100],['city_ibge','Código IBGE do município',7],['postal_code','CEP',9],
        ['phone','Telefone comercial',30],['mobile','Celular comercial',30],['email','E-mail comercial',254],['street','Logradouro',190],['number','Número',20],['complement','Complemento',100],['district','Bairro',100]
    ];
    const hints={legal_name:'Nome jurídico da empresa ou nome do responsável pelo patrimônio.',trade_name:'Nome pelo qual a empresa é conhecida, se diferente da razão social.',cnpj:'Identificador cadastral da empresa; os formatos numérico e alfanumérico podem existir.',state_registration:'Inscrição estadual, quando aplicável à atividade e ao estado.',municipal_registration:'Inscrição municipal, quando aplicável.',uf:'Estado do estabelecimento.',city:'Município do estabelecimento.',city_ibge:'Código oficial do município; confirme no cadastro da empresa.',postal_code:'CEP do endereço cadastrado.',street:'Rua ou logradouro do estabelecimento.',number:'Número do endereço.',complement:'Informação adicional do endereço, se houver.',district:'Bairro do estabelecimento.'};
    const section=(title,...children)=>el('section',{class:'aerp-card aerp-panel aerp-settings-card'},el('h2',{},title),...children);
    const task=(label,description,action,symbol='arrow')=>button(el('span',{class:'aerp-setting-task-content'},el('span',{},el('strong',{},label),el('small',{},description)),icon(symbol)),action,'aerp-setting-task',{'aria-label':label});
    function documentFields(fiscal){
        const type=select('document_type',[['cnpj','Empresa · CNPJ'],['cpf','Pessoa ou patrimônio familiar · CPF']],fiscal.cpf?'cpf':'cnpj');
        const cnpj=input('cnpj',fiscal.cnpj||'','text',{maxlength:20,autocomplete:'off'}),cpf=input('cpf',fiscal.cpf||'','text',{maxlength:14,inputmode:'numeric',autocomplete:'off'});
        const cnpjField=field('CNPJ',cnpj),cpfField=field('CPF',cpf);
        const sync=()=>{const personal=type.value==='cpf';cnpjField.hidden=personal;cnpj.disabled=personal;cpfField.hidden=!personal;cpf.disabled=!personal;};
        type.addEventListener('change',sync);sync();
        return el('div',{class:'aerp-wide aerp-fields'},field('Identificação do cadastro',type,true),cnpjField,cpfField);
    }
    async function gateways(onlyProvider=null){
        const company=state.session.company.id,[data,accounts,setup,mp]=await Promise.all([api('finance/gateways'),api('finance/accounts?active=1&per_page=100'),api('integrations/gateways'),api('integrations/mercado-pago')]);
        if(company!==state.session.company.id)return;
        const names={mercado_pago:'Mercado Pago',stripe:'Stripe',infinitepay:'InfinitePay'},rows=el('div',{class:'aerp-gateway-settings'});
        const redraw=()=>{popup.close();return gateways(onlyProvider);};
        function credentials(p,connection){
            const stripe=p.provider==='stripe',key=input('api_key','','password',{required:true,maxlength:512,autocomplete:'new-password',spellcheck:false}),password=input('password','','password',{required:true,maxlength:4096,autocomplete:'current-password'}),webhook=input('webhook_secret','','password',{maxlength:256,autocomplete:'new-password'});
            const seller=input('seller_id','','text',{required:!stripe,maxlength:stripe?32:80,autocomplete:'off',placeholder:stripe?'acct_…':'Sua InfiniteTag sem $'});
            const mode=select('mode',stripe?[['test','Teste'],['live','Produção']]:[['live','Produção']],p.mode||(stripe?'test':'live'));
            const sync=()=>webhook.required=stripe&&mode.value==='live';mode.addEventListener('change',sync);sync();
            const dialog=formModal('Conectar '+names[p.provider],[
                el('div',{class:'aerp-wide aerp-connection-context'},icon('lock'),el('div',{},el('strong',{},state.session.company.name),el('span',{},'Credenciais exclusivas desta empresa'))),
                el('p',{class:'aerp-wide'},stripe?'Crie uma chave restrita na Stripe. Permita leitura de conta, Payment Intents e Charges e escrita/leitura de Checkout Sessions.':'Ative o Checkout Integrado na sua conta InfinitePay e crie uma API Key. A conta será conferida pelo provedor ao criar a cobrança; salvar não gera pagamento.'),
                field(stripe?'Identificador Stripe · opcional':'InfiniteTag',seller),field('Ambiente',mode),field(stripe?'Chave restrita · rk_':'API Key · inchk_',key,true),
                stripe?field('Segredo de assinatura do webhook',webhook,true):null,
                stripe?el('div',{class:'aerp-wide aerp-connection-callback'},el('small',{},'Cadastre este webhook na mesma conta Stripe'),el('code',{},connection.webhook_url)):null,
                field('Confirme sua senha do Avante',password,true),
            ],async values=>{
                if(company!==state.session.company.id)throw Error('A empresa ativa mudou.');
                try{return await api('integrations/gateways/'+p.provider+'/save','POST',{version:connection.version,api_key:values.api_key,seller_id:values.seller_id.trim(),mode:values.mode,webhook_secret:stripe?values.webhook_secret||'':'',password:values.password});}
                finally{key.value=password.value=webhook.value='';}
            },{refresh:false,submitLabel:'Proteger e conectar',success:stripe?'Conta confirmada pela Stripe.':'Credenciais protegidas. Confira a conta na primeira cobrança.',onSuccess:redraw});
            dialog.dialog.addEventListener('close',()=>{key.value=password.value=webhook.value='';},{once:true});
        }
        for(const p of data.items.filter(item=>!onlyProvider||item.provider===onlyProvider)){
            const connection=setup.items.find(c=>c.provider===p.provider),account=select('account_id',[[0,'Selecione a conta de repasses'],...accounts.items.filter(a=>a.kind==='clearing').map(a=>[a.id,a.name])],p.account_id),enabled=input('enabled','1','checkbox',{checked:p.enabled});
            const connected=p.provider==='mercado_pago'?mp.connected:connection.connected||connection.operator_managed;
            const actions=el('div',{class:'aerp-row-actions'});
            if(p.provider==='mercado_pago'){if(mp.configured&&mp.checks?.https)actions.append(button(mp.linked?'Autorizar novamente':'Conectar conta',connect,'is-primary'));else actions.append(el('p',{},!mp.checks?.https?'A hospedagem precisa reconhecer HTTPS para conectar.':'Peça ao responsável para configurar o aplicativo Mercado Pago.'),el('div',{class:'aerp-connection-callback'},el('small',{},'Callback do Mercado Pago'),el('code',{},mp.callback_url||'')));}
            else if(!connection.operator_managed)actions.append(button([icon('link'),connection.connected?'Atualizar credenciais':'Conectar conta'],()=>credentials(p,connection),'is-primary'));
            actions.append(button('Conta de repasses e cobranças',()=>formModal(names[p.provider],[field('Conta de repasses a receber',account,true),field('Permitir cobranças',enabled,true),el('p',{class:'aerp-wide'},'O recebimento pelo gateway entra na conta de repasses. A liberação de produção permanece sob controle do responsável pela instalação.')],v=>{if(company!==state.session.company.id)throw Error('A empresa ativa mudou.');return api('finance/gateways','PUT',{provider:p.provider,version:p.version,account_id:Number(v.account_id),enabled:Boolean(v.enabled)});},{refresh:false,onSuccess:redraw}),'is-small'));
            if(connection?.connected&&!connection.operator_managed)actions.append(button('Desconectar',()=>{
                const pass=input('password','','password',{required:true,autocomplete:'current-password'});
                formModal('Desconectar '+names[p.provider],[field('Senha atual do Avante',pass,true),el('p',{class:'aerp-wide'},'Cobranças em andamento precisam ser conferidas antes. Revogue também a chave no provedor se encerrar a integração.')],async v=>{if(company!==state.session.company.id)throw Error('A empresa ativa mudou.');try{return await api('integrations/gateways/'+p.provider+'/disconnect','POST',{version:connection.version,password:v.password});}finally{pass.value='';}},{refresh:false,onSuccess:redraw});
            },'is-small is-danger'));
            const status=connected&&p.configured?'Credenciais e ambiente configurados':connected?'Conta configurada · confira a liberação de cobranças e o ambiente':'Conecte a conta desta empresa';
            rows.append(el('article',{class:'aerp-gateway-card tone-'+p.provider},el('header',{},el('span',{class:'aerp-connection-symbol'},icon('bank')),el('div',{},el('h3',{},names[p.provider]),el('span',{class:'aerp-pill '+(connected&&p.configured?'is-success':'is-warning')},status))),p.provider==='infinitepay'&&connection.connected?el('small',{},'Credenciais guardadas. A API pública não possui consulta independente da identidade da conta.'):null,actions));
        }
        const popup=ui.modal('Contas e gateways de pagamento',rows,true);popup.dialog.classList.add('aerp-gateway-dialog');
    }
    async function editFiscal(current){
        const fiscal=current.fiscal||{};
        const mode=select('operation_mode',[['','Conservar configuração atual'],['management','Controle gerencial'],['fiscal','Controle com emissão fiscal'],['mixed','Misto · escolher documento por operação']],fiscal.operation_mode||'');
        const documents=documentFields(fiscal),documentType=documents.querySelector('[name=document_type]');
        const registrationNote=el('p',{class:'aerp-wide aerp-fiscal-note',role:'status',hidden:true},
            'O acompanhamento de consórcios ficará indisponível. Os títulos e pagamentos já registrados permanecem no Financeiro.');
        const syncMode=()=>{
            const personal=documentType.value==='cpf';
            registrationNote.hidden=!fiscal.cpf||personal;
            for(const option of mode.options)option.disabled=personal&&option.value!=='management';
            if(personal)mode.value='management';
        };
        documentType.addEventListener('change',syncMode);
        syncMode();
        const fields=[field('Uso dos documentos',mode,true,{tooltip:'O modo gerencial não dispensa obrigações fiscais. A emissão exige provisionamento e regras revisadas.'}),documents,registrationNote,...fiscalFields.slice(0,5).filter(([name])=>name!=='cnpj').map(([name,label,max])=>field(label,input(name,fiscal[name]||'','text',{maxlength:max,autocomplete:'off'}),false,{tooltip:hints[name]})),
            field('Regime tributário',select('tax_regime',[['','Selecione'],['1','Simples Nacional'],['2','Simples Nacional, excesso de sublimite'],['3','Regime normal'],['4','MEI']],fiscal.tax_regime||''),false,{tooltip:'Escolha conforme o enquadramento confirmado com a contabilidade. O cadastro não determina tributos automaticamente.'}),
            ...fiscalFields.slice(5).map(([name,label,max])=>field(label,input(name,fiscal[name]||'','text',{maxlength:max,autocomplete:'off'}),false,{tooltip:hints[name]})),
            el('p',{class:'aerp-wide aerp-fiscal-note'},'Confira estes dados com a contabilidade. O cadastro não emite nota fiscal.')];
        formModal('Dados cadastrais e documentos',fields,async values=>{
            const clean=Object.fromEntries([...fiscalFields.map(([name])=>name),'cpf','tax_regime','operation_mode'].map(name=>[name,String(values[name]||'').trim()]));
            await api('company/settings','PUT',{version:Number(current.version),fiscal:clean});
        },{wide:true,refresh:false,submitLabel:'Salvar dados fiscais',onSuccess:()=>location.reload()});
    }
    async function connect(){
        const response=await api('integrations/mercado-pago/connect','POST',{});
        const url=new URL(response.authorization_url);
        if(url.origin!=='https://auth.mercadopago.com'||url.pathname!=='/authorization'||url.username||url.password||url.hash)throw new Error('Não foi possível abrir a conexão.');
        location.assign(url.href);
    }
    async function disconnect(){
        if(!window.confirm('Desvincular esta conta do ERP-PDV? Também revogue o acesso no Mercado Pago se não for mais usá-la.'))return;
        await api('integrations/mercado-pago/disconnect','POST',{});
        await renderView();
    }
    let selected='company',selectedCompany=null,generation=0;
    async function storagePanel(){
        const id=state.session.company.id,box=el('div',{class:'aerp-storage-check'}),status=el('div',{role:'status'}),checks=el('div',{class:'aerp-storage-checks'});
        const labels={directory:'Pasta privada',fileinfo:'Identificação do arquivo',gd:'Reconstrução de imagens',key:'Chave de proteção'};
        const draw=result=>{if(state.session.company.id!==id)return;status.replaceChildren(el('span',{class:'aerp-pill '+(result.ready?'is-success':'is-warning')},result.ready?(result.probe?'Teste concluído':'Configuração detectada'):'Configuração pendente'),el('strong',{},result.code),el('p',{},result.message));checks.replaceChildren(...Object.entries(labels).map(([key,label])=>el('span',{class:result.checks?.[key]?'is-ready':'is-blocked'},icon(result.checks?.[key]?'check':'close'),label)));};

        box.append(status,checks);draw(await api('storage/status'));return box;
    }
    async function editLogo(){
        const id=state.session.company.id,endpoint='private-assets?kind=company_logo&object_id='+id;
        const {items=[]}=await api(endpoint);
        if(state.session?.company?.id!==id)return;
        const picker=input('logo','','file',{accept:'image/jpeg,image/png,image/webp',required:true});
        const mode=select('logo_frame',[['square','Recortar logo'],['original','Imagem inteira']],'square');
        const slider=(label,value,min,max)=>field(label,input(null,value,'range',{min,max,step:1}));
        const zoom=slider('Aproximação',100,100,300),horizontal=slider('Posição horizontal',50,0,100),vertical=slider('Posição vertical',50,0,100);
        const [z,x,y]=[zoom,horizontal,vertical].map(node=>node.querySelector('input'));
        const canvas=el('canvas',{width:288,height:288,'aria-label':'Recorte da logo. Arraste para reposicionar ou use as setas do teclado.',role:'img',tabindex:0});
        const controls=el('div',{class:'aerp-logo-controls',hidden:true},zoom,horizontal,vertical);
        const status=el('p',{class:'aerp-muted',role:'status'});
        const preview=el('div',{class:'aerp-wide aerp-logo-preview',hidden:true},canvas,el('div',{},field('Enquadramento',mode),controls));
        let image=null,previewFile=null,sequence=0,drag=null;
        const crop=()=>{
            const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h)*100/Number(z.value);
            return [(w-side)*Number(x.value)/100,(h-side)*Number(y.value)/100,side,side];
        };
        function paint(){
            if(!image)return;
            const context=canvas.getContext('2d');
            if(!context)return;
            context.fillStyle='#fff';context.fillRect(0,0,288,288);
            controls.hidden=mode.value!=='square';
            if(!controls.hidden){context.drawImage(image,...crop(),0,0,288,288);return;}
            const scale=288/Math.max(image.naturalWidth,image.naturalHeight);
            const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
            context.drawImage(image,(288-w)/2,(288-h)/2,w,h);
        }
        [z,x,y].forEach(control=>control.addEventListener('input',paint));mode.addEventListener('change',paint);
        canvas.addEventListener('pointerdown',event=>{
            if(!image||mode.value!=='square'||!event.isPrimary||event.button!==0)return;
            drag={id:event.pointerId,x:event.clientX,y:event.clientY,h:Number(x.value),v:Number(y.value)};
            canvas.setPointerCapture(event.pointerId);canvas.classList.add('is-dragging');event.preventDefault();
        });
        canvas.addEventListener('pointermove',event=>{
            if(!drag||drag.id!==event.pointerId||!image)return;
            const side=crop()[2],size=canvas.getBoundingClientRect().width;
            if(!size)return;
            const clamp=value=>Math.min(100,Math.max(0,value));
            x.value=String(clamp(drag.h-(event.clientX-drag.x)*side/size/Math.max(1,image.naturalWidth-side)*100));
            y.value=String(clamp(drag.v-(event.clientY-drag.y)*side/size/Math.max(1,image.naturalHeight-side)*100));
            paint();
        });
        const endDrag=()=>{drag=null;canvas.classList.remove('is-dragging');};
        canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);canvas.addEventListener('lostpointercapture',endDrag);
        canvas.addEventListener('keydown',event=>{
            if(!image||mode.value!=='square'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
            event.preventDefault();const control=['ArrowLeft','ArrowRight'].includes(event.key)?x:y;
            control.value=String(Math.min(100,Math.max(0,Number(control.value)+(event.key==='ArrowLeft'||event.key==='ArrowUp'?-2:2))));paint();
        });
        picker.addEventListener('change',async()=>{
            const ticket=++sequence,file=picker.files?.[0];image=null;previewFile=null;preview.hidden=true;status.textContent='';
            if(!file)return;
            if(file.size<12||file.size>2*1024*1024){status.textContent='Escolha uma imagem de até 2 MB.';return;}
            try{
                const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
                const ascii=String.fromCharCode(...bytes);
                const type=bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':
                    bytes[0]===137&&ascii.slice(1,8)==='PNG\r\n\x1a\n'?'image/png':
                    ascii.startsWith('RIFF')&&ascii.slice(8)==='WEBP'?'image/webp':null;
                if(!type)throw new Error('Use JPG, PNG ou WebP.');
                const url=URL.createObjectURL(file.slice(0,file.size,type));
                const raster=new Image();
                try{raster.src=url;await raster.decode();}finally{URL.revokeObjectURL(url);}
                if(ticket!==sequence||!picker.isConnected)return;
                if(!raster.naturalWidth||!raster.naturalHeight||Math.max(raster.naturalWidth,raster.naturalHeight)>4096||raster.naturalWidth*raster.naturalHeight>12000000)
                    throw new Error('A imagem deve ter até 4096 pixels por lado e 12 megapixels.');
                image=raster;previewFile=file;mode.value='square';z.value='100';x.value=y.value='50';preview.hidden=false;paint();canvas.focus();
            }catch(error){if(ticket===sequence&&picker.isConnected)status.textContent=error.message||'Não foi possível abrir a imagem.';}
        });
        const popup=formModal('Logo da empresa',[
            el('p',{class:'aerp-wide'},'JPG, PNG ou WebP, até 2 MB. A logo aparece nesta empresa e nos PDFs gerenciais.'),
            field('Arquivo da logo',picker,true),preview,status,
            items.length?button('Remover logo atual',async()=>{
                if(!confirm('Remover a logo da empresa?'))return;
                await api('private-assets/'+items[0].id,'DELETE',{});
                popup.close();ui.refreshCompanyLogo();toast('Logo removida.');
            },'is-small is-danger'):null
        ],async values=>{
            const file=values.logo;
            if(!(file instanceof File)||file.size<1||file.size>2*1024*1024)throw new Error('Escolha uma imagem de até 2 MB.');
            if(!image||previewFile!==picker.files?.[0])throw new Error('Aguarde a prévia ou escolha outra imagem.');
            let upload=file;
            if(values.logo_frame==='square'){
                const output=el('canvas',{width:640,height:640}),context=output.getContext('2d');
                if(!context)throw new Error('Não foi possível preparar o recorte.');
                context.fillStyle='#fff';context.fillRect(0,0,640,640);context.drawImage(image,...crop(),0,0,640,640);
                upload=await new Promise((resolve,reject)=>output.toBlob(blob=>blob?resolve(blob):reject(new Error('Não foi possível preparar o recorte.')),'image/jpeg',.9));
            }
            const data=await new Promise((resolve,reject)=>{
                const reader=new FileReader();
                reader.onload=()=>resolve(String(reader.result).split(',')[1]);
                reader.onerror=()=>reject(new Error('Não foi possível ler a imagem.'));
                reader.readAsDataURL(upload);
            });
            if(state.session?.company?.id!==id)throw new Error('A empresa ativa mudou.');
            return api('private-assets','POST',{kind:'company_logo',object_id:id,data});
        },{submitLabel:'Salvar logo',refresh:false,success:'Logo atualizada.',onSuccess:ui.refreshCompanyLogo});
        popup.dialog.classList.add('aerp-logo-dialog');
        popup.dialog.addEventListener('close',()=>{sequence++;image=null;previewFile=null;endDrag();},{once:true});
        return popup;
    }
    async function editAppearance(){
        const current=await api('company/experience');
        const company=state.session.company;
        const symbol=select('company_icon',ui.companyIcons,current.settings.company_icon||'auto');
        const palette=select('company_color',ui.companyColors,current.settings.company_color||'auto');
        const badge=el('span',{class:'aerp-company-appearance-badge'});
        const update=()=>badge.replaceChildren(ui.companyBadge({icon:symbol.value,color:palette.value},ui.companyIndex()));
        symbol.addEventListener('change',update);palette.addEventListener('change',update);update();
        return formModal('Aparência no seletor de empresas',[
            el('div',{class:'aerp-wide aerp-company-appearance-preview'},badge,el('div',{},el('small',{},'Prévia'),el('strong',{},company.name))),
            field('Ícone',symbol),field('Cor do ícone',palette),
        ],async values=>{
            await api('company/experience','PUT',{version:current.version,settings:{company_icon:values.company_icon,company_color:values.company_color}});
        },{refresh:true,submitLabel:'Salvar aparência',success:'Aparência da empresa atualizada.'});
    }
    async function editExperience(current){
        const settings=current.settings;
        const workOrders=input('work_orders_enabled','1','checkbox',{checked:settings.work_orders_enabled===true});
        const production=input('production_enabled','1','checkbox',{checked:settings.production_enabled===true}),productionMode=field('Produção',select('production_mode',[['manual','Produzir antes de vender'],['on_sale','Produzir na venda quando faltar produto pronto']],settings.production_mode||'manual'));
        productionMode.hidden=!production.checked;production.addEventListener('change',()=>window.AERP_MOTION?window.AERP_MOTION.visible(productionMode,production.checked):(productionMode.hidden=!production.checked));
        return formModal('Catálogo, produção e pedidos',[
            feature('pos')?el('label',{class:'aerp-wide aerp-screen-choice'},input('counter_checkout','1','checkbox',{checked:settings.counter_checkout}),el('span',{},'Atendimento no balcão e pagamento no caixa')):null,
            feature('finance')?el('label',{class:'aerp-wide aerp-screen-choice'},input('product_operations','1','checkbox',{checked:settings.product_operations}),el('span',{},'Classificar vendas por operação financeira de cada item')):null,
            feature('inventory')&&can('stock_manage')?el('label',{class:'aerp-wide aerp-screen-choice'},production,el('span',{},'Receitas, insumos e produção')):null,
            feature('inventory')&&can('stock_manage')?productionMode:null,
            feature('inventory')&&can('stock_manage')?field('Aplicar perdas na produção',select('production_loss_mode',[['component','Por insumo'],['total','Na receita inteira'],['both','Por insumo e na receita inteira'],['none','Sem perdas']],settings.production_loss_mode||'component'),true):null,
            field('Cores de produtos e serviços',select('catalog_palette',[['blue_violet','Azul e violeta'],['teal_purple','Verde e roxo'],['neutral','Neutras']],settings.catalog_palette),true),
            el('label',{class:'aerp-wide aerp-screen-choice'},input('order_show_prices','1','checkbox',{checked:settings.order_show_prices}),el('span',{},'Exibir preços no pedido de venda A4')),
            feature('sales')?field('Como identificar orçamentos',select('quote_title_mode',[['custom','Nome do orçamento'],['customer_date','Cliente e data']],settings.quote_title_mode||'custom'),true):null,
            field('Observação do pedido · opcional',input('order_note',settings.order_note,'text',{maxlength:500,placeholder:'Ex.: Conferir itens antes de iniciar a preparação'}),true),
            el('p',{class:'aerp-wide aerp-muted'},'As preferências valem para esta empresa. O pedido comercial não substitui o documento fiscal.'),
        field('Baixar insumos e produzir automaticamente',select('production_commit_stage',[['manual','Somente pela produção manual'],['in_progress','Ao entrar em produção'],['ready','Ao marcar como pronta']],settings.production_commit_stage||'manual'),true),field('Alertar antes da entrega (dias)',input('production_urgent_days',settings.production_urgent_days??3,'number',{min:0,max:30,step:1,required:true})),el('label',{class:'aerp-wide aerp-screen-choice'},workOrders,el('span',{},'Ativar ordens de produção')),
        ],async values=>{const next={production_stage_labels:settings.production_stage_labels||{},work_orders_enabled:Boolean(values.work_orders_enabled),production_commit_stage:values.production_commit_stage,production_urgent_days:Number(values.production_urgent_days),eye_comfort:settings.eye_comfort===true,quote_title_mode:values.quote_title_mode||settings.quote_title_mode||'custom',production_enabled:feature('inventory')&&can('stock_manage')?Boolean(values.production_enabled):Boolean(settings.production_enabled),production_mode:values.production_mode||settings.production_mode||'manual',production_loss_mode:values.production_loss_mode||settings.production_loss_mode||'component',product_operations:feature('finance')?Boolean(values.product_operations):false,company_icon:settings.company_icon||'auto',company_color:settings.company_color||'auto',counter_checkout:feature('pos')?Boolean(values.counter_checkout):Boolean(settings.counter_checkout),catalog_palette:values.catalog_palette,order_show_prices:Boolean(values.order_show_prices),order_note:values.order_note.trim()};await api('company/experience','PUT',{version:current.version,settings:next});state.session.experience=next;document.getElementById('aerp-app').dataset.catalogPalette=next.catalog_palette;document.getElementById('aerp-app').classList.toggle('is-eye-comfort',next.eye_comfort);},{refresh:false,onSuccess:()=>ui.refreshShell?.(),submitLabel:'Salvar preferências',success:'Preferências da empresa atualizadas.'});
    }
    async function editMenu(){
        const ticket=generation, session=state.session, menu=await api('company/menu');
        if(ticket!==generation||session!==state.session)return;
        const list=el('div',{class:'aerp-menu-editor-list'});
        const order=input('menu_order',menu.groups.map(item=>item.id).join(','),'hidden');
        const status=el('span',{class:'aerp-sr-only',role:'status'});
        const syncOrder=label=>{
            order.value=[...list.children].map(row=>row.dataset.group).join(',');
            order.dispatchEvent(new Event('input',{bubbles:true}));
            if(label)status.textContent=label;
        };
        const move=(row,step)=>{
            const sibling=step<0?row.previousElementSibling:row.nextElementSibling;
            if(!sibling)return;
            list.insertBefore(row,step<0?sibling:sibling.nextElementSibling);
            syncOrder(row.displayLabel()+' · posição '+([...list.children].indexOf(row)+1));
        };
        const fields=(item,isGroup)=>{
            const name=input(null,item.label,'text',{maxlength:80,placeholder:item.default_label,'aria-label':'Nome de '+item.default_label,hidden:true});
            const toggle=input(null,'1','checkbox',{checked:item.enabled,disabled:item.locked,'aria-label':'Mostrar '+item.default_label});
            const role=select(null,[['','Todos os cargos'],...Object.entries(menu.roles)],item.role);
            role.disabled=item.locked;
            role.setAttribute('aria-label','Cargo para '+item.default_label);
            const heading=el(isGroup?'strong':'span',{},item.label||item.default_label);
            const rename=button(icon('edit'),()=>{
                name.hidden=!name.hidden;
                if(name.hidden)rename.focus();else name.focus();
            },'is-small aerp-menu-rename',{'aria-label':'Renomear '+item.default_label});
            name.addEventListener('input',()=>{heading.textContent=name.value.trim()||item.default_label;});
            return {heading,role,name,rename,toggle:el('label',{class:'aerp-menu-toggle'},toggle,el('span',{'aria-hidden':'true'})),
                read:()=>({id:item.id,label:name.value.trim(),enabled:toggle.checked,role:role.value})};
        };
        for(const group of menu.groups){
            const controls=fields(group,true);
            const row=el('article',{class:'aerp-menu-editor-row','data-group':group.id});
            const grip=button('⠿',()=>{},'is-small aerp-menu-grip',{'aria-label':'Arrastar '+group.default_label,'aria-description':'Use Alt mais seta para cima ou para baixo para reordenar.'});
            const items=group.children.map(item=>fields(item,false));
            const children=el('details',{class:'aerp-menu-subitems'},el('summary',{},'Itens do submenu'),
                items.map(item=>el('div',{class:'aerp-menu-line'},item.heading,item.toggle,item.role,item.rename,item.name)));
            const up=button('↑',()=>move(row,-1),'is-small',{'aria-label':'Subir '+group.default_label});
            const down=button('↓',()=>move(row,1),'is-small',{'aria-label':'Descer '+group.default_label});
            const header=el('div',{class:'aerp-menu-line aerp-menu-group-line'},grip,controls.heading,controls.toggle,controls.role,controls.rename,
                el('div',{class:'aerp-menu-step'},up,down),controls.name);
            row.append(header,children);
            row.read=()=>({...controls.read(),children:items.map(item=>item.read())});
            row.displayLabel=()=>controls.heading.textContent;
            list.append(row);
            grip.addEventListener('keydown',event=>{
                if(!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key))return;
                event.preventDefault();move(row,event.key==='ArrowUp'?-1:1);grip.focus();
            });
            grip.addEventListener('pointerdown',event=>{
                if(event.button!==0||!event.isPrimary||grip.disabled)return;
                const pointer=event.pointerId, box=header.getBoundingClientRect(), start=event.clientY;
                const dialog=row.closest('dialog');
                let ghost,target,below;
                grip.setPointerCapture(pointer);
                const mark=next=>{
                    target?.classList.remove('is-drop-before','is-drop-after');
                    target=next;
                    if(target)target.classList.add(below?'is-drop-after':'is-drop-before');
                };
                const drag=motion=>{
                    if(motion.pointerId!==pointer)return;
                    if(!ghost&&Math.abs(motion.clientY-start)<5)return;
                    if(!ghost){
                        ghost=el('div',{class:'aerp-menu-drag-ghost','aria-hidden':'true'},icon('menu'),row.displayLabel());
                        ghost.style.width=box.width+'px';
                        dialog.append(ghost);
                        row.classList.add('is-dragging');
                    }
                    ghost.style.transform='translate('+box.left+'px, '+(motion.clientY-(start-box.top))+'px)';
                    const bounds=dialog.getBoundingClientRect();
                    if(motion.clientY<bounds.top+42)dialog.scrollTop-=18;
                    else if(motion.clientY>bounds.bottom-42)dialog.scrollTop+=18;
                    const hit=document.elementFromPoint(motion.clientX,motion.clientY)?.closest('.aerp-menu-editor-row');
                    if(hit?.parentElement!==list||hit===row){mark(null);return;}
                    const rect=hit.querySelector('.aerp-menu-group-line').getBoundingClientRect();
                    below=motion.clientY>rect.top+rect.height/2;
                    mark(hit);
                };
                const stop=finish=>{
                    if(finish.pointerId!==pointer)return;
                    if(target&&finish.type==='pointerup'){
                        list.insertBefore(row,below?target.nextElementSibling:target);
                        syncOrder(row.displayLabel()+' · posição '+([...list.children].indexOf(row)+1));
                    }
                    mark(null);ghost?.remove();row.classList.remove('is-dragging');
                    grip.removeEventListener('pointermove',drag);
                    for(const eventName of ['pointerup','pointercancel','lostpointercapture'])grip.removeEventListener(eventName,stop);
                };
                grip.addEventListener('pointermove',drag);
                for(const eventName of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(eventName,stop);
            });
        }
        formModal('Menu lateral',[el('div',{class:'aerp-wide aerp-menu-editor'},
            el('p',{},'Escolha quem vê cada área no menu e na busca. As permissões dos cargos são gerenciadas em Equipe.'),
            order,status,list)],()=>api('company/experience','PUT',{version:menu.version,settings:{menu:[...list.children].map(row=>row.read())}}),
            {wide:true,refresh:false,submitLabel:'Salvar menu',onSuccess:result=>{if(session===state.session)ui.setCompanyMenu(result.menu);}});
    }
    function dispose(){}
    function catalogBanner(kind,caption){
        dispose();
        return el('header',{class:'aerp-market-heading'},el('span',{class:'aerp-market-heading-icon is-'+kind,'aria-hidden':'true'},icon(kind==='extensions'?'products':'link')),el('div',{},el('h2',{},kind==='extensions'?'Extensões':'Conectores'),el('p',{},caption)));
    }
    const serviceMark=(id,name)=>el('span',{class:'aerp-service-mark brand-'+id},el('img',{src:ui.assets+(id==='mercado_pago'?'payment-brands/mercado_pago.svg':'connectors/'+id+'.svg'),alt:name,width:44,height:44,decoding:'async'}));
    async function connectors(){
        if(!can('company_settings'))throw Error('Sem permissão para gerenciar conexões.');
        const ticket=++generation,company=state.session.company.id,token=state.token,alive=()=>ticket===generation&&company===state.session.company.id&&token===state.token;
        const banner=catalogBanner('connectors','Explore os conectores disponíveis abaixo.');
        const shelf=el('div',{class:'aerp-market-shelf'},icon('link'),el('h2',{},'Pagamentos e entregas'),el('small',{},'4 conectores'));
        const page=el('div',{class:'aerp-market aerp-connectors'},banner,shelf);
        const grid=el('div',{class:'aerp-market-grid'});page.append(grid);
        const payments=feature('finance')&&can('finance_manage')&&state.session.role==='owner',mpAvailable=feature('finance')||feature('pos'),shipping=feature('vendors')&&can('vendor_manage')&&state.session.role==='owner';
        const [mp,gatewaysStatus,shippingStatus]=await Promise.allSettled([
            mpAvailable?api('integrations/mercado-pago'):Promise.resolve(null),
            payments?api('integrations/gateways'):Promise.resolve(null),
            shipping?api('shipping/connection/status'):Promise.resolve(null)
        ]);
        if(!alive())return page;
        const value=result=>result.status==='fulfilled'?result.value:null;
        function card(id,name,description,result,permitted,action,subtitle){
            const data=value(result),connected=data?.connected||data?.manual||data?.operator_managed;
            const failed=permitted&&result.status==='rejected';
            const label=!permitted?'Acesso restrito':failed?'Consulta indisponível':connected?'Conectada':data?.configured===false?'Preparar conexão':'Não conectada';
            const controls=el('div',{class:'aerp-market-controls'},permitted?button(failed?'Consultar novamente':connected?'Gerenciar':'Conectar',()=>{if(!alive())return;return failed?renderView():action();},connected?'aerp-market-secondary':'is-primary'):el('span',{class:'aerp-muted'},'Solicite ao responsável da empresa.'));
            return el('article',{class:'aerp-service-card service-'+id},el('header',{},serviceMark(id,name),el('span',{class:'aerp-market-status '+(connected?'is-connected':'')},icon(connected?'check':failed?'info':'lock'),label)),el('h3',{},name),el('p',{},description),el('small',{class:'aerp-market-detail'},icon(id==='melhorenvio'?'vendors':'bank'),subtitle),controls);
        }
        grid.append(card('mercado_pago','Mercado Pago','Pix, boleto e cobranças na conta da sua empresa.',mp,mpAvailable,payments?()=>gateways('mercado_pago'):connect,'Autorização na conta Mercado Pago'));
        for(const [id,name,description,subtitle] of [['stripe','Stripe','Checkout e repasses organizados em um só lugar.','Chave restrita e assinatura de webhook'],['infinitepay','InfinitePay','Links de pagamento para o seu atendimento.','API Key e InfiniteTag da empresa']]){
            const result=gatewaysStatus.status==='fulfilled'?{status:'fulfilled',value:gatewaysStatus.value?.items?.find(item=>item.provider===id)}:gatewaysStatus;
            grid.append(card(id,name,description,result,payments,()=>gateways(id),subtitle));
        }
        grid.append(card('melhorenvio','Melhor Envio','Cotações e preparação dos seus envios.',shippingStatus,shipping,ui.shippingConnection,'Autorização na conta Melhor Envio'));
        page.append(el('aside',{class:'aerp-market-note'},icon('lock'),el('p',{},'Conexões exclusivas desta empresa. Confira o ambiente e a conta de repasses antes de cobrar.')),
            button(el('span',{class:'aerp-button-content'},icon('receipt'),'Emissão fiscal e outras configurações'),()=>{selected='integrations';selectedCompany=company;return navigate('settings');},'aerp-market-link'));
        window.AERP_MOTION?.appear(page);return page;
    }
    async function extensions(){
        if(!can('company_settings'))throw Error('Sem permissão para gerenciar extensões.');
        const ticket=++generation,company=state.session.company.id,token=state.token,alive=()=>ticket===generation&&company===state.session.company.id&&token===state.token;
        const current=await api('company/experience');if(!alive())return el('div');
        const prefs=current.settings,page=el('div',{class:'aerp-market aerp-extensions'},catalogBanner('extensions','Escolha as ferramentas para sua operação.')),grid=el('div',{class:'aerp-market-grid'});
        const catalog=[
            {id:'production_enabled',title:'Receitas e produção',text:'Componha produtos com insumos e acompanhe o custo da sua receita.',symbol:'recipes',tone:'violet',tag:'Estoque',available:feature('catalog')&&feature('inventory')&&can('stock_manage'),reason:'Exige Catálogo, Estoque e gestão de estoque.',route:'recipes'},
            {id:'work_orders_enabled',title:'Ordens de produção',text:'Organize a fila, os prazos e cada etapa da preparação.',symbol:'products',tone:'blue',tag:'Operação',available:feature('sales')&&can('quote_manage'),reason:'Exige Vendas e gestão de orçamentos.',route:'production'},
            {id:'counter_checkout',title:'Atendimento de balcão',text:'Prepare o pedido no ERP e conclua o pagamento no caixa.',symbol:'pdv',tone:'teal',tag:'Atendimento',available:feature('pos')&&can('counter_send'),reason:'Exige PDV e permissão para enviar ao caixa.',route:'quotes'},
            {id:'product_operations',title:'Classificação por produto',text:'Vincule a operação financeira de cada item para classificar as vendas.',symbol:'reports',tone:'amber',tag:'Financeiro',available:feature('finance')&&feature('catalog')&&can('finance_manage'),reason:'Exige Financeiro, Catálogo e gestão financeira.',route:'products'},
            {id:'production_loss_mode',title:'Perdas previstas',text:'Considere perdas na receita ou nos insumos durante a produção.',symbol:'stock',tone:'rose',tag:'Receitas',available:(prefs.production_enabled||prefs.production_loss_mode!=='none')&&can('stock_manage')&&feature('inventory')&&feature('catalog'),reason:'Ative Receitas e produção para configurar perdas.',route:'recipes'}
        ];
        function configure(item){
            if(!alive())return;
            const enabled=item.id==='production_loss_mode'?prefs[item.id]!=='none':prefs[item.id]===true,next=!enabled;
            const modes=item.id==='production_loss_mode'&&next?select('loss_mode',[['component','Por insumo'],['total','Na receita inteira'],['both','Por insumo e na receita inteira']],'component'):null;
            const description=next?'Esta extensão ficará disponível somente nesta empresa.':'Os dados e o histórico serão preservados. Ordens ou pedidos em andamento podem impedir a desativação.';
            return formModal((next?'Ativar ':'Desativar ')+item.title,[el('div',{class:'aerp-wide aerp-extension-confirm extension-'+item.tone},icon(item.symbol),el('strong',{},item.title)),el('p',{class:'aerp-wide'},description),modes?field('Como considerar as perdas',modes,true):null,item.id==='work_orders_enabled'&&!next?el('p',{class:'aerp-wide'},'Automações que criam ordens serão pausadas para revisão.'):null],async values=>{
                if(!alive())throw Error('A empresa ou página mudou. Reabra a extensão.');
                return api('company/experience','PUT',{version:current.version,settings:{[item.id]:item.id==='production_loss_mode'?(next?values.loss_mode:'none'):next}});
            },{refresh:false,submitLabel:next?'Ativar extensão':'Desativar extensão',onSuccess:async()=>{
                if(!alive())return;const fresh=await api('company/experience');if(!alive())return;
                Object.assign(state.session.experience,fresh.settings);await ui.refreshShell();
            }});
        }
        for(const item of catalog){
            const enabled=item.id==='production_loss_mode'?prefs[item.id]!=='none':prefs[item.id]===true;
            const action=button(enabled?'Gerenciar':'Ativar',()=>configure(item),enabled?'aerp-market-secondary':'is-primary',{disabled:!item.available,'aria-label':(enabled?'Gerenciar ':'Ativar ')+item.title});
            const suspended=item.id==='production_loss_mode'&&enabled&&!prefs.production_enabled;
            grid.append(el('article',{class:'aerp-extension-card extension-'+item.tone},el('header',{},el('span',{class:'aerp-extension-mark'},icon(item.symbol)),el('span',{class:'aerp-market-status '+(enabled&&!suspended?'is-connected':'')},icon(enabled?'check':'plus'),suspended?'Suspensa':enabled?'Ativa':'Opcional')),el('small',{class:'aerp-market-tag'},item.tag),el('h3',{},item.title),el('p',{},item.text),el('small',{class:'aerp-market-detail'},suspended?'Ative Receitas e produção para aplicar estas perdas.':item.available?(enabled?'Disponível nesta empresa.':'Ative quando fizer sentido para sua operação.'):item.reason),el('div',{class:'aerp-market-controls'},action,enabled&&!suspended&&can(['production','quotes'].includes(item.route)?'quote_read':'product_read')?button('Abrir',()=>navigate(item.route),'aerp-market-link'):null)));
        }
        page.append(el('div',{class:'aerp-market-shelf'},icon('products'),el('h2',{},'Explore as extensões'),el('small',{},catalog.length+' disponíveis')),grid,el('aside',{class:'aerp-market-note'},icon('settings'),el('div',{},el('strong',{},'Ajustes que acompanham seu processo'),el('p',{},'Modos de produção, baixa por etapa e preferências de atendimento.')),button('Ajustes avançados',()=>editExperience(current),'aerp-market-secondary')));
        window.AERP_MOTION?.appear(page);return page;
    }

    async function render(){
        const ticket=++generation,companyId=state.session.company.id;if(selectedCompany!==companyId){selected='company';selectedCompany=companyId;}
        const content=el('div',{class:'aerp-settings-body'}),tabs=el('nav',{class:'aerp-settings-tabs','aria-label':'Áreas de configuração'}),status=el('p',{role:'status',class:'aerp-muted'});
        const categories=[['company','Empresa e documentos','vendors'],['sales','Vendas e catálogo','products'],['finance','Financeiro e avisos','bell'],['integrations','Integrações','settings']];
        let drawSequence=0;const active=sequence=>ticket===generation&&sequence===drawSequence&&state.session.company.id===companyId;
        const draw=async key=>{const sequence=++drawSequence;
            selected=key;tabs.querySelectorAll('button').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.section===key)));
            content.setAttribute('aria-busy','true');status.textContent='Carregando configurações…';content.replaceChildren();
            try{
                let blocks=[];
                if(key==='company'){
                    const company=await api('company/settings'),fiscal=company.fiscal||{},storage=await storagePanel();
                    const appearance=await api('company/experience');const comfort=input('eye_comfort','1','checkbox',{checked:appearance.settings.eye_comfort===true});comfort.addEventListener('change',async()=>{comfort.disabled=true;try{const fresh=await api('company/experience');await api('company/experience','PUT',{version:fresh.version,settings:{eye_comfort:comfort.checked}});state.session.experience.eye_comfort=comfort.checked;document.getElementById('aerp-app').classList.toggle('is-eye-comfort',comfort.checked);}catch(error){comfort.checked=!comfort.checked;ui.toast(error.message,true);}finally{comfort.disabled=false;}});
                    blocks=[el('label',{class:'aerp-eye-comfort-control'},icon('eye'),el('strong',{},'Conforto visual'),comfort),section('Dados da empresa',el('p',{class:'aerp-settings-state'},icon(company.complete?'check':'info'),fiscal.cpf?'Cadastro gerencial por CPF':company.complete?'Dados fiscais preenchidos':'Dados fiscais incompletos'),el('p',{},fiscal.legal_name||state.session.company.name),task('Editar dados e modo fiscal','CPF ou CNPJ, endereço e uso de documentos',()=>editFiscal(company),'settings')),
                        section('Arquivos e documentos',storage),section('Identidade visual',task('Trocar logo da empresa','Painel e documentos comerciais',editLogo,'company'),task('Editar ícone e cor da empresa','Personalizar como a empresa aparece no seletor',editAppearance,'company')),
                        section('Conectores e extensões',task('Conectores','Contas de pagamento e serviços de entrega',()=>navigate('connectors'),'link'),task('Extensões','Ferramentas opcionais para sua rotina',()=>navigate('extensions'),'products')),section('Atividade e módulos',el('div',{class:'aerp-module-badges'},(state.session.modules?.available||[]).map(key=>el('span',{class:'aerp-pill'},({finances:'Financeiro',analysis:'Relatórios',people:'Clientes',catalog:'Catálogo',sales:'Vendas',buying:'Compras',pos:'PDV'})[key]||key))),task('Personalizar menu lateral','Organizar categorias e visibilidade por cargo',editMenu,'menu'),
                            task('Revisar atividade e rotinas do menu','Ajustar as funções que aparecem para sua atividade',()=>navigate('onboarding')))];
                }else if(key==='sales'){
                    const experience=await api('company/experience');
                    blocks=[section('Produtos, serviços e pedidos',task('Catálogo, produção e pedidos','Produção opcional, cores e pedido impresso',()=>editExperience(experience),'products'),feature('catalog')?task('Abrir produtos e serviços','Consultar e cadastrar itens',()=>navigate('products')):null),
                        section('Seu atendimento',task('Atalhos do teclado','Escolher as teclas do atendimento',()=>ui.openPreferences('keyboard')),task('Impressão e papel','Impressora, largura e impressão automática',()=>ui.openPreferences('printing'),'receipt'))];
                }else if(key==='finance'){
                    blocks=[can('company_settings')&&can('finance_manage')?section('Cobranças online',task('Configurar gateways da empresa','Pix, boleto e checkout com recebimento em conta de repasses',gateways,'link')):null,section('Avisos para você nesta empresa',task('Resumo ao entrar','Mostrar valores a pagar e receber após o login',()=>ui.openPreferences('alerts'),'bell'),feature('finance')&&can('finance_read')?task('Resumo diário por e-mail','Escolher horário e recebimento dos lembretes',()=>ui.openPreferences('digest'),'bell'):null),
                        feature('finance')&&can('finance_read')?section('Contas, cartões e relatórios',task('Contas bancárias e destinos do PDV','Saldos, compartilhamento e destino de cada pagamento',()=>navigate('financial_accounts'),'bank'),task('Operações e classificações DRE/DFC','Classificar receitas e despesas para os relatórios',()=>navigate('financial_categories')),feature('reports')&&can('report_read')?task('Central de relatórios e modelos salvos','DRE, DFC, extratos e filtros salvos',()=>navigate('reports')):null):null];
                }else{
                    // Independent failures: an unavailable Pix service must not hide fiscal setup.
                    const [mpResult,fiscalResult]=await Promise.allSettled([(feature('pos')||feature('finance'))?api('integrations/mercado-pago'):Promise.resolve(null),Promise.all([api('company/fiscal-readiness'),api('integrations/algorithmus-nf')])]);
                    if(!active(sequence))return;
                    for(const result of [mpResult,fiscalResult])if(result.status==='rejected'&&[401,403].includes(result.reason.status))throw result.reason;
                    const mp=mpResult.status==='fulfilled'?mpResult.value:null;
                    const unavailable=label=>section(label,el('p',{},'Não foi possível consultar esta integração.'),button('Tentar novamente',()=>draw(key),'is-small'));
                    blocks=[feature('finance')&&can('finance_manage')?section('Stripe e InfinitePay',task('Conectar contas e gateways','Conexões protegidas por empresa e conta de repasses',gateways,'link')):null,(feature('pos')||feature('finance'))?(mp?section('Mercado Pago',el('p',{class:'aerp-settings-state'},icon(mp.connected?'check':'info'),mp.connected?'Conta conectada':mp.configured?'Disponível para conectar':'Aguardando configuração do servidor'),el('p',{},!mp.checks?.https?'A conexão exige HTTPS reconhecido pelo servidor.':!mp.checks?.application?'Configure o aplicativo Mercado Pago no servidor.':!mp.checks?.key?'Confira a chave privada do ERP.':''),el('div',{class:'aerp-connection-callback'},el('small',{},'Callback cadastrado no aplicativo Mercado Pago'),el('code',{},mp.callback_url||'')),mp.configured?button(mp.linked?'Autorizar novamente':'Conectar Mercado Pago',connect,'is-primary'):null,mp.linked?button('Desvincular conta',disconnect,'is-small'):null):unavailable('Mercado Pago')):null];
                    if(fiscalResult.status==='fulfilled'){
                        const [issuer,apiStatus]=fiscalResult.value;
                        blocks.push(section('Algorithmus NFiscal · NF-e / NFC-e',issuerUi?.card(apiStatus),task('Conferir cadastro fiscal','CNPJ, endereço e modo de operação desta empresa',()=>draw('company')),
                            el('ol',{class:'aerp-fiscal-readiness'},Object.entries({company:'Cadastro da empresa',credentials:'Vínculo do estabelecimento',tax_rules:'Regras fiscais revisadas',homologation:'Homologação',danfe:'DANFE / DANFC-e'}).map(([id,label])=>el('li',{class:issuer.requirements[id]?'is-ready':''},icon(issuer.requirements[id]?'check':'clock'),label)))));
                    }else blocks.push(unavailable('Algorithmus NFiscal · NF-e / NFC-e'));
                }
                if(!active(sequence)||selected!==key)return;content.replaceChildren(...blocks.filter(Boolean));status.textContent='';window.AERP_MOTION?.appear(content);
            }catch(error){if(active(sequence)&&selected===key){status.textContent=error.message;content.replaceChildren(button('Tentar novamente',()=>draw(key),'is-small'));}}
            finally{if(active(sequence)&&selected===key)content.removeAttribute('aria-busy');}
        };
        categories.forEach(([id,label,symbol])=>tabs.append(button(el('span',{class:'aerp-button-content'},icon(symbol),label),()=>draw(id),'aerp-settings-tab',{'data-section':id,'aria-pressed':String(id===selected)})));
        const search=input('settings_search','','search',{placeholder:'Buscar configuração: e-mail, impressão, CNPJ…',maxlength:80,'aria-label':'Buscar nas configurações'}),results=el('div',{class:'aerp-settings-search-results',hidden:true});
        const index=[['company','Editar dados e modo fiscal','CPF CNPJ patrimônio endereço regime documentos'],['company','Editar ícone e cor da empresa','aparência seletor identidade visual logo'],['company','Personalizar menu lateral','categoria ordem posição cargo visibilidade'],['company','Revisar atividade e rotinas do menu','módulos atividade menu'],['sales','Catálogo, produção e pedidos','produtos serviços cores preços receitas produção insumos estoque'],['sales','Atalhos do teclado','teclas PDV'],['sales','Impressão e papel','impressora recibo'],['finance','Resumo ao entrar','avisos login títulos'],...(feature('finance')&&can('finance_read')?[['finance','Resumo diário por e-mail','email horário lembrete'],['finance','Contas bancárias e destinos do PDV','bancos cartão saldo compartilhamento'],['finance','Operações e classificações DRE/DFC','financeiro classificação']]:[]),['integrations','Algorithmus NFiscal','nota certificado A1 NFC-e NF-e'],...(feature('pos')?[['integrations','Mercado Pago · Pix','QR pagamento']]:[])];
        const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
        search.addEventListener('input',()=>{const query=normalize(search.value.trim());results.hidden=!query;results.replaceChildren();if(!query)return;const matches=index.filter(([,label,terms])=>normalize(label+' '+terms).includes(query)).slice(0,6);results.append(...(matches.length?matches.map(([key,label])=>button(el('span',{},label,el('small',{},categories.find(item=>item[0]===key)[1])),async()=>{search.value='';results.hidden=true;await draw(key);if(ticket!==generation||state.session.company.id!==companyId)return;const target=[...content.querySelectorAll('button')].find(node=>node.getAttribute('aria-label')===label);target?.focus();},'aerp-settings-search-result')):[el('p',{role:'status'},'Nenhuma configuração encontrada. Escolha uma área abaixo.')]));});
        const page=el('div',{class:'aerp-settings'},el('div',{class:'aerp-settings-search'},search,results),tabs,status,content);await draw(selected);return page;
    }
    async function onboarding(){
        if(!can('company_settings'))return null;
        try{
            const setup=await api('company/onboarding');
            if(setup.status==='completed')return null;
            return el('div',{class:'aerp-card aerp-onboarding-callout'},
                el('div',{},el('strong',{},setup.version?'Continue a configuração da empresa':'Prepare sua empresa'),
                    el('p',{},setup.progress.steps.length+' etapas salvas'+(setup.progress.steps.length===5?' · falta revisar':''))),
                button(el('span',{class:'aerp-button-content'},setup.version?'Continuar setup':'Configurar empresa',icon('arrow')),()=>navigate('onboarding'),'aerp-page-link'));
        }catch(_error){return null;}
    }
    return {render,onboarding,connectors,extensions,dispose};
};
