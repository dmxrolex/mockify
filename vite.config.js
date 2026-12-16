import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Chat captions read text with Tesseract. Its worker, engine and language data are served from our
// own origin: the app's Content-Security-Policy only runs our own scripts, and third-party CDNs are
// not reachable everywhere. Paths stay unhashed because Tesseract builds them from a folder.
const require=createRequire(import.meta.url);
const ocrFiles={
  'ocr/worker.min.js':'tesseract.js/dist/worker.min.js',
  ...Object.fromEntries(['lstm','simd-lstm','relaxedsimd-lstm'].map(build=>['ocr/tesseract-core-'+build+'.wasm.js','tesseract.js-core/tesseract-core-'+build+'.wasm.js'])),
  ...Object.fromEntries(['eng','rus'].map(lang=>['ocr/lang/'+lang+'.traineddata.gz','@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz'])),
};
const ocrAssets={
  name:'ocr-assets',
  configureServer(server){
    server.middlewares.use((request,response,next)=>{
      const path=request.url?.split('?')[0].replace(/^\//,'');
      if(!ocrFiles[path])return next();
      response.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':'application/octet-stream');
      response.end(readFileSync(require.resolve(ocrFiles[path])));
    });
  },
  generateBundle(){
    for(const [fileName,source] of Object.entries(ocrFiles))this.emitFile({type:'asset',fileName,source:readFileSync(require.resolve(source))});
  },
};

export default defineConfig({
  worker:{format:'es'},
  // Pre-bundling moves the polyfill away from its stylesheet; serve it in place in development.
  optimizeDeps:{exclude:['input-switch-polyfill']},
  plugins:[ocrAssets,{
    name:'bundle-switch-stylesheet',enforce:'pre',
    transform(code,id){
      if(id.replaceAll('\\','/').endsWith('/input-switch-polyfill/input-switch-polyfill.js'))return code.replace("import.meta.resolve('./input-switch-polyfill.css')","new URL('./input-switch-polyfill.css',import.meta.url).href");
    },
  }],
});
