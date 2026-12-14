/* Presentation bindings are per user/company. Every command still goes through the ERP server. */
window.AERP_KEYBOARD=function(ui){
    'use strict';
    const {state,el}=ui;
    const label=action=>state.session?.preferences?.shortcuts?.[action]||'';
    const badge=action=>{const key=label(action);return el('kbd',{class:'aerp-shortcut-hint','data-aerp-shortcut':action,hidden:!key},key);};
    const matches=(action,event)=>{
        if(event.repeat||event.isComposing)return false;
        const key=label(action);if(!key)return false;
        if(key.startsWith('Shift+'))return event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key===key.slice(6);
        if(event.shiftKey)return false;
        if(key==='Ctrl+Enter')return event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.altKey;
        if(key.startsWith('Alt+'))return event.altKey&&!event.ctrlKey&&!event.metaKey&&(event.code==='Digit'+key.slice(4)||event.key===key.slice(4));
        return event.key===key&&!event.ctrlKey&&!event.metaKey&&!event.altKey;
    };
    function refresh(){document.querySelectorAll('[data-aerp-shortcut]').forEach(node=>{const key=label(node.dataset.aerpShortcut);node.textContent=key;node.hidden=!key;});document.querySelectorAll('[data-pdv-shortcut]').forEach(node=>{const key=label(node.dataset.pdvShortcut);node.hidden=!key;node.setAttribute('aria-label',(node.querySelector('span')?.textContent||'Atalho')+(key?' · '+key:''));});document.querySelectorAll('.aerp-pos-key-markers').forEach(node=>node.hidden=![...node.children].some(child=>!child.hidden));}
    return {label,badge,matches,refresh};
};
