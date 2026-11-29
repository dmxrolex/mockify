// TON Connect, loaded only when someone connects a wallet. Returns the wallet's raw address;
// the server turns it into the "UQ…" form it pays to.
let ui=null;
async function connector(botUsername){
  if(ui)return ui;
  const {TonConnectUI}=await import('@tonconnect/ui');
  ui=new TonConnectUI({manifestUrl:new URL('/tonconnect-manifest.json',location.origin).href});
  // After approving in a wallet, Telegram brings the person back into Mockify.
  ui.uiOptions={actionsConfiguration:{twaReturnUrl:`https://t.me/${botUsername||'Mockify_app'}?startapp=wallet`},language:document.documentElement.lang==='ru'?'ru':'en',uiPreferences:{theme:'DARK'}};
  return ui;
}

export async function connectWallet(botUsername){
  const tc=await connector(botUsername);
  await tc.connectionRestored;
  if(tc.account?.address)return tc.account.address;
  return new Promise((resolve,reject)=>{
    let settled=false;
    const stopStatus=tc.onStatusChange(wallet=>{if(wallet?.account?.address&&!settled){settled=true;stopStatus();stopModal?.();resolve(wallet.account.address);}});
    // Closing the wallet list without choosing a wallet ends the attempt quietly.
    const stopModal=tc.onModalStateChange?.(state=>{if(state.status==='closed'&&!settled){setTimeout(()=>{if(!settled){settled=true;stopStatus();stopModal?.();reject(Object.assign(Error('cancelled'),{cancelled:true}));}},400);}});
    tc.openModal().catch(error=>{if(!settled){settled=true;stopStatus();stopModal?.();reject(error);}});
  });
}
export async function disconnectWallet(botUsername){try{const tc=await connector(botUsername);await tc.connectionRestored;if(tc.connected)await tc.disconnect();}catch{}}
