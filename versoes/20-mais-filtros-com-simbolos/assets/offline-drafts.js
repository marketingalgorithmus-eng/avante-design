/* Encrypted drafts only. No catalog, customer, payment or authorization is persisted. */
window.AERP_OFFLINE_DRAFTS = function (ui) {
    'use strict';
    const {state,api,changed=()=>{}}=ui;
    const DB = 'aerp-pdv-drafts-v1', STORE = 'drafts', LIMIT = 20;
    let database = null, context = null, key = null, generation = 0, preparing = null, syncing = false;
    const encode = new TextEncoder(), decode = new TextDecoder();
    const now = () => Math.floor(Date.now()/1000);
    const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
    const base64 = value => btoa(String.fromCharCode(...new Uint8Array(value)));
    const aad = row => encode.encode(['aerp.draft.v1', row.scope, row.id, row.created, row.expires].join('|'));
    function open() {
        if(database)return Promise.resolve(database);
        return new Promise((resolve,reject)=>{
            const request=indexedDB.open(DB,1);
            request.onupgradeneeded=()=>{const store=request.result.createObjectStore(STORE,{keyPath:'id'});store.createIndex('scope','scope');};
            request.onerror=()=>reject(new Error('Não foi possível abrir os rascunhos deste aparelho.'));
            request.onblocked=()=>reject(new Error('Feche outras abas do PDV para preparar os rascunhos.'));
            request.onsuccess=()=>{database=request.result;database.onversionchange=()=>{database?.close();database=null;};resolve(database);};
        });
    }
    async function transaction(mode, operation) {
        const db=await open();
        return new Promise((resolve,reject)=>{
            const tx=db.transaction(STORE,mode);let result,failure=null;
            tx.oncomplete=()=>resolve(result);
            tx.onerror=tx.onabort=()=>reject(failure||new Error('Não foi possível guardar a alteração dos rascunhos.'));
            operation(tx.objectStore(STORE),value=>{result=value;},tx,error=>{failure=error;});
        });
    }
    async function expired() {
        return transaction('readwrite',store=>{const cursor=store.openCursor();cursor.onsuccess=()=>{const current=cursor.result;if(!current)return;if(!Number.isInteger(current.value.expires)||current.value.expires<=now())current.delete();current.continue();};});
    }
    async function records() {
        if(!context)return [];
        const scope=context.scope;
        const rows=await transaction('readonly',(store,done)=>{const read=store.index('scope').getAll(scope);read.onsuccess=()=>done(read.result);});
        return rows.filter(row=>row.expires>now()).sort((a,b)=>a.created-b.created);
    }
    function ready() { return Boolean(key && context && context.expires_at>now()); }
    async function prepare() {
        if(ready())return;
        if(preparing)return preparing;
        const current=generation, company=state.session?.company?.id, user=state.session?.user?.id;
        if(!window.crypto?.subtle||!window.indexedDB)throw new Error('Este navegador não suporta rascunhos protegidos.');
        const task=(async()=>{
            const response=await api('pos/drafts/context');
            if(current!==generation||company!==state.session?.company?.id||user!==state.session?.user?.id)throw new Error('O acesso mudou. Atualize o PDV.');
            if(!/^[a-f0-9]{64}$/.test(response.scope)||!Number.isInteger(response.expires_at)||response.expires_at<=now()||bytes(response.key).length!==32)throw new Error('Não foi possível preparar os rascunhos.');
            const imported=await crypto.subtle.importKey('raw',bytes(response.key),{name:'AES-GCM'},false,['encrypt','decrypt']);
            if(current!==generation)throw new Error('O acesso mudou. Atualize o PDV.');
            context={scope:response.scope,expires_at:response.expires_at};key=imported;
            await expired();if(current!==generation)return;changed();
        })();
        preparing=task;
        try {await task;} catch(error){if(current===generation){key=null;context=null;}throw error;} finally {if(preparing===task)preparing=null;}
    }
    function validate(payload) {
        if(!payload||Array.isArray(payload)||Object.keys(payload).sort().join(',')!=='customer_id,discount_cents,items,name'||payload.customer_id!==0||!/^Rascunho · \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(payload.name)||!Number.isInteger(payload.discount_cents)||payload.discount_cents<0||payload.discount_cents>2147483647)throw new Error('Rascunho inválido.');
        if(!Array.isArray(payload.items)||!payload.items.length||payload.items.length>100||new Set(payload.items.map(item=>item.product_id)).size!==payload.items.length)throw new Error('Informe de 1 a 100 produtos diferentes.');
        payload.items.forEach(item=>{if(!item||!['product_id,quantity','preset_key,product_id,quantity'].includes(Object.keys(item).sort().join(','))||('preset_key' in item&&!/^[a-f0-9]{16}$/.test(item.preset_key))||!Number.isSafeInteger(item.product_id)||item.product_id<1||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>10000)throw new Error('Quantidade ou produto inválido no rascunho.');});
        return payload;
    }
    async function save(cart,discount=0,replace=null) {
        if(!ready())throw new Error('Conecte o PDV uma vez para preparar os rascunhos protegidos.');
        const current=generation,scope=context.scope,secret=key;
        const clock=new Date(),pad=value=>String(value).padStart(2,'0');
        const localDate=[clock.getFullYear(),pad(clock.getMonth()+1),pad(clock.getDate())].join('-')+' '+pad(clock.getHours())+':'+pad(clock.getMinutes());
        const payload=validate({name:'Rascunho · '+localDate,customer_id:0,discount_cents:discount,items:cart.map(line=>({product_id:Number(line.product.id),quantity:line.quantity,...(line.presetKey?{preset_key:line.presetKey}:{})}))});
        const row={id:crypto.randomUUID(),scope,created:now(),expires:Math.min(context.expires_at,now()+86400),iv:base64(crypto.getRandomValues(new Uint8Array(12)))};
        row.cipher=base64(await crypto.subtle.encrypt({name:'AES-GCM',iv:bytes(row.iv),additionalData:aad(row)},secret,encode.encode(JSON.stringify(payload))));
        if(current!==generation||scope!==context?.scope)throw new Error('O acesso mudou. O rascunho não foi guardado.');
        await transaction('readwrite',(store,done,tx,fail)=>{const prior=replace?store.get(replace):null;const count=store.index('scope').count(scope);count.onsuccess=()=>{const previous=prior?.result;if(previous&&previous.scope!==scope){fail(new Error('Rascunho indisponível.'));tx.abort();return;}const replacing=previous&&!previous.attempted;if(count.result-(replacing?1:0)>=LIMIT){fail(new Error('Há 20 rascunhos neste aparelho. Envie ou retome um antes de guardar outro.'));tx.abort();return;}if(replacing)store.delete(replace);store.add(row);done(row.id);};});
        changed();return row.id;
    }
    async function list() {
        if(!ready())return [];
        const current=generation,secret=key,rows=await records();
        if(rows.length>LIMIT)throw new Error('O limite de rascunhos foi excedido.');
        const result=[];
        for(const row of rows){
            if(current!==generation)return [];
            try {
                if(!/^[a-f0-9-]{36}$/.test(row.id)||!Number.isInteger(row.created)||!Number.isInteger(row.expires)||row.expires-row.created>86400||row.created>now()+60||typeof row.cipher!=='string'||row.cipher.length>65536||bytes(row.iv).length!==12)throw new Error();
                const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(row.iv),additionalData:aad(row)},secret,bytes(row.cipher));
                if(current!==generation)return [];
                result.push({id:row.id,payload:validate(JSON.parse(decode.decode(plain))),created:row.created});
            }catch(_){result.push({id:row.id,invalid:true,created:row.created});}
        }
        return result;
    }
    async function remove(id) {
        if(!context)return;
        const scope=context.scope;
        await transaction('readwrite',store=>{const read=store.get(id);read.onsuccess=()=>{if(read.result?.scope===scope)store.delete(id);};});changed();
    }
    async function sync() {
        if(syncing)throw new Error('Aguarde a sincronização em andamento.');
        await prepare();const current=generation;
        syncing=true;changed();const result={sent:0,failures:[],sent_ids:[]};
        try {
            for(const draft of await list()){
                if(current!==generation)break;
                if(draft.invalid){result.failures.push({id:draft.id,message:'Rascunho danificado. Descarte e refaça.'});continue;}
                try {
                    // The same key survives reload, response loss and deletion failure. No sale is posted.
                    const present=await transaction('readwrite',(store,done)=>{const read=store.get(draft.id);read.onsuccess=()=>{const own=read.result?.scope===context?.scope;if(own)store.put({...read.result,attempted:true});done(own);};});
                    if(current!==generation)break;if(!present)continue;
                    await api('held-carts','POST',draft.payload,false,{idempotencyKey:draft.id});
                    if(current!==generation)break;
                    await remove(draft.id);result.sent++;result.sent_ids.push(draft.id);
                }catch(error){
                    result.failures.push({id:draft.id,message:error.message});
                    if(error.retryable||error.status===401||error.status===403||current!==generation)break;
                }
            }
            return result;
        }finally{syncing=false;changed();}
    }
    async function clear(purge=false) {
        const scope=context?.scope;++generation;key=null;context=null;preparing=null;
        if(purge&&scope)await transaction('readwrite',store=>{const read=store.index('scope').openCursor(scope);read.onsuccess=()=>{const row=read.result;if(row){row.delete();row.continue();}};});
        database?.close();database=null;changed();
    }
    return {prepare,ready,save,list,remove,sync,clear,isSyncing:()=>syncing};
};
