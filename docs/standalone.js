"use strict";
window.dailySheets=function(){
 const $=id=>document.getElementById(id),configKey='daily.sheets.config.v1',scope='https://www.googleapis.com/auth/spreadsheets',baseStatus=$('sheetStatus');
 const webClient='655655596216-12aocko6lfvl307549udukvsv7imosef.apps.googleusercontent.com';
 let config=null,token='',expiry=0,busy=false,ready=false,auth=null;
 try{config=JSON.parse(localStorage.getItem(configKey))}catch{}
 let status=baseStatus,submit=$('saveFeedback'),notes=$('notes');
 const drafts={};let kind='feedback';
 function select(kindName){
  kind=kindName;
  const food=kind==='food';
  submit=$(food?'saveFood':'saveFeedback');notes=$(food?'food':'notes');status=food?$('foodStatus'):baseStatus;
  if(kind==='movies'){submit=$('movieSync');status=$('movieStatus')}
  if(kind==='dante'){submit=$('dcSync');status=$('dcStatus')}
  if(kind==='tasks'){submit=$('taskSync');status=$('taskStatus')}
  $('sheetFields').style.gridColumn='1/-1';
  if(!busy)(kind==='movies'?submit.parentElement:kind==='dante'?$('dcStatus'):kind==='tasks'?$('taskStatus'):submit).before($('sheetFields'))
 }
 let draft=null,sending=false;
 function report(t){
  status.textContent=t;status.hidden=!t;
  submit.textContent=kind==='dante'?(busy?'…':'↻ Sync'):kind==='movies'?(busy?'…':'↻ Movies'):kind==='tasks'?(busy?'…':'↻ Tasks'):busy&&sending?'Saving…':kind==='food'?'Save entry':'Save feedback';
  for(const b of document.querySelectorAll('#dc button,#dc input,#dc select,#todos button,#todos input,#movieSync,#task-joy input,#task-joy button,#movieRows input'))b.disabled=busy;
  for(const id of ['notes','food','saveFeedback','saveFood','meal','foodDay','kcal','protein','carbs','fat','sheetUrl'])$(id).disabled=busy
 }
 function setup(){ $('sheetFields').hidden=true;report('')}
 async function api(path,body,method){
  const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+config.sheet+'/values/'+path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!r.ok){
   if(r.status===401){token='';throw Error('Authorize again.')}
   if(r.status===403){
    const error=(await r.json().catch(()=>null))?.error;
    const reason=error?.details?.find(d=>d.reason)?.reason||error?.errors?.[0]?.reason;
    if(['SERVICE_DISABLED','accessNotConfigured'].includes(reason))throw Error('Enable Google Sheets API in the-daily-519205. If just enabled, wait a few minutes and try again.');
    if(['ACCESS_TOKEN_SCOPE_INSUFFICIENT','insufficientPermissions'].includes(reason)){
     token='';throw Error('Please grant Google Sheets access.');
    }
    throw Error(body?'Google denied the write. Check edit access and protected ranges on the tracker.':'Google denied read access to the tracker. Check account and API restrictions.');
   }
   throw Error('Sheets request failed. Try again.')
  }
  return r.json()
 }
 const et=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'medium'}).format(new Date(t));
 async function write(){
  busy=true;report(sending?'Saving to Google Sheets…':'Checking tracker…');
  try{
   if(kind==='tasks'||kind==='movies'||kind==='dante'){
    const result=await draft.run(api);delete drafts[kind];draft=null;return finish(result)
   }
   const food=kind==='food',tab=food?'Nutrition':'Feedback',end=food?'K':'F',idCol=food?'J':'F';
   const title=(await api(tab+'!B5:'+end+'5')).values?.[0];
   if(JSON.stringify(title)!==JSON.stringify(food?["Submitted (ET)","Date eaten","Meal","Food, drink and portions","Calories (kcal)","Protein (g)","Carbs (g)","Fat (g)","Submission ID","Nutrition source"]:['Submitted (ET)','Edition','Your feedback','Planned workout','Submission ID']))throw Error(tab+' headers changed. Nothing sent.');
   
   const e=draft;
   if(e.attempted){
    const rows=(await api(tab+'!'+idCol+'6:'+idCol)).values||[];
    const existing=rows.find(row=>row[0]===e.syncId);
    if(existing){
     return success()
    }
   }
   const row=food?[et(e.time),e.date,e.meal,e.text,...e.macros,e.syncId,e.macros.some(v=>v!=='')?'User entered':'']:[et(e.time),e.edition,e.text,e.workouts.join('\n'),e.syncId];
   e.attempted=true;
   const result=await api(tab+'!B5:'+end+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&includeValuesInResponse=true',{values:[row]});
   if(result.updates?.updatedRows!==1||result.updates?.updatedData?.values?.[0]?.[food?8:4]!==e.syncId)throw Error('Tap Save again to check the submission.');
   success()
  }catch(e){finish((sending?'Save unconfirmed. ':'')+e.message)}
 }
 function success(){notes.value='';if(kind==='food')for(const id of ['kcal','protein','carbs','fat'])$(id).value='';delete drafts[kind];draft=null;finish(kind==='food'?'Saved to Nutrition.':'Saved to Google Sheets.')}
 function finish(t){if((kind==='tasks'||kind==='movies'||kind==='dante')&&draft)draft.reset?.();busy=false;sending=false;report(t)}
 function fail(t){token='';finish(t)}
 async function authorized(response){
  try{
   if(!response.access_token||response.error)return fail('Authorization incomplete.');
   const account=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+response.access_token},signal:AbortSignal.timeout(12000),redirect:'error'});
   if(!account.ok)return fail('Could not verify Google account.');
   const user=await account.json();
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user.email.toLowerCase()+'|'+config.sheet));
   if(!user.email_verified||Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!=='14997ffbd19fa0126130dc703be1e135760de02978d903b8d89e257358440ef7'){ $('sheetFields').hidden=false;$('sheetUrl').value=config.sheet;return fail('Choose the dedicated Daily account and tracker.')}
   token=response.access_token;expiry=Date.now()+(Number(response.expires_in||3600)-60)*1000;
   try{localStorage.setItem(configKey,JSON.stringify(config))}catch{} $('sheetFields').hidden=true;await write()
  }catch{fail('Could not verify authorization.')}
 }
 function load(){
  if(ready||$('identityLib'))return;
  const s=document.createElement('script');s.id='identityLib';s.src='https://accounts.google.com/gsi/client';s.async=true;
  s.onload=()=>{ready=true;if(!busy&&status.textContent.startsWith('Loading Google'))report('Google sign-in ready. Try again.')};
  s.onerror=()=>{s.remove();report('Google sign-in unavailable. Try again online.')};
  document.head.append(s)
 }

 function start(entry){
  if(busy)return;
  sending=!!entry;
  select(entry.kind||'feedback');
  const key=JSON.stringify(entry);draft=drafts[kind];
  if(kind==='tasks'||kind==='movies'||kind==='dante'||!draft||draft.key!==key)draft=drafts[kind]={...entry,key,time:new Date().toISOString(),syncId:crypto.randomUUID()};
  if(token&&Date.now()<expiry)return write();
  if(!ready){load();if(kind==='tasks'||kind==='movies'||kind==='dante')entry.reset();report('Loading Google sign-in. Tap again when ready.');return}
  if(!config||!$('sheetFields').hidden){
   const sheet=$('sheetUrl').value.trim().match(/^(?:https:\/\/docs\.google\.com\/spreadsheets\/d\/)?([a-zA-Z0-9_-]{25,})(?:\/.*)?$/)?.[1];
   if(!sheet){$('sheetFields').hidden=false;return finish('Enter your tracker link once on this device, then repeat your action.')}
   config={sheet}
  }
  try{
   busy=true;report('Waiting for Google…');
   auth=google.accounts.oauth2.initTokenClient({client_id:webClient,scope:'openid email '+scope,include_granted_scopes:false,callback:authorized,error_callback:()=>fail('Sign-in closed or popup blocked.')});
   auth.requestAccessToken({prompt:$('sheetFields').hidden?'':'select_account'})
  }catch{fail('Google sign-in could not open.')}
 };
 for(const id of ['food','notes'])$(id).addEventListener('focus',()=>{if(busy)return;select(id==='food'?'food':'feedback');load();if(!config&&!$('sheetUrl').value)$('sheetFields').hidden=false});
 setup();
 load();

 const tracker=location.hash.match(/^#tracker=([a-zA-Z0-9_-]{25,})$/)?.[1];
 if(tracker){
   history.replaceState(null,'',location.pathname+location.search);
   if(!config){$('sheetUrl').value=tracker;load()}
   $('todos').scrollIntoView({block:'center'});
 }
 return {get busy(){return busy},get connected(){return !!token&&Date.now()<expiry},submit:start}
};

"use strict";
(async function(){
const options={"album":[{"title":"OK Computer — Radiohead (1997)","id":"6dVIqQ8qmQ5GBnJ9shOYGE"},{"title":"The Universe Smiles Upon You — Khruangbin (2015)","id":"2OPcQNLP8DQVumD8kBRAH3"},{"title":"The Dark Side of the Moon — Pink Floyd (1973)","id":"4LH4d3cOWNNsVw41Gqt2kv"},{"title":"Random Access Memories — Daft Punk (2013)","id":"4m2880jivSbbyEGAKfITCa"},{"title":"Ladies of the Canyon — Joni Mitchell (1970)","id":"7JOdtLDLyXJIppDRB7kxr9"},{"title":"Songs in the Key of Life — Stevie Wonder (1976)","id":"6YUCc2RiXcEKS9ibuZxjt0"},{"title":"Is This It — The Strokes (2001)","id":"3EeZu1PTUY341mnNEiyiYl"},{"title":"A Love Supreme — John Coltrane (1965)","id":"5mHaZSJyH9DJcOlq1HVsjh"},{"title":"Lemonade — Beyoncé (2016)","id":"4X6b6POxbjX9inC7TWQd54"},{"title":"Nevermind — Nirvana (1991)","id":"5fftlCplrjhybPtzWNFjpA"},{"title":"Abbey Road — The Beatles (1969)","id":"0ETFjACtuP2ADo6LFhL6HN"},{"title":"To Pimp a Butterfly — Kendrick Lamar (2015)","id":"6w7lqIsvDPgTChMrPw5oIL"},{"title":"Rumours — Fleetwood Mac (1977)","id":"1bt6q2SruMsBtcerNVtpZB"},{"title":"Thriller — Michael Jackson (1982)","id":"6JwMaTXGhIORvOXpOotryr"},{"title":"In Rainbows — Radiohead (2007)","id":"7eyQXxuf2nGj9d2367Gi5f"},{"title":"What’s Going On — Marvin Gaye (1971)","id":"2v6ANhWhZBUKkg6pJJBs3B"},{"title":"The Rise and Fall of Ziggy Stardust and the Spiders from Mars — David Bowie (1972)","id":"48D1hRORqJq52qsnUYZX56"}],"nature":["Sketch the outline of a tree.","Look for a bird and note how it moves."],"read":["On attention and the world we see","How to Stop Waiting and Start Living: A Jolt from Henry James","What’s your perspective?"],"creative":["Play a short melody and vary its rhythm.","Photograph a reflection."],"mind":["Pause for one quiet minute.","Name five colors around you."],"joy":[]};
  const knownArt={
    '4LH4d3cOWNNsVw41Gqt2kv':'https://cdn.mos.cms.futurecdn.net/r8ZkXfg2EE9RuQF2VngxfZ.jpg',
    '1weenld61qoidwYuZ1GESA':'https://www.dutchvinyl.com.au/cdn/shop/files/888751119215_k75mqZX_1200x1200.webp?v=1772106079',
    '6dVIqQ8qmQ5GBnJ9shOYGE':'https://cdn.mos.cms.futurecdn.net/GtpV5KskA2KgCvs6z5xWBK.jpg',
    '2OPcQNLP8DQVumD8kBRAH3':'https://img.apmcdn.org/59aeb265fd8eed4665a43bfbfa774960cad6871e/square/21f7f5-20251030-khruangbin-the-universe-smiles-upon-you-album-cover-1000.jpg'
  };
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
    if(!cover.isConnected)return;
    try{const info=await jsonFetch("https://open.spotify.com/oembed?url="+encodeURIComponent(spotify));if(await tryCover(cover,info.thumbnail_url,label))return}catch{}
    if(!cover.isConnected)return;
    for(const src of [...new Set(candidates.filter(Boolean))]){if(await tryCover(cover,src,label))return;if(!cover.isConnected)return}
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
    const original="Album: "+spotify.textContent.trim();
    const parsed=original.match(/^Album:\s*(.+?)\s+[—–]\s+(.+?)\s*\((\d{4})\)/i);
    const title=parsed?.[1]||spotify.textContent.replace(/^Album:\s*/i,""),artist=parsed?.[2]||"";
    if(/^Album:\s*/i.test(spotify.textContent))spotify.textContent=spotify.textContent.replace(/^Album:\s*/i,"");
    const text=card.querySelector("span");if(text?.firstChild?.nodeType===Node.TEXT_NODE)text.firstChild.textContent=text.firstChild.textContent.replace(/^Album:\s*/i,"");
    card.classList.add("album-feature");
    const cover=document.createElement("a");cover.className="album-cover";cover.href=spotify.href;cover.target="_blank";cover.rel="noopener noreferrer";cover.setAttribute("aria-label","Listen to "+title+" on Spotify");
    const fallback=document.createElement("span");fallback.className="art-fallback";fallback.textContent="♫ Loading cover…";cover.append(fallback);
    card.prepend(cover);
    fillCover(cover,spotify.href,albumId,title,artist,[oldImage,coverSource,knownArt[albumId],state.album.value.cover]).catch(()=>{if(cover.isConnected&&cover.querySelector(".art-fallback"))cover.querySelector(".art-fallback").textContent="Open album in Spotify"});
  }
function canto_(){
 return `<style>
#dc{background:white;border-radius:14px;padding:15px;margin:8px 0;color:#193e35}

#dc .dcBar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#dc select{min-width:0;flex:1 1 165px;background:#f5f4ed;border:1px solid #d0ddd5;border-radius:9px;padding:10px 6px;font:16px system-ui;color:inherit}
#dc button{font:600 14px system-ui;min-height:44px;padding:7px 12px}
#dc button:disabled{opacity:.5}
#dc label{min-height:44px;display:flex;align-items:center;gap:7px;font-weight:600}
#dc small{display:block;font:13px/1.45 system-ui;color:#49645b}
#dc summary{cursor:pointer;font-weight:650;padding:13px 0}
#dc .dcPair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;border-top:1px solid #dce5df;padding:14px 0;align-items:start}
#dc .dcVerse{white-space:pre-wrap;font:17px/1.55 Georgia,serif;overflow-wrap:anywhere}
#dc .dcProse{font:16px/1.6 system-ui;background:#edf4ef;border-radius:10px;padding:12px;position:sticky;top:10px}
#dc .dcHead{color:#84512a;letter-spacing:1px;text-transform:uppercase;font:700 11px/1.5 system-ui;margin-bottom:8px}
#dc .dcNotes{background:#faf4e6;padding:0 12px;border-radius:9px;margin:8px 0}
#dc .dcNotes p{padding:0 0 14px;line-height:1.55;margin:0}
#dc h3{font:600 23px/1.2 Georgia,serif;margin:8px 0}
#dc .dcSub{font-size:14px;padding-top:8px}
#dc #dcSync,#dc #dcHome,#dc #dcTop{background:none;color:#186451;text-decoration:underline;text-underline-offset:3px}
#dcStatus{white-space:normal}
@media(max-width:680px){#dc .dcPair{grid-template-columns:1fr;gap:9px}#dc .dcProse{position:static;grid-row:1}#dc .dcVerse{font-size:16px}}
</style><div id="dc">
<div class="dcHead">Dante · The Divine Comedy</div>
<div class="dcBar"><select id="dcPick" aria-label="Choose a canto"></select><button type="button" id="dcHome">My place</button></div>
<div class="dcBar"><label><input type="checkbox" id="dcRead">Read</label><button type="button" id="dcSync">↻ Sync</button><small id="dcCount"></small></div>
<small role="status" id="dcStatus"></small><small id="dcHint"></small>
<details id="dcOpen"><summary>Read canto &amp; study notes</summary><div id="dcBody"></div></details>
<div class="dcSub" id="dcLinks"></div></div>`
}
function dcMeta(i){
 const b=i<34?0:i<67?1:2,n=i-[0,34,67][b]+1,book=['Inferno','Purgatorio','Paradiso'][b],path=book.toLowerCase();
 return {book,n,title:book+' · Canto '+n,path:'https://digitaldante.columbia.edu/dante/divine-comedy/'+path+'/'+path+'-'+(i===35?'2-2':n)+'/'}
}
function dcPlace(marks,date){
 const next=marks.findIndex(x=>!x||x===date);
 return next<0?99:next
}
function setupDante(sheets){
 const key='daily.dante.v1',previous=db(),pick=$('dcPick'),box=$('dcRead'),body=$('dcBody'),panel=$('dcOpen');
 const old=Array.from({length:100},(_,i)=>i+1<previous.canto?'prior':i+1===previous.canto?previous.finished||'':'');
 let marks=read(key,null),bookData=null,fetching=null;
 const legacy=!Array.isArray(marks)&&old.some(Boolean);
 for(const event of previous.events||[]){
  const id=/^Dante · (\d+)$/.exec(event.text||'')?.[1];
  if(id&&old[id-1]&&event.action==='Read')old[id-1]=event.day||old[id-1]
 }
 if(!Array.isArray(marks)||marks.length!==100)marks=old;
 let current=dcPlace(marks,today()),browsing=false;
 for(const [start,end] of [[0,34],[34,67],[67,100]]){
  const g=document.createElement('optgroup');g.label=dcMeta(start).book;
  for(let i=start;i<end;i++)g.append(new Option(dcMeta(i).title,String(i)));
  pick.append(g)
 }
 function paint(){
  pick.value=String(current);
  Array.from(pick.options).forEach((opt,i)=>opt.textContent=(marks[i]?'✓ ':'')+dcMeta(i).title);
  box.checked=!!marks[current];box.setAttribute('aria-label','Read '+dcMeta(current).title);
  $('dcCount').textContent=marks.filter(Boolean).length+' / 100 read';
  const place=dcPlace(marks,today());
  $('dcHint').textContent=marks.every(Boolean)?'All 100 cantos read.':current!==place?'Your place · '+dcMeta(place).title:marks[current]?'Read today · Next unread canto tomorrow.':'Check when finished. Your place advances tomorrow.';
  $('dcLinks').innerHTML=link(dcMeta(current).path,'Digital Dante')+' · '+link('https://www.gutenberg.org/ebooks/1004','Longfellow source');
 }
 async function show(){
  paint();if(!panel.open)return;
  body.textContent='Opening canto…';
  try{
   if(!bookData){
    fetching??=fetch('./dante-v1.json',{signal:AbortSignal.timeout(18000)}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>d.cantos);
    bookData=await fetching
   }
   const item=bookData[current],meta=dcMeta(current);
   if(item.book!==meta.book||item.n!==meta.n)throw Error();
   const lines=item.v.split('\n'),[heading,note]=item.notes.split(' • ');
   body.innerHTML='<h3>'+esc(heading)+'</h3><small>'+esc(meta.title)+' · '+lines.length+' lines</small><details class="dcNotes"><summary>Study notes</summary><p>'+esc(note)+'</p></details>'+
   item.e.map(([a,t],idx)=>{
    const z=(item.e[idx+1]?.[0]||lines.length+1)-1;
    return '<div class="dcPair"><div class="dcVerse"><div class="dcHead">Longfellow · '+a+'–'+z+'</div>'+esc(lines.slice(a-1,z).join('\n').replace(/((?:[^\n]*\n){3})/g,'$1\n'))+'</div><div class="dcProse"><div class="dcHead">Plain English · abridged · '+a+'–'+z+'</div>'+esc(t)+'</div></div>'
   }).join('')+'<div class="dcBar"><label><input type="checkbox" id="dcEnd">Read '+esc(meta.title)+'</label><button type="button" id="dcTop">Back to cantos ↑</button></div>';
   $('dcEnd').checked=box.checked;$('dcEnd').disabled=sheets.busy;
   $('dcEnd').onchange=e=>{send(e.target.checked);$('dc').scrollIntoView({block:'start'})};
   $('dcTop').onclick=()=>$('dc').scrollIntoView({block:'start'})
  }catch{fetching=null;bookData=null;body.textContent='Could not load this canto. Close and reopen to retry, or use the source links below.'}
 }
 async function sync(api,index,checked){
  const rows=(await api('Dante!A1:E101?valueRenderOption=UNFORMATTED_VALUE')).values||[];
  if(rows.length!==101||JSON.stringify(rows[0])!==JSON.stringify(['Order','Book','Canto','Read','Read on (ET)'])||rows.slice(1).some(([id,b,n],i)=>id!==i+1||b!==dcMeta(i).book||n!==dcMeta(i).n))throw Error('Check the Dante tab and its row order.');
  const next=rows.slice(1).map(r=>r[3]===true?String(r[4]||'prior'):'');
  if(legacy&&!read(key,null)&&old.some((x,i)=>x&&!next[i])){
   const missing=old.filter((x,i)=>x&&!next[i]).length;
   if(confirm('Copy '+missing+' earlier canto checkmarks from this device to Sheets? Cancel uses the existing Sheets record.')){
    for(let i=0;i<100;i++)if(old[i]&&!next[i]){
     const row=i+2,path='Dante!D'+row+':E'+row;
     const res=await api(path+'?valueInputOption=RAW&includeValuesInResponse=true&responseValueRenderOption=UNFORMATTED_VALUE',{values:[[true,old[i]==='prior'?'':old[i]]]},'PUT');
     if(res.updatedData?.values?.[0]?.[0]!==true)throw Error('Import incomplete. Try Sync again.');
     next[i]=old[i]
    }
   }
  }
  if(checked!==undefined){
   const number=index+2,stamp=checked?(next[index]||today()):'',path='Dante!D'+number+':E'+number;
   if(!!next[index]!==checked)await api(path+'?valueInputOption=RAW',{values:[[checked,stamp]]},'PUT');
   const saved=(await api('Dante!A'+number+':E'+number+'?valueRenderOption=UNFORMATTED_VALUE')).values?.[0];
   if(!saved||saved[0]!==index+1||saved[3]!==checked||(checked&&String(saved[4]||'prior')!==stamp))throw Error('Could not confirm the checkmark. Sync to check.');
   next[index]=stamp
  }
  marks=next;
  try{localStorage.setItem(key,JSON.stringify(marks))}catch{}
  if(checked===undefined&&!browsing)current=dcPlace(marks,today());
  show();
  return checked===undefined?'Progress synced.':dcMeta(index).title+' · '+(checked?'Read':'Unread')+' saved to Sheets.'
 }
 function send(checked){
  if(sheets.busy){paint();return}
  const index=current;
  sheets.submit({kind:'dante',reset:()=>{paint();if($('dcEnd'))$('dcEnd').checked=box.checked},run:api=>sync(api,index,checked)})
 }
 pick.onchange=()=>{current=Number(pick.value);browsing=true;panel.open=true;show()};
 panel.ontoggle=()=>{if(panel.open)show()};
 $('dcHome').onclick=()=>{browsing=false;current=dcPlace(marks,today());show()};
 $('dcSync').onclick=()=>send();
 box.onchange=()=>send(box.checked);
 $('dc').onchange=e=>e.stopPropagation();
 $('dcStatus').textContent=legacy?'Sync to review and import earlier checkmarks.':'Sync to load progress from other devices.';
 paint()
}

const $=id=>document.getElementById(id),app=$('app'),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(url,label)=>/^https:\/\/[^\s"]+$/.test(url)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>':esc(label);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date()),day=today();
const cache='daily.edition.v8',logKey='daily.activity.v7';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
let timer;function message(t){$('msg').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('msg').textContent='',3400)}
if(location.hash.startsWith('#https://script.google.com/'))history.replaceState(null,'',location.pathname+location.search);
const requested=new URLSearchParams(location.search).has('refresh');
if(requested)history.replaceState(null,'',location.pathname);
let data=read(cache,null),offline=false;
async function getEdition(){
 const res=await fetch('./edition.json?ts='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(9000)});
 if(!res.ok)throw Error();
 const x=await res.json();
 if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||!x.album?.id||!x.quote)throw Error();
 return x
}
try{data=await getEdition();try{localStorage.setItem(cache,JSON.stringify(data))}catch{}}catch{offline=true;if(!data){app.textContent='Unable to load this edition. ';let retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>location.replace('./?refresh='+Date.now());app.append(retry);return}}
if(data.date!==day)$('warning').textContent='Showing the '+data.date+' edition. Today’s update is unavailable.';
if(offline)$('warning').textContent='Could not check for updates. Showing saved edition from '+data.date+'.';
else if(requested)message('Page refreshed');
$('edition').textContent=new Date(data.date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
$('forecastText').textContent='Tap the arrow to set your weather location';$('solarText').textContent='';
const essays=[["On attention and the world we see","Tiff Frye · Revision","https://revisioning.substack.com/p/on-attention-and-the-world-we-see"],["How to Stop Waiting and Start Living: A Jolt from Henry James","Maria Popova · The Marginalian","https://www.themarginalian.org/2022/10/17/henry-james-the-beast-in-the-jungle/"],["What’s your perspective?","Kim Manley Ort · Seeing Clearly","https://kimmanleyort.substack.com/p/whats-your-perspective"]];
if(data.read&&data.readUrl&&data.readBy)essays.unshift([data.read,data.readBy,data.readUrl]);
else data.read=essays[0][0];
function article(title){
 const [name,by,url]=essays.find(e=>e[0]===title)||essays[0];
 return '<small class="lifeLabel">Reading</small>'+link(url,name)+'<small class="byline">'+esc(by)+'</small>';
}
const db=()=>read(logKey,{events:[],canto:1,finished:''});
function save(event,extra={}){
 try{const s=db();Object.assign(s,extra);s.events.push({time:new Date().toISOString(),day,edition:data.date,...event});localStorage.setItem(logKey,JSON.stringify(s));message('Saved on this device');return true}
 catch{message('Could not save. Check device storage.');return false}
}

const tasksKey='daily.todos.v1';
let tasks=read(tasksKey,[]).filter(t=>!t.done||t.done===day);
function drawTasks(){
 $('taskList').innerHTML=tasks.map((t,i)=>'<div class="todoRow"><label><input type="checkbox" data-todo="'+i+'" '+(t.done?'checked':'')+'><span>'+esc(t.title)+'</span></label><button type="button" data-remove="'+i+'" aria-label="Archive '+esc(t.title)+'">×</button></div>').join('')
}
function storeTasks(next){
 try{localStorage.setItem(tasksKey,JSON.stringify(next));tasks=next;drawTasks();return true}
 catch{message('Could not save this list on your device.');drawTasks();return false}
}
function offerTasks(){
 if(!location.hash.startsWith('#tasks='))return;
 const titles=new URLSearchParams(location.hash.slice(1)).get('tasks').split('|').map(x=>x.trim()).filter(x=>x&&x.length<=240).slice(0,30);
 const seen=new Set(tasks.map(t=>t.title.trim().toLowerCase()));
 const additions=[];
 for(const title of titles){
  const key=title.toLowerCase();
  if(!seen.has(key)){seen.add(key);additions.push({title,done:''})}
 }
 const clear=()=>history.replaceState(null,'',location.pathname+location.search);
 if(!additions.length){clear();message('No new tasks to add.');return}
 const panel=document.createElement('div');
 panel.style.cssText='grid-column:1/-1;font:14px/1.5 system-ui;padding:8px 0';
 panel.innerHTML='<ul style="margin:0 0 8px;padding-left:20px;overflow-wrap:anywhere">'+additions.map(t=>'<li>'+esc(t.title)+'</li>').join('')+'</ul><button type="button">Add '+additions.length+' task'+(additions.length===1?'':'s')+'</button> <button type="button" style="background:#e6eee9;color:#18493d">Cancel</button>';
 const close=()=>{clear();panel.remove()};
 panel.firstElementChild.nextElementSibling.onclick=()=>{
  const fresh=additions.filter(a=>!tasks.some(t=>t.title.trim().toLowerCase()===a.title.toLowerCase()));
  if(storeTasks([...tasks,...fresh]))close()
 };
 panel.lastElementChild.onclick=close;
 $('todos').append(panel);
 $('todos').scrollIntoView({block:'nearest'})
}
function loadEditionTasks(){
 const batch=data.todos;
 if(!batch||batch.date!==data.date||!Array.isArray(batch.items))return;
 const marker='daily.tasksLoaded.v1';
 const last=read(marker,{});
 const key=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
 const seen=new Set(last.date===batch.date&&Array.isArray(last.seen)?last.seen:[]);
 const current=new Set(tasks.map(t=>key(t.title)));
 const next=tasks.slice();
 for(const title of batch.items){
  if(typeof title!=='string'||!title.trim()||title.length>240)continue;
  const k=key(title);
  if(!seen.has(k)&&!current.has(k))next.push({title:title.trim(),done:''});
  seen.add(k)
 }
 if(next.length!==tasks.length&&!storeTasks(next)){tasks=next;drawTasks();return}
 try{localStorage.setItem(marker,JSON.stringify({date:batch.date,seen:[...seen]}))}catch{}
}
async function syncTasks(api,action,target,checked){
 const key=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
 const yes=v=>v===true||v==='TRUE';
 async function readRows(){
  const [head,...values]=(await api('Tasks!B5:G?valueRenderOption=UNFORMATTED_VALUE')).values||[];
  if(JSON.stringify(head)!==JSON.stringify(["Task","Done","Completed in app (ET)","Added","Task ID","Archived"]))throw Error('Check the Tasks tab and headers.');
  return values.map(([title,done,stamp,added,id,archived],i)=>({title:String(title||'').trim(),done:yes(done),stamp:String(stamp||''),id:String(id||''),archived:yes(archived),row:i+6})).filter(r=>r.title)
 }
 let rows=await readRows();
 const match=t=>rows.filter(r=>t.id?r.id===t.id:key(r.title)===key(t.title)&&!r.archived);
 if(target){
  const found=match(target);
  if(found.length>1)throw Error('Duplicate task names. Refresh and check the sheet.');
  const row=found[0];
  if((!row&&(target.id||target.remote))||row?.archived)throw Error('Task changed in Sheets. Refresh the list.');
  const stamp=checked?day+' '+new Date().toLocaleTimeString('en-GB',{timeZone:'America/New_York'}):'';
  if(!row&&action!=='archive'){
   const id=crypto.randomUUID();
   const res=await api('Tasks!B5:G:append?valueInputOption=RAW&includeValuesInResponse=true',{values:[[target.title,!!checked,stamp,day,id,false]]});
   if(res.updates?.updatedData?.values?.[0]?.[4]!==id)throw Error('Refresh to verify this new task.');
   target={...target,id}
  }else if(row&&action!=='add'){
   const range=action==='archive'?'G'+row.row:'C'+row.row+':D'+row.row;
   const res=await api('Tasks!'+range+'?valueInputOption=RAW',{values:[action==='archive'?[true]:[checked,stamp]]},'PUT');
   if(res.updatedRows!==1)throw Error('Refresh to verify the change.')
  }
  rows=await readRows();
  const saved=match(target)[0];
  if(action==='archive'?saved&&!saved.archived:!saved||saved.archived||(action==='toggle'&&saved.done!==checked))throw Error('Refresh to verify the task.')
 }
 const local=tasks.filter(t=>!t.remote&&!match(t).length&&!(action==='archive'&&t===target)&&!rows.some(r=>r.archived&&key(r.title)===key(t.title)));
 const next=[];
 for(const r of rows){
  if(r.archived)continue;
  const old=tasks.find(t=>r.id&&t.id?t.id===r.id:key(t.title)===key(r.title));
  const done=r.done?(r.stamp.slice(0,10)||old?.done||(old?day:'prior')):'';
  if(done&&done!==day)continue;
  next.push({title:r.title,id:r.id,done,remote:true})
 }
 if(action==='add'&&$('newTask').value.trim()===target.title)$('newTask').value='';
 if(!storeTasks([...next,...local])){tasks=[...next,...local];drawTasks();return 'Sheet updated. Device storage unavailable.'}
 return action==='pull'?'Tasks refreshed from Sheets.':action==='archive'?'Task archived.':'Saved to Sheets.'
}
function sendTask(action,target,checked){
 if(sheets.busy){drawTasks();return}
 sheets.submit({kind:'tasks',reset:drawTasks,action,target,checked,run:api=>syncTasks(api,action,target,checked)})
}
function setupForms(){
 drawTasks();
 loadEditionTasks();
 offerTasks();
 $('taskSync').onclick=()=>sendTask('pull');
 $('todos').onsubmit=e=>{e.preventDefault();const title=$('newTask').value.trim();if(title)sendTask('add',{title},false);else sendTask('pull')};
 $('taskList').onchange=e=>{e.stopPropagation();const task=tasks[Number(e.target.dataset.todo)];if(task)sendTask('toggle',task,e.target.checked)};
 $('taskList').onclick=e=>{const b=e.target.closest('[data-remove]');if(b)sendTask('archive',tasks[Number(b.dataset.remove)])};
 $('meal').value=mealTime();
 $('nutrition').onsubmit=e=>{e.preventDefault();const text=$('food').value.trim();if(text)sheets.submit({kind:'food',text,date:$('foodDay').value,meal:$('meal').value,macros:['kcal','protein','carbs','fat'].map(k=>$(k).value===''?'':Number($(k).value))})};
}
function mealTime(){const h=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(new Date()));return h<5?'Snack':h<11?'Breakfast':h<15?'Lunch':h<17?'Snack':'Dinner'}
function hasDraft(){return ['notes','food','newTask','kcal','protein','carbs','fat'].some(id=>$(id).value.trim())}
function workout(k){return typeof data[k]==='string'&&data[k].trim()?card(k):'<p>'+labels[k]+' unavailable for this edition.</p>'}
function part(name,items){return '<section class="dayPart"><h2>'+name+'</h2>'+items+'</section>'}
const todoForm='<form id="todos"><label for="newTask">To-do list</label><div id="taskList"></div><div class="addTask" style="grid-template-columns:minmax(0,1fr) auto auto"><input id="newTask" autocomplete="off" maxlength="240" placeholder="Add a task"><button>Add</button><button type="button" id="taskSync" aria-label="Refresh tasks from Google Sheets" style="padding:4px 7px;background:#e6eee9;color:#18493d;font-size:13px">↻ Tasks</button></div><small id="taskStatus" role="status" hidden style="grid-column:1/-1;padding-top:5px"></small></form>';
const foodForm='<form id="nutrition"><label for="food">Food &amp; drink</label><div class="foodMeta"><select id="meal" aria-label="Meal"><option>Breakfast</option><option>Lunch</option><option>Dinner</option><option>Snack</option><option>Drink</option></select><input type="date" required aria-label="Date eaten" id="foodDay" value="'+day+'"></div><textarea id="food" required maxlength="2000" rows="2" placeholder="What did you have? Include portions."></textarea><details><summary>Calories &amp; macros (optional)</summary><div class="macros">'+['Calories','Protein (g)','Carbs (g)','Fat (g)'].map((label,i)=>'<label>'+label+'<input type="number" min="0" step="any" inputmode="decimal" id="'+['kcal','protein','carbs','fat'][i]+'"></label>').join('')+'</div></details><button id="saveFood" type="submit">Save entry</button><div role="status" hidden id="foodStatus"></div></form>';
const labels={conditioning:'Cardio',calisthenics:'Calisthenics',lifting:'Strength training',flexibility:'Stretching & Mobility',nature:'Nature',read:'Reading',creative:'Creative practice',mind:'Mindfulness',joy:'Cult classic',album:'Album'};
const exercises=['conditioning','calisthenics','lifting','flexibility'], state={};
function guide(t){
 let parts=[String(t)], keys=Object.keys(data.guides||{}).sort((a,b)=>b.length-a.length);
 for(const k of keys){if(!k)continue;parts=parts.flatMap(p=>{if(typeof p!=='string')return [p];const i=p.toLowerCase().indexOf(k.toLowerCase());if(i<0)return [p];return [p.slice(0,i),{html:link(data.guides[k],p.slice(i,i+k.length))},p.slice(i+k.length)]})}
 return parts.map(p=>typeof p==='string'?esc(p):p.html).join('')
}
const trailAreas=[
 {center:[39.684,-75.750],town:'Newark',minutes:8,lot:'Carpenter Recreation Area · White Clay Creek',destination:'880 New London Rd, Newark, DE 19711',routes:[
 ['Millstone Trail','1.3 mi','https://documents.dnrec.delaware.gov/parks/Information/Documents/White%20Clay%20Creek%20Master%20Plan/OpenHouse%204/CarpenterRecreationArea.pdf#page=1'],
 ['Twin Valley Trail','3.5 mi','https://documents.dnrec.delaware.gov/parks/Information/Documents/White%20Clay%20Creek%20Master%20Plan/OpenHouse%204/CarpenterRecreationArea.pdf#page=1']]},
 {center:[39.414,-77.41],town:'Frederick',minutes:11,lot:'Worthington Farm · Monocacy National Battlefield',destination:'Worthington Farm Parking Area, Frederick, MD',placeId:'ChIJZWnDSsLZyYkRNcCd6X0Jouc',routes:[
 ['Worthington Ford Trail','1.6 mi','https://www.nps.gov/mono/planyourvisit/ford-loop-trail.htm'],
 ['Brooks Hill Trail','1.9 mi','https://www.nps.gov/mono/planyourvisit/brooks-hill-loop-trail.htm']]}
];
const extraRoutes=[
 [
  "Reservoir loop",
  "1.8 mi",
  "https://www.traillink.com/trail/newark-reservoir-trail/",
  "Newark Reservoir",
  "250 Old Paper Mill Rd, Newark, DE",
  6
 ],
 [
  "Blue Trail",
  "3.8 mi",
  "https://dnr.maryland.gov/publiclands/Documents/FH-NRMA-Map-Brochure.pdf#page=2",
  "Fair Hill · North Appleton, MD",
  "Fair Hill NRMA Parking Lot 3, Elkton, MD",
  15,
  "ChIJAxyWg22tx4kRHhoU85b6T7E"
 ],
 [
  "Birding Trail",
  "20 min out & back",
  "https://www.newcastlede.gov/DocumentCenter/View/19165",
  "Middle Run Valley",
  "170 Possum Hollow Rd, Newark, DE",
  12
 ],
 [
  "Edwin Leid Trail",
  "1.95 mi",
  "https://www.pa.gov/agencies/dcnr/recreation/where-to-go/state-parks/find-a-park/white-clay-creek-preserve/maps",
  "White Clay Creek Preserve · Lot 1, PA",
  "White Clay Creek Preserve Lot 1, Landenberg, PA",
  15,
  "ChIJtfhqg9lUxokRK_aaQoH1uY0"
 ],
 [
  "Historic mine sites",
  "30 min out & back",
  "https://www.newcastlede.gov/DocumentCenter/View/19164",
  "Iron Hill Park",
  "1337 S Old Baltimore Pike, Newark, DE",
  12
 ],
 [
  "Floodplain Trail",
  "0.75 mi",
  "https://delawarenaturesociety.org/wp-content/uploads/2024/05/ASHLAND-MAP-K.FISHER-2023-Updates-5.24.pdf#page=2",
  "Ashland Nature Center",
  "3511 Barley Mill Rd, Hockessin, DE",
  25
 ],
 [
  "James F. Hall Trail",
  "1.8 mi one way",
  "https://www.traillink.com/trail/james-f-hall-trail/",
  "Phillips Park",
  "101 B St, Newark, DE",
  6
 ],
 [
  "Swamp Forest Trail",
  "6.4 mi",
  "https://www.traillink.com/trail/swamp-forest-trail/",
  "Lums Pond State Park",
  "Lums Pond State Park Nature Center, Bear, DE",
  22
 ],
 [
  "Promenade",
  "30 min out & back",
  "https://www.newcastlede.gov/DocumentCenter/View/19163",
  "Glasgow Park",
  "2275 Pulaski Hwy, Newark, DE",
  16
 ],
 [
  "Walking trail",
  "1.8 mi",
  "https://www.traillink.com/trail/delcastle-recreational-park-walking-trail/",
  "Delcastle Recreation Area",
  "2920 Duncan Rd, Wilmington, DE",
  23
 ],
 [
  "Chestnut Hill Trail",
  "~2.5 mi",
  "https://www.hikingproject.com/trail/7030481/chestnut-hill-trail",
  "White Clay Creek · Judge Morris",
  "76 Polly Drummond Hill Rd, Newark, DE",
  12
 ],
 [
  "Robin Hood’s Trail",
  "25 min out & back",
  "https://www.newcastlede.gov/DocumentCenter/View/19168",
  "Carousel Park",
  "3700 Limestone Rd, Wilmington, DE",
  18
 ],
 [
  "Pomeroy Rail Trail",
  "30 min via Hall Trail",
  "https://www.traillink.com/trail/pomeroy-and-newark-rail-trail/",
  "Kells Park",
  "201 Kells Ave, Newark, DE",
  6
 ],
 [
  "PennDel Trail",
  "3.2 mi in PA",
  "https://www.pa.gov/agencies/dcnr/recreation/where-to-go/state-parks/find-a-park/white-clay-creek-preserve/maps",
  "White Clay Creek Preserve · Lot 1, PA",
  "White Clay Creek Preserve Lot 1, Landenberg, PA",
  15,
  "ChIJtfhqg9lUxokRK_aaQoH1uY0"
 ],
 [
  "Bryan’s Field Trail",
  "2 mi",
  "https://www.hikingproject.com/trail/7023497/bryans-field",
  "White Clay Creek · Possum Hill",
  "195 Smiths Mill Rd, Newark, DE",
  13
 ],
 [
  "Castle Canal Trail",
  "30 min out & back",
  "https://www.traillink.com/trail/michael-n-castle-cd-canal-trail/",
  "C&D Canal · South Lums",
  "South Lums Trailhead, Old Summit Rd, Bear, DE",
  26
 ],
 [
  "Succession Trail",
  "1.25 mi",
  "https://delawarenaturesociety.org/wp-content/uploads/2024/05/ASHLAND-MAP-K.FISHER-2023-Updates-5.24.pdf#page=2",
  "Ashland Nature Center",
  "3511 Barley Mill Rd, Hockessin, DE",
  25
 ],
 [
  "Mill Creek Greenway",
  "3.1 mi",
  "https://www.traillink.com/trail/mill-creek-greenway-%28de%29/",
  "Delcastle Recreation Area",
  "2920 Duncan Rd, Wilmington, DE",
  23
 ],
 [
  "Jack A. Markell Trail",
  "30 min out & back",
  "https://www.traillink.com/trail/jack-a-markell-trail/",
  "Russell Peterson Wildlife Refuge",
  "1400 Delmarva Ln, Wilmington, DE",
  26
 ],
 [
  "James F. Hall west",
  "20 min out & back",
  "https://www.traillink.com/trail/james-f-hall-trail/",
  "Lewis Park",
  "727 Academy St, Newark, DE",
  6
 ]
];
trailAreas[0].routes.splice(1,0,...extraRoutes);
let area;
function chooseTrails(place){
 area=!place?trailAreas[0]:trailAreas.find(a=>Math.hypot((place[1]-a.center[0])*69,(place[2]-a.center[1])*53)<6);
 const choices=(area?.routes||[]).map(r=>r[0]);
 const first=choices[Math.max(0,Math.floor((Date.parse(data.date)-Date.UTC(2026,11,29))/86400000))%choices.length];
 const history=db().events.filter(e=>e.edition===data.date&&e.key==='nature'&&choices.includes(e.value));
 const last=history.at(-1);
 state.nature={value:last?.value||first||'',checked:last?.action==='Checked'};
 const node=$('task-nature');if(node)node.outerHTML=card('nature')
}
function trailCard(){
 const item=state.nature;
 const label='<small class="lifeLabel">Nature · Local hike</small>';
 if(!area)return '<div class="task" id="task-nature"><span>'+label+'No hike verified within 30 minutes for this area.</span></div>';
 const [title,distance,map,lot=area.lot,destination=area.destination,minutes=area.minutes,placeId=area.placeId]=area.routes.find(r=>r[0]===item.value);
 const params=new URLSearchParams({api:'1',destination,travelmode:'driving'});
 if(placeId)params.set('destination_place_id',placeId);
 const picker='<select id="pickTrail" aria-label="Choose another local hike" style="display:block;max-width:100%;width:100%;margin-top:10px;padding:7px;border-radius:7px;border:1px solid #c6d6ce;color:#18493d;background:white;font:16px system-ui"><option disabled selected value="">Browse '+area.routes.length+' hikes · within ~30 min</option>'+area.routes.map((r,i)=>({r,i})).sort((a,b)=>(a.r[5]??area.minutes)-(b.r[5]??area.minutes)).map(({r,i})=>'<option value="'+i+'">'+esc((r[5]??area.minutes)+' min · '+(r[3]||area.lot)+' · '+r[0]+' ('+r[1]+')')+'</option>').join('')+'</select>';
 return '<div id="task-nature" data-key="nature" class="task"><input type="checkbox" aria-label="'+esc(title)+'" '+(item.checked?'checked':'')+'><span>'+label+'<b>'+esc(title)+'</b> · '+distance+'<br>'+esc(lot)+'<br><small>~'+minutes+' min drive from central '+area.town+'</small><span style="display:flex;gap:6px 16px;flex-wrap:wrap;margin-top:6px;font-weight:600">'+link(map,'Trail map')+link('https://www.google.com/maps/dir/?'+params,'Google Maps directions')+'</span>'+picker+'</span><button class="swap" aria-label="Swap Nature">↻</button></div>'
}
chooseTrails(read('daily.weather.v1',null));
const libraryFilms=[{"title":"2001: A Space Odyssey (1968)","genre":"Adventure","service":"HBO Max"},{"title":"49th Parallel (1942)","genre":"Action and Adventure","service":"HBO Max"},{"title":"7 Days in Hell (2015)","genre":"Sports","service":"HBO Max"},{"title":"A Bucket of Blood (1959)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=xzT7SRyW264"},{"title":"A History of Violence (2005)","genre":"Drama","service":"HBO Max"},{"title":"A Million Miles Away (2023)","genre":"Biography","service":"Prime Video","url":"https://www.primevideo.com/detail/0H3713XUHHJNKVF9YDV72XU1VG"},{"title":"Aimless Bullet (1961)","genre":"Drama","service":"YouTube","url":"https://www.youtube.com/watch?v=LfxIfK8ThFc"},{"title":"Air (2023)","genre":"Sports","service":"Prime Video","url":"https://www.primevideo.com/detail/0HU8NSAWO6AEW0DH1RNPMTRGLP"},{"title":"Alexander Nevsky (1938)","genre":"History","service":"YouTube","url":"https://www.youtube.com/watch?v=Gq4PaJfod4w"},{"title":"Aliens (1986)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/aliens-b2ae8903-e3c5-4ae1-a9f7-885c04985f96"},{"title":"Alita: Battle Angel (2019)","genre":"Fantasy","service":"Hulu","url":"https://www.hulu.com/movie/alita-battle-angel-6b1c5a9b-3ca7-4d0f-be11-43b11ff08ee5"},{"title":"All of Us Strangers (2023)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/all-of-us-strangers-37b675ee-b81b-4589-9784-20bbe4700ba8"},{"title":"American Fiction (2023)","genre":"Satire","service":"Prime Video","url":"https://www.primevideo.com/detail/0NQ60D0G95OX9VMBKURZBCAUP5"},{"title":"Anora (2024)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/anora-4ea682c1-f3ff-4f56-bc65-f3dd68a4af68"},{"title":"Apocalypto (2006)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/apocalypto-8ffd8849-2b05-4e7c-9846-2eeb247541ba"},{"title":"Argentina, 1985 (2022)","genre":"History","service":"Prime Video","url":"https://www.primevideo.com/detail/0HM2CPRAN241K811SGWRRH09BF"},{"title":"Ash (2025)","genre":"Science Fiction","service":"Hulu","url":"https://www.hulu.com/movie/ash-1dcc88ae-7ddf-4eef-a607-dee7b5c4f5ef"},{"title":"Babylon (2022)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/babylon-2db66bc4-c182-4bf8-b0cb-176cda6f1ffc"},{"title":"Barbarian (2022)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/barbarian-a513bfb2-acca-4a6e-ab76-bc52c35a4807"},{"title":"Batman (1989)","genre":"Family","service":"HBO Max"},{"title":"Batman Forever (1995)","genre":"Fantasy","service":"HBO Max"},{"title":"Batman Returns (1992)","genre":"Fantasy","service":"HBO Max"},{"title":"Battleship Potemkin (1925)","genre":"History","service":"YouTube","url":"https://www.youtube.com/watch?v=a_bkBbrdyyw"},{"title":"Beautiful Boy (2018)","genre":"Drama","service":"Prime Video","url":"https://www.primevideo.com/detail/0MAX9PU21GCLPGU9A9OCUILNF0"},{"title":"Beetlejuice Beetlejuice (2024)","genre":"Comedy","service":"HBO Max"},{"title":"Behind the Candelabra (2013)","genre":"LGBTQ+","service":"HBO Max"},{"title":"Being the Ricardos (2021)","genre":"Biography","service":"Prime Video","url":"https://www.primevideo.com/detail/0K9XSHXPSRFLUQWVPMEN78T128/"},{"title":"Black Box (2020)","genre":"Sci-fi","service":"Prime Video","url":"https://www.primevideo.com/detail/0RZIOONPSEKFJGRPEGR2OSQTFT/"},{"title":"Blood Simple (1985)","genre":"Thriller","service":"HBO Max"},{"title":"Borat Subsequent Moviefilm (2020)","genre":"Satire","service":"Prime Video","url":"https://www.primevideo.com/detail/0O2UR0DET7Q8BLWJVZL7G5WXZ4"},{"title":"Boss Level (2021)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/boss-level-622e81d6-ba3b-47f3-8e78-71fe742ade9f"},{"title":"Bring Her Back (2025)","genre":"Horror","service":"HBO Max"},{"title":"Brittany Runs a Marathon (2019)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0Q7JWTW0K5RGQKER8PIPE53CXK"},{"title":"Bullet Train (2022)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/bullet-train-59927b82-157f-426a-9a35-9f6d401fabae"},{"title":"Carnival of Souls (1962)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=vNYg4YWkp0k"},{"title":"Charade (1963)","genre":"Mystery","service":"YouTube","url":"https://www.youtube.com/watch?v=VhGNhwOtbVs"},{"title":"Coherence (2013)","genre":"Sci-fi","service":"Prime Video","url":"https://www.primevideo.com/detail/0M7QYGPOFI0F1Z15UO5STP3VZA"},{"title":"Come and See (1985)","genre":"War","service":"YouTube","url":"https://www.youtube.com/watch?v=zjIiApN6cfg"},{"title":"Companion (2025)","genre":"Thriller","service":"HBO Max"},{"title":"Contagion (2011)","genre":"Thriller","service":"HBO Max"},{"title":"Crazy Rich Asians (2018)","genre":"Comedy","service":"HBO Max"},{"title":"Cruel Intentions (1999)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/cruel-intentions-3106e34d-b2bd-461f-9606-7f9dfc7cc051"},{"title":"D.O.A. (1950)","genre":"Film noir","service":"YouTube","url":"https://www.youtube.com/watch?v=CRImBRV8Q1I"},{"title":"Dan in Real Life (2007)","genre":"Romance","service":"Hulu","url":"https://www.hulu.com/movie/dan-in-real-life-0abd8e32-99f2-4bf4-92a5-a937780b33e4"},{"title":"Dawn of the Planet of the Apes (2014)","genre":"Adventure","service":"HBO Max"},{"title":"Dead Man (1996)","genre":"Drama","service":"HBO Max"},{"title":"Deep Water (2022)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/deep-water-2c4ae82e-2c1b-41d5-a651-82189d1c8b2c"},{"title":"Dersu Uzala (1975)","genre":"Adventure","service":"YouTube","url":"https://www.youtube.com/watch?v=sFaL03SKEzE"},{"title":"Detour (1945)","genre":"Film noir","service":"YouTube","url":"https://www.youtube.com/watch?v=IjL1yJOuUIE"},{"title":"Die Hard (1988)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/die-hard-efc8250c-aeed-4ab7-a492-07064c826bc1"},{"title":"Die Hard 2 (1990)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/die-hard-2-42e75157-da7d-4409-b1f7-8ee4cdb6aeb5"},{"title":"Die Hard With a Vengeance (1995)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/die-hard-with-a-vengeance-a3eb1f34-04db-47e1-b067-303d67cd1252"},{"title":"Dirty Harry (1971)","genre":"Action","service":"HBO Max"},{"title":"Dumb Money (2023)","genre":"Comedy","service":"Hulu","url":"https://www.hulu.com/movie/dumb-money-01a1acb3-e983-40f3-84e8-3e24aa9a489b"},{"title":"Dune (2021)","genre":"Adventure","service":"HBO Max"},{"title":"Dune: Part Two (2024)","genre":"Action","service":"HBO Max"},{"title":"Edward Scissorhands (1990)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/edward-scissorhands-3c963714-a9a8-4a80-9f29-44c659172b6f"},{"title":"Emergency (2022)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0SMU1IN5249MPDYDA7HQ0IRKT2"},{"title":"Evil Dead Rise (2023)","genre":"Horror","service":"HBO Max"},{"title":"Fire Island (2022)","genre":"LGBTQ+","service":"Hulu","url":"https://www.hulu.com/movie/fire-island-c2abb64a-bf06-48fa-8465-c0958e2b8ecd"},{"title":"Friendship (2025)","genre":"Comedy","service":"HBO Max"},{"title":"Full Metal Jacket (1987)","genre":"Adventure","service":"HBO Max"},{"title":"Furiosa: A Mad Max Saga (2024)","genre":"Action","service":"HBO Max"},{"title":"Get Him to the Greek (2010)","genre":"Comedy","service":"HBO Max"},{"title":"Ghost Dog: The Way of the Samurai (2000)","genre":"Drama","service":"HBO Max"},{"title":"Ghostbusters (1984)","genre":"Fantasy","service":"Hulu","url":"https://www.hulu.com/movie/ghostbusters-0a7184af-7705-4884-bcef-908c27edb1af"},{"title":"Ghostbusters II (1989)","genre":"Fantasy","service":"Hulu","url":"https://www.hulu.com/movie/ghostbusters-ii-9ff68316-f6e5-475f-874c-7732f0c4dcf5"},{"title":"Godzilla Raids Again (Eng Sub) (1959)","genre":"Action","service":"HBO Max"},{"title":"Godzilla vs. Biollante (1989)","genre":"Science Fiction","service":"HBO Max"},{"title":"Godzilla vs. Mechagodzilla (1974)","genre":"Science Fiction","service":"HBO Max"},{"title":"Good Boy (2025)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/good-boy-b0db89a7-9303-463b-b44e-68ac4774ed9b"},{"title":"Good Luck, Have Fun, Don't Die (2025)","genre":"Science Fiction","service":"Hulu","url":"https://www.hulu.com/movie/good-luck-have-fun-dont-die-39d9aea5-a4f3-44b1-9d6c-539ff6fe3bef"},{"title":"Good Night Oppy (2022)","genre":"Documentary","service":"Prime Video","url":"https://www.primevideo.com/detail/0I7M2Z916M7VYZGXFMM35VQE8Q"},{"title":"Gremlins (1984)","genre":"Comedy","service":"HBO Max"},{"title":"Gremlins 2: The New Batch (1990)","genre":"Comedy","service":"HBO Max"},{"title":"Happy Death Day (2017)","genre":"Mystery","service":"HBO Max"},{"title":"Hereditary (2018)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/hereditary-c4374ac9-397a-4855-804e-8d25e3a87442"},{"title":"His Girl Friday (1940)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=kmYcT5gT6a4"},{"title":"Hold Your Breath (2024)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/hold-your-breath-88293110-9607-4764-b677-27082b8b83a2"},{"title":"Honey Boy (2019)","genre":"Drama","service":"Prime Video","url":"https://www.primevideo.com/detail/0P2JA5IHXQA3WXZHT84SX359M2"},{"title":"House on Haunted Hill (1959)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=09w7isSx650"},{"title":"Hustlers (2019)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/hustlers-a03d28ac-90ef-4e75-8f40-081a52e85f20"},{"title":"I Want You Back (2022)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0GDQT8Z4KR024388G4H9ESU846"},{"title":"Is This Thing On? (2025)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/is-this-thing-on-1e446703-7e1a-4771-a9c1-29522039eb54"},{"title":"Isle of Dogs (2018)","genre":"Adventure","service":"HBO Max"},{"title":"Ivan's Childhood (1962)","genre":"War","service":"YouTube","url":"https://www.youtube.com/watch?v=6Lnb1bI0VIk"},{"title":"Jerry Maguire (1996)","genre":"Sports","service":"HBO Max"},{"title":"Just Friends (2005)","genre":"Romance","service":"HBO Max"},{"title":"Keeper (2025)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/keeper-6bea1bac-f28a-4615-a965-4b464e0afb8c"},{"title":"Kin-dza-dza! (1986)","genre":"Sci-fi","service":"YouTube","url":"https://www.youtube.com/watch?v=EYHv8eJrW2Y"},{"title":"Kingdom of the Planet of the Apes (2024)","genre":"Drama","service":"HBO Max"},{"title":"Kingsman: The Secret Service (2014)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/kingsman-the-secret-service-7f0e7b22-0253-4819-b4ba-5d423073d28d"},{"title":"Kubo and the Two Strings (2016)","genre":"Fantasy","service":"HBO Max"},{"title":"Lady Snowblood (1973)","genre":"Action","service":"HBO Max"},{"title":"Late Night (2019)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0PUSINS986QIIVN4W7M8S2H24X"},{"title":"Less Than Zero (1987)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/less-than-zero-1c20a517-fd84-40d1-95e1-29ce8013e5dc"},{"title":"Life of Pi (2015)","genre":"Adventure","service":"HBO Max"},{"title":"Lord of the Flies (1963)","genre":"International","service":"HBO Max"},{"title":"Love, Simon (2018)","genre":"LGBTQ+","service":"HBO Max"},{"title":"MacGruber (2010)","genre":"Action","service":"HBO Max"},{"title":"Manchester by the Sea (2016)","genre":"Drama","service":"Prime Video","url":"https://www.primevideo.com/detail/0Q0MDP6VDCEF9XE1E1EDJ1XP84"},{"title":"Memento (2001)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/memento-a37446c6-eb54-4ded-97fd-7ae2c5488fd3"},{"title":"Mickey 17 (2025)","genre":"Drama","service":"HBO Max"},{"title":"Midsommar (2019)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/midsommar-0bb36f11-0d9a-4d80-b0a1-8815d27021cc"},{"title":"Mirror (1975)","genre":"Drama","service":"YouTube","url":"https://www.youtube.com/watch?v=NrMINC5xjMs"},{"title":"Moscow Does Not Believe in Tears (1980)","genre":"Drama","service":"YouTube","url":"https://www.youtube.com/watch?v=NTWA_7-ld_U"},{"title":"Mother/Android (2021)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/motherandroid-cbfee512-70d0-451c-a940-c2ea811eb9bf"},{"title":"My Man Godfrey (1936)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=25tTCL8Z8h8"},{"title":"Night at the Museum (2006)","genre":"Fantasy","service":"Hulu","url":"https://www.hulu.com/movie/night-at-the-museum-29c89abf-b956-4893-add2-804ce0dbe5d7"},{"title":"Night of the Living Dead (1968)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=g2lc9v2mktU"},{"title":"Night Patrol (2025)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/night-patrol-a4939d26-a2dc-457e-a8dd-1704a7d5c71c"},{"title":"Nightbitch (2024)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/nightbitch-db1d84bb-1922-4769-910a-2b61d81a9dd3"},{"title":"Nirvanna the Band the Show the Movie (2025)","genre":"Satire","service":"Hulu","url":"https://www.hulu.com/movie/nirvanna-the-band-the-show-the-movie-c48dcf13-d120-4574-bfcb-38cb196b539d"},{"title":"Nocturne (2020)","genre":"Horror","service":"Prime Video","url":"https://www.primevideo.com/detail/0HSXL6TGCKHB2Y52O9N00K3MS2"},{"title":"Nosferatu (1922)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=FC6jFoYm3xs"},{"title":"Ocean's Eleven (2001)","genre":"Drama","service":"HBO Max"},{"title":"Ocean's Twelve (2004)","genre":"Drama","service":"HBO Max"},{"title":"Once Upon a Time in China II (1992)","genre":"Action","service":"HBO Max"},{"title":"Open Water (2003)","genre":"Adventure","service":"HBO Max"},{"title":"Opus (2025)","genre":"Thriller","service":"HBO Max"},{"title":"Palm Springs (2020)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/palm-springs-f70dfd4d-dbfb-46b8-abb3-136c841bba11"},{"title":"Paterson (2016)","genre":"Drama","service":"Prime Video","url":"https://www.primevideo.com/detail/0R5P5HNRMEZ5ZARW30NVW5050G/"},{"title":"Plan 9 from Outer Space (1959)","genre":"Sci-fi","service":"YouTube","url":"https://www.youtube.com/watch?v=t43KXauHJZg"},{"title":"Poor Things (2023)","genre":"Science Fiction","service":"Hulu","url":"https://www.hulu.com/movie/poor-things-72867b3c-0c4e-4107-aff7-a1f876c7242f"},{"title":"Predator: Badlands (2025)","genre":"Science Fiction","service":"Hulu","url":"https://www.hulu.com/movie/predator-badlands-da3aa9ca-01ff-4b8f-91e0-d622a01b954d"},{"title":"Predator: Killer of Killers (2025)","genre":"Animation","service":"Hulu","url":"https://www.hulu.com/movie/predator-killer-of-killers-5ded19e6-73f5-4c65-a4f8-759bce8d1114"},{"title":"Prey (2022)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/prey-55349764-323e-4d0e-898f-a4c12c9bf615"},{"title":"Prospect (2018)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/prospect-1f6c675c-8e74-42cd-8dae-88a958a25741"},{"title":"Rise of the Planet of the Apes (2011)","genre":"Science Fiction","service":"HBO Max"},{"title":"Road House (2024)","genre":"Action","service":"Hulu","url":"https://www.hulu.com/movie/road-house-7cb3558e-0b0e-44e5-ba9b-44a30cdc775d"},{"title":"Romeo + Juliet (1996)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/romeo-juliet-c97b2a59-f33b-48a3-b558-a670d157a2e0"},{"title":"Romy and Michele's High School Reunion (1997)","genre":"Comedy","service":"Hulu","url":"https://www.hulu.com/movie/romy-and-micheles-high-school-reunion-b7b906db-5884-4493-b02a-e4aa3dca53dc"},{"title":"Royal Wedding (1951)","genre":"Comedy","service":"HBO Max"},{"title":"Safety Last! (1923)","genre":"Classics","service":"HBO Max"},{"title":"Saltburn (2023)","genre":"Thriller","service":"Prime Video","url":"https://www.primevideo.com/detail/0RUKC4SBCMVYTLG6SFGLEXLQTV"},{"title":"Scanners (1981)","genre":"Science Fiction","service":"HBO Max"},{"title":"Scream (1996)","genre":"Drama","service":"HBO Max"},{"title":"Sicario (2015)","genre":"Adventure","service":"HBO Max"},{"title":"Singin' in the Rain (1952)","genre":"Comedy","service":"HBO Max"},{"title":"Sixteen Candles (1984)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/sixteen-candles-153ae7f9-3419-4b23-b6c5-b93afbf47d44"},{"title":"Solaris (1972)","genre":"Sci-fi","service":"YouTube","url":"https://www.youtube.com/watch?v=Z8ZhQPaw4rE"},{"title":"Some Like It Hot (1959)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0SFDSP7K498DUPEF2Q8OLNS8U9"},{"title":"Sound of Metal (2019)","genre":"Music","service":"Prime Video","url":"https://www.primevideo.com/detail/0OWOY28NCAYY94VCM9FFFXRKS1"},{"title":"Space Jam (1996)","genre":"Sports","service":"HBO Max"},{"title":"Stalker (1979)","genre":"Sci-fi","service":"YouTube","url":"https://www.youtube.com/watch?v=Q3hBLv-HLEc"},{"title":"Steamboat Bill, Jr. (1928)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=eu0MxIWwIjc"},{"title":"Strange Days (1995)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/strange-days-a9e3b0ae-3306-45e7-94ff-52d794b7a1a3"},{"title":"Superman II (1981)","genre":"Adventure","service":"HBO Max"},{"title":"Superman: The Movie (1978)","genre":"Super Heroes","service":"HBO Max"},{"title":"Suspiria (2018)","genre":"Horror","service":"Prime Video","url":"https://www.primevideo.com/detail/0HVI5SK40XPKLXPD7ZO2L2BSJU"},{"title":"Thanksgiving (2023)","genre":"Thriller","service":"HBO Max"},{"title":"The 39 Steps (1935)","genre":"Thriller","service":"HBO Max"},{"title":"The 47 Ronin Part 1 (1941)","genre":"Drama","service":"HBO Max"},{"title":"The 47 Ronin Part 2 (1941)","genre":"Drama","service":"HBO Max"},{"title":"The Aeronauts (2019)","genre":"Adventure","service":"Prime Video","url":"https://www.primevideo.com/detail/0K06LPZGILVGRP93XMK7S8B1IQ"},{"title":"The Apartment (1960)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0R7AZ8B5YJNDLTXFIYG9WUA3LF"},{"title":"The Ascent (1977)","genre":"War","service":"YouTube","url":"https://www.youtube.com/watch?v=v21lQ449T3Y"},{"title":"The Assessment (2024)","genre":"Science Fiction","service":"Hulu","url":"https://www.hulu.com/movie/the-assessment-b46dd6dc-a59e-4373-bbb4-b2ff21cee695"},{"title":"The Birdcage (1996)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0IOUNDSASQP5OOA6V7DEXDE1ZG/"},{"title":"The Bob's Burgers Movie (2022)","genre":"Mystery","service":"Hulu","url":"https://www.hulu.com/movie/the-bobs-burgers-movie-a90a300b-2ee8-4446-84a8-441d37d06b86"},{"title":"The Boxtrolls (2014)","genre":"Fantasy","service":"Hulu","url":"https://www.hulu.com/movie/the-boxtrolls-97dd3d68-4fe4-427d-a975-77de60a0e46a"},{"title":"The Boy and the Beast (2015)","genre":"Action","service":"HBO Max"},{"title":"The Brain That Wouldn't Die (1962)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=q0dcplF29Qc"},{"title":"The Burial (2023)","genre":"Drama","service":"Prime Video","url":"https://www.primevideo.com/detail/0HX9WCDSYBBK2O22RXPHKWVO74"},{"title":"The Cabinet of Dr. Caligari (1920)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=zV00ylxcwXw"},{"title":"The Coachman (1961)","genre":"Drama","service":"YouTube","url":"https://www.youtube.com/watch?v=UqqB0HUFmUU"},{"title":"The Cranes Are Flying (1957)","genre":"War","service":"YouTube","url":"https://www.youtube.com/watch?v=2rINnJat-5k"},{"title":"The Devil Wears Prada (2006)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/the-devil-wears-prada-35ee3632-230a-4e4b-8520-46063f9282a3"},{"title":"The Diamond Arm (1969)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=MkHiu9fD820"},{"title":"The General (1926)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=DzspLWK9FEc"},{"title":"The Greatest Hits (2024)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/the-greatest-hits-ac6ed39b-a4e7-4f1c-b085-d071d52df314"},{"title":"The Hitch-Hiker (1953)","genre":"Film noir","service":"YouTube","url":"https://www.youtube.com/watch?v=XIeFKTbg3Aw"},{"title":"The Holiday (2006)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/the-holiday-7af0553f-ae86-49b9-b6a0-d034ad842b49"},{"title":"The Killing of a Sacred Deer (2017)","genre":"Thriller","service":"HBO Max"},{"title":"The Lady Vanishes (1938)","genre":"Mystery","service":"YouTube","url":"https://www.youtube.com/watch?v=npGKFh7JZh0"},{"title":"The Last Duel (2021)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/the-last-duel-5387fb0a-a16e-4118-a244-31056c6d396c"},{"title":"The Last Man on Earth (1964)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=ovXE-vdSAL4"},{"title":"The Life of Chuck (2024)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/the-life-of-chuck-aa6086a7-681c-47c3-8f3f-1461e60afffc"},{"title":"The Lobster (2015)","genre":"Fantasy","service":"HBO Max"},{"title":"The Long Goodbye (1973)","genre":"Mystery","service":"Prime Video","url":"https://www.primevideo.com/detail/0RV8PP1GYP0MNDWMXKFRM3UB68"},{"title":"The Lord of the Rings: The Fellowship of the Ring (2001)","genre":"Fantasy","service":"HBO Max"},{"title":"The Lord of the Rings: The Return of the King (2003)","genre":"Fantasy","service":"HBO Max"},{"title":"The Lord of the Rings: The Two Towers (2002)","genre":"Fantasy","service":"HBO Max"},{"title":"The Lost City of Z (2016)","genre":"Adventure","service":"Prime Video","url":"https://www.primevideo.com/detail/0QKCY2AM43P0P7HZE2QOCO0V3W"},{"title":"The Man from Earth (2007)","genre":"Sci-fi","service":"Prime Video","url":"https://www.primevideo.com/detail/0GCTJS3I22R4B5QQZ5JZFJIEWO"},{"title":"The Map of Tiny Perfect Things (2021)","genre":"Sci-fi","service":"Prime Video","url":"https://www.primevideo.com/detail/0JTEQ3D5W53895533FFE7CE3HM"},{"title":"The March of Fools (1975)","genre":"Comedy","service":"YouTube","url":"https://www.youtube.com/watch?v=4PvzT5WnNrA"},{"title":"The Mill (2023)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/the-mill-31c7f583-c7de-4fa4-82bc-27e7550d31db"},{"title":"The Most Dangerous Game (1932)","genre":"Adventure","service":"YouTube","url":"https://www.youtube.com/watch?v=_DXLTw22HOQ"},{"title":"The Neon Demon (2016)","genre":"Horror","service":"Prime Video","url":"https://www.primevideo.com/detail/0GBY3K5FB1JG3ZHYBJWEFQJZRK"},{"title":"The Night Is Short, Walk on Girl (Japanese Audio) (2017)","genre":"Romance","service":"HBO Max"},{"title":"The Phantom of the Opera (1925)","genre":"Horror","service":"YouTube","url":"https://www.youtube.com/watch?v=xZeMB8rbDAs"},{"title":"The Plague (2025)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/the-plague-b14f309a-2c24-4337-81ce-9e231e80b796"},{"title":"The Player (1992)","genre":"Drama","service":"HBO Max"},{"title":"The Prestige (2006)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/the-prestige-05acd25e-91b8-41b9-8e55-c34596b9dcdc"},{"title":"The Princess Bride (1987)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/the-princess-bride-101b3fed-3125-4009-91e8-40ca97f1229c"},{"title":"The Report (2019)","genre":"Drama","service":"Prime Video","url":"https://www.primevideo.com/detail/0KHG5WRPKQKR4WKVVUGX2PDNJ2"},{"title":"The Revenant (2015)","genre":"Drama","service":"HBO Max"},{"title":"The Rover (2014)","genre":"Adventure","service":"HBO Max"},{"title":"The Shape of Water (2017)","genre":"Fantasy","service":"HBO Max"},{"title":"The Stranger (1946)","genre":"Film noir","service":"YouTube","url":"https://www.youtube.com/watch?v=Q-iglYhLl-8"},{"title":"The Substance (2024)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/the-substance-b66a7d9d-7c2a-4c1e-ba72-53349817761f"},{"title":"The Tomorrow War (2021)","genre":"Sci-fi","service":"Prime Video","url":"https://www.primevideo.com/detail/0LDJ88I10ZI2Y3RR0BED2V6YQ5"},{"title":"The Usual Suspects (1995)","genre":"Thriller","service":"HBO Max"},{"title":"The Voyeurs (2021)","genre":"Thriller","service":"Prime Video","url":"https://www.primevideo.com/detail/0JPF2F5LH5X61ZC1C5468ZLSLK"},{"title":"The Wall (2017)","genre":"War","service":"Prime Video","url":"https://www.primevideo.com/detail/0GDS0GJW2875UYN969HCAYN8PD"},{"title":"The Wicker Man (1973)","genre":"Horror","service":"Prime Video","url":"https://www.primevideo.com/detail/0LVVRV5C1RUL4FENS3H7JFTKBE"},{"title":"The Wind Rises (2014)","genre":"Drama","service":"HBO Max"},{"title":"The Witch (2015)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/the-witch-8e1e1028-e7fe-4368-ba80-deddd1a92575"},{"title":"The Wolverine (2013)","genre":"Fantasy","service":"HBO Max"},{"title":"The X-Files: I Want to Believe (2008)","genre":"Thriller","service":"Hulu","url":"https://www.hulu.com/movie/the-x-files-i-want-to-believe-ac87b3bb-d5d1-4ea6-84c8-ad30a0994303"},{"title":"Thirteen Lives (2022)","genre":"Thriller","service":"Prime Video","url":"https://www.primevideo.com/detail/0N4FTQ4SLZT4K8KO6HFP7XSI1D"},{"title":"Three Billboards Outside Ebbing, Missouri (2017)","genre":"Drama","service":"HBO Max"},{"title":"Together Together (2021)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/together-together-68054ed9-6444-4294-8a5f-d02ec27bd3af"},{"title":"Totally Killer (2023)","genre":"Comedy","service":"Prime Video","url":"https://www.primevideo.com/detail/0M6L44JOO3ZKVPE4H3C26ZZJKG"},{"title":"True Lies (1994)","genre":"Adventure","service":"Hulu","url":"https://www.hulu.com/movie/true-lies-e2e3df17-2d2a-4086-bbfe-7540377b6124"},{"title":"Tusk (2014)","genre":"Horror","service":"HBO Max"},{"title":"Twin Peaks: Fire Walk With Me (1992)","genre":"Drama","service":"HBO Max"},{"title":"Walkabout (1971)","genre":"Adventure","service":"HBO Max"},{"title":"War for the Planet of the Apes (2017)","genre":"Drama","service":"HBO Max"},{"title":"While You Were Sleeping (1995)","genre":"Romance","service":"Hulu","url":"https://www.hulu.com/movie/while-you-were-sleeping-710d442b-7c53-4f71-ab04-e984414af51e"},{"title":"Wolf Man (2025)","genre":"Horror","service":"Hulu","url":"https://www.hulu.com/movie/wolf-man-cc403142-90a8-4846-b43a-4ef408d49868"},{"title":"Wonder Woman (2017)","genre":"Fantasy","service":"HBO Max"},{"title":"Young Ones (2014)","genre":"Drama","service":"Hulu","url":"https://www.hulu.com/movie/young-ones-be121c58-4e2b-480d-8dab-b596903e8c64"},{"title":"Zombieland (2009)","genre":"Adventure","service":"HBO Max"}];
const allowedFilm=m=>m&&typeof m.title==='string'&&/^(Hulu|HBO Max|HBO|Prime Video|Amazon Prime Video|Peacock|YouTube)$/i.test(m.service)&&/^(Included|Free with ads|Subscription|Free)$/i.test(m.access)&&/^https:\/\//.test(m.url);
const picks=(Array.isArray(data.movies)?data.movies:[]).filter(allowedFilm);
if(data.date==='2026-12-29'&&!picks.length)for(const [name,runtime] of [['The Princess Bride (1987)','1h 38m'],['Palm Springs (2020)','1h 30m']])picks.push({...libraryFilms.find(m=>m.title===name),runtime,access:'Included'});
const movies=[...picks,...libraryFilms.filter(m=>!picks.some(p=>p.title===m.title))];
const watchedKey='daily.movies.watched.v1';
let watched=new Set(read(watchedKey,[]));
data.joy=picks.find(m=>!watched.has(m.title))?.title||movies.find(m=>!watched.has(m.title))?.title||movies[0].title;
options.joy=movies.map(m=>m.title);
const moviePanel=`<div style="display:flex;align-items:center;gap:10px"><button type="button" id="movieSync" style="font-size:13px;padding:7px 10px;white-space:nowrap">↻ Movies</button><small id="movieStatus" role="status">Check a film to log it in Sheets.</small></div>
<details id="moviePanel" style="background:white;border-radius:12px;padding:4px 10px"><summary>Movie watchlist · <span id="watchCount"></span></summary>
<input id="movieSearch" type="search" aria-label="Search films" placeholder="Search title, year or genre" style="box-sizing:border-box;width:100%;font:16px system-ui;padding:8px">
<div style="display:flex;gap:6px;margin:8px 0"><select id="providerFilter" aria-label="Streaming service" style="min-width:0;flex:1;font-size:16px"><option value="">All services</option></select><select id="seenFilter" aria-label="Watch status" style="min-width:0;flex:1;font-size:16px"><option value="">All films</option><option value="no">Unwatched</option><option value="yes">Watched</option></select></div><div id="movieRows" style="max-height:52vh;overflow:auto"></div></details>`;
function showFilms(){
 const q=$('movieSearch').value.toLowerCase().trim(),service=$('providerFilter').value,seen=$('seenFilter').value;
 const visible=movies.filter(m=>(!service||service===m.service)&&(!seen||watched.has(m.title)===(seen==='yes'))&&(m.title+' '+(m.genre||'')).toLowerCase().includes(q));
 $('watchCount').textContent=movies.filter(m=>watched.has(m.title)).length+' of '+movies.length+' watched';
 $('movieRows').innerHTML=visible.map(m=>'<div class="todoRow" style="min-height:43px"><label><input type="checkbox" data-film="'+movies.indexOf(m)+'" '+(watched.has(m.title)?'checked':'')+'><span>'+esc(m.title)+'<br><small>'+esc(m.genre||m.access)+'</small></span></label>'+(m.url?link(m.url,m.service):esc(m.service))+'</div>').join('')||'No matching films.';
 state.joy.checked=watched.has(state.joy.value);
 $('task-joy').querySelector('input').checked=state.joy.checked
}
async function movieUpdate(api,m,checked){
 const readFilms=async()=>{
  const [head,...rows]=(await api('Movies!B5:F?valueRenderOption=UNFORMATTED_VALUE')).values||[];
  if(JSON.stringify(head)!==JSON.stringify(["Film","Watched","Watched in app (ET)","Service","Genre"]))throw Error('Check the Movies tab headers.');
  return rows
 };
 let rows=await readFilms();
 const done=r=>r[1]===true||r[1]==='TRUE';
 if(m){
  const i=rows.findIndex(r=>r[0]===m.title);
  if(rows.filter(r=>r[0]===m.title).length>1)throw Error('Duplicate film in Movies.');
  const stamp=checked?day+' '+new Date().toLocaleTimeString('en-GB',{timeZone:'America/New_York'}):'';
  if(i<0)await api('Movies!B5:F:append?valueInputOption=RAW',{values:[[m.title,checked,stamp,m.service,m.genre||'']]});
  else await api('Movies!C'+(i+6)+':D'+(i+6)+'?valueInputOption=RAW',{values:[[checked,stamp]]},'PUT');
  rows=await readFilms();
  if(!rows.some(r=>r[0]===m.title&&done(r)===checked))throw Error('Refresh Movies to check the result.')
 }
 watched=new Set(rows.filter(done).map(r=>r[0]));
 try{localStorage.setItem(watchedKey,JSON.stringify([...watched]))}catch{}
 showFilms();
 return m?(checked?'Watched · Saved to Sheets.':'Marked unwatched in Sheets.'):'Movies refreshed from Sheets.'
}
function sendFilm(m,checked){
 if(sheets.busy){showFilms();return}
 sheets.submit({kind:'movies',reset:showFilms,run:api=>movieUpdate(api,m,checked)})
}
function setupMovies(){
 for(const service of new Set(movies.map(m=>m.service)))$('providerFilter').add(new Option(service,service));
 $('movieSearch').oninput=$('providerFilter').onchange=$('seenFilter').onchange=showFilms;
 $('movieSync').onclick=()=>sendFilm();
 $('movieRows').onchange=e=>{e.stopPropagation();sendFilm(movies[Number(e.target.dataset.film)],e.target.checked)};
 showFilms()
}
function movieCard(title){
 const m=movies.find(x=>x.title===title);
 const label='<small class="lifeLabel">Cult classic</small>';
 if(!m)return label+esc(title);
 const watch=m.url?link(m.url,'Watch on '+m.service):esc(m.service);
 return label+'<b>'+esc(title)+'</b>'+(m.runtime?' · '+esc(m.runtime):'')+'<br>'+watch+(m.access?' · '+esc(m.access):'')
}
function card(k){
 if(k==='nature')return trailCard();
 const v=state[k].value,txt=k==='album'?'Album: '+v.title:v,ex=exercises.includes(k),body=txt.replace(/^(Cardio|Calisthenics|Strength & Core|Stretching & Mobility|Nature|Read|Creative|Mindfulness|Look forward to):\s*/i,'');
 const content=k==='joy'?movieCard(v):k==='read'?article(v):k==='album'?link('https://open.spotify.com/album/'+v.id,v.title):ex?body.split(' • ').map((p,i)=>'<span class="'+(i?'moveStep':'sessionMeta')+'">'+guide(p)+'</span>').join(''):'<small class="lifeLabel">'+labels[k]+'</small>'+esc(body);
 return '<div id="task-'+k+'" data-key="'+k+'" class="task'+(ex?' exercise':'')+'">'+(k==='album'?'':'<input type="checkbox" aria-label="'+esc(txt)+'" '+(state[k].checked?'checked':'')+'>')+(ex?'<strong>'+labels[k]+'</strong>':'')+'<span>'+content+'</span>'+(ex||(k==='joy'&&movies.length<2)?'':'<button class="swap" aria-label="Swap '+labels[k]+'">↻</button>')+'</div>'
}
for(const k in labels){if(k==="nature")continue;const events=db().events.filter(e=>e.edition===data.date&&e.key===k),last=events.at(-1),swap=events.filter(e=>e.action==='Swapped').at(-1);
const same=(a,b)=>a===b||!!(a?.id&&a.id===b?.id);
const value=!exercises.includes(k)&&swap&&(k!=="joy"||options.joy.includes(swap.value))&&(k!=="read"||essays.some(e=>e[0]===swap.value))&&(!swap.original||same(swap.original,data[k]))?swap.value:data[k];
state[k]={value,checked:last?.action==='Checked'&&same(last.value,value)}}
function songCard(song){
 if(!song || !song.title || !song.artist || !/^\d{4}$/.test(song.year) || !/^[A-Za-z0-9]{22}$/.test(song.id) || ![song.story,song.lyrics].every(u=>/^https:\/\/[^\s"]+$/.test(u)))return '';
 return '<style>#dailySong{margin:12px 0 0;padding:13px 15px 2px;background:#e5eee8;border-radius:15px;color:#193f35;overflow-wrap:anywhere}#dailySong h2{margin:0 0 5px;font-size:11px}#dailySong strong{font:700 20px/1.2 Georgia,serif}#dailySong span{font-size:14px;display:inline-block}#dailySong p{font-size:14px;line-height:1.4;margin:5px 0 0}#dailySong div{display:flex;gap:0 20px;flex-wrap:wrap}#dailySong a{display:inline-flex;align-items:center;min-height:44px;font:650 14px system-ui;text-underline-offset:3px}</style>'+
 '<section id="dailySong" aria-labelledby="dailySongLabel"><h2 id="dailySongLabel">SONG OF THE DAY</h2><strong>'+esc(song.title)+'</strong> <span> — '+esc(song.artist)+' · '+song.year+'</span>'+
 (song.note?'<p>'+esc(song.note)+'</p>':'')+'<div>'+link('https://open.spotify.com/track/'+song.id,'▶ Spotify')+link(song.story,'Behind the song')+link(song.lyrics,'Lyrics')+'</div></section>'
}
app.innerHTML='<div class="briefing-grid"><h2>DAILY BRIEFING</h2><h2>Album of the day</h2><div class="briefing-copy"><p class="daily-quote">'+link(data.source,'“'+data.quote+'”')+'<cite>— '+esc(data.author)+'</cite></p><p>'+link(data.daysLink,'NATIONAL DAY CALENDAR')+'<br>'+esc(data.days)+'</p></div>'+card('album')+'</div>'+songCard(data.song)+todoForm+
 part('MORNING',workout('conditioning')+workout('calisthenics'))+
 part('AFTERNOON',card('nature')+card('read')+canto_()+workout('lifting'))+
 part('EVENING',workout('flexibility')+card('joy')+moviePanel)+
 '<form id="reply"><label for="notes">How did the workout go?</label><textarea id="notes" maxlength="2000" rows="3" required placeholder="Sets, reps, effort and recovery"></textarea><div id="sheetFields" hidden><label for="sheetUrl">Tracker link for this device</label><input id="sheetUrl" style="width:100%;box-sizing:border-box;padding:8px;font-size:16px" type="text" autocomplete="off" autocapitalize="none" placeholder="Google Sheets URL"></div><button id="saveFeedback" type="submit">Save feedback</button><div role="status" hidden id="sheetStatus"></div></form>'+foodForm;
setupForms();
decorateAlbum($('task-album'));
function record(k,action,value){return save({key:k,action,value,original:data[k],text:k==='album'?value.title:value})}
app.onchange=e=>{
 const c=e.target;
 if(c.id==='pickTrail'){
  const value=area.routes[Number(c.value)]?.[0];
  if(value&&value!==state.nature.value&&record('nature','Swapped',value))state.nature={value,checked:false};
  $('task-nature').outerHTML=card('nature');return
 }
 if(c.type!=='checkbox')return;
 if(c.closest('#task-joy')){sendFilm(movies.find(m=>m.title===state.joy.value),c.checked);return}
 const k=c.closest('.task').dataset.key;if(record(k,c.checked?'Checked':'Unchecked',state[k].value))state[k].checked=c.checked;else c.checked=!c.checked;
};
const albumPool=[],albumParts=new Set(),albumMemory='daily.albumIds.v1';
let albumLoading=false;
async function loadAlbums(){
 if(albumLoading||albumParts.size===3)return;
 albumLoading=true;
 try{
  await Promise.allSettled([0,1,2].filter(i=>!albumParts.has(i)).map(async i=>{
   const {albums}=await jsonFetch('./music/records-1-'+i+'.json');
   if(!Array.isArray(albums))return;
   for(const [id,name,artist,year,genre,familiar] of albums){
    if(/^[a-zA-Z0-9]{22}$/.test(id)&&name&&artist&&year)albumPool.push({id,title:name+' — '+artist+' ('+year+')',genre,familiar})
   }
   albumParts.add(i)
  }))
 }finally{albumLoading=false}
}
function albumInfo(a){
 const title=a.title.replace(/\s*\(\d{4}\)$/,'');
 const cut=title.lastIndexOf(' — ');
 const clean=x=>x.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const artist=clean(cut<0?'':title.slice(cut+3));
 const name=(cut<0?title:title.slice(0,cut)).replace(/\s*[(\[][^)\]]*(remaster|deluxe|edition|expanded|anniversary)[^)\]]*[)\]]/ig,'').replace(/ - .*?(remaster|deluxe|edition).*$/i,'');
 return {key:artist+'|'+clean(name),artist,decade:a.title.match(/\((\d{3})\d\)$/)?.[1]}
}
function nextAlbum(){
 const recent=[...(Array.isArray(data.albumArchive)?data.albumArchive:[]),data.album,...db().events.filter(e=>e.key==='album'&&e.value?.id).slice(-100).map(e=>e.value),state.album.value].filter(a=>a?.title);
 const previous=recent.map(albumInfo),titles=new Set(previous.map(x=>x.key)),artists=new Set(previous.slice(-12).map(x=>x.artist));
 const used=new Set([...read(albumMemory,[]),...recent.map(a=>a.id)]);
 const last=previous.at(-1),current=state.album.value;
 const choices=albumPool.length?albumPool:options.album;
 const familiar=Math.random()<.46;
 const start=Math.floor(Math.random()*choices.length);
 let best=null,score=-Infinity;
 for(let i=0;i<choices.length;i++){
  const a=choices[(start+i)%choices.length];
  if(!a||a.id===current.id||!/^[a-zA-Z0-9]{22}$/.test(a.id))continue;
  const info=albumInfo(a);
  if(info.key===last.key)continue;
  const rank=(used.has(a.id)?0:32)+(titles.has(info.key)?0:16)+(artists.has(info.artist)?0:8)+(info.decade!==last.decade?4:0)+(a.genre&&a.genre!==current.genre?2:0)+(!!a.familiar===familiar?1:0);
  if(rank>score){best=a;score=rank}
  if(rank===63||i>=100&&score>=56)break
 }
 return best
}
function swapAlbum(b){
 if(albumParts.size<3)loadAlbums();
 const v=nextAlbum();
 if(!v){message('No other album loaded yet. Try again.');return}
 const prior=state.album.value;
 if(!record('album','Swapped',v))return;
 try{const ids=read(albumMemory,[]);localStorage.setItem(albumMemory,JSON.stringify([...new Set([...ids,prior.id,v.id])].slice(-18000)))}catch{}
 state.album={value:v,checked:false};
 b.closest('.task').outerHTML=card('album');
 decorateAlbum($('task-album'))
}
loadAlbums();
window.addEventListener('online',loadAlbums);
app.onclick=e=>{
 const b=e.target.closest('.swap');if(!b)return;
 const row=b.closest('.task'),k=row.dataset.key;
 if(k==='album')return swapAlbum(b);
 const items=k==="nature"?area.routes.map(r=>r[0]):[data[k],...options[k]].filter((v,i,a)=>i===a.findIndex(x=>(x.id||x)===(v.id||v)));
 const index=items.findIndex(v=>(v.id||v)===(state[k].value.id||state[k].value)),v=k==='joy'?([...items.slice(index+1),...items.slice(0,index)].find(t=>!watched.has(t))||items[(index+1)%items.length]):items[(index+1)%items.length];
 if(!record(k,'Swapped',v))return;
 state[k]={value:v,checked:false};row.outerHTML=card(k);if(k==='joy')showFilms();
};
const sheets=window.dailySheets();setupDante(sheets);setupMovies();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&sheets.connected&&!sheets.busy&&!hasDraft())sendTask('pull')});
$('reply').onsubmit=e=>{e.preventDefault();const text=$('notes').value.trim();if(text)sheets.submit({text,edition:data.date,workouts:exercises.map(k=>state[k].value).filter(Boolean)})};
const refreshButton=$('refresh');
let checking=false, lastCheck=0, navigating=false;
async function checkPage(manual=false){
 if(sheets.busy){if(manual)message('Wait for the save to finish.');return}
 if(navigating||refreshButton?.getAttribute('aria-busy')==='true'||(!manual&&(checking||document.hidden||Date.now()-lastCheck<1500)))return;
 if(hasDraft()){if(manual)message('Save or clear your entries first.');return}
 if(manual){refreshButton?.setAttribute('aria-busy','true');message('Refreshing page…')}
 checking=true;lastCheck=Date.now();
 try{
  const target='./?'+(manual?'refresh':'updated')+'='+Date.now();
  const [x,html]=await Promise.all([getEdition(),fetch(target,{cache:'no-store',signal:AbortSignal.timeout(9000)}).then(r=>{if(!r.ok)throw Error();return r.text()})]);
  const version=html.match(/id="daily-loader" data-version="([^"]+)"/)?.[1];
  if(!version||x.date<data.date)throw Error();
  if(sheets.busy||hasDraft()||navigating)return;
  if(manual||offline||day!==today()||version!==$('daily-loader')?.dataset.version||JSON.stringify(x)!==JSON.stringify(data)){
   navigating=true;try{localStorage.setItem(cache,JSON.stringify(x))}catch{}
   location.replace(target);
  }else $('warning').textContent=data.date===today()?'':'Showing the '+data.date+' edition. Today’s update is unavailable.';
 }catch{
  if(manual)message('Refresh failed. Keeping the current page.');
  $('warning').textContent='Could not check for updates. Showing '+data.date+'.';
 }finally{checking=false;if(!navigating)refreshButton?.removeAttribute('aria-busy')}
}
if(refreshButton)refreshButton.onclick=()=>checkPage(true);
else checkPage();
const resume=()=>checkPage(false);
document.addEventListener('visibilitychange',resume);
window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
window.addEventListener('focus',resume);
window.addEventListener('online',resume);
setInterval(resume,300000);
  (function(){
    const el=id=>document.getElementById(id),arrow=el('locate'),panel=el('places'),notice=el('placeStatus'),edition=el('edition'),original=edition.textContent,box=el('localWeather'),key='daily.weather.v1';

    let seq=0;
    function open(on){panel.hidden=!on;arrow.setAttribute('aria-expanded',String(on))}
    arrow.onclick=()=>{seq++;notice.textContent='';open(panel.hidden)};
    const weather=el('forecastText'),solar=el('solarText'),baseWeather=weather.innerHTML;
    function drawSky(day,rise,set){
      const wx=weather.textContent.toLowerCase();
      const snow=/snow|flurr|sleet/.test(wx),storm=/thunder|storm/.test(wx),rain=/rain|drizzle|shower/.test(wx.replace(/rain chance[^.]*|chance of rain[^.]*/g,''));
      const fog=/fog|mist|haze/.test(wx),sunny=/clear|sunny|sunshine|partly/.test(wx);
      const show=(id,on)=>el(id).style.display=on?'':'none';
      show('cloud',/cloud|overcast/.test(wx)||rain||snow||storm||fog||/partly/.test(wx));
      show('shine',sunny);show('snow',snow);show('bolt',storm);show('rain',rain&&!snow&&!storm);show('fog',fog);
      show('symbol',sunny||snow||storm||rain||fog||/cloud|overcast/.test(wx));
      el('rise').textContent=rise||'—';el('set').textContent=set||'—';
      const t=Date.parse(day);
      if(!Number.isFinite(t)){el('phase').textContent='—';el('lit').removeAttribute('d');return}
      // Approximate local-day lunar phase from a reference new moon.
      const age=(t+43200000-Date.UTC(2000,0,6,18,14))/86400000/29.530588853;
      const phase=age-Math.floor(age),c=Math.cos(2*Math.PI*phase),side=phase<0.5?1:0;
      el('phase').textContent=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'][Math.round(phase*8)%8];
      el('lit').setAttribute('d','M0 -13 A13 13 0 0 '+side+' 0 13 A'+Math.abs(c*13)+' 13 0 0 '+(c<0?side:1-side)+' 0 -13Z');
    }
    function editionSky(){
      const src=solar.textContent,read=name=>(src.match(new RegExp(name+'[^0-9]*([0-9]{1,2}:[0-9]{2} *(?:am|pm)?)','i'))||[])[1];
      const rise=read('sunrise'),set=read('sunset');
      solar.hidden=!!(rise&&set);drawSky(original.split('|')[0].trim(),rise,set);
    }
    editionSky();
    function defaults(){
      edition.textContent=original;box.hidden=true;
      weather.innerHTML=baseWeather;editionSky();
    }
    el('resetTown').onclick=()=>{seq++;defaults();chooseTrails(null);try{localStorage.removeItem(key)}catch(e){}notice.textContent='';open(false)};
    async function get(url){
      const c=new AbortController(),timer=setTimeout(()=>c.abort(),10000);
      try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error();return await r.json()}finally{clearTimeout(timer)}
    }
    function clock(t){if(!t)return 'unavailable';const h=Number(t.slice(11,13));return (h%12||12)+t.slice(13,16)+(h<12?' AM':' PM')}
    async function forecast(place,restore=false){
      const [label,lat,lon]=place,id=++seq;chooseTrails(place);
      if(typeof label!=='string'||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
      notice.textContent='Updating weather…';
      try{
        const query=new URLSearchParams({latitude:lat,longitude:lon,timezone:'auto',forecast_days:1,temperature_unit:'fahrenheit',daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset'});
        const data=await get('https://api.open-meteo.com/v1/forecast?'+query);
        if(id!==seq)return;
        const d=data.daily,high=d.temperature_2m_max[0],low=d.temperature_2m_min[0],rain=d.precipitation_probability_max[0],v=d.weather_code[0];
        if(!Number.isFinite(high)||!Number.isFinite(low)||!d.time[0])throw Error();
        const summary=v==null?'Forecast':v===0?'☀️ Clear':v<3?'🌤️ Partly cloudy':v===3?'☁️ Overcast':v<50?'🌫️ Fog':v<60?'🌦️ Drizzle':v<70?'🌧️ Rain':v<80?'🌨️ Snow':v<83?'🌦️ Showers':v<90?'🌨️ Snow showers':'⛈️ Thunderstorms';
        weather.textContent=summary.replace(/^[^a-z]+/i,'')+' · High '+Math.round(high)+'°F · Low '+Math.round(low)+'°F';
        weather.textContent+=' · Precipitation '+(Number.isFinite(rain)?rain+'%':'unavailable');
        box.title='Open-Meteo · '+d.time[0]+' · Local time';
        edition.textContent=original.split('|')[0].trim()+' | '+label;
        solar.hidden=true;drawSky(d.time[0],clock(d.sunrise[0]),clock(d.sunset[0]));
        box.hidden=false;notice.textContent='';open(false);
        try{localStorage.setItem(key,JSON.stringify(place))}catch(e){notice.textContent='Location set for this visit.'}
      }catch(e){if(id===seq)notice.textContent='Couldn’t get the forecast for '+label+'. Showing the previous forecast.'}
    }

    el('here').onclick=()=>{
      const id=++seq;
      notice.textContent='Finding your location…';
      const fallback=()=>{if(id===seq)notice.textContent='Location unavailable. Choose a city or enter a ZIP.'};
      try{navigator.geolocation.getCurrentPosition(({coords})=>{
        if(id!==seq)return;
        const lat=Math.round(coords.latitude*10)/10,lon=Math.round(coords.longitude*10)/10;

        forecast(['Current area',lat,lon]);
      },fallback,{enableHighAccuracy:false,maximumAge:60000,timeout:9000})}catch(e){fallback()}
    };
    el('findTown').onclick=async()=>{
      const id=++seq,q=el('town').value.trim(),results=el('matches');
      results.replaceChildren();
      if(q.length<2){notice.textContent='Enter a city or ZIP.';return}
      notice.textContent='Looking up cities…';
      try{
        const data=await get('https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name='+encodeURIComponent(q));
        if(id!==seq)return;
        notice.textContent=data.results?.length?'Choose your city.':'No match. Try just the city name.';
        for(const r of data.results||[]){
          const b=document.createElement('button');b.textContent=[r.name,r.admin1,r.country_code].filter(Boolean).join(', ');
          b.onclick=()=>forecast([b.textContent,r.latitude,r.longitude]);results.appendChild(b);
        }
      }catch(e){if(id===seq)notice.textContent='City search unavailable. Try current location.'}
    };
    el('town').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('findTown').click()}};
    try{const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved))forecast(saved,true)}catch(e){}
  })();
  
})();