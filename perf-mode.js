// Low-power mode for weak phones. Telegram for Android puts the device's performance class in
// the User-Agent ("… SDK 33; LOW)"); elsewhere, very little memory or few cores count as weak.
// It turns off the live blur behind glass panels and keeps the canvas at a lighter resolution.
export function lowPowerDevice(ua=navigator.userAgent,nav=navigator){
  const telegram=/Telegram-Android\/\S+ \([^)]*;\s*(LOW|AVERAGE|HIGH)\)/i.exec(ua);
  if(telegram)return telegram[1].toUpperCase()==='LOW';
  return (nav.deviceMemory>0&&nav.deviceMemory<=2)||(nav.hardwareConcurrency>0&&nav.hardwareConcurrency<=2);
}
export const lowPower=typeof navigator!=='undefined'&&lowPowerDevice();
if(lowPower&&typeof document!=='undefined')document.documentElement.dataset.power='low';
