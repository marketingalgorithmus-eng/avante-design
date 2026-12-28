/* PDF input is local-only; PHP accepts only bounded reencoded raster pages. */
window.AERP_PDF_UPLOAD=async function(file,assets,progress){
    'use strict';
    if(file.size<12||file.size>5*1024*1024)throw new Error('Use um PDF de até 5 MB.');
    const base=new URL(assets,location.href);if(base.origin!==location.origin)throw new Error('Preparação indisponível.');
    const pdfjs=await import(new URL('vendor/pdfjs/pdf.min.mjs',base).href);
    const worker=new Worker(new URL('vendor/pdfjs/pdf.worker.min.mjs',base),{type:'module'});
    const isolated=new pdfjs.PDFWorker({port:worker});
    const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),worker:isolated,
        isEvalSupported:false,enableScripting:false,enableXfa:false,useWasm:false,disableFontFace:true,useSystemFonts:true,
        useWorkerFetch:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,
        disableAutoFetch:true,disableStream:true,disableRange:true,stopAtErrors:true,maxImageSize:12000000,verbosity:0});
    task.onPassword=()=>task.destroy();
    let timer,deadline=false;const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{deadline=true;worker.terminate();reject(new Error('O documento demorou para ser preparado. Divida-o em arquivos menores.'));},45000);});
    try{return await Promise.race([timeout,(async()=>{
        const doc=await task.promise;if(doc.numPages<1||doc.numPages>10)throw new Error('Use um PDF aberto com até 10 páginas.');
        const pages=[];let total=0;
        for(let index=1;index<=doc.numPages;index++){
            if(deadline)throw new Error('Preparação interrompida.');progress('Preparando página '+index+' de '+doc.numPages+'…');
            const page=await doc.getPage(index),original=page.getViewport({scale:1});
            if(!Number.isFinite(original.width)||!Number.isFinite(original.height)||original.width<=0||original.height<=0)throw new Error('Página inválida.');
            const scale=Math.min(1.8,2000/Math.max(original.width,original.height));const view=page.getViewport({scale});
            const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
            try{await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view,annotationMode:pdfjs.AnnotationMode.DISABLE,background:'rgb(255,255,255)'}).promise;
                const value=canvas.toDataURL('image/jpeg',.86).split(',')[1];total+=value.length;
                if(value.length>2700000||total>4200000)throw new Error('Divida o PDF para manter a qualidade das páginas.');pages.push(value);
            }finally{canvas.width=canvas.height=0;page.cleanup();}
        }
        progress('Validando e guardando a cópia visual…');
        return btoa(JSON.stringify({format:'aerp-raster-pdf-v1',pages}));
    })()]);}catch(error){if(deadline)throw error;throw new Error(error.message?.includes('Divida')?error.message:'Não foi possível preparar o PDF. Use um documento aberto com até 10 páginas.');}
    finally{clearTimeout(timer);await Promise.resolve(task.destroy()).catch(()=>{});await Promise.resolve(isolated.destroy()).catch(()=>{});worker.terminate();}
};
