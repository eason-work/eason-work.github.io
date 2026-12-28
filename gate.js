(() => {
  'use strict';
  const origin='https://easonagents-share.pages.dev';
  const result=/^#work-result=([0-9a-f]{64}|unlinked|unavailable)$/.exec(location.hash)?.[1];
  if(result)history.replaceState(null,'',location.pathname);
  let checked=!!result;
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
    cookies:['無法保存裝置驗證','請允許此網站使用分區 Cookie，或以新版 Edge、Chrome 開啟。','重新整理'],
    busy:['申請次數過多','請稍後再試。','重新整理'],
    unavailable:['暫時無法連線','請稍後再試。','重新整理']
  };
  let timer,deadline,open=false,expected='ready';
  function show(status) {
    if(open){location.reload();return;}
    const [title,detail,action]=states[status]||states.unavailable;
    document.querySelector('h1').textContent=title;
    document.querySelector('p').textContent=detail;
    button.hidden=!action;
    button.textContent=action||'';
    button.onclick=()=>action==='重新整理'?location.reload():send('apply');
    if(status==='pending')timer=setTimeout(()=>send('status'),5000);
  }
  function send(type){
    clearTimeout(timer);clearTimeout(deadline);
    expected=type;button.hidden=true;
    frame.contentWindow.postMessage(type==='link'?{type,code:result}:type,origin);
    deadline=setTimeout(()=>show('unavailable'),22000);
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
    if(event.origin!==origin||event.source!==frame.contentWindow||!msg||msg.type!==expected)return;
    clearTimeout(deadline);
    expected=null;
    if(msg.type==='ready')return send(result?.length===64?'link':'visit');
    if(msg.type==='link'){
      if(msg.status!=='allow')return show('unavailable');
      return send('visit');
    }
    if(msg.type==='visit'&&['new','seen','pending'].includes(msg.status)){
      if(result==='unavailable')return show('unavailable');
      if(!checked&&self===top&&typeof msg.challenge==='string'&&/^[a-f0-9]{64}$/.test(msg.challenge)){
        checked=true;
        return location.replace('https://eason-nno.github.io/work-auth.html#'+msg.challenge);
      }
    }
    if(!['once','allow'].includes(msg.status))return show(msg.status==='new'?'seen':msg.status);
    if(!open){
      if(msg.type!=='read')return send('read');
      if(!msg.files)return show('unavailable');
      render(msg.files);
    }
    timer=setTimeout(()=>send('status'),60000);
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  document.addEventListener('visibilitychange',()=>{if(open&&!document.hidden&&!expected)send('status')});
  deadline=setTimeout(()=>show('unavailable'),22000);
  frame.src=origin+'/site/atlas/gate';
  document.body.append(frame);
})();
