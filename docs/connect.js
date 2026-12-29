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

  // Keep the album task's stable row, checkbox, and swap handlers while featuring its art.
  const knownArt={
    '4LH4d3cOWNNsVw41Gqt2kv':'https://cdn.mos.cms.futurecdn.net/r8ZkXfg2EE9RuQF2VngxfZ.jpg',
    '1weenld61qoidwYuZ1GESA':'https://www.dutchvinyl.com.au/cdn/shop/files/888751119215_k75mqZX_1200x1200.webp?v=1772106079',
    '6dVIqQ8qmQ5GBnJ9shOYGE':'https://cdn.mos.cms.futurecdn.net/GtpV5KskA2KgCvs6z5xWBK.jpg',
    '2OPcQNLP8DQVumD8kBRAH3':'https://img.apmcdn.org/59aeb265fd8eed4665a43bfbfa774960cad6871e/square/21f7f5-20251030-khruangbin-the-universe-smiles-upon-you-album-cover-1000.jpg'
  };
  const albumStyles=`
  .briefing-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:10px 14px;margin:26px 0 0;align-items:stretch}
  .briefing-grid h2{margin:0;align-self:center;text-transform:uppercase}
  .briefing-grid h2+ h2{text-align:center}
  .briefing-copy,.task.album-feature{min-width:0;background:white;border-radius:12px;margin:0}
  .briefing-copy{display:flex;flex-direction:column;justify-content:space-between;gap:18px;padding:18px}
  .briefing-copy p{margin:0;overflow-wrap:anywhere;line-height:1.45}
  .briefing-copy .daily-quote{font:italic clamp(18px,3vw,24px)/1.35 Georgia,serif;color:#18493d}
  .daily-quote a{color:inherit;text-decoration:none}
  .daily-quote cite{display:block;margin-top:8px;font:600 13px/1.4 system-ui}
  .briefing-copy p+p{border-top:1px solid #dce5dd;padding-top:12px;font-size:14px}
  .task.album-feature{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:minmax(100px,1fr) auto 44px;gap:6px 0;padding:10px 10px 2px;align-items:center;justify-items:center}
  .album-feature .album-cover{grid-column:1/-1;grid-row:1;position:relative;align-self:stretch;width:100%;display:grid;place-items:center;text-align:center;overflow:hidden;border-radius:8px}
  .task.album-feature .album-cover img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain;border-radius:0}
  .album-feature .art-fallback{font:12px/1.35 system-ui}
  .album-feature>span{grid-column:1/-1;grid-row:2;font:12px/1.35 system-ui;overflow-wrap:anywhere;text-align:center}
  .album-feature input{grid-column:1;grid-row:3;margin:0}
  .album-feature .swap{grid-column:2;grid-row:3;width:44px;margin:0}
  .album-feature:has(input:checked) .album-cover{opacity:.65}
  @media(max-width:540px){.briefing-grid{column-gap:8px}.briefing-grid h2{font-size:11px;letter-spacing:.55px}.briefing-copy{padding:12px;gap:12px}.task.album-feature{padding:6px 4px 1px;grid-template-rows:minmax(80px,1fr) auto 44px}.album-feature>span{font-size:11px}.briefing-copy p+p{font-size:13px}}
  `;
  function isSpotifyAlbum(a){return /^https:\/\/open\.spotify\.com\/album\/[A-Za-z0-9]+\/?(?:[?#].*)?$/.test(a.href)}
  function validImage(raw){try{const u=new URL(raw);return u.protocol==="https:"?u.href:null}catch{return null}}
  function imageLink(a){try{const u=new URL(a.href);return u.protocol==="https:"&&(/\.(png|jpe?g|webp|avif)$/i.test(u.pathname)||/^(i\.scdn\.co|i\.spotifycdn\.com|[a-z0-9-]+\.mzstatic\.com)$/i.test(u.hostname))}catch{return false}}
  function norm(s){return (s||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s*[\[(](?:\d{4}\s+)?(?:remaster(?:ed)?|deluxe|expanded|anniversary)[^\])]*[\])]\s*$/i,"").replace(/[^a-z0-9]/g,"")}
  async function jsonFetch(url){const c=new AbortController(),timer=setTimeout(()=>c.abort(),5500);try{const r=await fetch(url,{signal:c.signal,credentials:"omit",referrerPolicy:"no-referrer"});if(!r.ok)throw Error();return await r.json()}finally{clearTimeout(timer)}}
  function tryCover(cover,raw,label){
    return new Promise(resolve=>{
      const u=validImage(raw);if(!u||!cover.isConnected){resolve(false);return}
      const img=document.createElement("img");let done=false;
      const finish=ok=>{if(done)return;done=true;clearTimeout(timer);if(ok&&cover.isConnected){cover.replaceChildren(img);resolve(true)}else resolve(false)};
      const timer=setTimeout(()=>finish(false),6500);
      img.alt=label;img.referrerPolicy="no-referrer";img.decoding="async";
      img.onload=()=>finish(img.naturalWidth>0);img.onerror=()=>finish(false);img.src=u;
    });
  }
  async function fillCover(cover,spotify,albumId,title,artist,candidates){
    const label=title+(artist?" — "+artist:"")+" album cover";
    for(const src of [...new Set(candidates.filter(Boolean))]){if(await tryCover(cover,src,label))return;if(!cover.isConnected)return}
    if(!cover.isConnected)return;
    try{const info=await jsonFetch("https://open.spotify.com/oembed?url="+encodeURIComponent(spotify));if(await tryCover(cover,info.thumbnail_url,label))return}catch{}
    if(!cover.isConnected)return;
    if(title&&artist)try{
      const info=await jsonFetch("https://itunes.apple.com/search?media=music&entity=album&limit=12&term="+encodeURIComponent(title+" "+artist));
      const match=info.results?.find(x=>norm(x.collectionName)===norm(title)&&norm(x.artistName)===norm(artist));
      if(match&&await tryCover(cover,match.artworkUrl100,label))return;
    }catch{}
    if(cover.isConnected)cover.querySelector(".art-fallback").textContent="Open album in Spotify";
  }
  function decorateAlbum(card){
    const links=[...card.querySelectorAll("span a[href]")],spotify=links.find(isSpotifyAlbum);
    if(!spotify)return;
    const albumId=new URL(spotify.href).pathname.split("/")[2];
    const oldImage=card.querySelector("img")?.getAttribute("src");
    const coverMetadata=links.find(a=>a!==spotify&&imageLink(a));
    const coverSource=coverMetadata?.href;
    if(coverMetadata)coverMetadata.replaceWith(document.createTextNode(coverMetadata.textContent));
    card.querySelectorAll("img,.album-cover,.album-kicker,span .lifeLabel").forEach(n=>n.remove());
    const original=card.querySelector("input")?.getAttribute("aria-label")?.trim()||spotify.textContent;
    const parsed=original.match(/^Album:\s*(.+?)\s+[—–]\s+(.+?)\s*\((\d{4})\)/i);
    const title=parsed?.[1]||spotify.textContent.replace(/^Album:\s*/i,""),artist=parsed?.[2]||"";
    if(/^Album:\s*/i.test(spotify.textContent))spotify.textContent=spotify.textContent.replace(/^Album:\s*/i,"");
    const text=card.querySelector("span");if(text?.firstChild?.nodeType===Node.TEXT_NODE)text.firstChild.textContent=text.firstChild.textContent.replace(/^Album:\s*/i,"");
    card.classList.add("album-feature");
    const cover=document.createElement("a");cover.className="album-cover";cover.href=spotify.href;cover.target="_blank";cover.rel="noopener noreferrer";cover.setAttribute("aria-label","Listen to "+title+" on Spotify");
    const fallback=document.createElement("span");fallback.className="art-fallback";fallback.textContent="♫ Loading cover…";cover.append(fallback);
    card.prepend(cover);
    fillCover(cover,spotify.href,albumId,title,artist,[oldImage,coverSource,knownArt[albumId]]).catch(()=>{if(cover.isConnected&&cover.querySelector(".art-fallback"))cover.querySelector(".art-fallback").textContent="Open album in Spotify"});
  }
  function featureAlbum(){
    const heading=[...document.querySelectorAll("h2")].find(h=>h.textContent.trim()==="DAILY BRIEFING");
    const card=[...document.querySelectorAll(".task")].find(c=>[...c.querySelectorAll("a[href]")].some(isSpotifyAlbum));
    if(!heading||!card)return;
    const grid=document.createElement("div");grid.className="briefing-grid";
    const copy=document.createElement("div");copy.className="briefing-copy";
    let next=heading.nextElementSibling;
    while(next&&next.tagName!=="H2"){const node=next;next=next.nextElementSibling;if(node!==card)copy.append(node)}
    const albumHeading=document.createElement("h2");albumHeading.textContent="Album of the day";
    heading.before(grid);grid.append(heading,albumHeading,copy,card);
    const style=document.createElement("style");style.textContent=albumStyles;document.head.append(style);
    decorateAlbum(card);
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
      // Remove the fixed link bar; keep save/swap confirmations as a transient status.
      const footer=doc.body.querySelector("footer");
      const message=doc.body.querySelector("#msg")||doc.createElement("div");
      message.id="msg";
      message.setAttribute("role","status");
      message.setAttribute("aria-live","polite");
      message.setAttribute("aria-atomic","true");
      if(footer)footer.replaceWith(message);
      if(!message.isConnected)doc.body.append(message);
      for(const style of doc.head.querySelectorAll("style"))document.head.append(document.importNode(style,true));
      const chrome=document.createElement("style");
      chrome.textContent="body{padding-bottom:calc(28px + env(safe-area-inset-bottom))}#msg{position:fixed;z-index:10;bottom:calc(12px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);padding:10px 16px;border-radius:18px;background:#18493d;color:#fff;font:14px/1.4 system-ui;box-shadow:0 3px 14px #0003;text-align:center;pointer-events:none}#msg:empty{padding:0;background:transparent;box-shadow:none}@media print{#msg{display:none}}";
      document.head.append(chrome);
      const importNodes=[...doc.body.childNodes].map(n=>document.importNode(n,true));
      document.getElementById("loading").remove();
      document.body.append(...importNodes);
      const liveMessage=document.getElementById("msg");
      let messageTimer;
      new MutationObserver(()=>{
        clearTimeout(messageTimer);
        const value=liveMessage.textContent;
        if(!value||/^(Saving|Finding)/i.test(value))return;
        messageTimer=setTimeout(()=>{if(liveMessage.textContent===value)liveMessage.textContent=""},/could not|reload|uncheck|refresh/i.test(value)?9000:4500);
      }).observe(liveMessage,{childList:true,characterData:true,subtree:true});
      window.dailyAlbumRefresh=decorateAlbum;
      const intro=[...document.querySelectorAll("h2")].find(h=>h.textContent.trim()==="DAILY BRIEFING")?.nextElementSibling;
      if(intro?.matches("p")){
        if(/^Intention:/i.test(intro.textContent.trim()))intro.innerHTML='<a target="_blank" rel="noopener noreferrer" href="https://www.gutenberg.org/files/61338/61338-h/61338-h.htm">“When in doubt, tell the truth.”</a> — Mark Twain';
        if(/^[“"]/.test(intro.textContent.trim())){
          intro.classList.add("daily-quote");
          const tail=intro.lastChild;
          if(tail?.nodeType===3&&tail.textContent.includes(" — ")){
            const i=tail.textContent.lastIndexOf(" — "),cite=document.createElement("cite");
            cite.textContent=tail.textContent.slice(i+1);tail.textContent=tail.textContent.slice(0,i);intro.append(cite);
          }
        }
      }
      try{featureAlbum()}catch(e){console.warn("Album layout unavailable")}
      window.google={script:{get run(){return runner()}}};
      const js=document.createElement("script");js.src="./daily.js?v=5";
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