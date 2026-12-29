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
  if(kind==='tasks'){submit=$('taskSync');status=$('taskStatus')}
  $('sheetFields').style.gridColumn='1/-1';
  if(!busy)(kind==='tasks'?$('taskStatus'):submit).before($('sheetFields'))
 }
 let draft=null,sending=false;
 function report(t){
  status.textContent=t;status.hidden=!t;
  submit.textContent=kind==='tasks'?(busy?'…':'↻ Tasks'):busy&&sending?'Saving…':kind==='food'?'Save entry':'Save feedback';
  for(const b of document.querySelectorAll('#todos button,#todos input'))b.disabled=busy;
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
   if(kind==='tasks'){
    const result=await draft.run(api);delete drafts.tasks;draft=null;return finish(result)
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
 function finish(t){if(kind==='tasks'&&draft)draft.reset?.();busy=false;sending=false;report(t)}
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
  if(kind==='tasks'||!draft||draft.key!==key)draft=drafts[kind]={...entry,key,time:new Date().toISOString(),syncId:crypto.randomUUID()};
  if(token&&Date.now()<expiry)return write();
  if(!ready){load();if(kind==='tasks')entry.reset();report('Loading Google sign-in. Tap again when ready.');return}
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
function canto_(number,done) {
  const part=number<=34?0:number<=67?1:2;
  const name=['Inferno','Purgatorio','Paradiso'][part], path=name.toLowerCase();
  const n=number-[0,34,67][part];
  const roman='X'.repeat(Math.floor(n/10))+['','I','II','III','IV','V','VI','VII','VIII','IX'][n%10];
  const page='https://digitaldante.columbia.edu/dante/divine-comedy/'+path+'/'+path+'-'+(number===36?'2-2':n)+'/';
  const text='https://www.gutenberg.org/files/1004/1004-h/1004-h.htm#Canto'+'I'.repeat(part+1)+'.'+roman;
  const title=name+' · Canto '+roman;
  return '<div class="task"><input type="checkbox" aria-label="Mark '+title+' as read" data-canto="'+number+'" '+(done?'checked':'')+'><div><small class="lifeLabel">Dante · The Divine Comedy</small><a target="_blank" rel="noopener" href="'+page+'">'+title+'</a><br><small>Digital Dante · <a target="_blank" rel="noopener" href="'+text+'">Longfellow translation</a></small><br><small id="reading" role="status">'+readingHint_(number,done)+'</small></div></div>';
}
function readingHint_(n,done){
  return !done?'Check when read to advance tomorrow.':n===100?'Complete · All 100 cantos read.':'Read · Next canto tomorrow.';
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
const movies=(Array.isArray(data.movies)?data.movies:[]).filter(m=>m&&typeof m.title==='string'&&m.title&&m.service);
options.joy=movies.map(m=>m.title);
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
let s=db(),advance=s.finished&&s.finished<day&&s.canto<100,n=advance?s.canto+1:s.canto,done=!!s.finished&&!advance;
app.innerHTML='<div class="briefing-grid"><h2>DAILY BRIEFING</h2><h2>Album of the day</h2><div class="briefing-copy"><p class="daily-quote">'+link(data.source,'“'+data.quote+'”')+'<cite>— '+esc(data.author)+'</cite></p><p>'+link(data.daysLink,'NATIONAL DAY CALENDAR')+'<br>'+esc(data.days)+'</p></div>'+card('album')+'</div>'+todoForm+
 part('MORNING',workout('conditioning')+workout('calisthenics'))+
 part('AFTERNOON',card('nature')+card('read')+canto_(n,done)+workout('lifting'))+
 part('EVENING',workout('flexibility')+card('joy'))+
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
 if(c.dataset.canto){if(save({action:c.checked?'Read':'Unread',text:'Dante · '+n},{canto:n,finished:c.checked?day:''}))$('reading').textContent=readingHint_(n,c.checked);else c.checked=!c.checked;return}
 const k=c.closest('.task').dataset.key;if(record(k,c.checked?'Checked':'Unchecked',state[k].value))state[k].checked=c.checked;else c.checked=!c.checked;
};
function nextAlbum(){
 const choices=[...options.album,...(Array.isArray(data.albumArchive)?data.albumArchive:[]),data.album];
 const key=a=>norm(a.title).replace(/[^a-z0-9]/g,'');
 const used=new Map(),seen=new Set(),ids=new Set();
 for(const e of db().events)if(e.key==='album'&&e.value?.title){
  if(e.original?.title&&!used.has(key(e.original)))used.set(key(e.original),Date.parse(e.time)-1);
  used.set(key(e.value),Date.parse(e.time));
 }
 const current=state.album.value;
 used.set(key(data.album),Math.max(used.get(key(data.album))||0,Date.parse(data.date+'T05:00:00Z')));
 const valid=choices.filter(a=>{
   if(!a?.title||!/^\w{22}$/.test(a.id)||ids.has(a.id)||seen.has(key(a))||a.id===current.id||key(a)===key(current))return false;
   ids.add(a.id);seen.add(key(a));return true;
 });
 const offset=Math.floor(Date.parse(data.date)/86400000)%valid.length;
 valid.push(...valid.splice(0,offset));
 valid.sort((a,b)=>(used.get(key(a))||0)-(used.get(key(b))||0));
 return valid[0];
}
app.onclick=e=>{
 const b=e.target.closest('.swap');if(!b)return;
 const row=b.closest('.task'),k=row.dataset.key,items=k==="nature"?area.routes.map(r=>r[0]):[data[k],...options[k]].filter((v,i,a)=>i===a.findIndex(x=>(x.id||x)===(v.id||v)));
 const index=items.findIndex(v=>(v.id||v)===(state[k].value.id||state[k].value)),v=k==="album"?nextAlbum():items[(index+1)%items.length];
 if(!record(k,'Swapped',v))return;
 state[k]={value:v,checked:false};row.outerHTML=card(k);if(k==='album')decorateAlbum($('task-album'));
};
const sheets=window.dailySheets();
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