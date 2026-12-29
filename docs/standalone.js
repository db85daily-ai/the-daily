"use strict";
(async function(){
const options={"album":[{"title":"OK Computer — Radiohead (1997)","id":"6dVIqQ8qmQ5GBnJ9shOYGE"},{"title":"The Universe Smiles Upon You — Khruangbin (2015)","id":"2OPcQNLP8DQVumD8kBRAH3"}],"nature":["Sketch the outline of a tree.","Look for a bird and note how it moves."],"read":["Read one poem twice.","Read the opening paragraph of a classic novel aloud."],"creative":["Play a short melody and vary its rhythm.","Photograph a reflection."],"mind":["Pause for one quiet minute.","Name five colors around you."],"joy":["Make time for a favorite film.","Pick a book for tonight."]};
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
    fillCover(cover,spotify.href,albumId,title,artist,[oldImage,coverSource,knownArt[albumId],data.album.id===albumId?data.album.cover:null]).catch(()=>{if(cover.isConnected&&cover.querySelector(".art-fallback"))cover.querySelector(".art-fallback").textContent="Open album in Spotify"});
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
const cache='daily.edition.v7',logKey='daily.activity.v7';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
let timer;function message(t){$('msg').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('msg').textContent='',3400)}
if(location.hash.startsWith('#https://script.google.com/'))history.replaceState(null,'',location.pathname+location.search);
let data=read(cache,null);
async function getEdition(){
 const res=await fetch('./edition.json?ts='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(9000)});
 if(!res.ok)throw Error();
 const x=await res.json();
 if(!/^\d{4}-\d\d-\d\d$/.test(x.date)||!x.album?.id||!x.quote)throw Error();
 return x
}
try{data=await getEdition();try{localStorage.setItem(cache,JSON.stringify(data))}catch{}}catch{if(!data){app.textContent='Unable to load this edition. ';let retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>location.reload();app.append(retry);return}}
if(data.date!==day)$('warning').textContent='Showing the '+data.date+' edition. Today’s update is unavailable.';
$('edition').textContent=new Date(data.date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
$('forecastText').textContent='Tap the arrow to set your weather location';$('solarText').textContent='';
const plan=read('private.plan.'+data.date,{});Object.assign(data,plan);
const db=()=>read(logKey,{events:[],canto:1,finished:''});
function save(event,extra={}){
 try{const s=db();Object.assign(s,extra);s.events.push({time:new Date().toISOString(),day,edition:data.date,...event});localStorage.setItem(logKey,JSON.stringify(s));showHistory();message('Saved on this device');return true}
 catch{message('Could not save. Check device storage.');return false}
}
function showHistory(){$('history').textContent=db().events.slice(-60).reverse().map(x=>x.day+' · '+x.action+' · '+x.text).join('\n\n')||'No entries on this device yet.'}

function privatePanel(){
return '<details id="plan"><summary>Load private plan</summary><form id="importPlan"><label for="planText">Paste today’s print edition</label><textarea id="planText" rows="4" placeholder="Copy all text from your Google Doc, including the date and workout headings."></textarea><button>Load on this device</button><p role="status" id="importStatus"></p><small>Only the workouts, schedule and guide links are saved in this browser.</small></form></details>'+
 (plan.schedule?.length?'<h2>SCHEDULE &amp; PRIORITIES</h2>'+plan.schedule.map(x=>'<p>'+esc(x)+'</p>').join(''):'')+'<h2>MOVEMENT &amp; RECOVERY</h2>'+
 (plan.lifting?exercises.map(card).join(''):'<p>Load your private plan above to see the three workouts.</p>')
}
function bindImport(){
 let guides={};
 $('planText').onpaste=e=>{
   guides={};const raw=e.clipboardData.getData('text/html');if(!raw)return;
   const template=document.createElement('template');template.innerHTML=raw;
   for(const a of template.content.querySelectorAll('a[href]'))try{
    const u=new URL(a.getAttribute('href')),href=u.hostname==='www.google.com'&&u.pathname==='/url'?u.searchParams.get('q'):u.href;
    const name=a.textContent.trim();if(name&&name.length<70&&/^https:\/\//.test(href))guides[name]=href;
   }catch{}
 };
 $('importPlan').onsubmit=e=>{
   e.preventDefault();const lines=$('planText').value.split(/\r?\n/).map(t=>t.trim().replace(/^[☐☑□✓•\s]+/,'')).filter(Boolean),p={guides,schedule:[]};
   const date=lines.find(x=>/\b20\d\d\b/.test(x))?.split('|')[0].trim();
   const parsed=new Date(date+' 12:00 UTC');
   if(date!==data.date&&(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==data.date)){$('importStatus').textContent='Include a matching edition date ('+data.date+').';return}
   const i=lines.indexOf('SCHEDULE & PRIORITIES'),j=lines.indexOf('MOVEMENT & RECOVERY');
   if(i>=0&&j>i)p.schedule=lines.slice(i+1,j);
   for(const k of exercises){p[k]=lines.find(x=>x.toLowerCase().startsWith(labels[k].toLowerCase()+':'));if(!p[k]){$('importStatus').textContent='Missing '+labels[k]+'. Copy the full edition.';return}}
   try{localStorage.setItem('private.plan.'+data.date,JSON.stringify(p));location.reload()}catch{$('importStatus').textContent='Could not save on this device.'}
 };
}

const labels={conditioning:'Cardio',lifting:'Strength & Core',flexibility:'Stretching & Mobility',nature:'Nature',read:'Reading',creative:'Creative practice',mind:'Mindfulness',joy:'Look forward to',album:'Album'};
const exercises=['conditioning','lifting','flexibility'], state={};
function guide(t){
 let parts=[String(t)], keys=Object.keys(data.guides||{}).sort((a,b)=>b.length-a.length);
 for(const k of keys){if(!k)continue;parts=parts.flatMap(p=>{if(typeof p!=='string')return [p];const i=p.toLowerCase().indexOf(k.toLowerCase());if(i<0)return [p];return [p.slice(0,i),{html:link(data.guides[k],p.slice(i,i+k.length))},p.slice(i+k.length)]})}
 return parts.map(p=>typeof p==='string'?esc(p):p.html).join('')
}
function card(k){
 const v=state[k].value,txt=k==='album'?'Album: '+v.title:v,ex=exercises.includes(k),body=txt.replace(/^(Cardio|Strength & Core|Stretching & Mobility|Nature|Read|Creative|Mindfulness|Look forward to):\s*/i,'');
 const content=k==='album'?link('https://open.spotify.com/album/'+v.id,v.title):ex?body.split(' • ').map((p,i)=>'<span class="'+(i?'moveStep':'sessionMeta')+'">'+guide(p)+'</span>').join(''):'<small class="lifeLabel">'+labels[k]+'</small>'+esc(body);
 return '<div id="task-'+k+'" data-key="'+k+'" class="task'+(ex?' exercise':'')+'"><input type="checkbox" aria-label="'+esc(txt)+'" '+(state[k].checked?'checked':'')+'>'+(ex?'<strong>'+labels[k]+'</strong>':'')+'<span>'+content+'</span>'+(ex?'':'<button class="swap" aria-label="Swap '+labels[k]+'">↻</button>')+'</div>'
}
for(const k in labels){const last=db().events.filter(e=>e.edition===data.date&&e.key===k).pop();state[k]={value:last?.value||data[k],checked:last?.action==='Checked'}}
let s=db(),advance=s.finished&&s.finished<day&&s.canto<100,n=advance?s.canto+1:s.canto,done=!!s.finished&&!advance;
app.innerHTML='<div class="briefing-grid"><h2>DAILY BRIEFING</h2><h2>Album of the day</h2><div class="briefing-copy"><p class="daily-quote">'+link(data.source,'“'+data.quote+'”')+'<cite>— '+esc(data.author)+'</cite></p><p>'+link(data.daysLink,'NATIONAL DAY CALENDAR')+'<br>'+esc(data.days)+'</p></div>'+card('album')+'</div>'+privatePanel()+
'<form id="reply"><label for="notes">How did the workout go?</label><textarea id="notes" maxlength="2000" rows="3" required placeholder="Sets, reps, effort and recovery"></textarea><button>Save feedback</button><small>Notes and activity stay in this browser. Export before clearing site data.</small><details><summary>Activity log</summary><p id="history"></p><button type="button" id="export">Export log</button></details></form><h2>LIFE ENRICHMENT</h2>'+card('nature')+card('read')+canto_(n,done)+card('creative')+'<h2>EVENING</h2>'+card('mind')+card('joy')+'<p>'+esc(data.reflection)+'</p>';
bindImport();showHistory();decorateAlbum($('task-album'));
function record(k,action,value){return save({key:k,action,value,text:k==='album'?value.title:value})}
app.onchange=e=>{
 const c=e.target;if(c.type!=='checkbox')return;
 if(c.dataset.canto){if(save({action:c.checked?'Read':'Unread',text:'Dante · '+n},{canto:n,finished:c.checked?day:''}))$('reading').textContent=readingHint_(n,c.checked);else c.checked=!c.checked;return}
 const k=c.closest('.task').dataset.key;if(record(k,c.checked?'Checked':'Unchecked',state[k].value))state[k].checked=c.checked;else c.checked=!c.checked;
};
app.onclick=e=>{
 const b=e.target.closest('.swap');if(!b)return;
 const row=b.closest('.task'),k=row.dataset.key,items=[data[k],...options[k]].filter((v,i,a)=>i===a.findIndex(x=>(x.id||x)===(v.id||v)));
 const index=items.findIndex(v=>(v.id||v)===(state[k].value.id||state[k].value)),v=items[(index+1)%items.length];
 if(!record(k,'Swapped',v))return;
 state[k]={value:v,checked:false};row.outerHTML=card(k);if(k==='album')decorateAlbum($('task-album'));
};
$('reply').onsubmit=e=>{e.preventDefault();const text=$('notes').value.trim();if(text&&save({action:'Feedback',text,workouts:exercises.map(k=>state[k].value)}))$('notes').value=''};
$('export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db(),null,2)],{type:'application/json'}));a.download='Daily-log-'+day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)};
let checkedAt=Date.now();
async function refresh(){if(document.hidden||$('notes').value||$('planText').value||Date.now()-checkedAt<60000)return;checkedAt=Date.now();try{const x=await getEdition();if(day!==today()||x.date>data.date)location.reload()}catch{}}
document.addEventListener('visibilitychange',refresh);setInterval(refresh,600000);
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
    el('resetTown').onclick=()=>{seq++;defaults();try{localStorage.removeItem(key)}catch(e){}notice.textContent='';open(false)};
    async function get(url){
      const c=new AbortController(),timer=setTimeout(()=>c.abort(),10000);
      try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error();return await r.json()}finally{clearTimeout(timer)}
    }
    function clock(t){if(!t)return 'unavailable';const h=Number(t.slice(11,13));return (h%12||12)+t.slice(13,16)+(h<12?' AM':' PM')}
    async function forecast(place,restore=false){
      const [label,lat,lon]=place,id=++seq;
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
        el('wxDay').textContent=d.time[0]+' · Local time · ';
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