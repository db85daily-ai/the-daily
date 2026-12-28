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

function doGet() {
  const esc = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const doc = DocumentApp.openById(plannerId);
  const rows = doc.getBody().getParagraphs().filter(p=>p.getText().trim());
  const date = rows[1].getText().split('|')[0].trim();
  const today = Utilities.formatDate(new Date(),'America/New_York','EEEE, MMMM d, yyyy');
  const items=loadTasks_(rows);
  let html='', section='', cover='';
  let reading=reading_();
  const workout=workout_(rows);
  for (let i=2;i<=rows.length;i++) {
    if(workout&&i===workout.end)html+=`<form id="reply" data-version="${workout.version}">
      <label for="notes">How did the workout go?</label>
      <textarea id="notes" rows="3" maxlength="2000" required placeholder="What did you finish? Include reps, weight, effort or anything you’d change."></textarea>
      <button type="submit">Save feedback</button> <span role="status"></span>
    </form>`;
    if(i===rows.length||rows[i].getText().trim()==='EVENING'){html+=reading;reading=''}
    if(i===rows.length)break;
    const p=rows[i];
    const t=p.editAsText(), raw=t.getText();
    if (/^[A-Z &,]+$/.test(raw)) {
      section=raw;
      html+='<h2>'+esc(raw)+'</h2>';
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
      html+='<div class="task" data-row="'+i+'" data-slot="'+item.slot+'"><input type="checkbox" aria-label="'+esc(raw.slice(1))+'" data-id="'+id+'" '+(item.done?'checked':'')+'>'+cover+'<span>'+line+'</span>'+swap+'</div>';
      cover='';
    } else {
      const icon=/^Weather/i.test(raw)?(/snow/i.test(raw)?'❄️ ':/rain and|showers|rainy/i.test(raw)?'🌧️ ':/sunny/i.test(raw)?'☀️ ':'🌤️ '):'';
      html+='<p>'+icon+line+'</p>';
    }
  }
  return HtmlService.createHtmlOutput(`<!doctype html><style>
  *{box-sizing:border-box}body{background:#f7f4ed;color:#223c34;font:17px/1.5 system-ui;margin:auto;max-width:720px;padding:18px 16px 120px}
  header{background:#18493d;color:white;border-radius:20px;padding:24px}h1{font:44px Georgia;margin:0 0 8px}
  h2{font:700 13px system-ui;letter-spacing:1.5px;color:#86502a;margin:28px 0 10px}
  .task{background:white;display:flex;align-items:center;gap:12px;margin:6px 0;padding:13px;border-radius:12px}
  input{width:24px;height:24px;flex:none;accent-color:#205744}input:checked~span{opacity:.6;text-decoration:line-through}
  a{color:#186451}img{border-radius:8px}progress{width:100%;accent-color:#ddac66}footer{position:fixed;bottom:0;left:0;right:0;text-align:center;padding:14px 0 calc(14px + env(safe-area-inset-bottom));background:#f7f4ed}
  footer a{display:inline-block;padding:10px 20px;border-radius:24px;background:#18493d;color:white;text-decoration:none}
  form{padding:15px;background:#e6eee9;border-radius:14px;margin:10px 0}label{font-weight:600}
  textarea{display:block;width:100%;font:16px/1.4 system-ui;margin:8px 0 12px;padding:10px;border:1px solid #82998e;border-radius:8px;resize:vertical}
  button{font:600 16px system-ui;color:white;background:#18493d;border:0;border-radius:24px;padding:12px 18px;cursor:pointer}button:disabled{opacity:.6}form span{font-size:14px}
  .task>span{flex:1;min-width:0;overflow-wrap:anywhere}.swap{margin-left:auto;background:#e6eee9;color:#18493d;font:25px/1 system-ui;flex:0 0 44px;height:44px;padding:0}.swap:active{background:#ddac66}input:checked~.swap{opacity:.4}
  @media(max-width:500px){.task{gap:8px;padding:11px}.task img{width:46px;height:46px}}
  @media print{.swap,form,footer{display:none}}
  </style><header><h1>The Daily</h1>${esc(rows[1].getText())}<progress></progress><div id="count"></div></header>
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
  const checks=[...document.querySelectorAll('input')];
  function update(){const n=checks.filter(c=>c.checked).length;document.querySelector('progress').value=n/(checks.length||1);document.querySelector('#count').textContent=n+' of '+checks.length+' done'}
  update();
  for(const c of checks)c.onchange=()=>{
    const msg=document.querySelector('#msg');c.disabled=true;update();msg.textContent='Saving…';
    if(c.dataset.canto){
      google.script.run.withSuccessHandler(hint=>{
        c.disabled=false;msg.textContent='Saved';document.querySelector('#reading').textContent=hint;
      }).withFailureHandler(()=>{c.checked=!c.checked;c.disabled=false;update();msg.textContent='Refresh to check your reading progress.'}).saveCanto(Number(c.dataset.canto),c.checked);
      return;
    }
    google.script.run.withSuccessHandler(()=>{c.disabled=false;msg.textContent='Saved'}).withFailureHandler(()=>{c.checked=!c.checked;c.disabled=false;update();msg.textContent='Could not save. Try again.'}).saveTask(c.dataset.id,c.checked);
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
      update();finish('Swapped · Tap again for another option.');
    }).refreshTask(c.dataset.id);
  });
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
  if(/^(cardio|walk|aerobic)/i.test(t))return 'cardio';
  if(/^(stretch|mobility)/i.test(t))return 'stretch';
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
    const title=raw.replace(/^☐\s*/,''),slot=hash_(date+'|'+section+'|'+raw);
    const pick=JSON.parse(all['swap:'+slot]||'null');
    const label=pick?pick[0]:title,id=pick?hash_(slot+'|'+label):slot;
    const old=section==='READING, CREATIVITY & MUSIC'&&date==='Monday, December 28, 2026'?hash_(date+'|READING, PHOTOGRAPHY & MUSIC|'+raw):slot;
    const done=!!(all[id]||(!pick&&all[old]));
    const group=group_(title,section);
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
  return '<h2>THE DIVINE COMEDY · '+number+' OF 100</h2><div class="task"><input type="checkbox" aria-label="Mark '+title+' as read" data-canto="'+number+'" '+(done?'checked':'')+'><div><a target="_blank" rel="noopener" href="'+page+'">'+title+'</a><br><small>Digital Dante · <a target="_blank" rel="noopener" href="'+text+'">Longfellow translation</a></small><br><small id="reading" role="status">'+readingHint_(number,done)+'</small></div></div>';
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
