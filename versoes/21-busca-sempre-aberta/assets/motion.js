/* Native finite motion. Never retain old tenant data or defer an authorization failure. */
(() => {
const preference=matchMedia('(prefers-reduced-motion: reduce)'),active=new Set(),entered=new WeakSet(),byNode=new WeakMap(),visibility=new WeakMap();
const stop=()=>active.forEach(animation=>animation.cancel());
preference.addEventListener('change',event=>{if(event.matches)stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
const run=(node,frames,options={})=>{
    byNode.get(node)?.cancel();
    if(preference.matches||document.hidden||!node?.isConnected||!node.animate||active.size>=24)return null;
    const animation=node.animate(frames,{duration:240,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards',...options});
    active.add(animation);byNode.set(node,animation);
    animation.finished.catch(()=>{}).finally(()=>{active.delete(animation);if(byNode.get(node)===animation)byNode.delete(node);animation.cancel();});return animation;
};
window.AERP_MOTION={
    enabled:()=>!preference.matches&&!document.hidden,
    // Report the requested destination while a show/hide animation is in flight.
    targetVisible:node=>visibility.get(node)?.show??!node.hidden,
    stop,
    cancelTree(container){
        for(const animation of active){
            const target=animation.effect?.target;
            if(target&&container.contains(target))animation.cancel();
        }
    },
    popover(node){
        return run(node,[{opacity:.7,transform:'translate3d(0,-6px,0) scale(.986)'},{opacity:1,transform:'none'}],{duration:190});
    },
    page(container){
        if(!this.enabled())return;
        const view=container.dataset.motionPage||'';
        const previous=container.dataset.previousPage||'';
        if(previous===view){this.enter(container);return;}
        const hero=container.querySelector('.aerp-home-hero');
        if(hero){
            run(hero,[{opacity:.68,transform:'translate3d(0,7px,0)'},{opacity:1,transform:'none'}],{duration:245});
            this.stagger(container.querySelectorAll('.is-painel-shortcuts'),{step:48,duration:210});
        }else{
            // Animate a section or its immediate headings, keeping the navigation and focus in place.
            this.enter(container);
        }
    },
    stagger(nodes,{step=100,duration=340}={}){
        // Short sequences communicate order. Data and controls exist before motion starts.
        [...nodes].filter(node=>node.isConnected&&!node.closest('[hidden]')).slice(0,6).forEach((node,i)=>run(node,[{opacity:.67,transform:'translate3d(0,4px,0)'},{opacity:1,transform:'none'}],{duration,delay:Math.min(i*step,130),easing:'cubic-bezier(.2,.7,.3,1)'}));
    },
    appear(node,delay=0){
        if(node?.matches('.aerp-form-error,.aerp-unsaved-warning'))return run(node,[{opacity:0,transform:'translate3d(0,-3px,0)'},{opacity:1,transform:'none'}],{duration:180});
        if(node?.matches('.aerp-settings-body'))return run(node,[{opacity:0,transform:'translate3d(8px,0,0)'},{opacity:1,transform:'none'}],{duration:180});
        if(node?.matches('.aerp-fiscal-state'))return run(node,[{opacity:.4,transform:'scale(.985)'},{opacity:1,transform:'none'}],{duration:220});
        if(node?.matches('tr'))return run(node,[{opacity:.4},{opacity:1}],{duration:160,delay});
        if(node?.matches('dialog.is-avante-sheet'))return run(node,[{opacity:.62,transform:'translate3d(18px,0,0)'},{opacity:1,transform:'none'}],{duration:230});
        if(node?.matches('dialog'))return run(node,[{opacity:.63,transform:'translate3d(0,7px,0) scale(.987)'},{opacity:1,transform:'none'}],{duration:205});
        return run(node,[{opacity:.25},{opacity:1}],{duration:200,delay});
    },
    closeDialog(dialog,finish){
        dialog.dataset.closing='1';dialog.inert=true;dialog.classList.add('is-closing');
        const exit=dialog.matches('.is-avante-sheet')?'translate3d(18px,0,0)':'translate3d(0,5px,0) scale(.99)';
        const animation=run(dialog,[{opacity:1,transform:'none'},{opacity:0,transform:exit}],{duration:155});
        if(animation)animation.finished.catch(()=>{}).then(finish);else finish();
    },
    visible(node,show){
        const before=node.hidden?0:node.getBoundingClientRect().height,request={show};visibility.set(node,request);
        byNode.get(node)?.cancel();node.hidden=false;node.inert=!show;
        const style=getComputedStyle(node),full=node.getBoundingClientRect().height;
        const frames=show?[{height:before+'px',opacity:0,overflow:'clip'},{height:full+'px',opacity:1,overflow:'clip'}]:[{height:before+'px',opacity:1,overflow:'clip',paddingTop:style.paddingTop,paddingBottom:style.paddingBottom,marginTop:style.marginTop,marginBottom:style.marginBottom},{height:'0px',opacity:0,overflow:'clip',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px',marginBottom:'0px'}];
        const animation=run(node,frames,{duration:220});
        const finish=()=>{if(visibility.get(node)!==request)return;visibility.delete(node);node.hidden=!show;node.inert=false;};
        if(animation)animation.finished.catch(()=>{}).then(finish);else finish();
    },
    toggle(node){const show=!(visibility.get(node)?.show??!node.hidden);this.visible(node,show);return show;},
    observe(root){
        const selector='.aerp-async-result > .aerp-table-wrap,.aerp-async-result > .aerp-list-preview,.aerp-empty,.aerp-inline-controls,.aerp-payment-line,.aerp-form-error:not([hidden]),.aerp-editor-panel:not([hidden]),.aerp-unsaved-warning,.aerp-label-settings';
        const observer=new MutationObserver(records=>{
            const candidates=new Set();
            for(const record of records){
                if(record.type==='attributes'){if(record.target.matches(selector)&&!record.target.closest('[hidden]'))candidates.add(record.target);}
                else for(const node of record.addedNodes){if(node.nodeType!==1)continue;if(node.matches(selector))candidates.add(node);for(const child of node.querySelectorAll(selector)){candidates.add(child);if(candidates.size>=12)break;}}
                if(candidates.size>=12)break;
            }
            [...candidates].filter(node=>node.isConnected&&!node.closest('[hidden],.aerp-guide-overlay,.aerp-notifications')).slice(0,8).forEach((node,index)=>this.appear(node,Math.min(index*70,280)));
        });
        observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
        const intentions=new WeakMap();
        const toggle=event=>{
            const summary=event.target.closest('summary'),details=summary?.parentElement;
            if(event.target.closest('button,a,input,select,textarea'))return;
            if(!details?.matches('.aerp-dashboard-secondary,.aerp-nav-group,.aerp-cart-more,.aerp-pos-customer-more,.aerp-pos-client-extra,.aerp-payment-more,.aerp-user-menu,.aerp-company-menu,.aerp-nav-config,.aerp-finance-optional,.aerp-chart-data,.aerp-chart-options,.aerp-picker-more,.aerp-report-extra,.aerp-report-shortcuts,.aerp-assistant-guided')||event.defaultPrevented||event.button>0)return;
            if(!this.enabled())return;
            const contents=[...details.children].filter(child=>child!==summary),content=contents[0];if(!content)return;
            event.preventDefault();
            const show=!(intentions.get(details)?.show??details.open),before=details.getBoundingClientRect().height,request={show};
            if(!show&&contents.some(node=>node.contains(document.activeElement)))summary.focus();
            intentions.set(details,request);details.open=true;contents.forEach(node=>node.inert=!show);
            const after=show?details.getBoundingClientRect().height:summary.getBoundingClientRect().height;
            const floating=['absolute','fixed'].includes(getComputedStyle(content).position);
            const animation=floating?run(content,show?[{opacity:0,transform:'translateY(-6px) scale(.98)'},{opacity:1,transform:'none'}]:[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-4px) scale(.98)'}],{duration:180}):run(details,[{height:before+'px',overflow:'clip'},{height:after+'px',overflow:'clip'}],{duration:240});
            if(!floating){if(show)this.appear(content);else run(content,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-4px)'}],{duration:180});}
            // A command or navigation may close the menu during its opening animation.
            // Completing presentation must never reopen a menu closed by that action.
            const finish=()=>{if(intentions.get(details)!==request)return;intentions.delete(details);if(details.isConnected){if(!show||details.open)details.open=show;contents.forEach(node=>node.inert=false);}};
            if(animation)animation.finished.catch(()=>{}).then(finish);else finish();
        };
        root.addEventListener('click',toggle);
        return ()=>{observer.disconnect();root.removeEventListener('click',toggle);stop();};
    },
    reveal(container){
        const preference=matchMedia('(prefers-reduced-motion: reduce)'),active=new Set();let observer=null;
        const stop=()=>{observer?.disconnect();active.forEach(a=>a.cancel());active.clear();};
        const changed=event=>{if(event.matches)stop();};preference.addEventListener('change',changed);
        if(!preference.matches&&window.IntersectionObserver){
            observer=new IntersectionObserver(entries=>{
                entries.filter(entry=>entry.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top).forEach((entry,i)=>{
                    observer.unobserve(entry.target);if(preference.matches||document.hidden||!entry.target.isConnected||entry.target.closest('[hidden]'))return;
                    const frames=entry.target.matches('.aerp-finance-chart,.aerp-bp-dash-panel')?[{opacity:.25,transform:'translate3d(0,4px,0)'},{opacity:1,transform:'none'}]:[{opacity:.35},{opacity:1}];
                    const a=run(entry.target,frames,{duration:340,delay:Math.min(i*100,300)});
                    entry.target.querySelectorAll('.aerp-insights-rank-fill').forEach((bar,j)=>run(bar,[{transform:'scaleX(0)',transformOrigin:'left'},{transform:'scaleX(1)',transformOrigin:'left'}],{duration:650,delay:80+j*30}));const line=entry.target.querySelector('.aerp-dashboard-spark polyline');if(line){const length=line.getTotalLength();run(line,[{strokeDasharray:length,strokeDashoffset:length},{strokeDasharray:length,strokeDashoffset:0}],{duration:1000,delay:120});}
                    if(a){active.add(a);a.finished.catch(()=>{}).finally(()=>{active.delete(a);a.cancel();});}
                });
            },{threshold:.12});
            [...container.querySelectorAll('.aerp-bp-dash-card,.aerp-bp-dash-panel,.aerp-finance-chart,.aerp-finance-position,.aerp-finance-top-products')].filter(node=>!node.closest('[hidden]')).slice(0,30).forEach(node=>observer.observe(node));
        }
        return ()=>{stop();preference.removeEventListener('change',changed);};
    },
    enter(container){
        if(!this.enabled())return;
        const selector='.aerp-home-hero,.aerp-home-workspace,.aerp-sales-summary,.aerp-catalog-related,.aerp-catalog-card,.aerp-pos-operation-head,.aerp-pos-catalog,.aerp-cart,.aerp-report-heading,.aerp-report-filters,.aerp-report-library-tools,.aerp-report-template,.aerp-finance-workflows,.aerp-finance-chart,.aerp-finance-position,.aerp-loan-tile,.aerp-register-tile,.aerp-instrument-tile,.aerp-settings-card,.aerp-bank-toolbar,.aerp-bank-filters,.aerp-bank-metric,.aerp-bank-list,.aerp-recipes-heading,.aerp-recipes-filters,.aerp-recipes-page>.aerp-async-result,.aerp-list-view>.aerp-search-row,.aerp-list-view>.aerp-async-result';
        const page=container.dataset.motionPage||container.closest('[data-motion-page]')?.dataset.motionPage||'';
        const modes={dashboard:'up',products:'fade',recipes:'side',orders:'fade',quotes:'side',reports:'soft',report_analysis:'soft',settings:'side',financial_accounts:'up',loans:'up',properties:'side',company_cards:'soft',card_terminals:'soft',consortia:'side',bank_reconciliation:'fade',pdv:'fade'};
        const mode=modes[page]||'fade';
        const nodes=[...container.querySelectorAll(selector)].filter(node=>!node.closest('[hidden]')&&!entered.has(node));
        const parents=new Set(nodes);
        const targets=nodes.filter(node=>{
            for(let parent=node.parentElement;parent&&parent!==container;parent=parent.parentElement){
                if(parents.has(parent))return false;
            }
            return true;
        }).slice(0,6);
        if(!targets.length&&container.matches('main')&&container.firstElementChild&&!entered.has(container.firstElementChild))targets.push(container.firstElementChild);
        targets.forEach((node,i)=>{
            entered.add(node);
            const transform=mode==='up'?'translate3d(0,6px,0)':mode==='side'?'translate3d(7px,0,0)':mode==='soft'?'scale(.989)':'none';
            run(node,[{opacity:.66,transform},{opacity:1,transform:'none'}],{duration:215,delay:Math.min(i*32,112)});
        });
    },
    capture(container){const positions=new Map();if(this.enabled())container.querySelectorAll('[data-motion-key]').forEach((node,i)=>{if(i<30)positions.set(node.dataset.motionKey,node.getBoundingClientRect());});return positions;},
    reflow(container,positions){
        if(!this.enabled())return;
        [...container.querySelectorAll('[data-motion-key]')].slice(0,30).forEach(node=>{const before=positions.get(node.dataset.motionKey),after=node.getBoundingClientRect();const x=before?before.left-after.left:18,y=before?before.top-after.top:8;if(!before||Math.abs(x)>1||Math.abs(y)>1)run(node,[{opacity:before?1:0,transform:`translate3d(${x}px,${y}px,0)`},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:320,easing:'cubic-bezier(.22,1,.36,1)'});});
    }
};
})();
