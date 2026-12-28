/* A bounded one-level projection. SVG contains paths only; labels are text nodes. */
window.AERP_RECIPE_FLOW=function(ui,product,recipes,chosenId){
    'use strict';
    const {el,button,input,select,field,icon,modal,number}=ui;
    const units={UN:'un.',FOLHA:'folhas',ML:'mL',G:'g',CM:'cm'};
    const known=Array.isArray(recipes)?recipes.slice(0,20):[];
    if(!known.length)return;
    const selectRecipe=select(null,known.map(recipe=>[recipe.id,recipe.name]),chosenId||known[0].id);
    selectRecipe.setAttribute('aria-label','Receita do fluxo');
    const quantity=input(null,1,'number',{min:1,max:1000000,step:1,'aria-label':'Quantidade de produtos na simulação'});
    const status=el('p',{class:'aerp-flow-status',role:'status'}),inputs=el('div',{class:'aerp-flow-inputs'}),output=el('article',{class:'aerp-flow-output'});
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('aria-hidden','true');svg.classList.add('aerp-flow-wires');
    const board=el('div',{class:'aerp-flow-board'},svg,inputs,output);
    const content=el('div',{class:'aerp-recipe-flow'},el('div',{class:'aerp-flow-controls'},field('Receita',selectRecipe),field('Produzir (simulação)',quantity)),status,board,
        el('p',{class:'aerp-flow-note'},'Simulação de consumo. O estoque só muda ao confirmar a produção.'));
    const popup=modal('Fluxo de produção · '+product.name,content,true);popup.dialog.classList.add('aerp-flow-dialog');
    let frame,selected=null;
    function wire(){
        cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
            if(!board.isConnected)return;
            const box=board.getBoundingClientRect(),target=output.getBoundingClientRect(),vertical=matchMedia('(max-width:680px)').matches;
            svg.setAttribute('viewBox','0 0 '+box.width+' '+box.height);svg.replaceChildren();
            for(const item of inputs.children){
                const source=item.getBoundingClientRect(),path=document.createElementNS(svg.namespaceURI,'path');
                const x1=vertical?source.left-box.left+source.width/2:source.right-box.left,y1=vertical?source.bottom-box.top:source.top-box.top+source.height/2;
                const x2=vertical?target.left-box.left+target.width/2:target.left-box.left,y2=vertical?target.top-box.top:target.top-box.top+target.height/2;
                path.setAttribute('d',vertical?'M '+x1+' '+y1+' C '+x1+' '+(y1+18)+' '+x2+' '+(y2-18)+' '+x2+' '+y2:'M '+x1+' '+y1+' C '+(x1+42)+' '+y1+' '+(x2-42)+' '+y2+' '+x2+' '+y2);
                path.classList.toggle('is-selected',selected===Number(item.dataset.id));svg.append(path);
            }
        });
    }
    function render(){
        const recipe=known.find(item=>item.id===Number(selectRecipe.value)),n=Number(quantity.value);
        inputs.replaceChildren();output.replaceChildren();selected=null;
        if(!recipe||!Number.isSafeInteger(n)||n<1||n>1000000){status.textContent='Informe de 1 a 1.000.000 de produtos.';svg.replaceChildren();return;}
        let shortages=0,invalid=false;
        for(const part of recipe.components.slice(0,20)){
            const mode=product.loss_mode||'component',component=['component','both'].includes(mode)?part.loss_bps:0,total=['total','both'].includes(mode)?Number(recipe.total_loss_bps||0):0;
            const required=Number((BigInt(n)*BigInt(part.quantity)*BigInt(10000+component)*BigInt(10000+total)+99999999n)/100000000n),base=n*part.quantity,item=part.item;
            const usable=item?.available_stock??item?.stock;
            const available=item?.active===true&&Number.isSafeInteger(usable),missing=!available||required>usable;
            if(!Number.isSafeInteger(required)||required>2147483647)invalid=true;
            if(missing)shortages++;
            const unit=units[item?.stock_unit]||'un.',packSize=Number(item?.pack_size||1);
            const card=button([el('span',{class:'aerp-flow-item-icon'},icon('products')),el('span',{class:'aerp-flow-item-copy'},
                el('strong',{},item?.name||'Insumo indisponível'),el('span',{},number(required)+' '+unit,required>base?el('small',{},'Base '+number(base)+' + perda '+number(required-base)):null),
                el('small',{},available?'Disponível: '+number(usable)+' '+unit:'Confira o cadastro do insumo'),
                packSize>1?el('small',{},'1 '+item.pack_label+' = '+number(packSize)+' '+unit):null),icon('check')],()=>{
                    selected=selected===part.product_id?null:part.product_id;
                    for(const node of inputs.children)node.setAttribute('aria-pressed',String(Number(node.dataset.id)===selected));wire();
                },'aerp-flow-item'+(missing?' is-short':''),{'aria-pressed':'false','data-id':part.product_id});
            inputs.append(card);
        }
        output.append(el('span',{class:'aerp-flow-output-icon'},icon('recipes')),el('small',{},'Produto fabricado'),el('strong',{},product.name),el('b',{},number(n)+' '+(units[product.stock_unit]||'un.')),el('span',{},recipe.name));
        status.textContent=invalid?'Consumo acima do limite. Reduza a quantidade.':shortages?shortages+(shortages===1?' insumo precisa de reposição':' insumos precisam de reposição'):'Estoque disponível para esta simulação';
        status.classList.toggle('is-warning',Boolean(shortages||invalid));wire();
    }
    const observer=new ResizeObserver(wire);observer.observe(board);observer.observe(output);
    selectRecipe.addEventListener('change',render);quantity.addEventListener('input',render);
    popup.dialog.addEventListener('close',()=>{observer.disconnect();cancelAnimationFrame(frame);},{once:true});
    render();return popup;
};
