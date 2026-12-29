
  const form=document.querySelector('#reply');
  if(form){
    const notes=form.querySelector('textarea'),button=form.querySelector('button'),status=form.querySelector('span');
    let id=crypto.randomUUID();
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
      if(card.classList.contains('album-feature'))window.dailyAlbumRefresh?.(card);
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
  