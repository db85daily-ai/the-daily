// The Daily | Deploy as yourself, anyone with the deployment URL can submit feedback.
const plannerId = '1QDcn-wzEzBAeVHGWGIiN1rZxHt7yHg5-1GTnsUAAI40';
const feedbackLog = '1J_M658kxYHf0qQwKtdl6lH58ql2SPFtY4fW8GbBRBHg';
function workout_(rows) {
  const start=rows.findIndex(p=>p.getText().trim()==='MOVEMENT & RECOVERY');
  if(start<0)return null;
  let end=start+1;
  while(end<rows.length&&!/^[A-Z &,]+$/.test(rows[end].getText().trim()))end++;
  const date=rows[1].getText().split('|')[0].trim();
  const plan=rows.slice(start+1,end).map(p=>p.getText()).join('\n');
  if(!plan.trim())return null;
  const version=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,date+'|'+plan));
  return {date,plan,version,end};
}

function saveFeedback(id,version,message){
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)||typeof message!=='string'||!message.trim()||message.length>2000)throw Error('Invalid reply');
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet=SpreadsheetApp.openById(feedbackLog).getSheetByName('Feedback');
    const last=sheet.getLastRow();
    if(last<5||sheet.getRange('F5').getValue()!=='Submission ID')throw Error('Check log');
    if(last>5&&sheet.getRange(6,6,last-5,1).createTextFinder(id).matchEntireCell(true).findNext())return 'saved';
    const rows=DocumentApp.openById(plannerId).getBody().getParagraphs().filter(p=>p.getText().trim());
    tasks_(rows);
    const workout=workout_(rows);
    if(!workout||workout.version!==version)return 'changed';
    const timestamp=Utilities.formatDate(new Date(),'America/New_York','yyyy-MM-dd HH:mm:ss');
    if(last>=sheet.getMaxRows())sheet.insertRowsAfter(last,100);
    const values=[timestamp,workout.date,message.trim(),workout.plan,id];
    const row=sheet.getRange(last+1,2,1,5);
    row.setWrap(true).setVerticalAlignment('top').setFontSize(10);
    row.setRichTextValues([values.map(v=>SpreadsheetApp.newRichTextValue().setText(v).build())]);
    SpreadsheetApp.flush();
    return 'saved';
  } finally {lock.releaseLock()}
}

function doGet(e) {
  if(e && e.parameter && e.parameter.bridge) return dailyBridge_(String(e.parameter.bridge));
  const esc = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const doc = DocumentApp.openById(plannerId);
  const rows = doc.getBody().getParagraphs().filter(p=>p.getText().trim());
  const date = rows[1].getText().split('|')[0].trim();
  const today = Utilities.formatDate(new Date(),'America/New_York','EEEE, MMMM d, yyyy');
  const items=loadTasks_(rows);
  let html='', section='', cover='', weather='', solar='';
  // Keep the source headings and row indexes stable for logged tasks and swaps.
  const enrichment=new Set(['NATURE','CONNECTION & GENEROSITY','READING, CREATIVITY & MUSIC','LIFE ENRICHMENT']);
  let lifeShown=false,reading=reading_();
  function startLife(){
    if(!lifeShown){html+='<h2>LIFE ENRICHMENT</h2>';lifeShown=true}
  }
  function addDante(){
    if(reading){startLife();html+=reading;reading=''}
  }
  const workout=workout_(rows);
  for (let i=2;i<=rows.length;i++) {
    if(workout&&i===workout.end)html+=`<form id="reply" data-version="${workout.version}">
      <label for="notes">How did the workout go?</label>
      <textarea id="notes" rows="3" maxlength="2000" required placeholder="Which workout? Include minutes, sets, reps, weight, effort (1–10) and how you felt."></textarea>
      <button type="submit">Save feedback</button> <span role="status"></span>
    </form>`;
    if(i===rows.length||rows[i].getText().trim()==='EVENING')addDante();
    if(i===rows.length)break;
    const p=rows[i];
    const t=p.editAsText(), raw=t.getText();
    if (/^[A-Z &,]+$/.test(raw)) {
      section=raw;
      if(enrichment.has(raw)){startLife();continue}
      html+=raw==='MOVEMENT & RECOVERY'?'<h2 class="exerciseHead">MOVEMENT &amp; RECOVERY</h2>':'<h2>'+esc(raw)+'</h2>';
      continue;
    }
    const task=/^☐/.test(raw);
    const starts=t.getTextAttributeIndices();
    let line='';
    starts.forEach((start,i)=>{
      const link=t.getLinkUrl(start);
      const label=esc(raw.slice(start,starts[i+1]??raw.length).replace(/^☐\s*/,''));
      if (/^https:\/\//i.test(link||'')) {
        line+='<a target="_blank" rel="noopener noreferrer" href="'+esc(link)+'">'+label+'</a>';
        if (/^https:\/\/open\.spotify\.com\/album\/[a-zA-Z0-9]+$/.test(link)) {
          try {
            const data=JSON.parse(UrlFetchApp.fetch('https://open.spotify.com/oembed?url='+encodeURIComponent(link)).getContentText());
            if (/^https:\/\/i\.scdn\.co\//.test(data.thumbnail_url)) cover='<img alt="Album artwork" width="76" height="76" src="'+esc(data.thumbnail_url)+'">';
          } catch(e) { /* Keep the album link if artwork is unavailable. */ }
        }
      } else line+=label;
    });
    if (/^_+$/.test(raw)) continue;
    if (task) {
      const item=items.find(x=>x.i===i),id=item.id;
      const swap=item.group?'<button type="button" class="swap" title="Try another activity" aria-label="Swap '+esc(item.label)+'">↻</button>':'';
      if(section==='MOVEMENT & RECOVERY'){
        const names={conditioning:'Cardio',lifting:'Strength &amp; Core',flexibility:'Stretching &amp; Mobility',cardio:'Cardio',strength:'Strength',core:'Core',mobility:'Mobility',stretch:'Stretching'};
        const name=names[item.group]||'Exercise';
        const detail=line.replace(/^(?:Cardio|Strength &amp; Core|Stretching &amp; Mobility|Strength|Resistance|Core|Mobility|Stretching|Stretch):\s*/i,'')
          .split(' • ').map((step,j)=>'<span class="'+(j?'moveStep':'sessionMeta')+'">'+step.replace(/^([^<:]{2,25}): /,'<b>$1</b> ')+'</span>').join('');
        html+='<div class="task exercise" data-row="'+i+'" data-slot="'+item.slot+'"><input type="checkbox" aria-label="'+esc(item.label)+'" data-id="'+id+'" '+(item.done?'checked':'')+'><strong>'+name+'</strong><span>'+detail+'</span>'+swap+'</div>';
        cover='';continue;
      }
      if(enrichment.has(section)){
        const label=({nature:'Nature',connect:'Connection',give:'Generosity',read:'Reading',idea:'Concept',creative:'Creative practice',album:'Album'})[item.group];
        if(label)line='<small class="lifeLabel">'+label+'</small>'+line.replace(/^(Nature|Connect|Generosity|Read|Concept|Creative|Album):\s*/i,'');
      }
      html+='<div class="task" data-row="'+i+'" data-slot="'+item.slot+'"><input type="checkbox" aria-label="'+esc(raw.slice(1))+'" data-id="'+id+'" '+(item.done?'checked':'')+'>'+cover+'<span>'+line+'</span>'+swap+'</div>';
      if(enrichment.has(section)&&item.group==='read')addDante();
      cover='';
    } else {
      if(/^(Weather|Forecast|Precipitation)\b/i.test(raw.trim()))weather+=(weather?' ':'')+line;
      else if(/^(Sunrise|Sunset)\b/i.test(raw.trim()))solar+=(solar?' ':'')+line;
      else html+='<p>'+line+'</p>';
    }
  }
  return HtmlService.createHtmlOutput(`<!doctype html><style>
  *{box-sizing:border-box}body{background:#f7f4ed;color:#223c34;font:17px/1.5 system-ui;margin:auto;max-width:720px;padding:18px 16px 120px}
  header{background:#18493d;color:white;border-radius:20px;padding:24px}h1{font:44px Georgia;margin:0 0 8px}
  h2{font:700 13px system-ui;letter-spacing:1.5px;color:#86502a;margin:28px 0 10px}
  .task{background:white;display:flex;align-items:center;gap:12px;margin:6px 0;padding:13px;border-radius:12px}
  input{width:24px;height:24px;flex:none;accent-color:#205744}input:checked~span{opacity:.6;text-decoration:line-through}
  a{color:#186451}img{border-radius:8px}footer{position:fixed;bottom:0;left:0;right:0;text-align:center;padding:14px 0 calc(14px + env(safe-area-inset-bottom));background:#f7f4ed}
  footer a{display:inline-block;padding:10px 20px;border-radius:24px;background:#18493d;color:white;text-decoration:none}
  form{padding:15px;background:#e6eee9;border-radius:14px;margin:10px 0}label{font-weight:600}
  textarea{display:block;width:100%;font:16px/1.4 system-ui;margin:8px 0 12px;padding:10px;border:1px solid #82998e;border-radius:8px;resize:vertical}
  button{font:600 16px system-ui;color:white;background:#18493d;border:0;border-radius:24px;padding:12px 18px;cursor:pointer}button:disabled{opacity:.6}form span{font-size:14px}
  .lifeLabel{display:block;color:#376b59;font:700 11px/1.4 system-ui;letter-spacing:1px;text-transform:uppercase;margin-bottom:3px}
  .task>span{flex:1;min-width:0;overflow-wrap:anywhere}.swap{margin-left:auto;background:#e6eee9;color:#18493d;font:25px/1 system-ui;flex:0 0 44px;height:44px;padding:0}.swap:active{background:#ddac66}input:checked~.swap{opacity:.4}
  @media(max-width:500px){.task{gap:8px;padding:11px}.task img{width:46px;height:46px}}
  @media print{.swap,form,footer{display:none}}
  .mast,.towns{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .mast h1{font-size:clamp(30px,9vw,44px)}
  #locate{padding:0;display:grid;place-items:center;width:46px;height:46px;flex:none;color:#ffda91;border:1px solid #ffffff42;background:#ffffff14}
  #locate[aria-expanded="true"]{background:#ffda91;color:#18493d}
  #places{margin-top:15px;padding-top:8px;border-top:1px solid #ffffff40}
  #places button,#town{border:none;border-radius:12px;padding:10px 8px;min-height:44px;margin:5px 0;background:#f7f4ed;color:#18493d;width:100%;font-size:16px}
  #places .towns button{flex:1;font-size:15px}
  #places #here{background:#ffda91}
  #places #resetTown{background:transparent;color:white;text-decoration:underline}
  #town{flex:3;min-width:0}
  #places small,#placeStatus{display:block;color:#f6e6c8;font-size:14px}
  #placeStatus:not(:empty){margin-top:8px}
  header{padding:20px 20px 0;overflow:hidden;background:linear-gradient(118deg,#194e40,#123d36)}
  .mast h1{margin:0}#edition{font-size:15px;color:#d6e8df;margin:3px 0 14px}
  header a{color:#ffda91;text-underline-offset:3px}
  .conditions{border-top:1px solid #ffffff32;padding:12px 0 4px;display:flex;align-items:center;gap:12px;font:500 16px/1.45 system-ui}
  #symbol{width:clamp(52px,16vw,82px);flex:none}
  .hills{width:100%;display:block;height:54px;margin:0}
  .sky{margin:0 -20px}.conditions{margin:0 20px}
  .astro{display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center;background:#123e34;padding:0 0 16px;font:600 11px/1.35 system-ui;color:#c5ded1;text-transform:uppercase;letter-spacing:1px}
  .astro svg{display:block;width:34px;height:29px;margin:-21px auto 5px;position:relative}
  .astro b{display:block;font:500 clamp(13px,3.7vw,17px)/1.25 system-ui;color:#fff5dd;letter-spacing:0;text-transform:none;margin-top:4px}
  #solarText:not(:empty),#localWeather{padding:5px 0 12px;font-size:13px}
  @media(max-width:420px){.conditions{font-size:15px;gap:8px}#edition{font-size:14px}.astro b{padding:0 3px}}
  @media print{header,.astro{background:white;color:black}header a,.astro b,#edition{color:black}.hills,#symbol,.astro svg{display:none}}
  @media print{#places,#locate,#placeStatus{display:none}}
  .exerciseHead{display:flex;align-items:center;justify-content:space-between;gap:6px}
  .task.exercise{display:grid;grid-template-columns:28px minmax(0,1fr) 44px;gap:2px 10px;padding:9px 14px 15px;border-left:4px solid #d7a052;margin:9px 0}
  .exercise strong{font:700 clamp(16px,4.7vw,19px)/1.2 system-ui;color:#18493d}
  .exercise .sessionMeta{display:block;font-weight:600;color:#86502a;font-size:14px;margin:3px 0 5px}
  .exercise .moveStep{display:block;border-top:1px solid #e5ebe7;padding:7px 0 4px}
  .exercise .moveStep b{color:#18493d;margin-right:5px}
  .exercise .swap{grid-column:3;grid-row:1}
  .exercise>span{grid-column:1/-1;grid-row:2;font-size:16px;line-height:1.5}
  .exercise:has(input:checked){background:#edf4ed;border-left-color:#28745b}
  .exercise input:checked~span{text-decoration:none;opacity:.75}
  @media(max-width:375px){.exerciseHead{letter-spacing:.6px;font-size:12px}}
  </style><header><div class="mast"><h1>The Daily</h1><button id="locate" title="Update weather location" aria-label="Update weather location" aria-expanded="false" aria-controls="places"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 2.4 2.8 10.2q-1.6.7.1 1.3l7.5 2.1 2.1 7.5q.6 1.7 1.3.1Z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"/></svg></button></div>
  <div id="edition">${esc(rows[1].getText())}</div>
  <div id="places" hidden>
    <button id="here">Use current location</button>
    <div class="towns"><button id="de">Newark, DE</button><button id="md">Frederick, MD</button></div>
    <div class="towns"><input type="search" id="town" placeholder="City or ZIP" aria-label="City or ZIP" maxlength="70"><button id="findTown">Find</button></div>
    <div id="matches"></div>
    <small>Weather on this device only. Open-Meteo receives your approximate area or search.</small>
    <button id="resetTown">Use daily default</button>
  </div>
  <div id="placeStatus" role="status"></div>
  <div class="sky">
    <div class="conditions">
      <svg id="symbol" viewBox="0 0 80 76" aria-hidden="true" fill="none" stroke-linecap="round" stroke-width="3">
        <g id="shine" stroke="#ffd38b"><circle cx="38" cy="32" r="14" fill="#ffd38b"/><path d="M38 6v5m0 42v5M12 32h5m42 0h5M20 14l4 4m28 28 4 4M20 50l4-4m28-28 4-4"/></g>
        <path id="cloud" fill="#e4f2ea" d="M21 51a12 12 0 1 1 2-24 19 19 0 0 1 36 5 10 10 0 1 1 1 19Z"/>
        <path id="rain" stroke="#94d8e1" d="M25 57l-4 8m18-8-6 13m20-13-4 8"/>
        <path id="bolt" fill="#ffd38b" d="M39 41h10l-8 12h7L30 73l6-15h-7Z"/>
        <path id="fog" stroke="#bbd7ce" d="M12 58h43m-28 8h40"/>
        <g id="snow" fill="white"><circle cx="22" cy="60" r="2.6"/><circle cx="37" cy="67" r="2.6"/><circle cx="51" cy="60" r="2.6"/></g>
      </svg>
      <div id="forecastText">${weather || 'Forecast unavailable'}</div>
    </div>
    <svg class="hills" viewBox="0 0 340 54" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 27Q33 10 78 32T162 33Q215 11 244 28T340 13V54H0Z" fill="#34735e"/>
      <path d="M0 34Q36 29 78 42T153 41Q222 25 279 38T340 31V54H0Z" fill="#215744"/>
      <path d="M0 45Q49 34 119 47T255 44L340 33V54H0Z" fill="#123e34"/>
      <path d="M55 48Q116 -34 177 48" fill="none" stroke="#ffd999" stroke-dasharray="3 3" stroke-width="1.3"/>
      <path d="M245 16h8m-4-4v8m60 5h5m-2-3v6" stroke="#ffffdc"/>
    </svg>
    <div class="astro">
      <div><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 20h28M7 17a9 9 0 0 1 18 0" stroke="#ffcf83" stroke-width="2" fill="#ffcf83"/><path d="M16 12V2m-4 4 4-4 4 4" fill="none" stroke="#fff3ca" stroke-width="2"/></svg>Sunrise<b id="rise">—</b></div>
      <div><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 20h28M7 17a9 9 0 0 1 18 0" stroke="#ffa775" stroke-width="2" fill="#ffa775"/><path d="M16 1v10m-4-4 4 4 4-4" fill="none" stroke="#fff3ca" stroke-width="2"/></svg>Sunset<b id="set">—</b></div>
      <div><svg viewBox="-15 -15 30 30" aria-hidden="true"><circle r="13" fill="#14322f" stroke="#d3e2d7"/><path id="lit" fill="#ffedc7"/></svg>Moon<b id="phase">—</b></div>
    </div>
  </div>
  <div id="solarText">${solar}</div>
  <div id="localWeather" hidden aria-live="polite"><span id="wxDay"></span><a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></div></header>
  ${date===today?'':'<p>Showing an earlier edition. Refresh after the next update.</p>'}
  ${html}<footer><div role="status" id="msg"></div><a href="https://chatgpt.com/" target="_blank">Open ChatGPT</a> <a target="_blank" href="https://docs.google.com/document/d/${plannerId}/edit">Print edition</a></footer>
  <script>
  const form=document.querySelector('#reply');
  if(form){
    const notes=form.querySelector('textarea'),button=form.querySelector('button'),status=form.querySelector('span');
    let id='${Utilities.getUuid()}';
    notes.oninput=()=>{status.textContent=''};
    form.onsubmit=e=>{
      e.preventDefault();
      if(button.disabled)return;
      if(!notes.value.trim()){status.textContent='Enter your feedback first.';return}
      button.disabled=notes.readOnly=true;
      status.textContent='Saving…';
      const finish=text=>{status.textContent=text;button.disabled=notes.readOnly=false};
      google.script.run.withSuccessHandler(result=>{
        if(result==='saved'){
          notes.value='';
          id=crypto.randomUUID();
          finish('Saved to your exercise log.');
        }else finish('Workout changed. Copy your note, refresh and try again.');
      }).withFailureHandler(()=>finish('Save unconfirmed. Try again.')).saveFeedback(id,form.dataset.version,notes.value);
    };
  }
  const checks=[...document.querySelectorAll('input[type=checkbox]')];
  for(const c of checks)c.onchange=()=>{
    const msg=document.querySelector('#msg');c.disabled=true;msg.textContent='Saving…';
    if(c.dataset.canto){
      google.script.run.withSuccessHandler(hint=>{
        c.disabled=false;msg.textContent='Saved';document.querySelector('#reading').textContent=hint;
      }).withFailureHandler(()=>{c.checked=!c.checked;c.disabled=false;msg.textContent='Refresh to check your reading progress.'}).saveCanto(Number(c.dataset.canto),c.checked);
      return;
    }
    google.script.run.withSuccessHandler(()=>{c.disabled=false;msg.textContent='Saved'}).withFailureHandler(()=>{c.checked=!c.checked;c.disabled=false;msg.textContent='Could not save. Try again.'}).saveTask(c.dataset.id,c.checked);
  };
  let swapping=false;
  document.addEventListener('click',e=>{
    const button=e.target.closest('.swap');
    if(!button||swapping)return;
    const card=button.closest('.task'),c=card.querySelector('input'),msg=document.querySelector('#msg');
    if(c.disabled)return;
    if(c.checked){msg.textContent='Uncheck this item before swapping.';return}
    swapping=true;c.disabled=button.disabled=true;msg.textContent='Finding an alternative…';
    const finish=t=>{swapping=false;c.disabled=button.disabled=false;msg.textContent=t};
    google.script.run.withFailureHandler(()=>finish('Could not confirm swap. Reload to check.')).withSuccessHandler(result=>{
      const doc=new DOMParser().parseFromString(result.html,'text/html');
      const fresh=doc.querySelector('[data-row="'+result.i+'"]');
      if(!fresh||fresh.dataset.slot!==card.dataset.slot){finish('Edition changed. Reload the page.');return}
      const input=fresh.querySelector('input');
      c.dataset.id=input.dataset.id;c.checked=input.checked;c.setAttribute('aria-label',input.getAttribute('aria-label'));
      input.replaceWith(c);card.replaceChildren(...fresh.childNodes);
      if(form&&doc.querySelector('#reply')&&form.dataset.version!==doc.querySelector('#reply').dataset.version){
        if(!form.querySelector('textarea').value.trim())form.dataset.version=doc.querySelector('#reply').dataset.version;
        else form.querySelector('span').textContent='Workout changed. Copy your draft and reload before submitting.';
      }
      finish('Swapped · Tap again for another option.');
    }).refreshTask(c.dataset.id);
  });
  (function(){
    const el=id=>document.getElementById(id),arrow=el('locate'),panel=el('places'),notice=el('placeStatus'),edition=el('edition'),original=edition.textContent,box=el('localWeather'),key='daily.weather.v1';
    const de=['Newark, DE',39.68,-75.75],md=['Frederick, MD',39.41,-77.41];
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
    el('de').onclick=()=>forecast(de);el('md').onclick=()=>forecast(md);
    el('here').onclick=()=>{
      const id=++seq;
      notice.textContent='Finding your location…';
      const fallback=()=>{if(id===seq)notice.textContent='Location unavailable. Choose a city or enter a ZIP.'};
      try{navigator.geolocation.getCurrentPosition(({coords})=>{
        if(id!==seq)return;
        const lat=Math.round(coords.latitude*10)/10,lon=Math.round(coords.longitude*10)/10;
        const near=[de,md].find(p=>Math.hypot(lat-p[1],lon-p[2])<0.15);
        forecast(near||['Current area',lat,lon]);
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
      }catch(e){if(id===seq)notice.textContent='City search unavailable. Try a quick pick.'}
    };
    el('town').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('findTown').click()}};
    try{const saved=JSON.parse(localStorage.getItem(key));if(Array.isArray(saved))forecast(saved,true)}catch(e){}
  })();
  </script>`).setTitle('The Daily').addMetaTag('viewport','width=device-width, initial-scale=1');
}

function hash_(s){
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s)).slice(0,22);
}
function group_(t,h){
  if(/^(appointment|event|calendar|meeting|scheduled|fixed)\b|^\d{1,2}(:\d\d)?\s*(am|pm)\b/i.test(t))return '';
  if(/^album\b/i.test(t))return 'album';
  if(/^(creative|guitar|photograph|writing|write a (poem|story|verse))/i.test(t))return 'creative';
  if(/^(nature|outdoor)/i.test(t))return 'nature';
  if(h==='MOVEMENT & RECOVERY'&&/^Cardio:/i.test(t))return 'conditioning';
  if(/^Strength & Core:/i.test(t))return 'lifting';
  if(/^Stretching & Mobility:/i.test(t))return 'flexibility';
  if(/^(cardio|walk|aerobic)/i.test(t))return 'cardio';
  if(/^core\b/i.test(t))return 'core';
  if(/^mobility\b/i.test(t))return 'mobility';
  if(/^stretch/i.test(t))return 'stretch';
  if(/MOVEMENT|WORKOUT|EXERCISE|STRENGTH|FITNESS/.test(h)||/^(strength|resistance)/i.test(t))return 'strength';
  if(/^(read|literature|book)/i.test(t))return 'read';
  if(/^(look forward|anticipat)/i.test(t))return 'joy';
  if(/^(mindful|meditat)/i.test(t)||/EVENING/.test(h))return 'mind';
  if(/^(thank|give|generosity|offer|act of)/i.test(t))return 'give';
  if(/CONNECT|PEOPLE|GENEROSITY/.test(h))return 'connect';
  if(/READING|LEARNING|IDEA/.test(h)||/^concept/i.test(t))return 'idea';
  if(/PRIORIT|SCHEDULE|TASK|TO.DO/.test(h))return 'priority';
  return 'other';
}
function record_(events){
  if(!events.length)return;
  const sh=SpreadsheetApp.openById(feedbackLog).getSheetByName('Activity Log');
  const last=sh.getLastRow();
  if(last<1||sh.getRange('G1').getValue()!=='Activity ID')throw Error('Check log');
  if(last+events.length>sh.getMaxRows())sh.insertRowsAfter(last,500);
  const time=Utilities.formatDate(new Date(),'America/New_York','yyyy-MM-dd HH:mm:ss');
  const range=sh.getRange(last+1,1,events.length,7);
  range.setWrap(true).setVerticalAlignment('top').setFontSize(10);
  range.setRichTextValues(events.map(e=>[time,...e].map(v=>SpreadsheetApp.newRichTextValue().setText(String(v)).build())));
  SpreadsheetApp.flush();
}
function tasks_(rows){
  const date=rows[1].getText().split('|')[0].trim(),props=PropertiesService.getUserProperties();
  const all=props.getProperties(),items=[];
  let section='';
  rows.forEach((p,i)=>{
    const raw=p.getText();
    if(/^[A-Z &,]+$/.test(raw))section=raw;
    if(!/^☐/.test(raw))return;
    const title=raw.replace(/^☐\s*/,''),slot=hash_(date+'|'+(section==='NATURE'&&date==='Monday, December 28, 2026'?'MOVEMENT & RECOVERY':section)+'|'+raw);
    const pick=JSON.parse(all['swap:'+slot]||'null');
    const label=pick?pick[0]:title,id=pick?hash_(slot+'|'+label):slot;
    const old=section==='READING, CREATIVITY & MUSIC'&&date==='Monday, December 28, 2026'?hash_(date+'|READING, PHOTOGRAPHY & MUSIC|'+raw):slot;
    const done=!!(all[id]||(!pick&&all[old]));
    const group=/SCHEDULE|PRIORIT/.test(section)?'':group_(title,section);
    const entry={date,section,slot,id,old,title,label,done,group,i};
    items.push(entry);
    if(pick){
      const value='☐ '+label;
      rows[i]={getText:()=>value,editAsText:()=>({getText:()=>value,getTextAttributeIndices:()=>[0],getLinkUrl:()=>pick[1]?'https://open.spotify.com/album/'+pick[1]:null})};
    }
  });
  return items;
}
function event_(x,status,replacement=''){
  return [x.date,x.section,x.label,status,replacement,x.slot];
}
function loadTasks_(rows){
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const items=tasks_(rows),p=PropertiesService.getUserProperties();
    const fingerprint=hash_(items.map(x=>x.slot).join(','));
    if(items.length&&p.getProperty('listed')!==fingerprint){
      const known=JSON.parse(p.getProperty('listIds')||'[]');
      record_(items.filter(x=>!known.includes(x.slot)).map(x=>event_(x,x.done?'Already checked':'Planned')));
      p.setProperties({listed:fingerprint,listIds:JSON.stringify(items.map(x=>x.slot))});
    }
    return items;
  }finally{lock.releaseLock()}
}
function saveTask(id,done){
  if(typeof done!=='boolean'&&done!=='swap')throw Error('Invalid task');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    const rows=DocumentApp.openById(plannerId).getBody().getParagraphs().filter(p=>p.getText().trim());
    const items=tasks_(rows),x=items.find(a=>a.id===id);
    if(!x)throw Error('Reload');
    const p=PropertiesService.getUserProperties();
    if(done!=='swap'){
      if(x.done===done)return;
      record_([event_(x,done?'Checked':'Unchecked')]);
      if(done)p.setProperty(id,'1');
      else {p.deleteProperty(id);if(id===x.slot&&id!==x.old)p.deleteProperty(x.old)}
      return;
    }
    if(!x.group||x.done)throw Error('Reload');
    const sh=SpreadsheetApp.openById(feedbackLog).getSheetByName('Alternatives');
    const opts=sh.getRange(2,1,sh.getLastRow()-1,3).getDisplayValues()
      .filter(([k,t,a])=>k===x.group&&t&&t.length<500&&t!==x.title&&(!a||/^[a-zA-Z0-9]{22}$/.test(a))&&!items.some(y=>y!==x&&y.label===t))
      .map(([k,t,a])=>[t,a]);
    if(!opts.length&&x.label===x.title)throw Error('No alternatives');
    const choices=[[x.title,''],...opts];
    const index=(choices.findIndex(a=>a[0]===x.label)+1)%choices.length;
    const next=choices[index];
    record_([event_(x,'Swapped',next[0])]);
    if(index)p.setProperty('swap:'+x.slot,JSON.stringify(next));else p.deleteProperty('swap:'+x.slot);
    return x.i;
  }finally{lock.releaseLock()}
}
function refreshTask(id){
  const i=saveTask(id,'swap');
  return {i,html:doGet().getContent()};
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
function reading_(n,done){
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try{
    const p=PropertiesService.getScriptProperties(),day=Utilities.formatDate(new Date(),'America/New_York','yyyy-MM-dd');
    const s=JSON.parse(p.getProperty('dante')||'{"n":1,"read":""}');
    if(s.read&&s.read<day&&s.n<100){s.n++;s.read='';p.setProperty('dante',JSON.stringify(s))}
    if(n===undefined)return canto_(s.n,!!s.read);
    if(n!==s.n||typeof done!=='boolean')throw Error('Refresh the page');
    if(!!s.read===done)return readingHint_(s.n,done);
    const part=n<=34?'Inferno':n<=67?'Purgatorio':'Paradiso';
    record_([[day,'THE DIVINE COMEDY',part+' · Canto '+(n<=34?n:n<=67?n-34:n-67),done?'Checked':'Unchecked','','Dante-'+n]]);
    s.read=done?day:'';
    p.setProperty('dante',JSON.stringify(s));
    return readingHint_(s.n,done);
  }finally{lock.releaseLock()}
}
function saveCanto(n,done){return reading_(n,done)}

function dailyBridge_(channel){
  if(!/^[a-f0-9-]{36}$/.test(channel)) return HtmlService.createHtmlOutput('Invalid channel');
  const pageOrigin='https://db85daily-ai.github.io';
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>(()=>{const channel='+JSON.stringify(channel)+',origin='+JSON.stringify(pageOrigin)+';const reply=(message)=>window.top.postMessage(Object.assign({type:"daily-bridge-v1",channel},message),origin);if(window.top===window)return;window.addEventListener("message",e=>{if(e.source!==window.top||e.origin!==origin)return;const m=e.data;if(!m||m.type!=="daily-bridge-v1"||m.channel!==channel||typeof m.id!=="string"||!Array.isArray(m.args))return;const names=["getDailyPage","saveTask","refreshTask","saveCanto","saveFeedback"];if(!names.includes(m.method))return;const runner=google.script.run.withSuccessHandler(value=>reply({id:m.id,ok:true,value})).withFailureHandler(()=>reply({id:m.id,ok:false}));runner[m.method](...m.args)});reply({ready:true});})();</'+'script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function getDailyPage(){return doGet().getContent()}
