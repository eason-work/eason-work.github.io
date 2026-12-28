(() => {
  'use strict';
// EASON shared sign-in. The only persistent value is an opaque, per-origin session handle.
function accounts(device, session, relay) {
  const key='eason.google.v1', identity='eason.site.device.v1';
  let frame, ready, started=false;
  const send=async(type,extra={})=>{
    if(!ready){
      frame=document.createElement('iframe');
      frame.hidden=true;
      frame.title='EASON 帳號驗證';
      ready=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>{window.removeEventListener('message',accept);reject(Error());},20000);
        function accept(e){
          if(e.origin!==relay||e.source!==frame.contentWindow||e.data?.type!=='google-ready')return;
          window.removeEventListener('message',accept);clearTimeout(timeout);resolve();
        }
        window.addEventListener('message',accept);
      });
      frame.src=relay+'/site/atlas/gate?bridge=1';
      document.body.append(frame);
    }
    await ready;
    return new Promise((resolve,reject)=>{
      const id=crypto.randomUUID();
      const timeout=setTimeout(()=>{window.removeEventListener('message',reply);reject(Error());},19000);
      function reply(e){
        if(e.origin!==relay||e.source!==frame.contentWindow||e.data?.type!==type||e.data.id!==id)return;
        window.removeEventListener('message',reply);clearTimeout(timeout);
        if(e.data.result)resolve(e.data.result);else reject(Error());
      }
      window.addEventListener('message',reply);
      frame.contentWindow.postMessage({type,id,device,session,...extra},relay);
    });
  };
  const button=(title,fn)=>{
    const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;return b;
  };
  function logout(){
    if(localStorage.getItem(key)!==device.slice(0,12)||document.getElementById('easonSignOut'))return;
    const b=button('登出',async()=>{
      b.disabled=true;
      try{await send('google-out');}
      catch{b.textContent='登出失敗，重試';b.disabled=false;return;}
      if(localStorage.getItem(identity)===device){
        localStorage.removeItem(identity);localStorage.removeItem(key);
      }
      location.reload();
    });
    b.id='easonSignOut';b.title='登出 EASON（兩站及所有裝置）';
    b.style.cssText='position:fixed;bottom:12px;right:12px;z-index:10000;width:auto;margin:0;padding:5px 10px;border-radius:8px;border:1px solid #7898;background:#163847;color:white;font:13px system-ui;cursor:pointer';
    document.body.append(b);
  }
  async function login(){
    if(started)return;
    started=true;
    const box=document.querySelector('main');
    box.removeAttribute('data-loading');
    const title=box.querySelector('h1'), detail=box.querySelector('p');
    title.textContent='登入 EASON';
    detail.textContent='使用已核准的 Google 帳號即可進入兩個網站。';
    box.querySelectorAll('button').forEach(el=>el.hidden=true);
    const row=document.createElement('div');row.style.marginTop='18px';box.append(row);
    const fail=()=>{detail.textContent='驗證未完成或已逾時，請重新登入。';row.replaceChildren(button('再試一次',()=>location.reload()));};
    try{
      // GSI verifies the HTTPS origin. Never send a page path or query to Google.
      document.querySelector('meta[name=referrer]').content='strict-origin';
      const {client,nonce}=await send('google-start');
      if(!client||!nonce)throw Error();
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=resolve;script.onerror=reject;
        script.src='https://accounts.google.com/gsi/client';
        document.head.append(script);
      });
      google.accounts.id.initialize({client_id:client,nonce,auto_select:false,callback:async({credential})=>{
        try{
          detail.textContent='正在核對帳號權限…';
          const result=await send('google-login',{nonce,credential});
          if(!/^[a-f0-9]{64}$/.test(result.device))throw Error();
          localStorage.setItem(identity,result.device);
          localStorage.setItem(key,result.device.slice(0,12));
          location.reload();
        }catch{fail();}
      }});
      google.accounts.id.renderButton(row,{theme:'outline',size:'large',locale:'zh_TW',text:'signin_with'});
    }catch{fail();}
  }
  window.addEventListener('storage',e=>{
    if(e.key===identity&&e.newValue!==device)location.reload();
  });
  return {login,logout};
}

  const origin='https://easonagents-share.pages.dev';
  const result=/^#work-result=([0-9a-f]{64}|unlinked|unavailable)$/.exec(location.hash)?.[1];
  if(result)history.replaceState(null,'',location.pathname);
  let account, checked=!!result, device, session;
  const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  function credential(storage,name) {
    let key=storage.getItem(name);
    if(!valid(key)){
      key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
      storage.setItem(name,key);
    }
    return key;
  }
  const frame=document.createElement('iframe');
  frame.hidden=true;
  frame.title='訪問驗證';
  const button=document.querySelector('button');
  const states={
    seen:['申請訪問','此處僅供核准訪問者使用。系統會記錄來訪時間、公網 IP 與瀏覽器類型。','申請訪問'],
    denied:['申請未獲核准','如仍需查閱，請重新申請。','重新申請'],
    pending:['等待核准','申請已送出。核准後兩站都能使用，這個頁面會自動開啟。'],
    expired:['訪問已到期','請重新申請本次訪問。','重新申請'],
    block:['無法訪問','目前無法訪問 EASON。'],
    storage:['瀏覽器無法儲存訪問權限','請允許此網站使用瀏覽器儲存空間，再重新整理。','重新整理'],
    busy:['申請次數過多','請稍後再試。','重新整理'],
    unavailable:['暫時無法連線','請稍後再試。','重新整理']
  };
  let timer,deadline,open=false,expected='ready';
  function show(status) {
    if(open){document.documentElement.style.visibility='hidden';location.reload();return;}
    clearTimeout(timer);
    if(status==='google')return account.login();
    if(account)account.logout();
    const [title,detail,action]=states[status]||states.unavailable;
    document.querySelector('h1').textContent=title;
    document.querySelector('p').textContent=detail;
    button.hidden=!action;
    button.textContent=action||'';
    button.onclick=()=>action==='重新整理'?location.reload():send('apply');
    if(['pending','new','seen','denied','expired','block'].includes(status)){
      timer=setTimeout(()=>send('status'),status==='pending'?5000:30000);
    }
  }
  function timeout(){
    expected=null;
    show('unavailable');
  }
  function send(type,code){
    clearTimeout(timer);clearTimeout(deadline);
    expected=type;button.hidden=true;
    const msg={type};
    if(type==='entry'){
      msg.device=device;msg.session=session;
      if(valid(code))msg.code=code;
      try{msg.migrate=localStorage.getItem('work.migrated.v1')!=='1';}catch{return show('storage');}
    }
    frame.contentWindow.postMessage(msg,origin);
    deadline=setTimeout(timeout,34000);
  }
  function loading(){
    document.querySelector('h1').textContent='正在載入工程圖譜';
    document.querySelector('p').textContent='已核准，正在下載工程資料。';
  }
  function render(files){
    const doc=new DOMParser().parseFromString(files['index.html'],'text/html');
    const url=(file,type)=>URL.createObjectURL(new Blob([files[file]],{type}));
    doc.querySelectorAll('script').forEach(el=>el.remove());
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=url('atlas.css','text/css');
    const icon=document.createElement('link');
    icon.rel='icon';icon.href=url('mark.svg','image/svg+xml');
    const js=document.createElement('script');
    const source=files['atlas.js'].replace('src="mark.svg"','src="'+icon.href+'"');
    js.src=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    js.onerror=()=>{document.body.textContent='載入失敗，請重新整理頁面。';};
    document.title=doc.title;
    document.head.append(css,icon);
    document.getElementById('lobby').remove();
    document.querySelector('main').remove();
    document.body.append(...doc.body.childNodes,js);
    open=true;
    account.logout();
  }
  window.addEventListener('message',event=>{
    const msg=event.data;
    if(event.origin!==origin||event.source!==frame.contentWindow||!msg||!expected)return;
    if(msg.type==='loading'&&expected==='entry'&&!open){loading();return;}
    if(msg.type!==expected)return;
    clearTimeout(deadline);
    expected=null;
    if(msg.type==='ready'){
      if(msg.bridge!==1)return show('unavailable');
      return send('entry',result);
    }
    if(msg.type==='entry'){
      if(['unavailable','busy','unlinked'].includes(msg.status))return show(msg.status);
      try{localStorage.setItem('work.migrated.v1','1');}catch{}
      if(['new','seen','pending'].includes(msg.status)&&!checked&&self===top&&valid(msg.challenge)){
        checked=true;
        return location.replace('https://eason-nno.github.io/work-auth.html#'+msg.challenge);
      }
    }
    if(!['once','allow'].includes(msg.status))return show(msg.status==='new'?'seen':msg.status);
    if(!open){
      if(msg.type!=='entry')return send('entry');
      if(!msg.files||!['index.html','atlas.js','atlas.css','mark.svg'].every(k=>typeof msg.files[k]==='string'))return show('unavailable');
      render(msg.files);
    }
    document.documentElement.style.visibility='';
    timer=setTimeout(()=>send('status'),30000);
  });
  window.addEventListener('pagehide',()=>{if(open)document.documentElement.style.visibility='hidden';});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  document.addEventListener('visibilitychange',()=>{if(open&&!document.hidden&&!expected)send('status')});
  async function init(){
    try{
      const create=()=>credential(localStorage,'eason.site.device.v1');
      device=navigator.locks?await navigator.locks.request('eason.site.identity',create):create();
      session=credential(sessionStorage,'eason.site.session.v1');
    }catch{show('storage');return;}
    account=accounts(device,session,origin);
    deadline=setTimeout(timeout,22000);
    frame.src=origin+'/site/atlas/gate?bridge=1';
    document.body.append(frame);
  }
  init();
})();
