import {copyFile,writeFile} from 'node:fs/promises';
await copyFile(new URL('../pages-worker.js',import.meta.url),new URL('../dist/_worker.js',import.meta.url));
await writeFile(new URL('../dist/_routes.json',import.meta.url),JSON.stringify({version:1,include:['/*'],exclude:['/assets/*','/bot/*','/font-licenses/*','/licenses/*']}));
