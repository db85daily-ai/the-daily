"use strict";
(() => {
  const KEY="daily.backend.v1", ORIGIN="https://script.google.com";
  const status=document.getElementById("status"), setup=document.getElementById("setup"), input=document.getElementById("backend");
  const channel=crypto.randomUUID(), protocol="daily-bridge-v1";
  let source=null, sourceOrigin=null, timer, backend, frame;
  const pending=new Map();
  function valid(raw) {
    try { const u=new URL(raw); return u.origin===ORIGIN && /^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(u.pathname) ? u.origin+u.pathname.replace(/\/$/,"") : null; }
    catch { return null; }
  }
  function readSaved(){try{return localStorage.getItem(KEY)}catch{return null}}
  function setSaved(u){try{localStorage.setItem(KEY,u)}catch{}}
  function failed(message) {status.textContent=message;setup.hidden=false; if(backend)input.value=backend;}
  function rpc(method,args=[]){
    return new Promise((resolve,reject)=>{
      if(!source){reject(new Error("Not connected"));return}
      const id=crypto.randomUUID();
      const timeout=setTimeout(()=>{pending.delete(id);reject(new Error("Timed out"))},45000);
      pending.set(id,{resolve,reject,timeout});
      source.postMessage({type:protocol,channel,id,method,args},sourceOrigin);
    });
  }
  function runner(success=()=>{},failure=()=>{}){
    const r={withSuccessHandler:fn=>runner(fn,failure),withFailureHandler:fn=>runner(success,fn)};
    for(const name of ["saveTask","refreshTask","saveCanto","saveFeedback"]){
      r[name]=(...args)=>rpc(name,args).then(success,failure);
    }
    return r;
  }
  async function mount(){
    try {
      const html=await rpc("getDailyPage");
      if(typeof html!=="string")throw new Error();
      const doc=new DOMParser().parseFromString(html,"text/html");
      if(!doc.body.querySelector("header .mast")||!doc.body.querySelector("#edition"))throw new Error();
      for(const node of doc.querySelectorAll("script,iframe,object,embed,meta[http-equiv],base"))node.remove();
      for(const node of doc.querySelectorAll("*")){
        for(const attr of [...node.attributes])if(/^on/i.test(attr.name)||((attr.name==="href"||attr.name==="src")&&!/^https:\/\//i.test(attr.value)&&!/^(#|data:image\/)/i.test(attr.value)))node.removeAttribute(attr.name);
      }
      for(const style of doc.head.querySelectorAll("style"))document.head.append(document.importNode(style,true));
      const importNodes=[...doc.body.childNodes].map(n=>document.importNode(n,true));
      document.getElementById("loading").remove();
      document.body.append(...importNodes);
      window.google={script:{get run(){return runner()}}};
      const js=document.createElement("script");js.src="./daily.js";
      js.onerror=()=>{const notice=document.createElement("p");notice.textContent="Could not load interactive controls. Reload to try again.";document.body.prepend(notice)};
      document.body.append(js);
    } catch(e){failed("Could not load today's edition. Check the app link and reconnect.");}
  }
  window.addEventListener("message",e=>{
    const m=e.data;
    if(!m||m.type!==protocol||m.channel!==channel) return;
    if(!/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(e.origin))return;
    if(m.ready&&!source){
      // A random channel is sent only to the selected backend iframe.
      source=e.source;sourceOrigin=e.origin;clearTimeout(timer);mount();return;
    }
    if(e.source!==source||e.origin!==sourceOrigin)return;
    const p=pending.get(m.id);if(!p)return;
    pending.delete(m.id);clearTimeout(p.timeout);
    if(m.ok)p.resolve(m.value);else p.reject(new Error("Daily request failed"));
  });
  function connect(raw){
    const u=valid(raw);if(!u){failed("Enter the deployed Google Apps Script URL ending in /exec.");return}
    backend=u;setSaved(u);source=null;
    status.textContent="Connecting to The Daily…";setup.hidden=true;
    if(frame)frame.remove();
    frame=document.createElement("iframe");frame.title="Daily data connection";frame.setAttribute("aria-hidden","true");frame.tabIndex=-1;
    frame.style.cssText="position:absolute;width:1px;height:1px;left:-10000px;border:0;pointer-events:none;";
    frame.src=backend+"?bridge="+encodeURIComponent(channel);document.body.append(frame);
    clearTimeout(timer);timer=setTimeout(()=>failed("Could not connect. Confirm that you have the current deployed app link, then retry."),45000);
  }
  setup.addEventListener("submit",e=>{e.preventDefault();connect(input.value.trim())});
  let fresh=null;try{fresh=valid(decodeURIComponent(location.hash.slice(1)))}catch{}const saved=valid(readSaved());
  if(fresh||saved)connect(fresh||saved);else failed("Connect your Daily app using its existing Google Apps Script link.");
})();