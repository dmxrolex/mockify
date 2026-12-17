import { defineConfig } from 'vite';

// Every build gets an id. The app compares it with /version.json to offer updates without reloading.
const build=Date.now().toString(36);

export default defineConfig({
  define:{__APP_BUILD__:JSON.stringify(build)},
  worker:{format:'es'},
  // Pre-bundling moves the polyfill away from its stylesheet; serve it in place in development.
  optimizeDeps:{exclude:['input-switch-polyfill']},
  plugins:[{
    name:'build-version',apply:'build',
    generateBundle(){this.emitFile({type:'asset',fileName:'version.json',source:JSON.stringify({build})});},
  },{
    name:'bundle-switch-stylesheet',enforce:'pre',
    transform(code,id){
      if(id.replaceAll('\\','/').endsWith('/input-switch-polyfill/input-switch-polyfill.js'))return code.replace("import.meta.resolve('./input-switch-polyfill.css')","new URL('./input-switch-polyfill.css',import.meta.url).href");
    },
  }],
});
