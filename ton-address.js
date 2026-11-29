// TON addresses: TON Connect hands us the raw form "0:<64 hex>"; people and wallets read the
// user-friendly form (48 base64url characters with a CRC). Payouts always go to the
// non-bounceable "UQ…" form, which is what wallets show for a personal wallet.
function crc16(bytes){
  let crc=0;
  for(const byte of bytes){crc^=byte<<8;for(let i=0;i<8;i++)crc=crc&0x8000?((crc<<1)^0x1021)&0xffff:(crc<<1)&0xffff;}
  return crc;
}
const toBase64Url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_');
function fromBase64(text){try{return Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),char=>char.charCodeAt(0));}catch{return null;}}

function friendly(workchain,hash){
  const body=new Uint8Array(34);body[0]=0x51;body[1]=workchain&0xff;body.set(hash,2);
  const crc=crc16(body),full=new Uint8Array(36);full.set(body);full[34]=crc>>8;full[35]=crc&0xff;
  return toBase64Url(full);
}

// Any mainnet address (raw or friendly) → its non-bounceable friendly form; null if invalid.
export function normalizeTonAddress(input){
  const text=String(input??'').trim();
  const raw=/^(-1|0):([0-9a-fA-F]{64})$/.exec(text);
  if(raw)return friendly(Number(raw[1]),Uint8Array.from(raw[2].match(/../g),hex=>parseInt(hex,16)));
  if(!/^[A-Za-z0-9_+/-]{48}$/.test(text))return null;
  const bytes=fromBase64(text);if(!bytes||bytes.length!==36)return null;
  if(crc16(bytes.subarray(0,34))!==(bytes[34]<<8|bytes[35]))return null;
  const tag=bytes[0];if(tag&0x80)return null;// testnet
  if((tag&0x7f)!==0x11&&(tag&0x7f)!==0x51)return null;
  const workchain=bytes[1]===0xff?-1:bytes[1];if(workchain!==0&&workchain!==-1)return null;
  return friendly(workchain,bytes.subarray(2,34));
}
export const shortAddress=address=>address?address.slice(0,4)+'…'+address.slice(-4):'';
