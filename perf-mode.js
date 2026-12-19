// Low-power mode for weak phones. Telegram for Android puts the device's performance class in
// the User-Agent ("… SDK 33; LOW)"); elsewhere, very little memory or few cores count as weak.
// It turns off the live blur behind glass panels and keeps the canvas at a lighter resolution.
export function telegramAndroidClass(ua=navigator.userAgent){
  const match=/Telegram-Android\/\S+ \([^)]*;\s*(LOW|AVERAGE|HIGH)\)/i.exec(ua);
  return match?match[1].toUpperCase():null;
}
export function isAndroidDevice(ua=navigator.userAgent){
  return /\bAndroid\b/i.test(ua)||/Telegram-Android\//i.test(ua);
}
export function lowPowerDevice(ua=navigator.userAgent,nav=navigator){
  const cls=telegramAndroidClass(ua);
  if(cls)return cls==='LOW';
  return (nav.deviceMemory>0&&nav.deviceMemory<=2)||(nav.hardwareConcurrency>0&&nav.hardwareConcurrency<=2);
}
// Android WebView on LOW and AVERAGE chipsets (e.g. MediaTek Helio / Mali-G57) shares one
// renderer/GPU process and has tight MediaCodec surface limits, so exports stay at 30 fps.
export function constrainedVideoDevice(ua=navigator.userAgent,nav=navigator){
  if(lowPowerDevice(ua,nav))return true;
  const cls=telegramAndroidClass(ua);
  if(cls)return cls!=='HIGH';
  return isAndroidDevice(ua)&&/;\s*wv\b/i.test(ua);
}
export const lowPower=typeof navigator!=='undefined'&&lowPowerDevice();
export const isAndroid=typeof navigator!=='undefined'&&isAndroidDevice();
export const constrainedVideo=typeof navigator!=='undefined'&&constrainedVideoDevice();
if(lowPower&&typeof document!=='undefined')document.documentElement.dataset.power='low';
