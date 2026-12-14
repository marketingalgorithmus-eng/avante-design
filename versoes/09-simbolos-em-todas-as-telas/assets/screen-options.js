/* Scoped user presentation choices, persisted through authenticated ERP endpoints. */
window.AERP_SCREEN_OPTIONS=function(ui){
    'use strict';
    const {api,el,button,input,select,field,formModal,icon}=ui;
    async function get(screen,options={}){return api('screen-options?'+new URLSearchParams({screen}),'GET',undefined,false,options);}
    function control(pref,onSaved){
        return button(el('span',{class:'aerp-screen-options-label'},icon('settings'),pref.screen==='dashboard'?'Personalizar painel':'Opções da tela'),()=>{
            const dashboard=pref.screen==='dashboard',legacy=id=>dashboard&&['profit','kpis'].includes(id);
            const hidden=id=>pref.hidden.includes(id)||(dashboard&&id.startsWith('metric_')&&pref.hidden.includes(['metric_revenue','metric_cost','metric_expenses','metric_profit'].includes(id)?'profit':'kpis'));
            const entries=Object.entries(pref.fields).filter(([id])=>!legacy(id));
            const choice=([id,label])=>el('label',{class:'aerp-screen-choice'},input('visible_'+id,'1','checkbox',{checked:!hidden(id)}),el('span',{},label));
            const toggles=dashboard?[el('h3',{class:'aerp-screen-options-heading'},'Indicadores'),...entries.filter(([id])=>id.startsWith('metric_')).map(choice),el('h3',{class:'aerp-screen-options-heading'},'Gráficos e listas'),...entries.filter(([id])=>!id.startsWith('metric_')).map(choice)]:entries.map(choice);
            const popup=formModal(dashboard?'Personalizar painel':'Opções da tela',[el('div',{class:'aerp-wide aerp-screen-choices'},toggles),pref.screen==='catalog' ? field('Produtos por página',select('per_page',[[25,'25'],[50,'50'],[100,'100']],pref.per_page),true) : null,el('p',{class:'aerp-wide aerp-muted'},'Estas opções mudam apenas a sua visualização nesta empresa.')],async values=>{
                const hidden=entries.map(([id])=>id).filter(key=>!values['visible_'+key]);
                await api('screen-options','POST',{screen:pref.screen,hidden,per_page:Number(values.per_page || pref.per_page)});
                Object.assign(pref,{hidden,per_page:Number(values.per_page || pref.per_page)});onSaved?.(pref);
            },{refresh:false,submitLabel:'Aplicar',success:'Visualização salva.',anchor:document.activeElement});return popup;
        },'aerp-screen-options-button');
    }
    function apply(container,pref){
        container.querySelectorAll('[data-screen-section]').forEach(node=>node.hidden=pref.hidden.includes(node.dataset.screenSection));
        container.querySelectorAll('[data-screen-row],.aerp-bp-dash-cards').forEach(row=>{const children=[...row.children];const visible=children.filter(node=>!node.hidden);row.hidden=pref.hidden.includes(row.dataset.screenSection) || !visible.length;row.classList.toggle('aerp-single-widget',visible.length===1);});
    }
    return {get,control,apply};
};
