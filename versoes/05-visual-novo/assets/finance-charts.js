/* Small local charts. Values come from complete, authorized server aggregates. */
window.AERP_FINANCE_CHARTS=(()=>{
let chartSequence=0;
return function(ui){
    'use strict';
    const {el,button,money}=ui;
    const tones=new Set(['income','expense','neutral','pending']);
    const tone=value=>tones.has(value)?value:'neutral';
    const valid=value=>(typeof value==='number'||typeof value==='string'&&/^-?\d+$/.test(value))&&Number.isSafeInteger(Number(value))?Number(value):null;
    const day=value=>String(value).slice(5,10).split('-').reverse().join('/');
    const svg=(tag,attrs={},...children)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,String(value)));children.flat().forEach(child=>node.append(child));return node;};
    const text=(attrs,value)=>{const node=svg('text',attrs);node.textContent=value;return node;};
    const shell=(title,note)=>el('section',{class:'aerp-card aerp-finance-chart'},el('h2',{},title),note?el('p',{class:'aerp-finance-chart-note'},note):null);
    function bars({title,items,note='',signed=false,format=money}){
        const section=shell(title,note);
        if(items.some(item=>valid(item.value)===null)){section.append(el('p',{},'Não foi possível apresentar os valores deste gráfico.'));return section;}
        if(!items.length||items.every(item=>!Number(item.value))){section.append(el('p',{class:'aerp-chart-empty'},'Nenhum valor neste conjunto.'));return section;}
        const maximum=Math.max(1,...items.map(item=>Math.abs(Number(item.value))));
        const rows=items.map(item=>{
            const value=Number(item.value),color=tone(item.tone||(value<0?'expense':'income'));
            const width=Math.abs(value)/maximum*(signed?50:100),fill=el('span',{class:'aerp-finance-bar-fill is-'+color});
            fill.style.width=width+'%';
            if(signed)fill.style.left=(value<0?50-width:50)+'%';
            const content=el('span',{class:'aerp-finance-bar-content'},el('span',{class:'aerp-finance-bar-label'},el('span',{},item.label),el('strong',{},format(value))),el('span',{class:'aerp-finance-bar-track'+(signed?' is-signed':''),'aria-hidden':true},fill));
            return item.action?button(content,item.action,'aerp-finance-bar-link',{'aria-label':item.label+': '+format(value)+'. Abrir detalhes'}):el('div',{class:'aerp-finance-bar-row'},content);
        });const list=el('div',{class:'aerp-finance-bars'},rows);section.append(ui.progressiveList?ui.progressiveList(list,{label:'categorias'}):list);return section;
    }
    function trend({title,rows,series,period,note='',onInspect=null,columns=false,premium=false,totals=[]}){
        const section=shell(title,(note?note+' ':'')+'Período: '+String(period.from).split('-').reverse().join('/')+' a '+String(period.to).split('-').reverse().join('/')+'.'),days=[];
        if(premium)section.classList.add('aerp-finance-trend-premium');
        const start=Date.parse(period.from+'T00:00:00Z'),end=Date.parse(period.to+'T00:00:00Z');
        if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||(end-start)/86400000>365){section.append(el('p',{},'Período indisponível para o gráfico.'));return section;}
        for(let time=start;time<=end;time+=86400000)days.push(new Date(time).toISOString().slice(0,10));
        const byDay=new Map(rows.map(row=>[row.date,row]));
        const showColumns=columns||(premium&&days.length===1);
        const datasets=series.map(line=>({...line,visible:true,values:days.map(date=>byDay.has(date)?valid(byDay.get(date)[line.key]):0)}));
        if(datasets.some(line=>line.values.includes(null))){section.append(el('p',{},'Não foi possível apresentar os valores deste gráfico.'));return section;}
        if(datasets.every(line=>line.values.every(value=>!value))){section.append(el('p',{class:'aerp-chart-empty'},'Nenhum valor no período.'));return section;}
        let selected=days.length-1,width=720,windowSize=days.length,lastStart=0,frame=0,drawSelection=()=>{},axisLeft=78;
        const gradientId='aerp-trend-'+(++chartSequence);
        const graph=svg('svg',{class:'aerp-finance-trend',role:'img',tabindex:0,'aria-label':title+'. Toque em uma data, use as setas do teclado ou escolha a data abaixo.'});
        const readout=el('output',{class:'aerp-chart-readout','aria-live':'off'}),dateLabel=el('span',{},'Data consultada');
        const compactAmount=new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1});
        const slider=el('input',{type:'date',min:days[0],max:days[days.length-1],value:days[selected],'aria-label':'Data consultada em '+title});
        const legend=el('div',{class:'aerp-finance-chart-legend'}),zoom=el('select',{'aria-label':'Intervalo visível em '+title});
        [...new Set([days.length,...[30,7].filter(n=>n<days.length)])].forEach(size=>zoom.append(el('option',{value:size},size===days.length?'Todo o período':'Últimos '+size+' dias')));
        const dataTable=el('table',{class:'aerp-chart-data-table'}),detail=el('details',{class:'aerp-chart-data'},el('summary',{},'Consultar dados em tabela'),el('div',{class:'aerp-table-wrap'},dataTable));
        const selectedGroup=svg('g',{'aria-hidden':'true'});
        const visibleLines=()=>datasets.filter(line=>line.visible);
        function describe(){
            selected=Math.max(lastStart,Math.min(days.length-1,selected));slider.value=days[selected];
            const label=day(days[selected]);slider.setAttribute('aria-valuetext',label+'. '+visibleLines().map(line=>line.label+': '+money(line.values[selected])).join('; '));
            dateLabel.textContent='Data consultada · '+label;
            readout.replaceChildren(...visibleLines().map(line=>el('span',{class:'is-'+tone(line.tone)},el('i',{'aria-hidden':true}),el('span',{},line.label),el('strong',{},money(line.values[selected])))));
        }
        function tableData(){
            const lines=visibleLines();dataTable.replaceChildren(el('thead',{},el('tr',{},el('th',{scope:'col'},'Data'),lines.map(line=>el('th',{scope:'col'},line.label)))),el('tbody',{},days.slice(lastStart).map((date,index)=>el('tr',{},el('th',{scope:'row'},day(date)),lines.map(line=>el('td',{},money(line.values[index+lastStart])))))));
        }
        const plot=nextWidth=>{
            width=Math.max(240,Math.round(nextWidth));lastStart=Math.max(0,days.length-windowSize);
            const lines=visibleLines(),all=lines.flatMap(line=>line.values.slice(lastStart)),minimum=Math.min(0,...all),maximum=Math.max(1,...all);
            const h=premium?240:230,left=premium?(width<450?52:65):78,right=18,top=19,bottom=34;
            axisLeft=left;
            const size=days.length-lastStart, stride=(width-left-right)/Math.max(1,showColumns?size:size-1);
            const x=index=>left+(index-lastStart+(showColumns ? .5 : 0))*stride;
            const y=value=>h-bottom-(value-minimum)/(maximum-minimum)*(h-top-bottom);
            graph.setAttribute('viewBox','0 0 '+width+' '+h);graph.replaceChildren();
            if(premium&&!showColumns){
                const definitions=svg('defs');
                for(const shade of ['income','expense']){
                    definitions.append(svg('linearGradient',{id:gradientId+'-'+shade,x1:'0%',x2:'0%',y1:'0%',y2:'100%'},
                        svg('stop',{offset:'0%',class:'aerp-trend-stop is-'+shade}),
                        svg('stop',{offset:'100%',class:'aerp-trend-stop is-'+shade,'stop-opacity':'.03'})));
                }
                graph.append(definitions);
            }
            for(let index=0;index<=3;index++){
                const value=minimum+(maximum-minimum)*index/3;
                graph.append(svg('line',{x1:left,x2:width-right,y1:y(value),y2:y(value),class:'aerp-chart-grid'}),
                    text({x:left-9,y:y(value)+4,'text-anchor':'end',class:'aerp-chart-axis'},premium?compactAmount.format(value/100):money(Math.round(value))));
            }
            if(showColumns){
                const barWidth=Math.max(.35,Math.min(23,stride*.72/lines.length));
                lines.forEach((line,position)=>line.values.slice(lastStart).forEach((value,index)=>{
                    if(!value)return;
                    const center=x(index+lastStart),base=y(0),tip=y(value);
                    graph.append(svg('rect',{
                        x:center+(position-lines.length/2)*barWidth,y:Math.min(base,tip),width:barWidth,height:Math.abs(base-tip),
                        rx:Math.min(3,barWidth*.23),class:'aerp-finance-column is-'+tone(line.tone)
                    }));
                }));
            }else{
                lines.forEach(line=>{
                    const points=line.values.slice(lastStart).map((value,index)=>x(index+lastStart)+','+y(value)).join(' ');
                    const shade=tone(line.tone);
                    const area=svg('polygon',{points:x(lastStart)+','+y(0)+' '+points+' '+x(days.length-1)+','+y(0),class:'aerp-finance-area is-'+shade});
                    if(premium&&['expense','income'].includes(shade))area.style.fill='url(#'+gradientId+'-'+shade+')';
                    graph.append(area,svg('polyline',{points,class:'aerp-finance-series is-'+shade}));
                });
            }
            [...new Set([lastStart,Math.floor((days.length-1+lastStart)/2),days.length-1])].forEach(index=>graph.append(text({x:x(index),y:h-8,'text-anchor':index===lastStart?'start':index===days.length-1?'end':'middle',class:'aerp-chart-axis'},day(days[index]))));
            drawSelection=()=>{
                describe();
                selectedGroup.replaceChildren(svg('line',{x1:x(selected),x2:x(selected),y1:top,y2:h-bottom,class:'aerp-chart-crosshair'}),
                    ...(showColumns?[]:lines).map(line=>svg('circle',{cx:x(selected),cy:y(line.values[selected]),r:premium?6:5,class:'aerp-finance-point is-'+tone(line.tone)})));
            };
            graph.append(selectedGroup);
            drawSelection();
        };
        const choose=index=>{if(!Number.isInteger(index)||index<0||index>=days.length||selected===index)return;const windowChanged=index<lastStart;if(windowChanged){windowSize=days.length;zoom.value=String(windowSize);}selected=index;if(windowChanged){plot(width);if(detail.open)tableData();}else drawSelection();};
        slider.addEventListener('input',()=>choose(days.indexOf(slider.value)));
        graph.addEventListener('keydown',event=>{const key={ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:days.length-1}[event.key];if(key===undefined)return;event.preventDefault();choose(Math.max(0,Math.min(days.length-1,key)));});
        const point=event=>{
            const rect=graph.getBoundingClientRect();
            if(!rect.width)return;
            const relative=(event.clientX-rect.left)*width/rect.width;
            const fraction=(relative-axisLeft)/(width-axisLeft-18), size=days.length-lastStart;
            const offset=showColumns?Math.floor(fraction*size):Math.round(fraction*Math.max(1,size-1));
            choose(Math.max(lastStart,Math.min(days.length-1,lastStart+offset)));
        };
        graph.addEventListener('pointermove',event=>{if(event.pointerType==='touch')return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(graph.isConnected)point(event);});});
        graph.addEventListener('pointerup',point);
        datasets.forEach(line=>{const toggle=button(el('span',{},el('i',{'aria-hidden':true}),line.label),()=>{if(line.visible&&visibleLines().length===1)return;line.visible=!line.visible;toggle.setAttribute('aria-pressed',String(line.visible));plot(width);if(detail.open)tableData();},'aerp-chart-legend-toggle is-'+tone(line.tone),{'aria-pressed':'true','aria-label':'Exibir série '+line.label});legend.append(toggle);});
        zoom.addEventListener('change',()=>{windowSize=Number(zoom.value);plot(width);if(detail.open)tableData();});
        detail.addEventListener('toggle',()=>{if(detail.open)tableData();});
        const controls=el('div',{class:'aerp-chart-controls'},legend,premium&&zoom.options.length<2?null:zoom);
        const dateControl=el('label',{class:'aerp-chart-date-control'},dateLabel,slider);
        const inspect=onInspect?button('Ver movimentos desta data',()=>onInspect(days[selected]),'is-small aerp-page-link'):null;
        if(premium){
            const plotPanel=el('div',{class:'aerp-trend-data'},controls,el('div',{class:'aerp-trend-plot'},graph),
                el('div',{class:'aerp-trend-inspector'},dateControl,readout,inspect),detail);
            const validTotals=totals.filter(item=>valid(item.value)!==null);
            const summary=validTotals.length?el('dl',{class:'aerp-trend-totals','aria-label':'Totais do período'},
                validTotals.map(item=>el('div',{class:item.highlight?'is-total':''},
                    el('dt',{},item.label),el('dd',{},money(Number(item.value)))))):null;
            section.append(summary?el('div',{class:'aerp-trend-layout'},plotPanel,summary):plotPanel);
        }else{
            section.append(controls,graph,dateControl,readout);
            if(inspect)section.append(inspect);
            section.append(detail);
        }
        plot(width);plots.set(graph,plot);return section;
    }
    /** A doughnut is used only for nonnegative parts of one defined total. Never for signed balances. */
    function donut({title,items,note='',compact=false,format=money}){
        const section=compact?el('div',{class:'aerp-donut-compact'}):shell(title,note);
        if(!Array.isArray(items)||items.length>12||items.some(item=>valid(item.value)===null||Number(item.value)<0)){section.append(el('p',{},'Composição indisponível para estes valores.'));return section;}
        const total=items.reduce((sum,item)=>sum+Number(item.value),0);
        if(!Number.isSafeInteger(total)||total<=0){section.append(el('p',{class:'aerp-chart-empty'},'Nenhum valor neste conjunto.'));return section;}
        const colors=['#0861df','#159574','#d59535','#8a63c6','#d46f70','#389caf','#7688bc','#aa7838','#557e8f','#997dae','#b85e61','#5d8a70'];
        const graph=svg('svg',{viewBox:'0 0 240 240',class:'aerp-donut-svg',role:'img','aria-label':title+'. Selecione uma fatia pela legenda.'});
        graph.append(svg('circle',{cx:120,cy:120,r:85,class:'aerp-donut-track'}));
        const centerValue=text({x:120,y:118,'text-anchor':'middle',class:'aerp-donut-value'},format(total));
        const fitCenter=()=>{centerValue.style.fontSize=(centerValue.textContent.length>18?10:centerValue.textContent.length>14?13:16)+'px';};fitCenter();
        const centerLabel=text({x:120,y:141,'text-anchor':'middle',class:'aerp-donut-label'},'Total');
        const legend=el('div',{class:'aerp-donut-legend'}),readout=el('p',{class:'aerp-donut-readout',role:'status'},'Selecione uma categoria para conferir sua participação.');
        const slices=[],buttons=[];let offset=0,selected=-1;
        const select=index=>{if(index===selected)index=-1;selected=index;slices.forEach((node,i)=>{node.classList.toggle('is-selected',i===index);node.classList.toggle('is-muted',index>=0&&i!==index);});buttons.forEach((node,i)=>node.setAttribute('aria-pressed',String(i===index)));const item=items[index];centerValue.textContent=item?format(Number(item.value)):format(total);fitCenter();centerLabel.textContent=item?new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1}).format(Number(item.value)/total):'Total';readout.textContent=item?item.label+': '+format(Number(item.value))+' · '+centerLabel.textContent+' do total.':'Total: '+format(total)+'.';};
        items.forEach((item,index)=>{
            const share=Number(item.value)/total,arc=share*100-Math.min(.6,share*3),circle=svg('circle',{cx:120,cy:120,r:85,pathLength:100,fill:'none',stroke:colors[index],class:'aerp-donut-slice','stroke-dasharray':arc+' '+(100-arc),'stroke-dashoffset':-offset,transform:'rotate(-90 120 120)'});
            offset+=share*100;circle.addEventListener('pointerup',()=>select(index));circle.addEventListener('pointerenter',()=>{if(matchMedia('(hover:hover)').matches&&selected<0){centerValue.textContent=format(Number(item.value));fitCenter();centerLabel.textContent=item.label.slice(0,24);}});circle.addEventListener('pointerleave',()=>{if(selected<0){centerValue.textContent=format(total);fitCenter();centerLabel.textContent='Total';}});circle.append(svg('title',{},item.label+': '+format(Number(item.value))));slices.push(circle);graph.append(circle);
            const node=button(el('span',{class:'aerp-donut-legend-content'},el('i',{style:'background:'+colors[index],'aria-hidden':true}),el('span',{},item.label),el('strong',{},format(Number(item.value))),el('small',{},new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1}).format(share))),()=>select(index),'aerp-donut-option',{'aria-pressed':'false'});buttons.push(node);legend.append(node);
        });
        graph.append(centerValue,centerLabel);section.append(el('div',{class:'aerp-donut-layout'},graph,legend),readout);return section;
    }
    let revealObserver=null;const observed=new WeakSet();
    const animations=new Set(),observers=new Map(),plots=new Map();
    const stop=()=>{animations.forEach(animation=>animation.cancel());animations.clear();};
    const dispose=()=>{revealObserver?.disconnect();revealObserver=null;stop();observers.forEach(observer=>observer.disconnect());observers.clear();plots.clear();};
    function animate(node,frames,options){const animation=node.animate(frames,options);animations.add(animation);animation.finished.catch(()=>{}).finally(()=>animations.delete(animation));}
    function motion(node){requestAnimationFrame(()=>{
        if(!node.isConnected)return;
        observers.forEach((observer,graph)=>{if(!graph.isConnected){observer.disconnect();observers.delete(graph);}});
        node.querySelectorAll('.aerp-finance-trend').forEach(graph=>{
            const plot=plots.get(graph);if(!plot)return;plots.delete(graph);
            // Observe the stable container's content width, not the SVG whose height
            // is changed by plotting. Coalesce writes after observer delivery.
            let previous=Math.round(graph.clientWidth),frame=0;plot(previous);
            if(typeof ResizeObserver==='function'){
                const observer=new ResizeObserver(entries=>{const width=Math.round(entries[0].contentRect.width);if(width>0&&previous!==width){previous=width;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(graph.isConnected)plot(width);});}});
                observers.set(graph,{disconnect:()=>{cancelAnimationFrame(frame);observer.disconnect();}});observer.observe(graph.parentElement);
            }
        });
        if(!window.AERP_MOTION?.enabled())return;
        if(!window.IntersectionObserver){animateVisible(node);return;}
        if(!revealObserver)revealObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){revealObserver.unobserve(entry.target);animateVisible(entry.target);}},{threshold:.15});
        node.querySelectorAll('.aerp-finance-chart,.aerp-donut-compact').forEach(chart=>{if(!observed.has(chart)&&!chart.closest('[hidden]')){observed.add(chart);revealObserver.observe(chart);}});
    });}
    function animateVisible(node){
        if(!window.AERP_MOTION?.enabled()||!node.isConnected)return;
        node.querySelectorAll('.aerp-finance-bar-fill').forEach((bar,index)=>animate(bar,[{transform:'scaleX(0)',opacity:.3},{transform:'scaleX(1)',opacity:1}],{duration:650,delay:Math.min(index*45,240),easing:'cubic-bezier(.16,1,.3,1)'}));node.querySelectorAll('.aerp-finance-series').forEach((line,index)=>{const length=line.getTotalLength();animate(line,[{strokeDasharray:length,strokeDashoffset:length,opacity:.2},{strokeDasharray:length,strokeDashoffset:0,opacity:1}],{duration:950,delay:index*120,easing:'cubic-bezier(.2,.7,.2,1)'});});
        node.querySelectorAll('.aerp-finance-area').forEach((area,index)=>animate(area,[{opacity:0,transform:'scaleY(.8)'},{opacity:Number(getComputedStyle(area).opacity),transform:'scaleY(1)'}],{duration:750,delay:150+index*120,easing:'ease-out'}));
        node.querySelectorAll('.aerp-donut-slice').forEach((slice,index)=>animate(slice,[{opacity:0,strokeWidth:4},{opacity:1,strokeWidth:30}],{duration:700,delay:Math.min(index*65,400),easing:'cubic-bezier(.16,1,.3,1)'}));
    }
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',event=>{if(event.matches)stop();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    return {bars,trend,donut,motion,dispose};
};
})();
