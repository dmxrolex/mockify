// Response headers for the app's pages, shared by the backend Worker and the Pages front end so
// the two can't drift apart. Only our own bundles and Telegram's SDK may run scripts (plus
// WebAssembly for the encoders); images, media and API calls stay open enough for Telegram
// avatars, TON Connect wallets and blob: previews.
export const CONTENT_SECURITY_POLICY=[
  "default-src 'self'","script-src 'self' https://telegram.org 'wasm-unsafe-eval'","worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'","img-src 'self' data: blob: https:","media-src 'self' data: blob:","font-src 'self' data:",
  "connect-src 'self' https: data: blob:","frame-src https:","object-src 'none'","base-uri 'none'","form-action 'none'",
  "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
].join('; ');
export function withSecurityHeaders(response){
  const headers=new Headers(response.headers);
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('Referrer-Policy','strict-origin-when-cross-origin');
  headers.set('Content-Security-Policy',CONTENT_SECURITY_POLICY);
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  headers.set('Strict-Transport-Security','max-age=31536000');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
