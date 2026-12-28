/* Cosmetic transition only; authorization always happens when the destination loads. */
window.AERP_TRANSITION=function(workspace){
    'use strict';
    let cover=null,leaving=false;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const svgNamespace='http://www.w3.org/2000/svg';
    function symbol(){
        const mark=document.createElement('div');
        mark.className='aerp-transition-mark';
        mark.setAttribute('aria-hidden','true');
        const svg=document.createElementNS(svgNamespace,'svg');
        svg.setAttribute('viewBox','0 0 40 32');
        svg.setAttribute('class','aerp-transition-symbol');
        const parts=[
            ['main','M15.6 2h7.6c1.2 0 2.2.6 2.8 1.7L39.4 29.1c.2.5-.1.9-.6.9H28.4c-1.4 0-2.6-.8-3.2-2L14.9 3.1c-.2-.5.1-1.1.7-1.1Z'],
            ['base','M10.6 13.7h8.6L11.9 28.2c-.6 1.1-1.7 1.8-3 1.8H.9c-.5 0-.8-.5-.5-.9l8.3-14.1c.4-.8 1.1-1.3 1.9-1.3Z']
        ];
        for(const [name,geometry] of parts){
            const path=document.createElementNS(svgNamespace,'path');
            path.setAttribute('class','aerp-transition-piece is-'+name);
            path.setAttribute('d',geometry);
            svg.append(path);
        }
        mark.append(svg);
        return mark;
    }
    function show(target,incoming=false){
        cover?.remove();
        const layer=document.createElement('div');
        cover=layer;
        layer.className='aerp-workspace-transition is-to-'+target+(incoming?' is-incoming':'');
        layer.setAttribute('role','status');
        const label=document.createElement('strong');
        label.textContent=target==='pdv'?'Avante PDV':'Avante ERP';
        const caption=document.createElement('span');
        caption.className='aerp-transition-caption';
        caption.textContent=incoming?'Carregando seu espaço':target==='pdv'?'Abrindo o ponto de venda':'Abrindo a gestão';
        layer.append(symbol(),label,caption);
        document.body.append(layer);
        requestAnimationFrame(()=>{if(cover===layer)layer.classList.add('is-visible');});
    }
    let target=null;try{target=sessionStorage.getItem('aerp_workspace_transition');sessionStorage.removeItem('aerp_workspace_transition');}catch(_){}
    if(target===workspace)show(workspace,true);
    async function leave(url,target){
        const destination=new URL(url,location.href);
        if(destination.origin!==location.origin||!['erp','pdv'].includes(target))throw new Error('Não foi possível abrir o destino.');
        if(leaving)return;
        leaving=true;
        try{
            show(target);
            try{sessionStorage.setItem('aerp_workspace_transition',target);}catch(_){}
            if(!reduced.matches&&!document.hidden)await new Promise(resolve=>setTimeout(resolve,360));
            location.assign(destination.href);
        }catch(error){
            leaving=false;
            ready();
            throw error;
        }
    }
    function ready(){if(!cover)return;const old=cover;cover=null;old.setAttribute('aria-hidden','true');old.classList.add('is-leaving');setTimeout(()=>old.remove(),reduced.matches?0:320);}
    return {leave,ready};
};
