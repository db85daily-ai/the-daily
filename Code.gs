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
  const props = PropertiesService.getUserProperties();
  const key = s => Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s)).slice(0,22);
  let html='', section='', cover='';
  const workout=workout_(rows);
  for (let i=2;i<=rows.length;i++) {
    if(workout&&i===workout.end)html+=`<form id="reply" data-version="${workout.version}">
      <label for="notes">How did the workout go?</label>
      <textarea id="notes" rows="3" maxlength="2000" required placeholder="What did you finish? Include reps, weight, effort or anything you’d change."></textarea>
      <button type="submit">Save feedback</button> <span role="status"></span>
    </form>`;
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
      const id=key(date+'|'+section+'|'+raw);
      html+='<div class="task"><input type="checkbox" aria-label="'+esc(raw.slice(1))+'" data-id="'+id+'" '+(props.getProperty(id)?'checked':'')+'>'+cover+'<span>'+line+'</span></div>';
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
  @media print{form,footer{display:none}}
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
    google.script.run.withSuccessHandler(()=>{c.disabled=false;msg.textContent='Saved'}).withFailureHandler(()=>{c.checked=!c.checked;c.disabled=false;update();msg.textContent='Could not save. Try again.'}).saveTask(c.dataset.id,c.checked);
  };
  </script>`).setTitle('The Daily').addMetaTag('viewport','width=device-width, initial-scale=1');
}
function saveTask(id,done){
  if(!/^[a-zA-Z0-9_-]{22}$/.test(id)||typeof done!=='boolean')throw new Error('Invalid task');
  const p=PropertiesService.getUserProperties();
  if(done)p.setProperty(id,'1');else p.deleteProperty(id);
}
