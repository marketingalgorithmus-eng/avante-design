/* Read-only tenant projection. DOM text and generated SVG paths; no graph code/URLs from the API. */
window.AERP_PRODUCTION_NETWORK=function(ui,data){
    'use strict';
    const {el,button,icon,modal,number}=ui;
    const nodes=new Map((data.nodes||[]).map(n=>[n.id,n])),recipes=(data.items||[]).slice(0,100);
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.classList.add('aerp-network-wires');svg.setAttribute('aria-hidden','true');
    const left=el('div',{class:'aerp-network-column'}),right=el('div',{class:'aerp-network-column'}),status=el('p',{class:'aerp-network-selection',role:'status'},'Selecione um item para acompanhar suas ligações');
    const board=el('div',{class:'aerp-network-board'},svg,left,right);
    const inputIds=new Set(recipes.flatMap(r=>r.components.map(p=>p.product_id))),outputIds=[...new Set(recipes.map(r=>r.product_id))];
    const sources=new Map(),targets=new Map();let frame,selection=0,disposed=false,firstDraw=true;const entrance=[];
    const tone=n=>!n||n.status!=='active'||!n.track_stock||(n.available_stock??n.stock)<=0?'danger':(n.available_stock??n.stock)<=n.min_stock?'warning':'ready';
    const make=(id,side)=>{
        const n=nodes.get(id);let state=tone(n),extra='';
        if(side==='out'&&n?.stock===0){
            const capacities=recipes.filter(r=>r.product_id===id).map(r=>Math.min(...r.components.map(p=>{
                const input=nodes.get(p.product_id);return input?.status==='active'&&input.track_stock?Number(BigInt(input.available_stock??input.stock)*100000000n/(BigInt(p.quantity)*BigInt(10000+(['component','both'].includes(data.loss_mode||'component')?p.loss_bps:0))*BigInt(10000+(['total','both'].includes(data.loss_mode||'component')?Number(r.total_loss_bps||0):0)))):0;
            })));
            const capacity=Math.max(0,...capacities);if(capacity){state='warning';extra='Pode produzir '+number(capacity);}
        }
        const label=n?.name||'Insumo indisponível';
        const node=button([el('span',{class:'aerp-network-node-icon'},icon(side==='in'?'stock':'products')),el('span',{},el('strong',{},label),el('span',{class:'aerp-network-sku'},n?.sku||'')),el('b',{},n?number(n.stock)+' '+n.stock_unit:'Indisponível'),extra?el('span',{class:'aerp-network-capacity',title:'Estimativa individual sem reservar insumos. Outros produtos podem usar o mesmo estoque.'},extra):null],()=>choose(id),'aerp-network-node is-'+state+' is-'+(side==='in'?'material':'product'),{'aria-pressed':'false','data-node-id':id,title:n?.reserved_stock?number(n.reserved_stock)+' unidades reservadas':''});
        (side==='in'?sources:targets).set(id,node);return node;
    };
    [...inputIds].forEach(id=>left.append(make(id,'in')));outputIds.forEach(id=>right.append(make(id,'out')));
    function choose(id){selection=selection===id?0:id;status.textContent=selection?(nodes.get(id)?.name||'Indisponível'):'Selecione um item para acompanhar suas ligações';draw();}
    function draw(){
        cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
            if(disposed||!board.isConnected)return;
            const rect=board.getBoundingClientRect(),vertical=matchMedia('(max-width:680px)').matches;
            svg.setAttribute('viewBox','0 0 '+rect.width+' '+rect.height);svg.replaceChildren();
            const related=new Set(selection?[selection]:[]);
            for(const r of recipes)for(const p of r.components){
                if(selection===r.product_id||selection===p.product_id){related.add(r.product_id);related.add(p.product_id);}
                const from=sources.get(p.product_id),to=targets.get(r.product_id);if(!from||!to)continue;
                const a=from.getBoundingClientRect(),b=to.getBoundingClientRect(),path=document.createElementNS(ns,'path');
                const x1=(vertical?a.left+a.width/2:a.right)-rect.left,y1=(vertical?a.bottom:a.top+a.height/2)-rect.top;
                const x2=(vertical?b.left+b.width/2:b.left)-rect.left,y2=(vertical?b.top:b.top+b.height/2)-rect.top;
                path.setAttribute('d',vertical?`M ${x1} ${y1} C ${x1} ${y1+35} ${x2} ${y2-35} ${x2} ${y2}`:`M ${x1} ${y1} C ${x1+70} ${y1} ${x2-70} ${y2} ${x2} ${y2}`);
                path.classList.toggle('is-selected',Boolean(selection&&(selection===r.product_id||selection===p.product_id)));
                path.classList.toggle('is-muted',Boolean(selection&&selection!==r.product_id&&selection!==p.product_id));
                const title=document.createElementNS(ns,'title');title.textContent=r.name+' · '+p.quantity+' '+(nodes.get(p.product_id)?.stock_unit||'')+' · perda do insumo '+(['component','both'].includes(data.loss_mode||'component')?p.loss_bps/100:0)+'% · perda total '+(['total','both'].includes(data.loss_mode||'component')?Number(r.total_loss_bps||0)/100:0)+'%';path.append(title);svg.append(path);
            }
            for(const [id,node] of [...sources,...targets]){node.classList.toggle('is-muted',Boolean(selection&&!related.has(id)));node.setAttribute('aria-pressed',String(selection===id));}
            if(firstDraw){firstDraw=false;if(window.AERP_MOTION?.enabled())for(const [i,node] of [svg,...sources.values(),...targets.values()].slice(0,12).entries()){
                const a=node.animate([{opacity:0},{opacity:1}],{duration:360,delay:i*18,easing:'ease-out',fill:'backwards'});entrance.push(a);a.finished.catch(()=>{});
            }}
        });
    }
    const pages=data.total>data.per_page?el('div',{class:'aerp-row-actions'},button('Anterior',()=>{popup.close();return ui.onPage(data.page-1);},'is-small',{disabled:data.page<=1}),el('span',{},'Página '+data.page),button('Próxima',()=>{popup.close();return ui.onPage(data.page+1);},'is-small',{disabled:data.page*data.per_page>=data.total})):null;
    const legend=el('div',{class:'aerp-network-legend'},el('span',{class:'is-material'},'Insumos'),el('span',{class:'is-product'},'Produtos'),el('span',{class:'is-ready'},'Disponível'),el('span',{class:'is-warning'},'Atenção / pode produzir'),el('span',{class:'is-danger'},'Sem estoque / indisponível'));
    const popup=modal('Mapa de receitas',el('div',{class:'aerp-production-network'},el('div',{class:'aerp-network-toolbar'},el('strong',{},recipes.length+' de '+data.total+' receitas'),pages),legend,status,el('div',{class:'aerp-network-headings'},el('h3',{},'Estoque de insumos'),el('h3',{},'Produtos prontos')),board),true);
    popup.dialog.classList.add('aerp-network-dialog');
    const resize=new ResizeObserver(draw);resize.observe(board);draw();
    popup.dialog.addEventListener('close',()=>{disposed=true;cancelAnimationFrame(frame);resize.disconnect();entrance.forEach(a=>a.cancel());},{once:true});
    return popup;
};
