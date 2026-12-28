// The Daily | Deploy as yourself, access: Only myself.
const plannerId = '1QDcn-wzEzBAeVHGWGIiN1rZxHt7yHg5-1GTnsUAAI40';
function doGet() {
  const esc = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const doc = DocumentApp.openById(plannerId);
  const rows = doc.getBody().getParagraphs().filter(p=>p.getText().trim());
  const date = rows[1].getText().split('|')[0].trim();
  const today = Utilities.formatDate(new Date(),'America/New_York','EEEE, MMMM d, yyyy');
  const props = PropertiesService.getUserProperties();
  const key = s => Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s)).slice(0,22);
  let html='', section='', cover='';
  for (const p of rows.slice(2)) {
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
  </style><header><h1>The Daily</h1>${esc(rows[1].getText())}<progress></progress><div id="count"></div></header>
  ${date===today?'':'<p>Showing an earlier edition. Refresh after the next update.</p>'}
  ${html}<footer><div role="status" id="msg"></div><a href="https://chatgpt.com/" target="_blank">Open ChatGPT</a> <a target="_blank" href="https://docs.google.com/document/d/${plannerId}/edit">Print edition</a></footer>
  <script>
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
