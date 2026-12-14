/* Scoped quotes, receiving documents and private attachments. No public media-library URLs. */
window.AERP_COMMERCE=function(ui){
    'use strict';
    const {state,api,el,button,input,fileDrop,field,select,icon,can,money,number,date,cents,integer,modal,formModal,table,listView,remotePicker,renderView,getActions,toast,helpIcon}=ui;
    const term=ui.term||((_key,fallback)=>fallback);
    const saleMemory=new Map();let epoch=0;const urls=new Set(),photoCache=new Map();
    function dispose(){epoch++;urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();photoCache.clear();}
    const names={draft:'Rascunho',sent:'Enviado',accepted:'Aprovado',rejected:'Recusado'};
    const attachmentSize=value=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(value<(1024*1024)?value/1024:value/1024/1024)+(value<(1024*1024)?' KiB':' MiB');
    const fileData=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Não foi possível ler o arquivo.'));reader.readAsDataURL(file);});
    async function uploadProductPhoto(id,file){
        if(file.size<=0||file.size>5*1024*1024)throw new Error('Escolha uma imagem de até 5 MB.');
        const encoded=await fileData(file);
        return api('private-assets','POST',{kind:'product',object_id:Number(id),data:encoded});
    }
    async function downloadAsset(asset){const blob=await api('private-assets/'+asset.id+'/content','GET',undefined,true);const url=URL.createObjectURL(blob);urls.add(url);const link=el('a',{href:url,download:asset.mime==='application/pdf'?'comprovante.pdf':'foto.jpg'});document.body.append(link);link.click();link.remove();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},3000);}
    async function photo(id,label){
        if(!id)return null;const current=epoch,image=el('img',{alt:label||'Foto do produto',class:'aerp-product-photo',loading:'lazy'});
        try{let entry=photoCache.get(id);if(!entry){entry={promise:null,url:null};photoCache.set(id,entry);entry.promise=api('private-assets/'+id+'/content','GET',undefined,true).then(blob=>{if(current!==epoch||photoCache.get(id)!==entry)return null;entry.url=URL.createObjectURL(blob);urls.add(entry.url);return entry.url;}).catch(error=>{photoCache.delete(id);throw error;});if(photoCache.size>120){const oldest=photoCache.keys().next().value,old=photoCache.get(oldest);if(old.url){URL.revokeObjectURL(old.url);urls.delete(old.url);}photoCache.delete(oldest);}}
            const url=await entry.promise;if(!url||current!==epoch)return null;image.src=url;return image;
        }catch(error){return null;}
    }
    async function attachments(kind,id,editable=false){
        const ownUrls=new Set();
        const release=()=>{for(const url of ownUrls){URL.revokeObjectURL(url);urls.delete(url);}ownUrls.clear();};
        const current=epoch,docs=['order','title','loan','contract'].includes(kind);
        const box=el('section',{class:'aerp-attachments'+(docs?' is-document-grid':'')});
        const grid=el('div',{class:'aerp-attachment-grid'});
        const status=el('p',{class:'aerp-muted',role:'status'});
        const info=el('p',{class:'aerp-attachment-availability',hidden:true});
        const images='image/jpeg,image/png,image/webp';
        const picker=input(null,'','file',{accept:images,'aria-label':'Escolher arquivo',hidden:true});
        const upload=editable?fileDrop(picker,'Anexar arquivo',5*1024*1024):null;
        const uploadButton=upload?.querySelector('button');
        let formats=null;
        const title={contract:'Documentos do contrato',loan:'Cédulas e documentos do empréstimo',title:'Documentos do título',order:'Comprovantes de pagamento',product:'Imagem'};
        box.append(el('div',{class:'aerp-report-section-head'},el('h3',{},title[kind]||'Fotos do orçamento')),grid,upload,info,status);
        async function load(){
            const data=await api('private-assets?'+new URLSearchParams({kind,object_id:id}));
            if(current!==epoch)return;
            formats=data.upload_formats||null;
            if(upload&&formats){
                picker.accept=[formats.images?images:'',formats.pdf?'application/pdf':''].filter(Boolean).join(',');
                picker.disabled=uploadButton.disabled=!picker.accept;
                uploadButton.replaceChildren(icon('plus'),formats.pdf?(formats.images?'Anexar PDF ou foto':'Anexar PDF'):'Anexar foto');
                info.hidden=Boolean(picker.accept)&&!docs;
                info.textContent=!picker.accept&&formats.diagnostic?formats.diagnostic.message+' ['+formats.diagnostic.code+']':docs&&formats.pdf?'PDFs são guardados como cópia visual, sem assinatura digital.':picker.accept?'PDF indisponível nesta hospedagem. Você pode anexar uma foto.':'O armazenamento ou a verificação de anexos está indisponível. Fale com o responsável pelo ERP.';
            }
            release();grid.replaceChildren();
            if(!data.items.length)grid.append(el('span',{class:'aerp-muted'},docs?'Nenhum documento anexado.':'Nenhuma foto adicionada.'));
            for(const asset of data.items){
                const pdf=asset.mime==='application/pdf';
                const preview=el('div',{class:'aerp-attachment-preview'+(pdf?' is-pdf':'')},
                    pdf?el('span',{},icon('receipt'),el('strong',{},'PDF'),el('small',{},attachmentSize(asset.bytes))):icon('products'));
                const actions=el('div',{class:'aerp-attachment-actions'},
                    button([icon('download'),pdf?'Baixar PDF':'Baixar foto'],()=>downloadAsset(asset),'is-small'),
                    editable?button('Remover',async()=>{
                        if(!window.confirm('Remover este anexo?'))return;
                        await api('private-assets/'+asset.id,'DELETE',{});await load();
                    },'is-small is-danger'):null);
                grid.append(el('article',{class:'aerp-attachment'},preview,actions));
                if(!pdf)api('private-assets/'+asset.id+'/content','GET',undefined,true).then(blob=>{
                    if(current!==epoch||!preview.isConnected||blob.type!=='image/jpeg')return;
                    const url=URL.createObjectURL(blob);
                    urls.add(url);ownUrls.add(url);preview.replaceChildren(el('img',{src:url,alt:'Foto anexada',loading:'lazy'}));
                }).catch(()=>{});
            }
        }
        if(upload)picker.addEventListener('change',async()=>{
            const file=picker.files?.[0];
            if(!file||picker.disabled)return;
            if(file.size<1||file.size>5*1024*1024){status.textContent='Envie um arquivo de até 5 MB.';picker.value='';return;}
            const dialog=box.closest('dialog'),submit=dialog?.querySelector('button[type=submit]'),wasDisabled=submit?.disabled;
            if(dialog)dialog.dataset.pending='1';
            if(submit)submit.disabled=true;
            picker.disabled=uploadButton.disabled=true;upload.classList.add('is-pending');status.textContent='Preparando arquivo…';
            try{
                if(formats&&!formats.pdf){
                    const header=new Uint8Array(await file.slice(0,5).arrayBuffer());
                    if(String.fromCharCode(...header)==='%PDF-')throw new Error('PDF indisponível nesta hospedagem. Anexe uma foto.');
                }
                const header=new Uint8Array(await file.slice(0,5).arrayBuffer());
                const isPdf=String.fromCharCode(...header)==='%PDF-';
                const encoded=isPdf?await window.AERP_PDF_UPLOAD(file,ui.assets,message=>{if(current===epoch)status.textContent=message;}):await fileData(file);
                if(current!==epoch)return;
                await api('private-assets','POST',{kind,object_id:Number(id),data:encoded});
                if(current!==epoch)return;
                status.textContent='Arquivo anexado.';
                try{await load();}catch(_){if(current===epoch)status.textContent='Arquivo salvo. Reabra o registro para atualizar a lista.';}
            }catch(error){if(current===epoch)status.textContent=error.message;}
            finally{
                if(current===epoch){
                    picker.disabled=uploadButton.disabled=formats?!picker.accept:false;
                    upload.classList.remove('is-pending');picker.value='';
                    const hint=upload.querySelector('small');if(hint)hint.textContent='';
                    if(dialog)delete dialog.dataset.pending;
                    if(submit)submit.disabled=wasDisabled;
                }
            }
        });
        await load();
        requestAnimationFrame(()=>box.closest('dialog')?.addEventListener('close',release,{once:true}));
        return box;
    }
    async function sellerForm(onSaved){
        const data=await api('quotes/sellers'),list=el('div',{class:'aerp-seller-list'});let popup;
        const edit=(record=null)=>formModal(record?'Editar vendedor':'Cadastrar vendedor',[
            field('Nome do vendedor',input('name',record?.name||'','text',{required:true,maxlength:100}),true),
            field('Usuário vinculado',select('user_id',[[0,'Sem vínculo'],...data.items.map(u=>[u.id,u.name])],record?.user_id||0),true)
        ],v=>api('quotes/sellers','POST',{id:record?.id||0,version:record?.version||0,name:v.name.trim(),user_id:integer(v.user_id,0)}),
        {refresh:false,onSuccess:async result=>{popup.close();await onSaved?.(result.id);},submitLabel:'Salvar vendedor'});
        list.append(button([icon('plus'),'Cadastrar vendedor'],()=>edit(),'is-primary'));
        for(const r of data.records||[])list.append(el('div',{class:'aerp-seller-row'},el('strong',{},r.name),button([icon('edit'),'Editar'],()=>edit(r),'is-small')));
        popup=modal('Vendedores desta empresa',list);return popup;
    }
    async function quoteForm(existing=null,counter=false,seed=null,onSaved=null){
        const draft=existing||seed;
        const current=epoch;
        const [products,customers,sellers]=await Promise.all([api('products?usage=sale&status=active&per_page=25'),ui.feature('customers')&&can('contact_read')?api('contacts?kind=customer&per_page=25'):Promise.resolve({items:[]}),api('quotes/sellers')]);
        if(current!==epoch)return;
        if(draft?.customer_id&&!customers.items.some(c=>c.id===draft.customer_id))customers.items.unshift({id:draft.customer_id,name:draft.customer?.name||'Cliente vinculado'});
        const rows=el('div',{class:'aerp-quote-lines'}),selections=[];let preview=null,previewSeq=0,timer=null,popup=null,previewRead=null;const totals=el('div',{class:'aerp-quote-summary',role:'status'},'Selecione produtos ou serviços para conferir o total.'),discount=input('discount',(Number((draft?.discount_cents||0)-(draft?.items||[]).reduce((sum,line)=>sum+(line.line_discount_cents||0),0))/100).toFixed(2),'text',{inputmode:'decimal',disabled:!can('sale_discount')});const quoteInput=()=>({line_discounts:selections.filter(item=>cents(item.lineDiscount.value)>0).map(item=>({product_id:integer(item.picker.select.value),amount_cents:cents(item.lineDiscount.value)})),discount_cents:can('sale_discount')?cents(discount.value):0,items:selections.map(item=>{if(!item.picker.select.value||item.picker.select.value==='0')throw new Error('Selecione um produto ou serviço em cada item.');return {product_id:integer(item.picker.select.value),quantity:integer(item.quantity.value),...item.preset.value()};})});
        async function reprice(){clearTimeout(timer);previewRead?.abort();previewRead=new AbortController();const seq=++previewSeq;preview=null;if(popup)popup.dialog.querySelector('[type=submit]').disabled=true;try{totals.textContent='Conferindo os preços…';const result=await api('quotes/preview','POST',quoteInput(),false,{signal:previewRead.signal});if(seq!==previewSeq||current!==epoch||!totals.isConnected)return;preview=result;totals.replaceChildren(el('span',{},'Subtotal: '+money(result.subtotal_cents)),el('span',{},'Desconto: '+money(result.discount_cents)),el('strong',{},'Total: '+money(result.total_cents)));if(popup)popup.dialog.querySelector('[type=submit]').disabled=false;}catch(error){if(seq===previewSeq&&current===epoch&&error.name!=='AbortError')totals.textContent=error.message+(error.supportReference?' Referência: '+error.supportReference+'.':'');} }
        const schedule=()=>{preview=null;++previewSeq;previewRead?.abort();clearTimeout(timer);if(popup)popup.dialog.querySelector('[type=submit]').disabled=true;timer=setTimeout(reprice,280);};
        const add=line=>{const initial=[...products.items];if(line&&!initial.some(p=>p.id===line.product_id))initial.unshift({id:line.product_id,name:line.name,sku:line.sku});const picker=remotePicker('products','status=active&usage=sale','quote_product',initial,'Selecione o produto',line?.product_id||0);const quantity=input(null,line?.quantity||1,'number',{min:1,max:1000000,step:1,'aria-label':'Quantidade',required:true});const preset=ui.presetChoice(picker.select,line?.preset_key||'',schedule);const row=el('div',{class:'aerp-quote-line'},picker.node,quantity,button(icon('close'),()=>{preset.dispose();picker.dispose?.();row.remove();selections.splice(selections.indexOf(item),1);schedule();},'aerp-icon-button is-danger',{'aria-label':'Remover item'}));const lineDiscount=input(null,(Number(line?.line_discount_cents||0)/100).toFixed(2),'text',{inputmode:'decimal','aria-label':'Desconto neste item em reais',disabled:!can('sale_discount')});row.append(preset.node,el('label',{class:'aerp-quote-line-discount'},'Desconto do item (R$)',lineDiscount));lineDiscount.addEventListener('input',schedule);const item={row,picker,quantity,preset,lineDiscount};selections.push(item);rows.append(row);picker.select.addEventListener('change',schedule);quantity.addEventListener('input',schedule);};
        (draft?.items||[null]).forEach(add);
        const customer=remotePicker('contacts','kind=customer','customer_id',customers.items,'Não identificado',draft?.customer_id||0);
        const quickCustomer=ui.feature('customers')&&can('contact_read')&&can('contact_manage')?button(el('span',{class:'aerp-button-content'},icon('plus'),'Cadastrar cliente'),()=>ui.contactForm('customer',null,async id=>{try{const result=await api('contacts/lookup','POST',{id});if(current!==epoch||!customer.node.isConnected)return;const item=result.items?.find(item=>item.id===id);if(item){customer.set?.(item);if(!customer.set){customer.select.append(el('option',{value:item.id},item.name));customer.select.value=String(item.id);customer.select.dispatchEvent(new Event('change',{bubbles:true}));}}}catch(_){toast('Cliente salvo. Busque pelo nome ou documento para selecioná-lo.',true);}}),'is-small is-positive'):null;
        const sellerOptions=()=>[...(sellers.records||[]).map(r=>['record:'+r.id,r.name]),...sellers.items.map(u=>['user:'+u.id,u.name])];
        const seller=select('seller_selection',sellerOptions(),draft?.seller_record_id?'record:'+draft.seller_record_id:'user:'+(draft?.seller_id||state.session.user.id));
        const sellerNode=el('div',{class:'aerp-customer-inline'},seller,can('order_all')?button([icon('plus'),'Vendedor'],()=>sellerForm(async id=>{
            const fresh=await api('quotes/sellers');if(current!==epoch||!seller.isConnected)return;Object.assign(sellers,fresh);seller.replaceChildren(...sellerOptions().map(([id,name])=>el('option',{value:id},name)));seller.value='record:'+id;
        }),'is-small is-positive'):null);
        popup=formModal(counter?'Novo atendimento de balcão':existing?'Editar orçamento':'Novo orçamento',[(counter||state.session.experience?.quote_title_mode!=='customer_date')?field(term('quote_name','Nome do orçamento'),input('label',draft?.label||(counter?'Atendimento de balcão':''),'text',{maxlength:190,placeholder:'Opcional'}),true):null,field('Destinatário (cliente)',el('div',{class:'aerp-customer-inline'},customer.node,quickCustomer,ui.customerButton(customer)),true),field('Vendedor',sellerNode,false),field('Válido até',input('valid_until',draft?.valid_until||ui.today(new Date(Date.now()+7*86400000)),'date',{required:true}),false,{tooltip:'Data limite para aprovação. O orçamento não reserva estoque.'}),field('Desconto geral (R$)',discount),el('details',{class:'aerp-wide aerp-quote-conditions'},el('summary',{},'Condições de pagamento, entrega e observações'),field('RG do cliente',input('terms_customer_rg',draft?.terms?.customer_rg||'','text',{maxlength:30})),field('Frete',input('terms_freight_mode',draft?.terms?.freight_mode||'','text',{maxlength:60})),field('Condição',input('terms_condition',draft?.terms?.condition||'','text',{maxlength:60})),field('Placa',input('terms_plate',draft?.terms?.plate||'','text',{maxlength:20})),field('Condições de pagamento',input('terms_payment',draft?.terms?.payment||'','text',{maxlength:1000,placeholder:'Ex.: 50% na aprovação e 50% na entrega'}),true),field('Prazo e entrega',input('terms_delivery',draft?.terms?.delivery||'','text',{maxlength:1000,placeholder:'Ex.: Retirada em até 5 dias úteis'}),true),field('Observações',input('terms_notes',draft?.terms?.notes||'','text',{maxlength:1000}),true)),el('section',{class:'aerp-wide'},el('h3',{},'Produtos, serviços e quantidades'),rows,button(el('span',{class:'aerp-button-content'},icon('plus'),'Adicionar item'),()=>{if(selections.length>=100)throw new Error('Use até 100 produtos.');add(null);},'is-small'),el('p',{class:'aerp-muted'},'Não reserva estoque nem movimenta caixa.'),totals)],values=>{if(!preview)throw new Error('Aguarde a conferência automática dos preços.');return api(existing?'quotes/'+existing.id:'quotes',existing?'PUT':'POST',{...(existing?{version:Number(existing.version)}:{}),...(counter?{send_to_cash:true}:{}),...(typeof values.label==='string'?{label:values.label.trim()}:{}),seller_id:seller.value.startsWith('user:')?integer(seller.value.slice(5)):state.session.user.id,seller_record_id:seller.value.startsWith('record:')?integer(seller.value.slice(7)):0,valid_until:values.valid_until,customer_id:integer(customer.select.value,0),terms:{customer_rg:values.terms_customer_rg.trim(),freight_mode:values.terms_freight_mode.trim(),condition:values.terms_condition.trim(),plate:values.terms_plate.trim(),payment:values.terms_payment.trim(),delivery:values.terms_delivery.trim(),notes:values.terms_notes.trim()},...quoteInput(),pricing_snapshot:preview.pricing_snapshot});},{wide:true,submitLabel:counter?'Enviar ao caixa':'Salvar orçamento',success:counter?'Pedido enviado ao caixa.':'Orçamento salvo.',refresh:false,onSuccess:result=>{Promise.resolve(onSaved?.(result)).then(()=>renderView()).then(()=>quoteDetail(result.id)).catch(error=>toast(error.message,true));}});popup.dialog.classList.add('aerp-quote-compose');discount.addEventListener('input',schedule);popup.dialog.addEventListener('close',()=>{clearTimeout(timer);previewRead?.abort();++previewSeq;selections.forEach(item=>{item.preset?.dispose?.();item.picker.dispose?.();});},{once:true});if(draft?.items?.length)schedule();else popup.dialog.querySelector('[type=submit]').disabled=true;return popup;
    }
    async function quoteDetail(id){const current=epoch,quote=await api('quotes/'+id);if(current!==epoch)return;
        const controls=el('div',{class:'aerp-form-actions'}),content=el('div',{class:'aerp-order-detail'},el('div',{class:'aerp-quote-summary'},el('span',{class:'aerp-pill'},names[quote.status]),el('span',{},'Válido até '+quote.valid_until.split('-').reverse().join('/')),el('strong',{},money(quote.total_cents))),el('h3',{},quote.customer?.name||'Cliente não identificado'),table(['Produto','Quantidade','Unitário','Total'],quote.items.map(item=>[el('span',{},item.name,el('small',{class:'aerp-cell-note'},item.sku),item.line_discount_cents?el('small',{class:'aerp-cell-note'},'Desconto no item: '+money(item.line_discount_cents)):null,item.preset?el('small',{class:'aerp-cell-note'},item.preset.label+' · '+item.preset.note):null),number(item.quantity),money(item.price_cents),money(item.total_cents)])),el('dl',{class:'aerp-totals'},el('dt',{},'Subtotal'),el('dd',{},money(quote.subtotal_cents)),el('dt',{},'Desconto'),el('dd',{},money(quote.discount_cents)),el('dt',{},'Total'),el('dd',{},money(quote.total_cents))),await attachments('quote',id,can('quote_manage')),controls);
        const terms=el('dl',{class:'aerp-quote-commercial'});for(const [key,label]of[['payment','Condições de pagamento'],['delivery','Prazo e entrega'],['notes','Observações']])if(quote.terms?.[key])terms.append(el('dt',{},label),el('dd',{},quote.terms[key]));if(terms.childElementCount)content.insertBefore(terms,controls);
        const converted=quote.order_id||quote.work_order?.order_id;if(converted)controls.append(can('order_all')?button('Abrir venda #'+converted,()=>{popup.close();return ui.showOrder(converted);},'is-primary'):el('p',{class:'aerp-section-hint'},'Venda #'+converted+' registrada no caixa.'));
        if(quote.checkout_status!=='pending'&&quote.status==='accepted'&&!converted&&can('sale_manual')&&can('finance_manage')&&ui.feature('finance')&&ui.feature('catalog'))controls.append(button(el('span',{class:'aerp-button-content'},icon('receipt'),'Gerar venda'),()=>{popup.close();return manualSaleForm(quote);},'is-primary',{disabled:!!quote.work_order&&quote.work_order.status!=='ready'}));
        if(can('counter_send')&&ui.feature('pos')&&state.session.experience?.counter_checkout&&!converted&&!quote.work_order){
            const waiting=quote.checkout_status==='pending';
            controls.append(button(el('span',{class:'aerp-button-content'},icon(waiting?'close':'pdv'),waiting?'Retirar para ajustar':'Enviar ao caixa'),async()=>{await api('quotes/'+id+'/counter',waiting?'DELETE':'POST',{version:quote.version});popup.close();if(waiting){toast('Pedido retirado da fila para ajustes.');return quoteForm(await api('quotes/'+id),true);}await quoteDetail(id);},waiting?'is-small':'is-primary'));
        }
        const work=quote.work_order,workNames={queued:'Na fila',in_progress:'Em produção',ready:'Prontas',cancelled:'Canceladas',paid:'Concluídas',...state.session.experience.production_stage_labels};
        if((state.session?.experience?.work_orders_enabled===true||work)&&quote.checkout_status!=='pending'&&quote.status==='accepted'&&(!converted||work)){
            const workControls=el('div',{class:'aerp-row-actions'}),section=el('section',{class:'aerp-work-order'},el('h3',{},'Ordem de produção'),el('ol',{class:'aerp-work-steps'},el('li',{class:'is-done'},'Orçamento aprovado'),el('li',{class:work?'is-current':''},work?(work.order_status==='refunded'?'Venda estornada':workNames[work.status]):'Abrir ordem'),el('li',{class:work?.status==='paid'?'is-done':''},work?.order_id?'Venda #'+work.order_id:'Pagamento')),el('p',{class:'aerp-section-hint'},'A ordem organiza a execução antes do pagamento. As etapas e a movimentação de estoque seguem as configurações desta empresa.'),workControls);if(state.session?.workspace?.profile==='retail'&&!work)content.insertBefore(el('details',{class:'aerp-work-order-optional'},el('summary',{},'Ordem de preparação ou produção (opcional)'),section),controls);else content.insertBefore(section,controls);
            const change=async(status)=>{await api('quotes/'+id+'/work-order',work?'PUT':'POST',work?{version:work.version,status}:{version:quote.version});popup.close();await quoteDetail(id);};
            if(can('quote_manage')){if(!work)workControls.append(button('Criar ordem de produção',()=>change(),'is-small'));else{const next={queued:[['in_progress','Iniciar produção'],['cancelled','Cancelar ordem']],in_progress:[['ready','Marcar como pronta'],['cancelled','Cancelar ordem']],ready:[['in_progress','Retomar produção'],['cancelled','Cancelar ordem']],cancelled:[['queued','Reabrir ordem']],paid:[]};for(const [status,label]of next[work.status]||[])workControls.append(button(label,()=>change(status),status==='ready'?'is-primary':'is-small'));}}
            if(work)workControls.append(button('Imprimir ordem · A4',async()=>{const blob=await api('quotes/'+id+'/work-order/pdf','GET',undefined,true),url=URL.createObjectURL(blob);urls.add(url);const link=el('a',{href:url,download:'ordem-producao-'+work.id+'.pdf'});document.body.append(link);link.click();link.remove();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},3000);},'is-small'));
            if(work?.status==='ready')workControls.append(el('p',{class:'aerp-section-hint'},'No PDV, abra Ordens prontas para carregar esta ordem e registrar o pagamento.'));
        }
        const popup=modal((quote.display_label||quote.label)+' · #'+id,content,true);popup.dialog.classList.add('aerp-quote-dialog');
        controls.append(button(el('span',{class:'aerp-button-content'},icon('download'),'Baixar PDF'),async()=>{const blob=await api('quotes/'+id+'/pdf','GET',undefined,true);const url=URL.createObjectURL(blob);urls.add(url);const a=el('a',{href:url,download:'orcamento-'+id+'.pdf'});document.body.append(a);a.click();a.remove();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},3000);},'is-small'));
        if(can('quote_manage')){if(quote.status==='draft')controls.append(button('Editar',()=>{popup.close();return quoteForm(quote);},'is-small'));
            const transitions={draft:[['sent','Marcar como enviado']],sent:[['accepted','Aprovar orçamento'],['rejected','Recusar'],['draft','Voltar a rascunho']],rejected:[['draft','Reabrir']],accepted:[]};for(const [next,label] of transitions[quote.status]||[])controls.append(button(label,async()=>{await api('quotes/'+id+'/status','POST',{version:Number(quote.version),status:next});popup.close();await quoteDetail(id);},next==='accepted'?'is-primary':'is-small'));
        }
    }
    function quotes(){if(can('counter_send')&&ui.feature('pos')&&state.session.experience?.counter_checkout)getActions().append(button(el('span',{class:'aerp-button-content'},icon('pdv'),'Novo atendimento de balcão'),()=>quoteForm(null,true),'is-primary'));if(can('quote_manage'))getActions().append(button(el('span',{class:'aerp-button-content'},icon('plus'),'Novo orçamento'),()=>quoteForm(),'is-primary'));return listView('quotes','',items=>table(['Orçamento','Cliente','Validade','Total','Situação',''],items.map(q=>[el('span',{},q.display_label||q.label,q.order_id?el('small',{class:'aerp-cell-note'},'Venda #'+q.order_id):null),q.customer?.name||'Não identificado',q.valid_until.split('-').reverse().join('/'),money(q.total_cents),el('span',{class:'aerp-pill'},q.checkout_status==='pending'?'Aguardando no caixa':q.checkout_status==='paid'?'Venda registrada':names[q.status]),button('Abrir orçamento',()=>quoteDetail(q.id),'is-small')])),null,'',{title:'Seu próximo pedido começa aqui',detail:'Crie um orçamento para apresentar a proposta ao cliente.',action:can('quote_manage')?button([icon('plus'),'Criar orçamento'],()=>quoteForm(),'is-primary'):null});}
    async function orderPanel(order){const current=epoch,container=el('div',{class:'aerp-order-operation'});
        const commercial=el('dl',{class:'aerp-order-commercial'});for(const [key,label]of[['payment','Condições de pagamento'],['delivery','Prazo e entrega'],['freight_mode','Frete'],['condition','Condição'],['plate','Placa'],['customer_rg','RG do cliente'],['notes','Observações']])if(order.terms?.[key])commercial.append(el('dt',{},label),el('dd',{},order.terms[key]));if(commercial.childElementCount)container.append(el('section',{class:'aerp-order-commercial-section'},el('h3',{},icon('receipt'),'Condições comerciais'),commercial));
        if(order.discount_cents)container.append(el('section',{class:'aerp-order-savings'},el('strong',{},'Descontos concedidos · '+money(order.discount_cents)),...order.items.filter(item=>item.discount_cents>0).map(item=>el('div',{},el('span',{},item.name),el('strong',{},'− '+money(item.discount_cents))))));
        if(can('order_all')&&order.status!=='refunded'){
            const status=select(null,[['processing','Processando'],['ready','Pronta para entrega'],['completed','Concluída']],order.workflow_status||'completed');status.setAttribute('aria-label','Andamento da venda');const tags=input(null,(order.tags||[]).join(', '),'text',{maxlength:155,placeholder:'Ex.: Retirada, Entrega local','aria-label':'Etiquetas separadas por vírgula'});
            container.append(el('section',{class:'aerp-order-workflow'},el('h3',{},'Andamento e etiquetas',helpIcon('Andamento','Organiza o atendimento. Não altera pagamento, estorno nem entrega de estoque. Até cinco etiquetas de 30 caracteres.')),el('div',{class:'aerp-order-workflow-controls'},field('Andamento',status),field('Etiquetas',tags),button('Salvar andamento',async()=>{const result=await api('orders/'+order.id+'/workflow','POST',{version:Number(order.version),workflow_status:status.value,tags:tags.value.split(',').map(value=>value.trim()).filter(Boolean)});order.version=result.version;toast('Andamento atualizado.');},'is-small'))));
        }
        const files=await attachments('order',order.id,can('order_attach'));if(current===epoch)container.append(files);return container;
    }
    function importXml(){
        const current=epoch,company=state.session?.company?.id;
        const valid=()=>current===epoch&&company===state.session?.company?.id;
        const picker=input(null,'','file',{accept:'.xml,application/xml,text/xml','aria-label':'XML da NF-e'});
        const stage=el('span',{role:'status'}),activity=el('div',{class:'aerp-wide aerp-xml-upload',hidden:true},el('span',{class:'aerp-xml-upload-track','aria-hidden':'true'}),stage);
        let preview=null;
        const popup=formModal('Entrada de estoque por XML',[
            field('XML da NF-e do fornecedor',fileDrop(picker,'Escolher XML',1048576),true),
            el('p',{class:'aerp-wide aerp-muted'},'NF-e modelo 55, até 1 MB e 100 itens.'),activity
        ],async()=>{
            const file=picker.files?.[0];
            if(!file||file.size<1||file.size>1048576)throw new Error('Selecione um XML de até 1 MB.');
            activity.hidden=false;stage.textContent='Lendo o arquivo…';
            try{
                const xml=await fileData(file);
                if(!valid())throw new Error('A empresa ativa mudou.');
                stage.textContent='Enviando e validando a NF-e…';
                const {id}=await api('stock-imports','POST',{xml});
                if(!valid())throw new Error('A empresa ativa mudou.');
                stage.textContent='Buscando produtos no catálogo…';
                preview=await api('stock-imports/'+id);
            }finally{activity.hidden=true;}
        },{submitLabel:'Enviar e conferir',pendingLabel:'Conferindo XML…',refresh:false,success:false});
        popup.dialog.addEventListener('close',()=>{if(preview&&valid())reviewXml(preview);},{once:true});
        return popup;
    }
    function reviewXml(preview){
        const doc=preview.document;
        const vendor=ui.feature('vendors')&&can('vendor_read')?remotePicker('contacts','kind=vendor','vendor_id',
            preview.vendor?[preview.vendor]:[],'Sem fornecedor vinculado',preview.vendor?.id||0):null;
        const reviewed=input(null,'','checkbox',{required:true});
        const progress=el('strong',{role:'status'});
        const bindings=doc.items.map(line=>{
            const options=[...(line.match?[line.match]:[]),...line.suggestions];
            const picker=remotePicker('products','kind=product&usage=stock_receipt',null,options,'Escolha o produto',line.match?.id||0);
            const factor=input(null,1,'number',{min:1,max:10000,step:1,required:true});
            const converted=el('small',{role:'status'}),conversion=el('div',{class:'aerp-xml-conversion'},field('Unidades por item da nota',factor),converted);
            const selected=el('span',{class:'aerp-xml-link-state'});
            const suggestions=el('div',{class:'aerp-xml-suggestions'},...line.suggestions.map(item=>button(
                [icon('products'),el('span',{},el('strong',{},item.name),el('small',{},[item.sku,item.basis].filter(Boolean).join(' · ')))],
                ()=>picker.set(item),'aerp-xml-suggestion')));
            const card=el('article',{class:'aerp-xml-line'},
                el('header',{},el('div',{},el('strong',{},line.name),el('small',{},[line.sku,number(line.quantity)+' '+line.unit,money(line.product_total_cents)].join(' · '))),selected),
                el('div',{class:'aerp-xml-line-controls'},el('div',{},field('Produto no ERP',picker.node),suggestions),conversion));
            const update=()=>{
                const item=picker.item(),multiplier=Number(factor.value),quantity=multiplier*line.quantity;
                const valid=Number.isInteger(multiplier)&&multiplier>=1&&multiplier<=10000&&quantity<=1000000;
                factor.setCustomValidity(item&&!valid?'Confira o multiplicador e o limite de 1.000.000 unidades.':'');
                converted.textContent=item&&valid?number(line.quantity)+' × '+number(multiplier)+' = '+number(quantity)+' '+item.stock_unit:'';
                conversion.hidden=!item;factor.disabled=!item;suggestions.hidden=Boolean(item);
                selected.textContent=item?'Vinculado':'A vincular';card.classList.toggle('is-linked',Boolean(item));
            };
            const packaging=/^(?:CX|PCT|FD|PACO|RESMA|FARDO|ROLO|FRASCO|EMB)$/i.test(line.unit);
            const resetFactor=()=>{factor.value=String(packaging?(picker.item()?.pack_size||1):1);update();};
            resetFactor();
            return {line,picker,factor,card,update,resetFactor};
        });
        const updateProgress=()=>{progress.textContent='Itens vinculados · '+bindings.filter(item=>item.picker.item()).length+'/'+bindings.length;};
        for(const {picker,factor,update,resetFactor} of bindings){
            picker.select.addEventListener('change',()=>{resetFactor();reviewed.checked=false;updateProgress();});
            factor.addEventListener('input',()=>{update();reviewed.checked=false;});
        }
        updateProgress();
        return formModal('Conferir NF-e #'+doc.number,[
            el('div',{class:'aerp-wide aerp-xml-summary'},el('div',{},el('strong',{},doc.issuer_name),el('code',{},doc.access_key)),el('span',{},'Total da nota ',el('strong',{},money(doc.total_cents)))),
            vendor?el('div',{class:'aerp-wide'},field('Fornecedor no ERP',vendor.node,true),can('vendor_manage')?button([icon('plus'),'Cadastrar fornecedor da nota'],()=>ui.contactForm('vendor',null,async newId=>{const data=await api('contacts/suggestions','POST',{kind:'vendor',selected_id:newId});if(data.items[0])vendor.set(data.items[0]);},{name:doc.issuer_name,document:doc.issuer_cnpj,country_code:'BR'}),'is-small is-positive'):null):null,
            el('div',{class:'aerp-wide aerp-xml-lines'},progress,...bindings.map(item=>item.card)),
            el('p',{class:'aerp-wide aerp-inline-warning'},preview.verification),
            el('label',{class:'aerp-wide aerp-xml-review-check'},reviewed,' Conferi a nota, os produtos e as unidades.')
        ],async()=>{
            if(!reviewed.checked)throw new Error('Confira os dados da NF-e antes de receber.');
            const items=bindings.map(({line,picker,factor})=>{
                const item=picker.item();
                if(!item)throw new Error('Vincule o item '+line.line+' a um produto do estoque.');
                return {line:line.line,product_id:item.id,product_version:item.version,multiplier:integer(factor.value)};
            });
            return api('stock-imports/'+preview.id+'/receive','POST',{vendor_id:integer(vendor?.select.value||'0',0),items,source_digest:preview.source_digest,reviewed:true});
        },{wide:true,submitLabel:'Registrar entrada de estoque',success:'Entrada registrada. Estoque atualizado.'});
    }
    async function manualSaleForm(quote=null){
        if(!can('sale_manual'))throw new Error('Seu acesso não permite registrar vendas no ERP.');
        const current=epoch,[products,customers,options]=await Promise.all([api('products?usage=sale&status=active&per_page=25'),ui.feature('customers')&&can('contact_read')?api('contacts?kind=customer&per_page=25'):Promise.resolve({items:[]}),api('sales/options')]);
        if(current!==epoch)return;
        const hasCustomers=ui.feature('customers')&&can('contact_read');
        if(quote?.customer_id&&!hasCustomers)throw new Error('Este orçamento tem um cliente vinculado. Solicite acesso ao módulo Clientes para gerar a venda.');
        if(quote?.customer_id&&!customers.items.some(c=>c.id===quote.customer_id))customers.items.unshift({id:quote.customer_id,name:quote.customer?.name||'Cliente vinculado'});
        if(!options.categories.length)throw new Error('Cadastre uma operação financeira de entrada em Dinheiro da empresa ou Financeiro antes de vender.');
        let popup,preview=null,seq=0,timer=null;const selections=[],rows=el('div',{class:'aerp-quote-lines'});
        const customer=remotePicker('contacts','kind=customer','sale_customer',customers.items,'Consumidor não identificado',quote?.customer_id||0);
        const discount=input('discount',(Number(quote?.discount_cents||0)/100).toFixed(2),'text',{inputmode:'decimal',required:true,readonly:!!quote||!can('sale_discount')});
        const status=select('received',hasCustomers?[[1,'Já recebi este valor'],[2,'Entrada agora e saldo depois'],[0,'Vou receber depois']]:[[1,'Já recebi este valor']],1),method=select('method',[['cash','Dinheiro'],['pix','Pix'],['card','Cartão'],['other','Outra forma']]);
        const account=select('account_id',[[0,'Selecione a conta de entrada'],...options.accounts.map(a=>[a.id,a.name])],options.accounts.length===1?options.accounts[0].id:0),category=select('category_id',options.categories.length===1?options.categories.map(c=>[c.id,c.name]):[[0,'Selecione a operação'],...options.categories.map(c=>[c.id,c.name])]);
        const center=select('cost_center_id',[[0,'Selecione o centro de custo'],...(options.centers||[]).map(c=>[c.id,c.name])],options.centers?.length===1?options.centers[0].id:0);
        const memoryKey=state.session.company.id+':'+state.session.user.id,remembered=saleMemory.get(memoryKey)||{};
        if(options.accounts.some(a=>String(a.id)===String(remembered.account)))account.value=String(remembered.account);
        const production=input('production_pending','1','checkbox',{checked:remembered.production===true});
        const productionDue=input('production_due_on',ui.today(new Date(Date.now()+7*86400000)),'date');
        const due=input('due_on',ui.today(),'date',{required:true,min:ui.today()});
        const receivedFields=el('div',{class:'aerp-fields aerp-wide'},field('Forma de recebimento',method),field('Conta onde o dinheiro entrou',ui.bankSelect(account,id=>options.accounts.find(a=>String(a.id)===id)?.bank_code)));
        const paidNow=input(null,'','text',{inputmode:'decimal','aria-label':'Entrada recebida em reais'}),planRows=el('div'),planTotal=el('p',{role:'status'});
        const addPart=(amount=0)=>{const day=input(null,ui.today(new Date(Date.now()+30*86400000)),'date',{required:true}),amountInput=input(null,(amount/100).toFixed(2),'text',{inputmode:'decimal',required:true});const row=el('div',{class:'aerp-payment-plan-row'},field('Vencimento',day),field('Valor (R$)',amountInput),button(icon('close'),()=>{row.remove();drawPlan();},'is-small',{'aria-label':'Remover parcela'}));Object.assign(row,{day,amountInput});planRows.append(row);amountInput.addEventListener('input',drawPlan);};
        const drawPlan=()=>{if(!preview)return;let scheduled=0;try{scheduled=[...planRows.children].reduce((sum,row)=>sum+cents(row.amountInput.value),cents(paidNow.value||'0'));planTotal.textContent='Agendado: '+money(scheduled)+' · Falta distribuir: '+money(preview.total_cents-scheduled);planTotal.classList.toggle('is-error',scheduled!==preview.total_cents);const submit=popup?.dialog.querySelector('[type=submit]');if(submit&&status.value==='2')submit.disabled=scheduled!==preview.total_cents;}catch(_){planTotal.textContent='Confira os valores.';}};
        const distribute=()=>{if(!preview)return;const paid=cents(paidNow.value||'0');if(paid<0||paid>=preview.total_cents)throw new Error('A entrada deve ser menor que o total.');planRows.replaceChildren();addPart(preview.total_cents-paid);drawPlan();};
        const paymentPlan=el('div',{class:'aerp-payment-plan aerp-wide',hidden:true},field('Entrada recebida agora (R$)',paidNow),planRows,el('div',{class:'aerp-row-actions'},button('Dividir 50% agora e 50% depois',()=>{if(!preview)return;paidNow.value=(Math.floor(preview.total_cents/2)/100).toFixed(2);distribute();},'is-small is-positive'),button('Preencher saldo restante',distribute,'is-small'),button('Adicionar parcela',()=>{if(planRows.children.length>=60)throw new Error('Use até 60 parcelas.');addPart();},'is-small')),planTotal);paidNow.addEventListener('input',drawPlan);
        const dueField=field('Quando o cliente vai pagar?',due),explanation=el('p',{class:'aerp-section-hint',role:'status'});
        const discountValue=el('small',{class:'aerp-sale-discount-total'},'Desconto total: '+money(quote?.discount_cents||0)),subtotalValue=el('strong',{},money(0)),totalValue=el('strong',{},money(0)),pricingStatus=el('p',{class:'aerp-wide aerp-section-hint',role:'status'},'Adicione os itens para conferir o valor.');
        discount.maxLength=15;discount.classList.add('aerp-summary-discount');
        const summary=el('div',{class:'aerp-quote-summary aerp-sale-summary','aria-label':'Valores da venda'},el('div',{class:'aerp-summary-amount'},el('span',{},'Subtotal'),subtotalValue),el('label',{class:'aerp-summary-discount-field'},el('span',{},quote?'Desconto do orçamento (R$)':'Desconto geral (R$)',!discount.readOnly?icon('edit'):null),discount,discountValue),el('div',{class:'aerp-summary-amount is-total'},el('span',{},'Total'),totalValue));
        const terminal=select(null,[[0,'Sem maquininha vinculada'],...(options.terminals||[]).map(t=>[t.id,t.name])]),cardMode=select(null,[['credit','Crédito'],['debit','Débito']]),cardCount=input(null,1,'number',{min:1,max:60,step:1,required:true}),cardDue=input(null,ui.today(new Date(Date.now()+86400000)),'date',{required:true}),cardBrand=select(null,[['other','Outra'],['visa','Visa'],['mastercard','Mastercard'],['elo','Elo'],['amex','American Express'],['hipercard','Hipercard']]);
        const cardFields=el('div',{class:'aerp-fields aerp-card-schedule',hidden:true},field('Maquininha',terminal),field('Modalidade',cardMode),field('Bandeira',cardBrand),field('Parcelas do repasse',cardCount),field('Primeiro repasse previsto',cardDue));receivedFields.append(cardFields);
        const syncCard=()=>{cardFields.hidden=method.value!=='card';const scheduled=method.value==='card'&&terminal.value!=='0';account.closest('.aerp-field').hidden=scheduled;cardCount.readOnly=cardMode.value==='debit'||status.value==='2';if(cardCount.readOnly)cardCount.value=1;};method.addEventListener('change',syncCard);const cardDefaults=()=>{const t=(options.terminals||[]).find(t=>t.id===Number(terminal.value));if(t)cardDue.value=ui.today(new Date(Date.now()+Number(t[cardMode.value+'_days']||0)*86400000));syncCard();};terminal.addEventListener('change',cardDefaults);cardMode.addEventListener('change',cardDefaults);if(options.terminals?.length===1){terminal.value=String(options.terminals[0].id);cardDefaults();}
        const source=quote?{source_quote_id:Number(quote.id),quote_version:Number(quote.version)}:{};
        const selectedId=(control,label,min=1)=>{try{return integer(control.value,min);}catch(_){control.setAttribute('aria-invalid','true');throw new Error(label);}};
        const saleCustomer=()=>quote?integer(String(quote.customer_id||0),0):selectedId(customer.select,'Selecione o cliente da venda.',0);
        const saleItems=()=>quote?quote.items.map(line=>({product_id:integer(String(line.product_id)),quantity:integer(String(line.quantity)),...(line.preset_key?{preset_key:line.preset_key}:{})})):selections.map(item=>({product_id:selectedId(item.picker.select,'Selecione o produto de cada item.'),quantity:selectedId(item.quantity,'Informe uma quantidade inteira para cada produto.'),...item.preset.value()}));
        const terms={};for(const [key,label,max]of[['payment','Condições de pagamento',1000],['delivery','Prazo e entrega',1000],['freight_mode','Frete',60],['condition','Condição',60],['plate','Placa',20],['customer_rg','RG do cliente',30],['notes','Observações',1000]])terms[key]={label,control:input(null,quote?.terms?.[key]||'','text',{maxlength:max,readonly:!!quote})};
        const commercial=el('details',{class:'aerp-wide aerp-quote-conditions'},el('summary',{},icon('receipt'),'Condições, entrega e observações'),...Object.entries(terms).map(([key,item])=>field(item.label,item.control,['payment','delivery','notes'].includes(key))));
        const base=()=>({customer_id:saleCustomer(),discount_cents:cents(discount.value),...(!quote?{line_discounts:selections.filter(item=>cents(item.lineDiscount.value)>0).map(item=>({product_id:selectedId(item.picker.select,'Selecione o produto do desconto.'),amount_cents:cents(item.lineDiscount.value)})),terms:Object.fromEntries(Object.entries(terms).map(([key,item])=>[key,item.control.value.trim()]))}:{}),items:saleItems(),production_pending:state.session.experience?.work_orders_enabled===true&&production.checked&&!quote?.work_order,...source});
        async function reprice(){const ticket=++seq;preview=null;const submit=popup?.dialog.querySelector('[type=submit]');if(submit)submit.disabled=true;pricingStatus.textContent='Conferindo os itens, os preços e o estoque…';summary.setAttribute('aria-busy','true');try{const result=await api('sales/preview','POST',base());if(ticket!==seq||current!==epoch||!popup?.dialog.open)return;preview=result;discountValue.textContent='Desconto total: '+money(result.discount_cents);for(const item of selections){const price=result.items?.find(line=>String(line.product_id)===item.picker.select.value);item.priceHint.hidden=!price;if(price)item.priceHint.replaceChildren(el('span',{},'Unitário '+money(price.price_cents)),price.discount_cents?el('span',{class:'aerp-sale-item-saving'},'Desconto '+money(price.discount_cents)):null,el('strong',{},'Total '+money(price.total_cents)));const hint=result.recipe_costs?.find(cost=>String(cost.product_id)===item.picker.select.value);item.costHint.hidden=!hint;if(hint){const net=hint.net_unit_cents;item.costHint.classList.toggle('is-loss',net!=null&&net<=hint.unit_cost_cents);item.costHint.replaceChildren(icon('stock'),el('span',{},el('small',{},'Receita · custo para 1 unidade'),el('strong',{},money(hint.unit_cost_cents))),net!=null?el('span',{},el('small',{},'Ganho por unidade'),el('strong',{},money(net-hint.unit_cost_cents))):null);}}subtotalValue.textContent=money(result.subtotal_cents);totalValue.textContent=money(result.total_cents);summary.removeAttribute('aria-busy');pricingStatus.textContent='Valores conferidos.';submit.disabled=false;if(status.value==='2'&&!planRows.children.length)paymentState();drawPlan();}catch(error){if(ticket===seq&&current===epoch){summary.removeAttribute('aria-busy');pricingStatus.textContent=error.message;}}}
        function schedule(){preview=null;++seq;clearTimeout(timer);pricingStatus.textContent='Conferindo os itens, os preços e o estoque…';summary.setAttribute('aria-busy','true');const submit=popup?.dialog.querySelector('[type=submit]');if(submit)submit.disabled=true;timer=setTimeout(reprice,240);}
        function add(line=null){if(selections.length>=100)throw new Error('Use até 100 itens.');const initial=[...products.items];if(line&&!initial.some(p=>p.id===line.product_id))initial.unshift({id:line.product_id,name:line.name,sku:line.sku});const picker=remotePicker('products','status=active&usage=sale','manual_product',initial,'Selecione um produto',line?.product_id||0),quantity=input(null,line?.quantity||1,'number',{required:true,min:1,max:10000,'aria-label':'Quantidade'});const preset=quote?{node:el('div',{class:'aerp-preset-choice',hidden:!line?.preset},line?.preset?line.preset.label+' · '+line.preset.note:''),value:()=>line?.preset_key?{preset_key:line.preset_key}:{}}:ui.presetChoice(picker.select,line?.preset_key||'',schedule);const costHint=el('div',{class:'aerp-sale-recipe-cost',hidden:true,role:'status'}),priceHint=el('div',{class:'aerp-sale-item-pricing',hidden:true,role:'status'}),lineDiscount=input(null,(Number(line?.line_discount_cents||0)/100).toFixed(2),'text',{inputmode:'decimal',maxlength:15,readonly:!!quote||!can('sale_discount'),'aria-label':'Desconto neste produto em reais'});const item={picker,quantity,preset,costHint,priceHint,lineDiscount};lineDiscount.addEventListener('input',schedule);const remove=button(icon('close'),()=>{preset.dispose?.();picker.dispose?.();row.remove();selections.splice(selections.indexOf(item),1);schedule();},'aerp-icon-button is-danger',{'aria-label':'Remover item',disabled:!!quote});const row=el('div',{class:'aerp-quote-line'},picker.node,quantity,remove,preset.node,el('label',{class:'aerp-quote-line-discount'},'Desconto do item (R$)',lineDiscount),priceHint,costHint);if(quote){picker.node.querySelectorAll('input,select,button').forEach(n=>n.disabled=true);quantity.readOnly=true;}rows.append(row);selections.push(item);picker.select.addEventListener('change',schedule);quantity.addEventListener('input',schedule);}
        (quote?.items||[null]).forEach(add);if(quote||!ui.feature('customers')||!can('contact_read'))customer.node.querySelectorAll('input,select,button').forEach(n=>n.disabled=true);
        function paymentState(){const partial=status.value==='2',received=status.value!=='0';paymentPlan.hidden=!partial;receivedFields.hidden=!received;dueField.hidden=received;if(partial&&preview&&!planRows.children.length){paidNow.value=(Math.floor(preview.total_cents/2)/100).toFixed(2);distribute();}account.disabled=!received;method.disabled=!received;due.required=!received;syncCard();if(preview){const submit=popup?.dialog.querySelector('[type=submit]');if(submit)submit.disabled=false;if(partial)drawPlan();}explanation.textContent=received?'Confirme o recebimento antes de salvar. Esta informação atualiza a conta escolhida; não consulta o banco nem confirma um Pix automaticamente.':'O valor ficará a receber, vinculado ao cliente. A conta só será movimentada quando você registrar o recebimento no financeiro.';}
        popup=formModal(quote?'Gerar venda do orçamento #'+quote.id:term('manual_sale','Registrar venda'),[el('ol',{class:'aerp-sale-steps aerp-wide'},el('li',{},'1 · Itens'),el('li',{},'2 · Recebimento'),el('li',{},'3 · Conferir e registrar')),field('Cliente',el('div',{class:'aerp-customer-inline'},customer.node,!quote&&ui.feature('customers')&&can('contact_read')&&can('contact_manage')?button([icon('plus'),'Cadastrar cliente'],()=>ui.contactForm('customer',null,async id=>{const result=await api('contacts/lookup','POST',{id});if(current!==epoch||!customer.node.isConnected)return;const row=result.items?.find(item=>item.id===id);if(row){customer.set(row);schedule();}}),'is-small is-positive'):null,hasCustomers?ui.customerButton(customer):null),true,{tooltip:'Para uma venda a prazo, identifique o cliente. O cadastro pertence à empresa ativa.'}),el('section',{class:'aerp-wide'},el('h3',{},'Itens da venda'),rows,quote?el('p',{class:'aerp-section-hint'},'Itens e valores do orçamento aprovado. O estoque é conferido novamente ao concluir.'):button(el('span',{class:'aerp-button-content'},icon('plus'),'Adicionar item'),()=>{add();schedule();},'is-small is-positive')),commercial,field('Operação financeira',category),field('Centro de custo',center),el('section',{class:'aerp-wide aerp-sale-payment'},el('h3',{},'Recebimento'),field('Este valor já entrou?',status),receivedFields,dueField,paymentPlan,explanation),state.session?.experience?.work_orders_enabled&&can('order_attach')&&!quote?.work_order?el('div',{class:'aerp-wide aerp-sale-production'},el('label',{class:'aerp-screen-choice'},production,el('span',{},'Enviar esta venda para produção')),field('Entrega prevista',productionDue)):null,summary,pricingStatus],async()=>{
            if(!preview)throw new Error('Confira a prévia antes de concluir.');if(method.value==='card'&&options.terminals?.length&&terminal.value==='0')throw new Error('Selecione a maquininha do recebimento.');const received=status.value!=='0',partial=status.value==='2';if((partial||!received)&&!saleCustomer())throw new Error('Identifique o cliente para vender a prazo.');if(received&&!(method.value==='card'&&terminal.value!=='0')&&!selectedId(account,'Escolha a conta onde o dinheiro entrou.',0))throw new Error('Escolha a conta onde o dinheiro entrou.');
            return api('sales/manual','POST',{...base(),pricing_snapshot:preview.pricing_snapshot,received,...(state.session?.experience?.work_orders_enabled&&can('order_attach')&&!quote?.work_order?{production_pending:popup.dialog.querySelector('[name=production_pending]')?.checked===true}:{}),...(partial?{received_cents:cents(paidNow.value),payment_schedule:[...planRows.children].map(row=>({due_on:row.day.value,amount_cents:cents(row.amountInput.value)}))}:{}),method:received?method.value:'',account_id:received?(method.value==='card'&&terminal.value!=='0'?0:selectedId(account,'Escolha a conta onde o dinheiro entrou.')):0,cost_center_id:selectedId(center,'Selecione o centro de custo da venda.'),production_due_on:production.checked?productionDue.value:null,category_id:selectedId(category,'Selecione a operação financeira da venda.'),due_on:received?ui.today():due.value,...(received&&method.value==='card'&&terminal.value!=='0'?{card_schedule:{terminal_id:integer(terminal.value),mode:cardMode.value,brand:cardBrand.value,count:integer(cardCount.value),first_due_on:cardDue.value}}:{})});
        },{wide:true,submitLabel:'Conferir e registrar venda',success:'Venda registrada. Estoque e financeiro atualizados.',refresh:false,onSuccess:result=>{saleMemory.set(memoryKey,{account:account.value,production:production.checked});renderView().then(()=>ui.showOrder(result.id)).catch(error=>toast(error.message,true));}});
        popup.dialog.classList.add('aerp-sale-dialog');productionDue.closest('.aerp-field')?.toggleAttribute('hidden',!production.checked);production.addEventListener('change',()=>{productionDue.closest('.aerp-field')?.toggleAttribute('hidden',!production.checked);schedule();});popup.dialog.querySelector('[type=submit]').disabled=true;status.addEventListener('change',paymentState);Object.values(terms).forEach(item=>item.control.addEventListener('input',schedule));discount.addEventListener('input',schedule);customer.select.addEventListener('change',schedule);paymentState();syncCard();
        const submitKey=event=>{if(event.ctrlKey&&event.key==='Enter'&&preview&&!popup.dialog.dataset.busy?.includes('1')){event.preventDefault();popup.dialog.querySelector('form').requestSubmit();}};popup.dialog.addEventListener('keydown',submitKey);
        popup.dialog.addEventListener('close',()=>{clearTimeout(timer);++seq;selections.forEach(item=>{item.preset?.dispose?.();item.picker.dispose?.();});},{once:true});if(quote)schedule();return popup;
    }
    async function media(){
        const current=epoch,box=el('div',{class:'aerp-media-library'}),usage=el('section',{class:'aerp-storage-usage'}),result=el('div',{class:'aerp-media-result'});let seq=0;
        const kinds=[];if(ui.feature('catalog')&&can('product_read'))kinds.push(['product','Fotos dos produtos']);if(ui.feature('sales')&&can('quote_read'))kinds.push(['quote','Fotos dos orçamentos']);if(ui.feature('sales')&&can('order_read'))kinds.push(['order','Comprovantes das vendas']);
        const kind=select('kind',kinds);kind.setAttribute('aria-label','Tipo de arquivo');
        const showUsage=async()=>{if(!can('product_manage')&&!can('quote_manage')&&!can('order_attach'))return;const data=await api('storage/usage');if(current!==epoch)return;usage.replaceChildren(el('div',{},el('strong',{},attachmentSize(data.used_bytes)+' usados de '+attachmentSize(data.limit_bytes)),el('span',{class:'aerp-muted'},data.file_count+' de '+data.file_limit+' arquivos')),el('progress',{value:data.used_bytes,max:data.limit_bytes,'aria-label':'Espaço utilizado pela empresa'}),el('small',{},'O espaço inclui a proteção criptográfica e os relatórios guardados.'+(data.pending_deletion_bytes?' '+attachmentSize(data.pending_deletion_bytes)+' aguardam limpeza automática.':'')));};
        async function load(page=1){const ticket=++seq;result.setAttribute('aria-busy','true');try{const data=await api('media?'+new URLSearchParams({kind:kind.value,page,per_page:24}));if(current!==epoch||ticket!==seq)return;const grid=el('div',{class:'aerp-media-grid'});for(const asset of data.items){const visual=el('div',{class:'aerp-media-preview'},icon(asset.mime==='application/pdf'?'receipt':'products'));const open=()=>asset.object_type==='quote'?quoteDetail(asset.object_id):asset.object_type==='order'?ui.showOrder(asset.object_id):(can('product_manage')?api('products/'+asset.object_id).then(item=>ui.productForm(item)):ui.navigate('products'));const editable=asset.object_type==='product'?can('product_manage'):asset.object_type==='quote'?can('quote_manage'):can('order_attach');grid.append(el('article',{class:'aerp-media-card'},visual,el('strong',{},asset.label),el('small',{},attachmentSize(asset.bytes)),el('div',{class:'aerp-row-actions'},button('Abrir registro',open,'is-small'),button('Baixar',()=>downloadAsset(asset),'is-small'),editable?button('Remover',async()=>{await api('private-assets/'+asset.id,'DELETE',{});await Promise.all([load(page),showUsage()]);},'is-small'):null)));if(asset.mime!=='application/pdf')photo(asset.id,asset.label).then(image=>{if(image&&current===epoch&&ticket===seq)visual.replaceChildren(image);});}if(!data.items.length)grid.append(el('p',{class:'aerp-muted'},'Nenhum arquivo neste grupo.'));result.replaceChildren(grid,ui.paging(data,load));}catch(error){if(current===epoch&&ticket===seq)result.replaceChildren(el('p',{role:'alert'},error.message),button('Tentar novamente',()=>load(page)));}finally{if(ticket===seq)result.removeAttribute('aria-busy');}}
        kind.addEventListener('change',()=>load());box.append(usage,el('div',{class:'aerp-media-toolbar'},field('Arquivos',kind),el('p',{class:'aerp-section-hint'},'Adicione fotos no produto ou no orçamento. Anexe comprovantes ao abrir a venda.')),result);await Promise.all([load(),showUsage().catch(()=>{})]);return box;
    }
    return {uploadProductPhoto,quotes,quoteForm,quoteDetail,manualSaleForm,media,orderPanel,attachments,photo,importXml,dispose};
};
