/* Local signals from the loaded snapshot. No live availability or external delivery. */
(function(root){
  'use strict';
  const shift=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  const distance=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
  function build(D,A,opts){
    const {asOf,warning,critical,weakDrop,minSample}=opts;
    const engine=root.FLEET_ROLLING_TARGETS||(typeof require!=='undefined'?require('./rolling-targets.js'):null);
    const window=opts.checkMode?engine.windowFor(opts.reference||asOf,opts.checkMode):null;
    const scanStart=window?window.start:asOf,horizon=window?distance(window.end,window.start):opts.horizon;
    const cap=new Map(D.capacityIso.map(r=>[JSON.stringify(r.slice(0,3)),r[3]]));
    const cities=['Sofia','Plovdiv','Varna','Burgas','Ruse'], signals=[],groups=new Map();
    let checked=0,missing=0;
    const step=opts.weeklyTargets?7:1;
    for(let i=0;i<horizon;i+=step){
      const day=shift(scanStart,i),dates=Array.from({length:step},(_,j)=>shift(day,j)),end=dates.at(-1);
      for(const city of cities)for(const cls of D.classes){
        const s=A.summarizePhysical(dates,city,cls,cap,D);
        if(s.ratio===null||(step===7&&s.validDays!==7)){missing++;continue;}checked++;
        if(s.ratio<warning)continue;
        if(opts.weeklyTargets&&s.ratio<=1+1e-6)continue;
        const kind=s.ratio>1+1e-6?'quality':s.ratio>=critical?'critical':'warning';
        const key=[city,cls,kind,step===7?day:''].join('|'),previous=groups.get(key);
        if(previous&&shift(previous.end,1)===day){previous.end=end;previous.days++;if(s.ratio>previous.ratio){previous.ratio=s.ratio;previous.peak=day;previous.hours=s.total;previous.capacity=s.denominator;}previous.uncertain ||= !!s.reasons.length;}
        else {const row={id:key+'|'+day,kind,city,cls,start:day,end:end,peak:day,days:1,ratio:s.ratio,hours:s.total,capacity:s.denominator,uncertain:!!s.reasons.length};groups.set(key,row);signals.push(row);}
      }
    }
    // Holiday cohorts contain creation dates, enabling a genuine same-lead comparison.
    for(const holiday of D.holidayCatalog||[]){
      const year=Number(asOf.slice(0,4)),now=holiday.periods[String(year)],prev=holiday.periods[String(year-1)];
      if(!now||!prev||now.start<scanStart||now.start>=shift(scanStart,horizon))continue;
      const cutoff=shift(prev.start,-distance(now.start,asOf));
      for(const city of cities){
        const rows=(D.holidayBookings||[]).filter(r=>r[0]===holiday.id&&r[2]===city);
        const cur=rows.filter(r=>r[1]===year),old=rows.filter(r=>r[1]===year-1);
        const bad=(D.holidayQuality||[]).some(r=>r[0]===holiday.id&&[year,year-1].includes(r[1])&&r[2]===city&&(r[4]>0||r[5]>0));
        if(bad||[...cur,...old].some(r=>!r[4]))continue;
        const total=(r,date)=>r.filter(x=>x[4]<=date).reduce((n,x)=>n+x[5],0),current=total(cur,asOf),baseline=total(old,cutoff);
        if(baseline<minSample||current>baseline*(1-weakDrop))continue;
        signals.push({id:'demand|'+holiday.id+'|'+city+'|'+year,kind:'demand',city,cls:'',start:now.start,end:now.end,current,baseline,change:(current-baseline)/baseline,title:holiday.name||holiday.id,cutoff,days:1});
      }
    }
    const rolling=root.FLEET_ROLLING_TARGETS||(typeof require!=='undefined'?require('./rolling-targets.js'):null);
    if(opts.weeklyTargets&&rolling){
      const reference=opts.reference||asOf;
      for(const w of rolling.calculate(D,A,opts,reference))for(const x of w.deviations){
        if(x.ratio>1)continue;
        signals.push({id:'target|'+x.city+'|'+x.cls+'|'+w.start,kind:'target',city:x.city,cls:x.cls,start:w.start,end:w.end,peak:w.start,ratio:x.ratio,hours:x.total,capacity:x.capacity,low:w.low,high:w.high,lowInclusive:w.lowInclusive,baseLow:w.baseLow,baseHigh:w.baseHigh,tolerance:w.tolerance,uncertain:x.uncertain,forecast:!!D.capacityForecast&&w.end>=D.capacityForecast.start,stale:!!D.sourceAsOf&&D.sourceAsOf<reference});
      }
    }
    const priority={quality:0,critical:1,target:2,warning:3,demand:4};
    signals.sort((a,b)=>priority[a.kind]-priority[b.kind]||a.start.localeCompare(b.start)||D.classes.indexOf(a.cls)-D.classes.indexOf(b.cls));
    const merged=[],last=new Map();
    for(const s of [...signals].sort((a,b)=>a.start.localeCompare(b.start))){
      if(s.kind!=='target'){merged.push(s);continue;}
      const direction=s.ratio<s.low||s.lowInclusive&&s.ratio<=s.low+1e-9?'low':'high',key=[s.city,s.cls,direction].join('|');
      const detail={start:s.start,end:s.end,ratio:s.ratio,low:s.low,high:s.high,baseLow:s.baseLow,baseHigh:s.baseHigh,tolerance:s.tolerance};
      const previous=last.get(key),severity=Math.abs(s.ratio-(direction==='low'?s.low:s.high));
      if(previous&&shift(previous.end,1)===s.start){previous.end=s.end;previous.weeks.push(detail);previous.uncertain ||= s.uncertain;previous.forecast ||= s.forecast;
        if(severity>previous.severity){for(const k of ['ratio','low','high','baseLow','baseHigh','tolerance','hours','capacity','peak','lowInclusive'])previous[k]=s[k];previous.severity=severity;}
      }else{const item={...s,weeks:[detail],severity};merged.push(item);last.set(key,item);}
    }
    merged.sort((a,b)=>priority[a.kind]-priority[b.kind]||a.start.localeCompare(b.start)||(b.severity||0)-(a.severity||0));
    return {signals:merged,checked,missing};
  }
  const api={build,shift};if(typeof module!=='undefined')module.exports=api;
  if(!root.document)return;
  const D=root.FLEET_DATA,A=root.FLEET_OCCUPANCY,C=root.FLEET_ALERT_CONFIG;if(!D||!A||!C)return;
  const names={Sofia:'София',Plovdiv:'Пловдив',Varna:'Варна',Burgas:'Бургас',Ruse:'Русе'};
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>Number(n).toLocaleString('bg-BG',{maximumFractionDigits:1});
  const section=document.createElement('section');section.id='fleet-alerts';document.getElementById('occupancy').before(section);
  section.innerHTML=`<h2>Сигнали за заетост</h2><p class="alert-note">По заредената снимка към <b>${esc(D.sourceAsOf)}</b> · Това не е наличност в реално време.</p><div class="alert-filters"><label>Локация<select id="alert-city"><option value="">Всички локации</option>${Object.entries(names).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label><label>Период напред<select id="alert-horizon">${C.horizons.map(n=>`<option value="${n}" ${n===C.horizon?'selected':''}>${n} дни от снимката</option>`).join('')}</select></label><label>Сигнали<select id="alert-kind"><option value="">Всички видове</option><option value="critical">Критична заетост</option><option value="warning">Висока заетост</option><option value="quality">Разминаване в данните</option><option value="demand">По-слабо търсене за празник</option></select></label><label>Статус<select id="alert-state"><option value="active">Активни</option><option value="snoozed">Отложени</option></select></label><button id="alert-reset">Върни отложените</button></div><div id="alert-counts" aria-live="polite"></div><p id="alert-coverage" class="alert-note"></p><div id="alert-list"></div><details class="alert-method"><summary>Как се определят сигналите</summary><p>Висока заетост: от ${fmt(C.warning*100)}%; критична: от ${fmt(C.critical*100)}%. Над 100% е разминаване за проверка. Часовете следват града на връщане от началото на наема. Не изчисляваме свободни автомобили чрез изваждане на среден процент.</p><p>По-слабо търсене: поне ${fmt(C.weakDrop*100)}% по-малко резервации за предстоящ празник спрямо същия брой дни преди него миналата година, при база поне ${C.minSample} резервации и без установени пропуски в датите на създаване. Това не е сравнение на физическа заетост.</p><p>Отлагането е за 24 часа само в този браузър. Променените сигнали се показват отново; отпадналите условия изчезват при зареждане на нови данни. Няма изпращане на имейли или фоново наблюдение.</p></details>`;
  if(C.weeklyTargets){section.querySelectorAll('#alert-kind option[value=critical],#alert-kind option[value=warning]').forEach(n=>n.remove());section.querySelector('.alert-method p').textContent='Седмичните цели се проверяват автоматично. Показват се само отклонения при достатъчни и актуални данни.';}
  // Reference layout: navigation tabs, one location control, settings drawer, spacious cards.
  section.classList.add('signals-reference');
  const subtitle=document.createElement('p');subtitle.className='signals-subtitle';subtitle.textContent='Къде и кога е нужно внимание';section.querySelector('h2').after(subtitle);
  const toolbar=document.createElement('div');toolbar.className='signals-toolbar';
  toolbar.innerHTML='<div class="signals-tabs" role="group" aria-label="Период на сигналите"><button data-period="all" aria-pressed="true">Всички</button><button data-period="near" aria-pressed="false">Днес и утре</button><button data-period="future" aria-pressed="false">Предстоящи</button></div>';
  const filters=section.querySelector('.alert-filters');filters.before(toolbar);
  toolbar.append(document.getElementById('alert-city').closest('label'));
  const settings=document.createElement('details');settings.className='signals-settings';settings.innerHTML='<summary>⚙ Настройки и филтри</summary>';filters.before(settings);settings.append(filters,section.querySelector('.alert-method'));
  const archive=document.createElement('details');archive.className='signals-archive';archive.innerHTML='<summary>Приключени сигнали</summary><p>Няма потвърдена история на приключени сигнали в този експорт. Отложените са достъпни от „Статус“ в настройките.</p>';section.append(archive);
  let period='all',checkMode='current';
  const checkbar=document.createElement('div');checkbar.className='signals-checks';checkbar.innerHTML='<strong>Проверка</strong>'+[['current','Текущ период'],['extended','Текущ удължен период'],['sixMonths','6 месеца'],['year','1 година']].map(([id,label])=>`<button data-check="${id}" aria-pressed="${id==='current'}">${label}</button>`).join('')+'<span id="check-status" aria-live="polite"></span>';toolbar.before(checkbar);
  section.querySelectorAll('[data-check]').forEach(b=>b.onclick=()=>{checkMode=b.dataset.check;cacheHorizon=null;period='all';render();});
  document.getElementById('alert-horizon').closest('label').hidden=true;

  const calendarToday=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const periodMatch=(s,p)=>p==='all'||(p==='near'?s.start<=shift(calendarToday,1)&&s.end>=calendarToday:s.start>shift(calendarToday,1));
  const bell='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9Z"/><path d="M9 21h6M12 1v2"/></svg>';
  const titleFor=s=>s.kind==='target'?((s.ratio<s.low||s.lowInclusive&&s.ratio<=s.low+1e-9)?'Изоставаща заетост':'Прекалено висока предварителна заетост'):s.kind==='quality'?'Несъответствие в заетостта':s.kind==='demand'?'Слабо предварително търсене':s.kind==='critical'?'Висока заетост':'Натоварен период';
  section.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{period=b.dataset.period;render();});
  const targetOption=document.createElement('option');targetOption.value='target';targetOption.textContent='Отклонения от седмичните цели';document.getElementById('alert-kind').append(targetOption);
  for(const [value,label] of [['target-low','Изоставаща заетост'],['target-high','Висока предварителна заетост']]){const o=document.createElement('option');o.value=value;o.textContent=label;document.getElementById('alert-kind').append(o);}
  let deferred={};try{deferred=JSON.parse(localStorage.getItem('fleet-alerts-snoozed-v1')||'{}');}catch{}
  let result,cacheHorizon;
  const $=id=>document.getElementById(id),signature=s=>JSON.stringify([s.end,s.ratio,s.hours,s.capacity,s.current,s.baseline,s.uncertain]);
  function save(){try{localStorage.setItem('fleet-alerts-snoozed-v1',JSON.stringify(deferred));}catch{}}
  function render(){
    const horizon=Number($('alert-horizon').value);
    if(cacheHorizon!==horizon){result=build(D,A,{...C,asOf:D.sourceAsOf,horizon,reference:calendarToday,checkMode});cacheHorizon=horizon;}
    section.querySelectorAll('[data-check]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.check===checkMode)));
    const window=root.FLEET_ROLLING_TARGETS.windowFor(calendarToday,checkMode);$('check-status').textContent=window.start+' – '+shift(window.end,-1)+' · Преизчислено по заредените данни към '+D.sourceAsOf;
    const snoozed=s=>!!(deferred[s.id]?.until>Date.now()&&deferred[s.id]?.signature===signature(s));
    const scoped=result.signals.filter(s=>!$('alert-city').value||s.city===$('alert-city').value);
    const labels=C.weeklyTargets?{quality:'За проверка',target:'Отклонение от целта',demand:'По-слабо търсене'}:{critical:'Критична заетост',warning:'Висока заетост',quality:'За проверка',demand:'По-слабо търсене'};
    $('alert-counts').hidden=true;
    section.querySelectorAll('[data-period]').forEach(b=>{const p=b.dataset.period;b.textContent=({all:'Всички',near:'Днес и утре',future:'Предстоящи'})[p]+' · '+scoped.filter(s=>!snoozed(s)&&periodMatch(s,p)).length;b.setAttribute('aria-pressed',String(p===period));});
    $('alert-coverage').textContent=D.sourceAsOf<calendarToday||(D.capacityForecast?.end||D.capacityCoverage[1])<shift(calendarToday,41)?'Нужни са актуални данни, за да проверим всички седмични цели.':'';
    $('alert-coverage').hidden=!$('alert-coverage').textContent;
    root.FLEET_ACTIVE_SIGNALS=result.signals.filter(s=>s.cls&&!snoozed(s));
    root.dispatchEvent(new CustomEvent('fleet-signals-updated'));
    const rows=scoped.filter(s=>periodMatch(s,period)&&(!$('alert-kind').value||s.kind===$('alert-kind').value||s.kind==='target'&&$('alert-kind').value===((s.ratio<s.low||s.lowInclusive&&s.ratio<=s.low+1e-9)?'target-low':'target-high'))&&(snoozed(s)===($('alert-state').value==='snoozed')));
    $('alert-list').innerHTML=rows.length?rows.map(s=>`<article class="alert-item ${s.kind} ${s.kind==='target'?((s.ratio<s.low||s.lowInclusive&&s.ratio<=s.low+1e-9)?'target-low':'target-high'):''}"><div class="signal-icon">${bell}</div><div class="signal-description"><span class="alert-badge">${labels[s.kind]}</span><h3 class="signal-identity">${names[s.city]} <span>${esc(s.cls||s.title)}</span></h3>${s.cls?`<p class="signal-model">${esc(D.classModels[s.cls]||'')}</p>`:''}<p class="signal-period">${s.start.split('-').reverse().join('.')} – ${s.end.split('-').reverse().join('.')}</p><p class="signal-reason">${titleFor(s)}</p></div><div class="signal-metric"><strong>${s.kind==='demand'?fmt(s.change*100)+'% резервации':fmt(s.ratio*100)+'% заетост'}</strong><p>${s.kind==='demand'?`${s.current} резервации · миналата година на същия етап: ${s.baseline}`:s.kind==='target'?`Допустимо: ${s.lowInclusive?'>':''}${fmt(s.low*100)}–${fmt(s.high*100)}% · ${fmt(Math.abs((s.ratio-((s.ratio<s.low||s.lowInclusive&&s.ratio<=s.low+1e-9)?s.low:s.high))*100))} п.п. ${(s.ratio<s.low||s.lowInclusive&&s.ratio<=s.low+1e-9)?'под допустимия минимум':'над допустимия максимум'}`:`${fmt(s.hours)} блокирани / ${fmt(s.capacity)} часа капацитет`}</p>${s.kind==='target'&&s.weeks?.length>1?`<details class="signal-weeks"><summary>${s.weeks.length} последователни седмици · подробности</summary>${s.weeks.map(w=>`<p>${w.start} – ${w.end}: ${fmt(w.ratio*100)}% · цел ${fmt(w.baseLow*100)}–${fmt(w.baseHigh*100)}%, допуск ±${fmt(w.tolerance*100)} п.п.</p>`).join('')}</details>`:''}<small>${s.kind==='quality'?'Не е потвърден недостиг на автомобили.':s.kind==='demand'?'Сравнение на резервации, не на физическа заетост.':s.kind==='target'?[(s.forecast?'Прогноза по последната бройка автомобили.':''),(s.uncertain?'Има ограничения в данните.':''),(s.stale?'По снимката към '+D.sourceAsOf:'')].filter(Boolean).join(' '):s.uncertain?'Несъответствия в източниците — за проверка.':''}</small></div><div class="alert-actions"><button data-open="${esc(s.id)}">${s.cls?'▣ Виж в календара':'▥ Виж сравнението'}</button><button class="signal-snooze" data-snooze="${esc(s.id)}">${snoozed(s)?'Върни сигнала':'Отложи'}</button></div></article>`).join(''):'<p class="alert-empty">Няма сигнали по тези филтри. Липсващите данни не означават свободен автопарк.</p>';
    section.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{$('alert-kind').value=$('alert-kind').value===b.dataset.filter?'':b.dataset.filter;render();});
    section.querySelectorAll('[data-snooze]').forEach(b=>b.onclick=()=>{const s=result.signals.find(s=>s.id===b.dataset.snooze);if(snoozed(s))delete deferred[s.id];else deferred[s.id]={until:Date.now()+86400000,signature:signature(s)};save();render();});
    section.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{const s=result.signals.find(s=>s.id===b.dataset.open);if(s.cls)root.dispatchEvent(new CustomEvent('fleet-open-period',{detail:{city:s.city,cls:s.cls,day:s.peak}}));else {const target=$('holiday-analysis');if(target.closest('details'))target.closest('details').open=true;target.scrollIntoView({behavior:'smooth'});}});
  }
  for(const id of ['alert-city','alert-horizon','alert-kind','alert-state'])$(id).onchange=render;
  $('alert-reset').onclick=()=>{deferred={};save();render();};render();
})(typeof window==='undefined'?globalThis:window);
