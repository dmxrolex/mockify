// Pages front end: the app's files with the shared security headers; /api/* goes to the backend
// Worker through the APP service binding. Bundled into dist/_worker.js by scripts/build-pages.mjs.
import {withSecurityHeaders} from './security-headers.js';
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname.startsWith('/api/'))return env.APP.fetch(request);
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};
