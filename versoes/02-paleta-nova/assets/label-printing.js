/* Fixed, local Code 128 layout. No HTML templates, remote fonts, or printer commands. */
(function(styleNonce){
window.AERP_LABEL_PRINTING=function(ui){
    'use strict';
    const {el,button,input,field,select,modal,icon,toast}=ui;
    const mm=value=>String(Math.round(value*1000)/1000)+'mm';
    function layout(symbol,values){
        const numeric=(name,min,max,whole=false)=>{const value=String(values[name]??'');if(!/^\d{1,4}(?:\.\d)?$/.test(value)||!Number.isFinite(Number(value))||Number(value)<min||Number(value)>max||(whole&&!Number.isInteger(Number(value))))throw new Error('Confira '+({quantity:'a quantidade',columns:'as colunas',height:'a altura',margin:'a margem',gap:'o espaçamento',start:'a posição inicial'}[name]||'as medidas')+'.');return Number(value);};
        if(!['a4','roll58','roll80'].includes(values.paper))throw new Error('Escolha o papel.');
        const quantity=numeric('quantity',1,500,true),columns=numeric('columns',1,5,true),height=numeric('height',25,100),gap=numeric('gap',0,10),margin=numeric('margin',0,20);
        const paperWidth=values.paper==='a4'?210:values.paper==='roll58'?58:80,paperHeight=values.paper==='a4'?297:height+margin*2;
        if(values.paper!=='a4'&&columns!==1)throw new Error('O rolo utiliza uma coluna.');
        const width=(paperWidth-2*margin-(columns-1)*gap)/columns;
        // Quiet zone is already in symbol.modules. Keep at least 0.3 mm per module plus padding.
        const minimum=symbol.modules*.3+4;
        if(width<minimum)throw new Error('Este código precisa de pelo menos '+Math.ceil(minimum)+' mm por etiqueta. Reduza as colunas ou use papel mais largo.');
        const rows=values.paper==='a4'?Math.floor((paperHeight-2*margin+gap-0.3)/(height+gap)):1;if(rows<1)throw new Error('A altura e as margens não cabem no papel.');
        const perPage=rows*columns,start=numeric('start',1,perPage,true),pages=Math.ceil((quantity+start-1)/perPage);
        return {quantity,columns,height,gap,margin,width,paperWidth,paperHeight,rows,perPage,start,pages,paper:values.paper};
    }
    function label(data){
        const symbol=data.symbol,svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 '+symbol.modules+' 64');svg.setAttribute('role','img');svg.setAttribute('aria-label','Código '+symbol.value);svg.setAttribute('preserveAspectRatio','none');svg.classList.add('aerp-barcode-symbol');svg.setAttribute('shape-rendering','crispEdges');
        let x=symbol.quiet_zone;for(const [i,width]of symbol.widths.entries()){if(i%2===0){const bar=document.createElementNS(svg.namespaceURI,'rect');for(const [key,value]of Object.entries({x,y:0,width,height:64,fill:'#000'}))bar.setAttribute(key,String(value));svg.append(bar);}x+=width;}
        return el('article',{class:'aerp-barcode-label'},el('strong',{},data.name),svg,el('code',{},symbol.value),data.sku?el('small',{},data.sku):null);
    }
    function open(data){
        // The server validates the symbol and authorizes the product. These are print-layout bounds only.
        const quantity=input('quantity','1','number',{min:1,max:500,step:1,required:true}),paper=select('paper',[['a4','Folha A4'],['roll80','Rolo · 80 mm'],['roll58','Rolo · 58 mm']],'a4');
        const defaultColumns=[3,2,1].find(count=>(210-16-(count-1)*3)/count>=data.symbol.modules*.3+4)||1;
        const columns=select('columns',[1,2,3,4,5].map(n=>[String(n),String(n)+(n===1?' coluna':' colunas')]),defaultColumns);
        const height=input('height','36','number',{min:25,max:100,step:'.1',required:true}),margin=input('margin','8','number',{min:0,max:20,step:'.1',required:true}),gap=input('gap','3','number',{min:0,max:10,step:'.1',required:true}),start=input('start','1','number',{min:1,max:1000,step:1,required:true});
        const status=el('p',{class:'aerp-label-layout-status',role:'status'}),preview=el('div',{class:'aerp-label-sheet-preview','aria-label':'Prévia da etiqueta'}),error=el('p',{class:'aerp-form-error',role:'alert',hidden:true});
        const fields=el('div',{class:'aerp-fields'},field('Quantidade de etiquetas',quantity),field('Papel',paper),field('Etiquetas por linha',columns),field('Altura da etiqueta (mm)',height));
        const details=el('details',{class:'aerp-finance-optional'},el('summary',{},'Ajustar folha já iniciada e medidas'),el('div',{class:'aerp-fields'},field('Margem do papel (mm)',margin),field('Espaço entre etiquetas (mm)',gap),field('Começar na posição',start,false,{tooltip:'Contagem da esquerda para a direita. As posições anteriores ficam vazias na primeira folha.'})));
        let currentLayout=null;
        const values=()=>Object.fromEntries([quantity,paper,columns,height,margin,gap,start].map(node=>[node.name,node.value]));
        const print=button(el('span',{class:'aerp-button-content'},icon('receipt'),'Imprimir etiquetas'),()=>{
            update();if(!currentLayout)return;
            const l=currentLayout,win=window.open('','_blank','width=800,height=650');if(!win){toast('Permita a janela de impressão.',true);return;}win.opener=null;
            const doc=win.document;doc.title='Etiquetas de produto';doc.documentElement.lang='pt-BR';
            const style=doc.createElement('style');
            if(styleNonce)style.nonce=styleNonce;
            // All interpolated lengths come from bounded numbers; product strings are text nodes.
            style.textContent='*{box-sizing:border-box}body{margin:0;color:#000;background:white;font:11px Arial}.sheet{width:'+mm(l.paperWidth)+';height:'+mm(l.paperHeight-(l.paper==='a4' ? 0.25 : 0))+';padding:'+mm(l.margin)+';display:grid;grid-template-columns:repeat('+l.columns+',minmax(0,1fr));grid-template-rows:repeat('+l.rows+','+mm(l.height)+');grid-auto-rows:'+mm(l.height)+';gap:'+mm(l.gap)+';align-content:start;break-inside:avoid;break-after:page}.sheet:last-child{break-after:auto}.aerp-barcode-label{width:100%;height:100%;padding:1.5mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.7mm;break-inside:avoid;overflow:hidden}.aerp-barcode-label strong{font-size:10px;text-align:center;line-height:1.2;height:3.6mm;overflow:hidden;max-width:100%;white-space:nowrap;text-overflow:ellipsis}.aerp-barcode-label svg{display:block;width:100%;height:10mm;min-height:10mm;flex-shrink:0}.aerp-barcode-label code{font:10px monospace;white-space:nowrap}.aerp-barcode-label small{font-size:9px;line-height:1.1;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@page{size:'+mm(l.paperWidth)+' '+mm(l.paperHeight)+';margin:0}@media screen{.sheet{outline:1px solid #ddd;margin-bottom:12px}}';
            doc.head.append(style);
            let remaining=l.quantity;
            for(let page=0;page<l.pages;page++){const sheet=doc.createElement('section');sheet.className='sheet';const skip=page===0?l.start-1:0;for(let i=0;i<skip;i++){const blank=doc.createElement('div');blank.setAttribute('aria-hidden','true');sheet.append(blank);}for(let i=skip;i<l.perPage&&remaining>0;i++,remaining--)sheet.append(doc.importNode(label(data),true));doc.body.append(sheet);}
            win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{if(!win.closed){win.focus();win.print();}}));
        },'is-primary');
        function update(){try{const l=layout(data.symbol,values());currentLayout=l;error.hidden=true;print.disabled=false;status.textContent=l.quantity+(l.quantity===1?' etiqueta':' etiquetas')+' · '+l.pages+(l.pages===1?' folha':' folhas')+' · '+l.width.toFixed(1).replace('.',',')+' × '+l.height.toFixed(1).replace('.',',')+' mm';const slots=Math.min(l.perPage,l.start-1+l.quantity);
            const grid=el('div',{class:'aerp-label-preview-grid','aria-hidden':'true'},Array.from({length:slots},(_,index)=>el('span',{class:index<l.start-1?'is-skipped':'is-filled'})));
            grid.style.gridTemplateColumns='repeat('+l.columns+',minmax(0,1fr))';
            preview.replaceChildren(grid,label(data));preview.style.setProperty('--label-aspect',String(l.width/l.height));start.max=String(l.perPage);}catch(failure){currentLayout=null;print.disabled=true;error.textContent=failure.message;error.hidden=false;status.textContent='';}}
        paper.addEventListener('change',()=>{columns.value=paper.value==='a4'?String(defaultColumns):'1';columns.disabled=paper.value!=='a4';margin.value=paper.value==='a4'?'8':'2';gap.value=paper.value==='a4'?'3':'0';start.value='1';update();});
        fields.addEventListener('input',update);fields.addEventListener('change',update);details.addEventListener('input',update);
        const content=el('div',{class:'aerp-label-settings'},fields,details,error,status,preview,el('p',{class:'aerp-muted'},'Use escala de 100% e desative cabeçalhos e rodapés. Confira as medidas da folha e teste a leitura antes de imprimir o lote.'),el('div',{class:'aerp-form-actions'},print));
        modal('Imprimir etiquetas',content,true);update();
    }
    return {open,layout};
};
})(document.currentScript?.nonce||'');
