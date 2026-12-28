/* Algorithmus company setup. Motion/layout reference: BrikPanel 3.3.31, Brksoft, GPL-2.0+. */
window.AERP_ONBOARDING=function(ui){
    'use strict';
    const {cfg,state,api,el,button,input,field,select,icon,toast,navigate,requestKey}=ui;
    const steps=[['usage','Seu uso','Como você vai usar o sistema?'],['business','Empresa','Identifique sua empresa'],['setup','Operação','Prepare sua operação'],['finish','Revisão','Confira antes de começar']];
    const fiscalKeys=['legal_name','trade_name','cnpj','cpf','tax_regime','state_registration','municipal_registration','uf','city','city_ibge','postal_code','street','number','complement','district'];
    const addressSuggestions=['postal_code','uf','city','city_ibge','street','district'];
    const lookupFields={cnpj:[...addressSuggestions,'legal_name','trade_name','number','complement'],cep:addressSuggestions};
    const stepDone=key=>({business:['company','address'],setup:['operations','integrations']}[key]||[key]).every(part=>data.progress.steps.includes(part));
    const automaticFields=new Map();
    const fieldEdits=new WeakMap();
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let data=null,view=null,current=-1,disposed=false,dirty=false,pending=null,animations=new Set(),css=null,moving=false,epoch=0,read=null,confirmed=false,controlDefaults=new Map(),lookupRead=null,lookupSequence=0,lookupTimer=null;
    const animate=(node,frames,options)=>{
        if(reduced.matches||document.hidden||!node?.isConnected||!node?.animate)return Promise.resolve();
        const a=node.animate(frames,options);animations.add(a);
        return a.finished.catch(()=>{}).finally(()=>{animations.delete(a);a.cancel();});
    };
    function cancelMotion(){animations.forEach(a=>a.cancel());animations.clear();}
    reduced.addEventListener('change',event=>{if(event.matches)cancelMotion();});
    const motionCancel=()=>{if(document.hidden)cancelMotion();};document.addEventListener('visibilitychange',motionCancel);
    function cancelLookup(){
        clearTimeout(lookupTimer);lookupTimer=null;
        lookupRead?.abort();lookupRead=null;++lookupSequence;
        view?.querySelectorAll('.aerp-lookup[aria-busy="true"]').forEach(node=>{
            node.removeAttribute('aria-busy');
            node.querySelector('.aerp-lookup-spinner').hidden=true;
            const search=node.querySelector('button');
            if(search)search.disabled=Boolean(state.busy);
            node.querySelector('.aerp-lookup-status').textContent='';
        });
    }
    const activeForm=(form,atEpoch)=>!disposed&&epoch===atEpoch&&Boolean(form?.isConnected)&&view?.contains(form);
    function dispose(){disposed=true;++epoch;read?.abort();read=null;cancelLookup();automaticFields.clear();cancelMotion();view=null;data=null;dirty=false;pending=null;moving=false;confirmed=false;controlDefaults.clear();}
    function loadCss(){
        if(css)return css;
        if(document.getElementById('aerp-onboarding-style'))return Promise.resolve();
        const url=new URL('onboarding.css',cfg.assets);if(url.origin!==location.origin)throw new Error('Não foi possível carregar a configuração.');url.searchParams.set('ver',cfg.version);
        css=new Promise((resolve,reject)=>{const link=el('link',{rel:'stylesheet',href:url.href});link.onload=resolve;link.onerror=()=>{link.remove();css=null;reject(new Error('Não foi possível carregar o visual.'));};document.head.append(link);});return css;
    }
    function illustration(){
        const tiles=[['Empresa','company'],['Produtos','products'],['Financeiro','bank'],['Equipe','team'],['Vendas','orders']];
        const scene=el('div',{class:'aerp-setup-scene','aria-hidden':'true'},el('div',{class:'aerp-setup-orbit'}),
            el('div',{class:'aerp-setup-board'},el('div',{class:'aerp-setup-board-head'},el('span',{class:'aerp-setup-brand-mark'},icon('dashboard')),el('div',{},el('strong',{},'ERP-PDV'))),
                el('div',{class:'aerp-setup-mini-bars'},[36,68,46,89,64,100,78].map((h,i)=>el('i',{class:'setup-bar-'+i,'data-bar':''}))),
                el('div',{class:'aerp-setup-mini-line'},el('i'),el('i'),el('i'))),
            ...tiles.map(([label,key],i)=>el('div',{class:'aerp-setup-tile setup-tile-'+i,'data-tile':String(i)},icon(key),el('span',{},label))),
            el('div',{class:'aerp-setup-ready'},icon('check'),'Setup salvo'));
        return scene;
    }
    function playScene(){
        if(!view?.isConnected||matchMedia('(max-width: 730px)').matches)return;
        const enter=direction=>[{opacity:0,transform:`translate3d(${direction}px,45px,-100px) rotateX(16deg) rotateY(-10deg) scale(.92)`},{opacity:1,transform:'translate3d(0,-4px,0) rotateX(0) rotateY(0) scale(1.01)',offset:.78},{opacity:1,transform:'none'}];
        animate(view.querySelector('.aerp-setup-board'),enter(-28),{duration:1050,easing:'cubic-bezier(.16,1,.3,1)'});
        view.querySelectorAll('[data-tile]').forEach((tile,i)=>{
            const side=i%2?-1:1;
            animate(tile,[{opacity:0,transform:`translate3d(${side*130}px,${-75+i*15}px,80px) rotate(${side*16}deg) scale(.75)`},{opacity:1,transform:`translate3d(${side*-5}px,4px,0) rotate(${side*-2}deg) scale(1.025)`,offset:.76},{opacity:1,transform:'none'}],{duration:950,delay:180+i*100,easing:'cubic-bezier(.18,.8,.25,1)'});
        });
        view.querySelectorAll('[data-bar]').forEach((bar,i)=>animate(bar,[{transform:'scaleY(.05)',opacity:.2},{transform:'scaleY(1.08)',opacity:1,offset:.8},{transform:'scaleY(1)',opacity:1}],{duration:720,delay:480+i*65,easing:'cubic-bezier(.22,1,.36,1)'}));
    }
    function fiscalField(key,label,max,help){return field(label,input(key,data.settings.fiscal[key]||'','text',{maxlength:max,autocomplete:'off'}),false,{tooltip:help});}
    const formatCnpj=value=>value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,14).replace(/^(.{2})(.)/,'$1.$2').replace(/^(.{6})(.)/,'$1.$2').replace(/^(.{10})(.)/,'$1/$2').replace(/^(.{15})(.)/,'$1-$2');
    const formatCpf=value=>value.replace(/\D/g,'').slice(0,11).replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/,'$1.$2.$3').replace(/(\d{3})(\d{1,2})$/,'$1-$2');
    const formatCep=value=>value.replace(/\D/g,'').slice(0,8).replace(/^(\d{5})(\d)/,'$1-$2');
    function optional(title,body,open=false){
        const details=el('details',{class:'aerp-setup-optional aerp-wide',open},el('summary',{},title,icon('chevron')),body);
        details.addEventListener('toggle',()=>{if(details.open)animate(body,[{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'none'}],{duration:360,easing:'cubic-bezier(.16,1,.3,1)'});});return details;
    }
    function lookupField(kind,key,label,value,max,help){
        const format=kind==='cnpj'?formatCnpj:formatCep;
        const control=input(key,format(value),'text',{maxlength:max,autocomplete:'off',inputmode:kind==='cep'?'numeric':'text',spellcheck:'false'});
        const status=el('small',{class:'aerp-lookup-status',role:'status','aria-live':'polite'}),spinner=el('span',{class:'aerp-lookup-spinner',hidden:true,'aria-hidden':'true'});
        let last='',previousIdentifier=value.replace(/[^A-Z0-9]/gi,'').toUpperCase();
        const normalize=()=>control.value.replace(/[^A-Z0-9]/gi,'').toUpperCase();
        const complete=()=>kind==='cep'?/^[0-9]{8}$/.test(normalize()):/^[A-Z0-9]{12}[0-9]{2}$/.test(normalize());
        const find=async(force=false)=>{
            if(state.busy||moving||disposed||control.disabled||!control.isConnected)return;
            if(!complete()){status.textContent=kind==='cep'?'Informe os oito números do CEP.':'Informe o CNPJ completo, incluindo os dígitos.';return;}
            if(!force&&last===normalize())return;
            const form=control.form,wrapper=control.closest('.aerp-lookup'),atEpoch=epoch;
            if(!activeForm(form,atEpoch)||!wrapper)return;
            cancelLookup();const sequence=lookupSequence,identifier=normalize();
            const before=new Map([...form.querySelectorAll('input,select')].map(node=>[node.name,{value:node.value,edit:fieldEdits.get(node)||0}]));
            lookupRead=new AbortController();wrapper.setAttribute('aria-busy','true');spinner.hidden=false;if(findButton)findButton.disabled=true;control.removeAttribute('aria-invalid');status.classList.remove('is-error');status.textContent='Consultando…';
            try {
                const result=await api('company/lookup','POST',{kind,value:identifier},false,{signal:lookupRead.signal});
                if(!activeForm(form,atEpoch)||sequence!==lookupSequence||control.disabled||normalize()!==identifier)return;
                if(result?.kind!==kind||result.value!==identifier||!result.fiscal||typeof result.fiscal!=='object'||Array.isArray(result.fiscal))throw new Error();
                let count=0,preserved=0;
                const cityConflict=['city','uf'].some(name=>{
                    const old=form.elements.namedItem(name)?.value.trim(),suggested=result.fiscal[name];
                    return old&&typeof suggested==='string'&&suggested&&old.localeCompare(suggested,undefined,{sensitivity:'base'})!==0;
                });
                Object.entries(result.fiscal).forEach(([name,value])=>{
                    if(!lookupFields[kind].includes(name)||name===key||typeof value!=='string'||!value)return;
                    const node=form.elements.namedItem(name);if(!node||node.disabled)return;
                    // A lookup never replaces stored data or a field edited while waiting.
                    if(node.value!==before.get(name)?.value||(fieldEdits.get(node)||0)!==before.get(name)?.edit||node.value.trim()!==''||(cityConflict&&name==='city_ibge')){++preserved;return;}
                    node.value=name==='cnpj'?formatCnpj(value):name==='postal_code'?formatCep(value):value;automaticFields.set(name,{kind,value:node.value});node.classList.add('is-prefilled');++count;dirty=true;
                    animate(node,[{backgroundColor:'#d9eee5'},{backgroundColor:'#fff'}],{duration:900,easing:'ease-out'});
                });
                const fiscalDetails=form.querySelector('[data-fiscal-details]');
                if(count&&fiscalDetails)fiscalDetails.open=true;
                last=identifier;
                status.textContent=(count?count+' campos preenchidos. Confira os dados.':'Consulta concluída.')+(preserved?' Os campos já preenchidos foram preservados.':'')+(cityConflict?' Confira a cidade e a UF: diferem da consulta.':'')+' Fonte: '+(kind==='cnpj'?'BrasilAPI':'ViaCEP')+'.';
            }catch(error){
                if(error.name==='AbortError'||!activeForm(form,atEpoch)||sequence!==lookupSequence)return;
                last='';
                status.textContent=error.status&&error.status<500?error.message:'Consulta indisponível. Continue preenchendo manualmente.';
                status.classList.add('is-error');
                if(error.status===400)control.setAttribute('aria-invalid','true');
            }
            finally{if(activeForm(form,atEpoch)&&sequence===lookupSequence){wrapper.removeAttribute('aria-busy');spinner.hidden=true;if(findButton)findButton.disabled=Boolean(state.busy);lookupRead=null;}}
        };
        const findButton=kind==='cnpj'?null:button(el('span',{},icon('search'),'Buscar'),()=>find(true),'is-small',{'aria-label':'Buscar '+label});
        control.addEventListener('input',()=>{
            cancelLookup();const form=control.closest('form'),identifier=normalize();
            const prior=automaticFields.get(key)?.value.replace(/[^A-Z0-9]/gi,'').toUpperCase()??previousIdentifier;
            if(identifier!==prior)automaticFields.forEach((record,name)=>{
                const node=form?.elements.namedItem(name);
                if(kind==='cnpj'?record.kind==='cnpj':[...addressSuggestions,'number','complement'].includes(name)){
                    if(node!==control&&node?.value===record.value){node.value='';node.classList.remove('is-prefilled');}
                    automaticFields.delete(name);
                }
            });
            if(identifier!==previousIdentifier)last='';
            previousIdentifier=identifier;control.removeAttribute('aria-invalid');status.textContent='';
            const atEnd=control.selectionStart===control.value.length,next=format(control.value);
            if(control.value!==next){control.value=next;if(atEnd)control.setSelectionRange(next.length,next.length);}
            if(complete())lookupTimer=setTimeout(()=>find(),650);
        });
        control.addEventListener('blur',()=>{control.value=format(control.value);});
        const labelNode=field(label,control,false,{tooltip:help});labelNode.classList.add('aerp-lookup-field');
        // Buttons are siblings of the input label so keyboard/label activation stays unambiguous.
        const wrapper=el('div',{class:'aerp-lookup'},labelNode,el('div',{class:'aerp-lookup-actions'},spinner,findButton),status);return wrapper;
    }
    function usageFields(){
        const contractProfile=data.contract_modules?.profile||'complete';
        const modules=data.modules, saved=data.progress.usage||{profile:contractProfile,modules:Object.keys(modules),industry:contractProfile==='control'?'office':'other'};
        const profiles=contractProfile==='complete'?data.profiles:{[contractProfile]:data.profiles[contractProfile]};
        const chosen=profiles[saved.profile]?saved.profile:contractProfile;
        const choices=el('div',{class:'aerp-setup-profiles',role:'group','aria-label':'Atividade principal'});
        const routines=el('div',{class:'aerp-setup-routines'}),preview=el('div',{class:'aerp-setup-menu-preview','aria-live':'polite'});
        const checks=new Map();
        const drawPreview=()=>{preview.replaceChildren(el('small',{},'No seu menu'),el('div',{},el('span',{},icon('dashboard'),'Painel'),...[...checks].filter(([,control])=>control.checked).map(([key])=>el('span',{},icon('check'),modules[key])),el('span',{class:'aerp-setup-preview-all'},icon('eye'),'Mostrar tudo')));};
        Object.entries(modules).forEach(([key,label])=>{const check=input('module_'+key,key,'checkbox');check.checked=Boolean(saved?.modules?.includes(key));check.addEventListener('change',drawPreview);checks.set(key,check);routines.append(el('label',{},check,el('span',{},label)));});
        Object.entries(profiles).forEach(([key,profile])=>{
            const radio=input('usage_profile',key,'radio',{required:true});radio.checked=chosen===key;
            radio.addEventListener('change',()=>{checks.forEach((check,module)=>check.checked=profile.modules.includes(module));drawPreview();});
            choices.append(el('label',{class:'aerp-setup-profile'},radio,el('span',{class:'aerp-setup-profile-body'},icon(profile.icon),el('strong',{},profile.label),el('small',{},profile.description),el('i',{class:'aerp-setup-profile-check'},icon('check')))));
        });drawPreview();
        const industry=select('industry',Object.entries(data.industries).map(([key,item])=>[key,item.label]),saved?.industry||'other');
        const teamSize=select('team_size',Object.entries(data.team_sizes),saved?.team_size||'later');
        const adapt=button(el('span',{class:'aerp-button-content'},icon('check'),'Usar sugestões deste ramo'),()=>{const suggestion=data.industries[industry.value],profile=({office:'control',beauty:'services',services:'services',wholesale:'wholesale',other:'complete'})[industry.value]||'retail';const radio=choices.querySelector('input[value="'+profile+'"]');if(radio)radio.checked=true;checks.forEach((check,module)=>check.checked=suggestion.modules.includes(module));drawPreview();dirty=true;},'is-small');
        const optional=el('details',{class:'aerp-setup-optional'},el('summary',{},'Personalizar para meu ramo e equipe (opcional)',icon('chevron')),el('div',{class:'aerp-setup-fields'},field('Ramo da empresa',industry,false,{tooltip:'Organiza as rotinas do menu. Recursos específicos do ramo só aparecem quando estiverem disponíveis no seu acesso.'}),field('Tamanho da equipe',teamSize,false,{tooltip:'Informação opcional para adaptar a configuração. Não define porte legal, regime tributário ou limites de acesso.'}),adapt));
        return el('div',{class:'aerp-setup-usage'},choices,optional,el('h3',{},'Rotinas visíveis no menu'),routines,preview,el('p',{class:'aerp-setup-note'},icon('info'),'Mostrar tudo exibe as rotinas autorizadas para sua empresa. Módulos adicionais são definidos na contratação.'));
    }
    function identityFields(){
        const type=select('document_type',[['cnpj','Empresa · CNPJ'],['cpf','Pessoa ou patrimônio familiar · CPF']],data.settings.fiscal.cpf?'cpf':'cnpj');
        const cnpj=lookupField('cnpj','cnpj','CNPJ · opcional',data.settings.fiscal.cnpj||'',18,'O CNPJ é consultado na BrasilAPI. Confira os dados antes de salvar.');
        const cpf=input('cpf',formatCpf(data.settings.fiscal.cpf||''),'text',{maxlength:14,inputmode:'numeric',autocomplete:'off'});
        cpf.addEventListener('input',()=>{cpf.value=formatCpf(cpf.value);});
        const cpfBox=el('div',{},field('CPF · opcional',cpf,true,{tooltip:'Identificação cifrada para gestão gerencial de pessoa ou patrimônio familiar.'}),el('p',{class:'aerp-setup-note'},'Cadastro para controle gerencial de patrimônio.'));
        const cnpjInput=cnpj.querySelector('input');
        const sync=()=>{
            cancelLookup();
            const personal=type.value==='cpf';
            cnpj.hidden=cnpjInput.disabled=personal;
            cpfBox.hidden=cpf.disabled=!personal;
            if(personal)automaticFields.forEach((record,name)=>{
                if(record.kind!=='cnpj')return;
                const node=type.form?.elements.namedItem(name);
                if(node?.value===record.value){node.value='';node.classList.remove('is-prefilled');}
                automaticFields.delete(name);
            });
        };
        type.addEventListener('change',sync);sync();
        return el('div',{class:'aerp-wide'},field('Tipo de cadastro',type,true),cnpj,cpfBox);
    }
    function companyFields(){
        const fiscal=optional('Dados cadastrais e endereço · opcional',el('div',{class:'aerp-setup-fields'},
            fiscalField('legal_name','Razão social ou nome completo',190,'Identificação da empresa ou do responsável pelo patrimônio.'),fiscalField('trade_name','Nome fantasia',190,'Nome comercial, quando for diferente da razão social.'),
            ...addressFields().children,
            optional('Inscrições e regime tributário',el('div',{class:'aerp-setup-fields'},
                field('Regime tributário',select('tax_regime',[['','Confirmar depois'],['1','Simples Nacional'],['2','Simples, excesso de sublimite'],['3','Regime normal'],['4','MEI']],data.settings.fiscal.tax_regime||''),false,{tooltip:'Confirme com a contabilidade. A consulta de CNPJ não define o regime nem autoriza notas.'}),
                fiscalField('state_registration','Inscrição estadual',20,'Informe a inscrição ou ISENTO somente se for aplicável.'),fiscalField('municipal_registration','Inscrição municipal',30,'Registro municipal, quando houver.'),fiscalField('city_ibge','Código IBGE do município',7,'Preenchido pelo CEP quando disponível. Não confundir com o código municipal da Receita.')))));
        fiscal.dataset.fiscalDetails='';
        return el('div',{class:'aerp-setup-fields'},field('Nome no sistema · obrigatório',input('name',data.company.name,'text',{required:true,maxlength:190,autocomplete:'organization'}),true,{tooltip:'Nome que aparecerá no menu e nos relatórios da empresa.'}),
            identityFields(),fiscal);
    }
    function addressFields(){
        const uf=field('UF',select('uf',[['','Preencher depois'],...['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'].map(v=>[v,v])],data.settings.fiscal.uf||''),false,{tooltip:'Estado do estabelecimento que emitirá as notas.'});
        return el('div',{class:'aerp-setup-fields'},lookupField('cep','postal_code','CEP',data.settings.fiscal.postal_code||'',9,'A consulta envia somente o CEP ao ViaCEP para sugerir o endereço.'),uf,
            fiscalField('city','Município',100,'Nome do município do estabelecimento.'),
            fiscalField('street','Rua ou logradouro',190,'Endereço cadastral da empresa.'),fiscalField('number','Número',20,'Número do endereço ou S/N, quando aplicável.'),
            fiscalField('district','Bairro',100,'Bairro do estabelecimento.'),fiscalField('complement','Complemento',100,'Informação adicional, se houver.'),
            el('p',{class:'aerp-setup-note aerp-wide'},icon('info'),'Sem os dados em mãos? Continue e complete em Configurações da empresa.'));
    }
    function operationFields(){
        const box=el('div',{class:'aerp-setup-fields'}), op=data.progress.operations||{};
        if(data.features.includes('pos')&&data.registers.length){
            const register=select('register_id',data.registers.map(r=>[r.id,r.name]),String(op.register_id||data.registers[0].id));
            const name=input('register_name','','text',{maxlength:100,required:true});
            const sync=()=>{const r=data.registers.find(r=>String(r.id)===register.value);name.value=r?.name||'';name.readOnly=!Number(r?.can_rename);};sync();register.addEventListener('change',sync);
            box.append(el('h3',{class:'aerp-wide'},'Seu primeiro caixa'),field('Caixa',register,false,{tooltip:'Gaveta ou ponto de atendimento que será usado no PDV.'}),field('Nome do caixa',name,false,{tooltip:'Um caixa com turnos já registrados preserva seu nome. Este setup não abre um turno nem informa dinheiro em caixa.'}));
        }
        if(data.features.includes('finance')){
            const saved=data.accounts.find(a=>Number(a.id)===Number(op.account_id));
            const mode=select('account_mode',[['later','Configurar depois'],...(data.accounts.length?[['existing','Usar uma conta existente']]:[]),['create','Criar uma conta sem saldo']],saved?'existing':'later');
            const existing=select('account_id',data.accounts.map(a=>[a.id,a.name]),String(saved?.id||''));
            const name=input('account_name','Conta principal','text',{maxlength:100});const kind=select('account_kind',[['bank','Banco'],['cash','Dinheiro']]);
            const seeds=input('seed_categories','1','checkbox');
            const details=el('div',{class:'aerp-setup-fields aerp-wide'},field('Conta',ui.bankSelect(existing,id=>data.accounts.find(a=>String(a.id)===id)?.bank_code),true,{tooltip:'Use uma conta ativa que já pertence a esta empresa. Seu saldo será preservado.'}),field('Nome da conta',name,false,{tooltip:'Um nome para reconhecer a conta. Não informe senha nem credenciais bancárias.'}),field('Tipo de conta',kind,false,{tooltip:'Conta de controle gerencial. Não conecta nem movimenta um banco.'}),el('label',{class:'aerp-setup-check aerp-wide'},seeds,el('span',{},'Preparar categorias de receitas e despesas',el('small',{},data.contract_modules?.profile==='control'?'Receitas operacionais, despesas administrativas, operacionais e financeiras. Cadastros existentes serão preservados.':'Vendas, compras, despesas operacionais e tarifas. Cadastros existentes serão preservados.'))));
            const sync=()=>{details.hidden=mode.value==='later';existing.closest('.aerp-field').hidden=mode.value!=='existing';name.closest('label').hidden=kind.closest('label').hidden=mode.value!=='create';name.required=mode.value==='create';};mode.addEventListener('change',sync);sync();
            box.append(el('h3',{class:'aerp-wide'},'Controle financeiro'),field('Como deseja começar?',mode,true,{tooltip:'Escolha uma conta de controle, crie uma sem saldo ou deixe o financeiro para depois.'}),details,el('p',{class:'aerp-setup-note aerp-wide'},icon('info'),'Contas novas começam com saldo zero. Saldos e lançamentos são informados no Financeiro.'));
        }
        if(data.features.includes('pos')||data.features.includes('sales'))box.append(optional(data.features.includes('pos')?'Pagamentos e emissão fiscal · opcional':'Emissão fiscal · opcional',integrationFields()));
        return box;
    }
    function integrationFields(){
        const preferences=data.progress.integrations||{payments:'later',fiscal:'later'},mp=data.gateway;
        const payment=select('payments',[['later','Configurar depois'],['mercado_pago','Preparar Mercado Pago']],preferences.payments);
        const fiscal=select('fiscal',[['later','Configurar depois'],['algorithmus_nf','Preparar NF-e / NFC-e pelo emissor']],preferences.fiscal);
        return el('div',{class:'aerp-setup-integrations'},
            data.features.includes('pos')?el('section',{},el('div',{class:'aerp-setup-integration-head'},icon('card'),el('h3',{},'Pagamentos')),field('Conta de pagamentos',payment,true,{tooltip:'Salva sua intenção de integração. A autorização do Mercado Pago ocorre separadamente.'}),el('p',{},mp.connected?'Conta conectada. Cobranças ainda não ativadas.':mp.configured?'A conexão será autorizada pela sua conta Mercado Pago.':'A conexão aguarda a configuração do serviço.'),mp.configured&&!mp.connected?button('Autorizar Mercado Pago',()=>save({connect:true})):null):null,
            el('section',{},el('div',{class:'aerp-setup-integration-head'},icon('receipt'),el('h3',{},'Notas fiscais')),field('Emissão fiscal',fiscal,true,{tooltip:'NF-e e NFC-e exigem dados e regras fiscais revisados. A API do emissor faz a assinatura e a autorização.'}),el('p',{},data.features.includes('pos')?'NF-e / NFC-e · homologação pendente':'NF-e · homologação pendente'),el('ul',{},el('li',{},'Cadastro fiscal e regras dos produtos'),el('li',{},'Credencial do estabelecimento e certificado no emissor'),el('li',{},'Credenciamento e homologação')),el('small',{},'Escolher a integração não habilita emissão. Nenhum certificado é enviado por esta tela.')));
    }
    function review(){
        const op=data.progress.operations||{},reg=data.registers.find(r=>Number(r.id)===op.register_id),account=data.accounts.find(a=>Number(a.id)===op.account_id);
        const row=(label,value,edit)=>el('div',{class:'aerp-setup-review-row'},el('div',{},el('small',{},label),el('strong',{},value)),button('Editar',()=>go(edit),'is-link'));
        return el('div',{class:'aerp-setup-review'},row('Uso principal',data.profiles[data.progress.usage?.profile]?.label||'Escolher atividade',0),row('Ramo e equipe',(data.industries[data.progress.usage?.industry]?.label||'Outra atividade')+' · '+(data.team_sizes[data.progress.usage?.team_size]||'Informar depois'),0),row('Empresa',data.company.name,1),row('Endereço',[data.settings.fiscal.city,data.settings.fiscal.uf].filter(Boolean).join(' · ')||'Preencher depois',1),row('Conta financeira',account?.name||'Configurar depois',2),reg?row('Caixa',reg.name,2):null,
            row('Pagamentos',data.gateway.connected?'Conta conectada; cobranças pendentes':data.progress.integrations?.payments==='mercado_pago'?'Mercado Pago · configuração pendente':'Configurar depois',2),
            el('div',{class:'aerp-setup-pending'},icon('info'),el('div',{},el('strong',{},'Emissão fiscal pendente'),el('p',{},data.settings.complete?'Cadastro da empresa preenchido. Faltam as configurações do emissor e a homologação.':'Complete os dados fiscais, configure o emissor e conclua a homologação antes de emitir notas.'))));
    }
    function payload(form){
        const values=Object.fromEntries(new FormData(form)); const step=steps[current][0];
        let content={};
        if(step==='usage')content={profile:values.usage_profile,modules:Object.keys(data.modules).filter(key=>values['module_'+key]),industry:values.industry,team_size:values.team_size};
        if(step==='business')content={name:values.name.trim(),fiscal:Object.fromEntries(fiscalKeys.map(k=>[k,String(values[k]||'').trim()])),fiscal_version:Number(data.settings.version)};
        if(step==='setup'){const mode=values.account_mode||'later';content={register_id:Number(values.register_id||0),register_name:values.register_name||'',account_mode:mode,account_id:mode==='existing'?Number(values.account_id):0,account_name:mode==='create'?values.account_name.trim():'',account_kind:mode==='create'?values.account_kind:'',seed_categories:mode!=='later'&&Boolean(values.seed_categories),integrations:{payments:values.payments||'later',fiscal:values.fiscal||'later'}};}
        return {version:Number(data.version),step,values:content};
    }
    async function readStage(){
        const controller=new AbortController();read=controller;
        try{return await api('company/onboarding','GET',undefined,false,{signal:controller.signal});}
        finally{if(read===controller)read=null;}
    }
    async function reloadStage(form,atEpoch){
        if(state.busy||moving||!activeForm(form,atEpoch)||!confirm('Recarregar os dados salvos e descartar as alterações desta etapa?'))return;
        state.busy=true;
        cancelLookup();
        const fields=[...form.querySelectorAll('input:not(:disabled),select:not(:disabled)')];
        fields.forEach(node=>{node.disabled=true;});
        form.setAttribute('aria-busy','true');
        try{
            const fresh=await readStage();
            if(!activeForm(form,atEpoch))return;
            data=fresh;pending=null;confirmed=false;
            await go(current,true);
        }finally{
            state.busy=false;
            if(activeForm(form,atEpoch)){
                form.removeAttribute('aria-busy');
                fields.forEach(node=>{node.disabled=false;});
            }
        }
    }
    async function save({exit=false,connect=false}={}){
        const form=view?.querySelector('form'),atEpoch=epoch;
        if(state.busy||moving||!activeForm(form,atEpoch)||!form.reportValidity())return false;
        const status=form.querySelector('.aerp-setup-status');
        const active=()=>activeForm(form,atEpoch);
        cancelLookup();
        if(!confirmed&&!pending)pending={body:payload(form),key:requestKey()};
        form.dataset.pending='1';state.busy=true;form.setAttribute('aria-busy','true');
        const controls=[...view.querySelectorAll('button,input,select')];controls.forEach(n=>{if(!controlDefaults.has(n))controlDefaults.set(n,n.disabled);n.disabled=true;});
        const unlock=()=>{controls.forEach(n=>{if(controlDefaults.has(n)){n.disabled=controlDefaults.get(n);controlDefaults.delete(n);}});};
        status.textContent='Salvando…';status.classList.remove('is-error');
        try{
            if(!confirmed){
                const receipt=await api('company/onboarding','PUT',pending.body,false,{idempotencyKey:pending.key});
                if(!active())return false;
                pending=null;dirty=false;form.dataset.pending='0';data.version=receipt.version;confirmed=true;
            }
            const fresh=await readStage();
            if(!active())return false;
            data=fresh;
            state.session.company.name=data.company.name;
            state.session.workspace={usage:data.progress.usage||null,profile:data.contract_modules?.profile!=='complete'?data.contract_modules?.profile:(data.progress.usage?.profile||'complete'),modules:data.contract_modules,setup_required:data.status!=='completed'};
            ui.applyNavigationProfile?.();
            confirmed=false;
            if(connect){
                status.textContent='Abrindo o Mercado Pago…';
                const response=await api('integrations/mercado-pago/connect','POST',{});
                if(!active())return false;
                const url=new URL(response.authorization_url);
                if(url.origin!=='https://auth.mercadopago.com'||url.username||url.password||url.pathname!=='/authorization'||url.hash)throw new Error();
                location.assign(url.href);
                return true;
            }
            unlock();
            if(exit){state.busy=false;navigate('dashboard');toast('Configuração salva. Continue quando quiser.');return true;}
            if(current===steps.length-1){success();return true;}
            status.textContent='Etapa salva';await go(current+1,true);return true;
        }catch(error){
            if(!active()||error.name==='AbortError')return false;
            let message=connect?'Não foi possível abrir a conexão com o Mercado Pago.':'Não foi possível salvar a etapa.';
            if(confirmed)message='Etapa salva. Clique em Atualizar etapa para conferir.';
            else if(error.status||error.retryable)message=error.message;
            status.textContent=message;
            status.classList.add('is-error');
            if(pending&&!error.retryable){pending=null;form.dataset.pending='0';}
            const submit=form.querySelector('[data-primary]');
            if(submit&&(pending||confirmed))submit.textContent=confirmed?'Atualizar etapa':'Tentar salvar novamente';
            if(error.status===409)status.append(' ',button('Recarregar esta etapa',()=>reloadStage(form,atEpoch),'is-link'));
            return false;
        }finally{
            state.busy=false;
            if(active()){
                form.removeAttribute('aria-busy');
                if(pending||confirmed){
                    const primary=form.querySelector('[data-primary]');
                    if(primary)primary.disabled=false;
                }else unlock();
            }
        }
    }
    function success(){
        current=steps.length;view.classList.add('is-complete');view.querySelector('.aerp-setup-content').replaceChildren(el('div',{class:'aerp-setup-success'},el('div',{class:'aerp-setup-success-icon'},icon('check')),el('p',{class:'aerp-setup-eyebrow'},'Configuração inicial salva'),el('h2',{tabindex:'-1'},'Seu espaço está pronto.'),el('p',{},'O menu foi organizado para '+(data.profiles[data.progress.usage?.profile]?.label||'sua empresa').toLowerCase()+'.'),button(el('span',{class:'aerp-button-content'},'Abrir meu ERP',icon('arrow')),()=>navigate('dashboard'),'is-primary'),el('small',{},'A emissão fiscal e as cobranças continuam pendentes de ativação.')));
        view.querySelector('h2').focus({preventScroll:true});animate(view.querySelector('.aerp-setup-success-icon'),[{opacity:0,transform:'scale(.5) rotate(-35deg)'},{opacity:1,transform:'scale(1.13) rotate(8deg)',offset:.72},{transform:'none'}],{duration:760,easing:'cubic-bezier(.16,1,.3,1)'});
    }
    async function go(index,internal=false){
        if(disposed||pending||confirmed||moving||(!internal&&state.busy))return;
        moving=true;
        const atEpoch=epoch;
        cancelLookup();automaticFields.clear();controlDefaults.clear();const old=current;current=index;dirty=false;
        const content=view.querySelector('.aerp-setup-content');const direction=index>=old?1:-1;
        const missing=steps.findIndex(([key])=>key!=='finish'&&!stepDone(key));
        const first=!content.children.length;view.querySelectorAll('[data-setup-step]').forEach((node,i)=>{node.classList.toggle('is-current',i===index);node.classList.toggle('is-done',stepDone(steps[i][0]));node.setAttribute('aria-current',i===index?'step':'false');node.disabled=i>(missing<0?steps.length-1:missing);});
        if(!first)await animate(content,[{opacity:1,transform:'none'},{opacity:0,transform:`translate3d(${-direction*28}px,-5px,0) scale(.99)`}],{duration:150,easing:'ease-in'});
        if(disposed||epoch!==atEpoch)return;
        if(index===-1){content.replaceChildren(el('div',{class:'aerp-setup-welcome'},el('p',{class:'aerp-setup-eyebrow'},'Primeiro acesso'),el('h2',{tabindex:'-1'},'Vamos preparar seu espaço de trabalho.'),el('p',{},'Escolha suas rotinas. Depois, confira os dados da empresa e prepare a operação.'),el('ul',{},el('li',{},icon('check'),'Seu progresso fica salvo a cada etapa.'),el('li',{},icon('check'),'Dados fiscais e integrações podem ficar para depois.')),button(el('span',{class:'aerp-button-content'},'Escolher minhas rotinas',icon('arrow')),()=>go(0),'is-primary')));}
        else {
            const form=el('form',{class:'aerp-setup-form','data-pending':'0'},el('p',{class:'aerp-setup-eyebrow'},'Etapa '+(index+1)+' de '+steps.length+' · '+steps[index][1]),el('h2',{tabindex:'-1'},steps[index][2]),[usageFields,companyFields,operationFields,review][index](),el('p',{class:'aerp-setup-status',role:'status'}),
                el('div',{class:'aerp-setup-footer'},index?button(el('span',{class:'aerp-button-content'},icon('chevron'),'Voltar'),()=>{if(dirty&&!confirm('Voltar sem salvar as alterações desta etapa?'))return;go(index-1);},'aerp-setup-back'):null,
                    !state.session.workspace?.setup_required?button('Salvar e sair',()=>save({exit:true}),'aerp-setup-pause'):null,el('button',{type:'submit',class:'aerp-button is-primary','data-primary':'',disabled:true},index===steps.length-1?'Concluir configuração':'Salvar e continuar',icon('arrow'))));
            form.addEventListener('submit',event=>{event.preventDefault();save().catch(()=>toast('Não foi possível preparar o envio da etapa.',true));});form.addEventListener('input',event=>{fieldEdits.set(event.target,(fieldEdits.get(event.target)||0)+1);automaticFields.delete(event.target.name);dirty=true;});form.addEventListener('change',event=>{fieldEdits.set(event.target,(fieldEdits.get(event.target)||0)+1);automaticFields.delete(event.target.name);dirty=true;});content.replaceChildren(form);
        }
        await animate(content,[{opacity:0,transform:`translate3d(${direction*32}px,14px,0) scale(.99)`},{opacity:1,transform:'translate3d(0,-2px,0)',offset:.84},{opacity:1,transform:'none'}],{duration:480,easing:'cubic-bezier(.16,1,.3,1)'});
        if(disposed||epoch!==atEpoch)return;
        content.querySelectorAll('.aerp-field,.aerp-setup-profile,.aerp-setup-integrations>section,.aerp-setup-review-row').forEach((node,i)=>{if(i<14)animate(node,[{opacity:0,transform:'translate3d(0,14px,0)'},{opacity:1,transform:'none'}],{duration:430,delay:Math.min(i*32,240),easing:'cubic-bezier(.22,1,.36,1)'});});
        if(content.isConnected)content.querySelector('h2')?.focus({preventScroll:true});moving=false;
        const primary=content.querySelector('[data-primary]');if(primary)primary.disabled=false;
    }
    async function render(){
        disposed=false;const renderEpoch=++epoch;
        const [,snapshot]=await Promise.all([loadCss(),readStage()]);
        if(disposed||renderEpoch!==epoch)throw new DOMException('Carregamento cancelado.','AbortError');
        data=snapshot;
        const progress=el('nav',{class:'aerp-setup-progress','aria-label':'Etapas da configuração'},steps.map(([key,label],i)=>button(el('span',{},el('i',{},String(i+1)),label),()=>{if(state.busy||pending)return;if(dirty&&!confirm('Trocar de etapa sem salvar as alterações?'))return;go(i);},'',{'data-setup-step':String(i)})));
        const close=button('Continuar depois',()=>{if(state.busy||pending||confirmed){toast('Confirme o envio pendente antes de sair.',true);return;}if(dirty&&!confirm('Sair sem salvar as alterações desta etapa?'))return;dirty=false;navigate('dashboard');},'is-link');
        const exit=cfg.logout?button('Sair',()=>{if(state.busy||pending||confirmed){toast('Confirme o envio antes de sair.',true);return;}if(dirty&&!confirm('Sair sem salvar as alterações desta etapa?'))return;dirty=false;location.assign(cfg.logout);},'is-link'):null;
        view=el('section',{class:'aerp-setup'},el('header',{class:'aerp-setup-header'},el('strong',{},'ERP-PDV'),el('div',{class:'aerp-setup-header-actions'},!state.session.workspace?.setup_required?close:el('small',{},'Cada etapa salva seu progresso'),exit)),el('div',{class:'aerp-setup-layout'},el('aside',{class:'aerp-setup-aside'},illustration(),el('div',{class:'aerp-setup-aside-copy'},el('p',{class:'aerp-setup-eyebrow'},'Primeiro acesso'),el('h2',{},'Configure sua empresa'),progress)),el('div',{class:'aerp-setup-content'})));
        current=-1;const next=data.status==='completed'?0:steps.findIndex(([key])=>!stepDone(key));
        await go(Math.max(0,next));
        if(disposed||renderEpoch!==epoch)throw new DOMException('Carregamento cancelado.','AbortError');
        requestAnimationFrame(()=>{if(renderEpoch!==epoch||!view?.isConnected)return;playScene();animate(view.querySelector('.aerp-setup-content'),[{opacity:0,transform:'translate3d(28px,15px,0)'},{opacity:1,transform:'none'}],{duration:650,delay:100,easing:'cubic-bezier(.16,1,.3,1)'});view.querySelector('.aerp-setup-content h2')?.focus({preventScroll:true});});return view;
    }
    return {render,dispose,hasDrafts:()=>dirty||Boolean(pending)||confirmed};
};
