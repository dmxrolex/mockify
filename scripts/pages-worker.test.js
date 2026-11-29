import test from 'node:test';
import assert from 'node:assert/strict';
import pages from '../pages-worker.js';
import {CONTENT_SECURITY_POLICY} from '../security-headers.js';

test('Pages front end: app files get the full security headers, /api goes to the backend',async()=>{
  const env={ASSETS:{fetch:async()=>new Response('<!doctype html>',{headers:{'content-type':'text/html'}})},APP:{fetch:async request=>new Response('api:'+new URL(request.url).pathname)}};
  const page=await pages.fetch(new Request('https://mockify.pages.dev/'),env);
  assert.equal(page.headers.get('content-security-policy'),CONTENT_SECURITY_POLICY);
  assert.match(page.headers.get('permissions-policy'),/camera=\(\)/);
  assert.ok(page.headers.get('strict-transport-security'));
  const api=await pages.fetch(new Request('https://mockify.pages.dev/api/config'),env);
  assert.equal(await api.text(),'api:/api/config');
  assert.equal(api.headers.get('content-security-policy'),null,'API responses pass through untouched');
});
