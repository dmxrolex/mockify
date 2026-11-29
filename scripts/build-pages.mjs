import {writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
// pages-worker.js imports the shared security headers, so it is bundled into one file.
await build({entryPoints:[new URL('../pages-worker.js',import.meta.url).pathname],outfile:new URL('../dist/_worker.js',import.meta.url).pathname,bundle:true,format:'esm',platform:'neutral',minify:false,logLevel:'warning'});
await writeFile(new URL('../dist/_routes.json',import.meta.url),JSON.stringify({version:1,include:['/*'],exclude:['/assets/*','/bot/*','/font-licenses/*','/licenses/*']}));
