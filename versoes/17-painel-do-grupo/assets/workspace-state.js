/* Temporary navigation hints. All reads and writes still authorize on the server. */
window.AERP_WORKSPACE_STATE=function(getSession){
    'use strict';
    const prefix='avante:work:1:',ttl=4*60*60*1000,ram=new Map();
    let identity='';
    const rules={
        account_id:v=>typeof v==='string'&&/^\d{1,15}$/.test(v),category_id:v=>typeof v==='string'&&/^\d{1,15}$/.test(v),cost_center_id:v=>typeof v==='string'&&/^\d{1,15}$/.test(v),
        from:v=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v),to:v=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v),
        direction:v=>['income','expense','all'].includes(v),status:v=>['active','archived','open','paid','partial','overdue','cancelled','all','pending','reviewed'].includes(v),
        basis:v=>['due','posted','competence'].includes(v),period:v=>['all','custom','month','1','7','30','90','next30','next90'].includes(v),
        page:v=>Number.isSafeInteger(v)&&v>=1&&v<=100000,scroll:v=>Number.isFinite(v)&&v>=0&&v<=10000000,
        scope:v=>['company','organization','shared'].includes(v),days:v=>['1','7','30','90','month','next30','next90','custom'].includes(v),
        type:v=>typeof v==='string'&&/^[a-z_]{1,48}$/.test(v),group:v=>typeof v==='string'&&/^[a-z_]{1,32}$/.test(v),view:v=>['detail','summary'].includes(v),group_by:v=>['category','center','history'].includes(v),include_transfers:v=>['0','1'].includes(v),
        groups:v=>Array.isArray(v)&&v.length<=20&&v.every(x=>Array.isArray(x)&&typeof x[0]==='string'&&/^[a-z_]{1,32}$/.test(x[0])&&typeof x[1]==='boolean')
    };
    const scope=()=>{
        const s=getSession();if(!s?.company?.id||!s?.user?.id||!/^([a-f0-9]{64})$/.test(s.navigation_scope||''))return '';
        return s.navigation_scope+':'+s.company.id+':';
    };
    const clean=value=>Object.fromEntries(Object.entries(value||{}).filter(([k,v])=>Object.hasOwn(rules,k)&&rules[k](v)));
    const transient=value=>Object.fromEntries(Object.entries(value||{}).filter(([k,v])=>Object.hasOwn(rules,k)?rules[k](v):k==='search'&&typeof v==='string'&&v.length<=120));
    function sweep(){try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(!k?.startsWith(prefix))continue;try{const item=JSON.parse(sessionStorage.getItem(k));if(!item||Date.now()-item.at>ttl||item.at>Date.now()+60000||!k.startsWith(prefix+identity))sessionStorage.removeItem(k);}catch{sessionStorage.removeItem(k);}}}catch{}}
    function bind(){const next=scope();if(identity!==next){ram.clear();identity=next;sweep();}}
    function get(view){bind();if(!identity||!/^[a-z_]{1,40}$/.test(view))return {};let data={};try{const item=JSON.parse(sessionStorage.getItem(prefix+identity+view));if(item&&Date.now()-item.at<=ttl&&item.at<=Date.now()+60000)data=clean(item.value);}catch{}const item=ram.get(view);return {...data,...(item&&Date.now()-item.at<=ttl?item.value:{})};}
    function set(view,value){bind();if(!identity||!/^[a-z_]{1,40}$/.test(view))return;const data=transient({...get(view),...value});ram.set(view,{at:Date.now(),value:data});try{sessionStorage.setItem(prefix+identity+view,JSON.stringify({at:Date.now(),value:clean(data)}));}catch{}}
    function clear(){try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k?.startsWith(prefix))sessionStorage.removeItem(k);}}catch{}ram.clear();identity='';}
    return {get,set,clear};
};
