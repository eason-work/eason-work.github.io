(() => {
  'use strict';
  const origin='https://easonagents-share.pages.dev';
  const result=/^#work-result=([0-9a-f]{64}|unlinked|unavailable)$/.exec(location.hash)?.[1];
  if(result)history.replaceState(null,'',location.pathname);
  let checked=!!result, device, session;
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
    seen:['申請訪問','此處僅供核准裝置使用。系統會記錄來訪時間、公網 IP 與瀏覽器類型。','申請訪問'],
    denied:['申請未獲核准','如仍需查閱，請重新申請。','重新申請'],
    pending:['等待核准','申請已送出。管理者核准後，這個頁面會自動開啟。'],
    expired:['訪問已到期','請重新申請本次訪問。','重新申請'],
    block:['無法訪問','這個裝置目前未獲准訪問。'],
    storage:['瀏覽器無法儲存訪問權限','請允許此網站使用瀏覽器儲存空間，再重新整理。','重新整理'],
    busy:['申請次數過多','請稍後再試。','重新整理'],
    unavailable:['暫時無法連線','請稍後再試。','重新整理']
  };
  let timer,deadline,open=false,expected='ready';
  function show(status) {
    if(open){document.documentElement.style.visibility='hidden';location.reload();return;}
    clearTimeout(timer);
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
    document.querySelector('p').textContent='裝置已核准，正在下載工程資料。';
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
    deadline=setTimeout(timeout,22000);
    frame.src=origin+'/site/atlas/gate?bridge=1';
    document.body.append(frame);
  }
  init();
})();
