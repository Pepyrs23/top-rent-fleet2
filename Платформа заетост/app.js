let compareMode=false;
const D=window.FLEET_DATA,$=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat('bg-BG',{maximumFractionDigits:1}).format(n),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cities=[...new Set([...D.eventsIso.map(e=>e.city),...D.capacityIso.map(r=>r[1]),...D.physicalMaintenanceIso.map(r=>r[1])])].sort();
const classes=D.classes;
function options(el,vals,label){el.innerHTML='<option value="">'+label+'</option>'+vals.map(v=>`<option value="${esc(v)}">${esc(v)}${el.id==='cls'?' · '+esc(D.classModels[v]):''}</option>`).join('')}
options($('city'),cities,'Всички локации');options($('cls'),classes,'Всички класове');
function operationIcon(pickup){
  const car='<svg viewBox="0 0 32 22" aria-hidden="true"><path fill="currentColor" d="M6 8l3-6h13l4 6 4 3v7h-3a4 4 0 0 1-8 0h-7a4 4 0 0 1-8 0H1v-7l5-3zm4-4L8 8h7V4h-5zm7 0v4h7l-3-4h-4z"/><circle cx="8" cy="18" r="3" fill="currentColor"/><circle cx="23" cy="18" r="3" fill="currentColor"/></svg>';
  const arrow=`<svg class="operation-arrow" viewBox="0 0 20 22" aria-hidden="true"><path d="${pickup?'M2 11h15M10 4l7 7-7 7':'M18 11H3M10 4l-7 7 7 7'}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `<span class="operation-vehicle ${pickup?'pickup-direction':'return-direction'}" aria-hidden="true">${pickup?car+arrow:arrow+car}</span>`;
}
function operationColor(level){
  const t=Math.max(0,Math.min(1,level)),stops=[[219,234,254],[255,220,92],[210,47,47]],a=t<=.5?stops[0]:stops[1],b=t<=.5?stops[1]:stops[2],u=t<=.5?t*2:(t-.5)*2;
  const rgb=a.map((v,i)=>Math.round(v+(b[i]-v)*u));
  const luminance=rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  return `background:rgb(${rgb.join(',')});color:${luminance<.22?'#fff':'#152746'}`;
}
let calendarYear=Number(D.defaultMonth.slice(0,4)),annualView=true;
$('operations-year').innerHTML=D.years.map(y=>`<option value="${y}" ${y===calendarYear?'selected':''}>${y}</option>`).join('');
const monthLabel=m=>new Intl.DateTimeFormat('bg-BG',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T12:00:00Z'));
function setOperationMonths(){const old=$('month').value.slice(5)||'10';$('month').innerHTML=Array.from({length:12},(_,i)=>{const m=`${calendarYear}-${String(i+1).padStart(2,'0')}`;return `<option value="${m}" ${m.slice(5)===old?'selected':''}>${monthLabel(m)}</option>`}).join('');}
setOperationMonths();
$('operations-year').addEventListener('change',()=>{calendarYear=Number($('operations-year').value);setOperationMonths();annualView=true;render()});
function coveredMonth(m){return D.reservationMonths.includes(m)}
function renderYear(){
  $('year-calendar').hidden=!annualView;$('month-calendar').hidden=annualView;$('calendar-back').hidden=annualView;if(annualView)compareMode=false;
  $('operations-calendar-title').textContent='Кога сме най-натоварени · '+(annualView?calendarYear:monthLabel($('month').value));
  const counts=new Map(),metric=$('metric').value;
  D.eventsIso.filter(e=>e.date.startsWith(String(calendarYear))&&(!$('city').value||e.city===$('city').value)&&(!$('cls').value||e.cls===$('cls').value)&&(metric==='total'||e.kind===metric)).forEach(e=>counts.set(e.date,(counts.get(e.date)||0)+(e.count||1)));
  const max=Math.max(1,...counts.values()),now=today();
  $('year-calendar').innerHTML=Array.from({length:12},(_,i)=>{
    const m=`${calendarYear}-${String(i+1).padStart(2,'0')}`,known=coveredMonth(m),n=new Date(Date.UTC(calendarYear,i+1,0)).getUTCDate(),offset=(new Date(Date.UTC(calendarYear,i,1)).getUTCDay()+6)%7;
    let total=0;const cells=Array.from({length:n},(_,j)=>{const d=m+'-'+String(j+1).padStart(2,'0'),v=counts.get(d)||0;total+=v;const level=v/max;return `<span class="mini-day ${known?'':'unknown'} ${d===now?'mini-today':''}" style="${known?`${operationColor(level)}`:''}" title="${d}: ${known?v+' операции':'Няма заредени данни'}">${j+1}</span>`}).join('');
    return `<button type="button" class="year-month" data-open-month="${m}" aria-label="Отвори ${monthLabel(m)}"><strong>${monthLabel(m)}</strong><span class="mini-week">${['П','В','С','Ч','П','С','Н'].map(d=>`<span>${d}</span>`).join('')}</span><span class="mini-grid">${'<span></span>'.repeat(offset)}${cells}</span><small>${known?fmt(total)+' операции · по избрания показател':'Няма заредени данни'}</small></button>`;
  }).join('');
  document.querySelectorAll('[data-open-month]').forEach(el=>el.addEventListener('click',()=>{$('month').value=el.dataset.openMonth;annualView=false;selected=1;render()}));
}
$('calendar-back').addEventListener('click',()=>{annualView=true;renderYear();renderComparison()});
const monthName=()=>$('month').selectedOptions[0].textContent, iso=day=>$('month').value+'-'+String(day).padStart(2,'0');
function today(){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Sofia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=t=>parts.find(p=>p.type===t).value;return `${v('year')}-${v('month')}-${v('day')}`}
const monthEvents=()=>D.eventsIso.filter(e=>e.date.startsWith($('month').value));
const weekdays=['Пон','Вт','Ср','Чет','Пет','Съб','Нед'];let current=[],selected=1;
function table(head,rows){return `<table><thead><tr>${head.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`}
function holiday(day){const d=iso(day);return D.holidayCatalog.filter(h=>{const p=h.periods[d.slice(0,4)];return p&&d>=p.start&&d<=p.end})}
function weekday(day){return (new Date(iso(day)+'T12:00:00Z').getUTCDay()+6)%7}
function renderTravelPeriods(){
  const month=$('month').value,year=month.slice(0,4);
  const flags={'България':'🇧🇬','Великобритания':'🇬🇧','Германия':'🇩🇪','Израел':'🇮🇱','Испания':'🇪🇸','Нидерландия':'🇳🇱','Полша':'🇵🇱','САЩ':'🇺🇸'};
  const periods=D.holidayCatalog.filter(h=>{const p=h.periods[year];return p&&p.start.slice(0,7)<=month&&p.end.slice(0,7)>=month}).sort((a,b)=>a.periods[year].start.localeCompare(b.periods[year].start));
  const label=d=>new Intl.DateTimeFormat('bg-BG',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
  $('holidays').classList.add('travel-timeline');
  $('holidays').innerHTML=periods.length?periods.map((h,i)=>{const p=h.periods[year],range=p.start===p.end?label(p.start):label(p.start)+' – '+label(p.end);return `<article class="travel-period"><div class="travel-period-date"><strong>${esc(range)}</strong><small>${esc(p.start.slice(0,4)===p.end.slice(0,4)?year:p.start.slice(0,4)+'–'+p.end.slice(0,4))}</small></div><div class="travel-period-name"><strong>${esc(h.name)}</strong><span><span class="travel-flag" aria-hidden="true">${flags[h.market]||''}</span> ${esc(h.market)}</span></div><button type="button" class="travel-period-toggle" aria-expanded="false" aria-controls="travel-period-${i}">Виж периода</button><div id="travel-period-${i}" class="travel-period-detail" hidden><p>${esc(h.reason||'Подбран период за пътуване.')}</p><div class="travel-period-days">${Array.from({length:Math.round((new Date(p.end+'T12:00:00Z')-new Date(p.start+'T12:00:00Z'))/86400000)+1},(_,n)=>{const d=new Date(p.start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return '<span>'+esc(new Intl.DateTimeFormat('bg-BG',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(d))+'</span>'}).join('')}</div></div></article>`}).join(''):'<p>Няма подбран период за този месец.</p>';
  $('holidays').querySelectorAll('.travel-period-toggle').forEach(button=>button.onclick=()=>{const detail=document.getElementById(button.getAttribute('aria-controls')),open=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(open));button.textContent=open?'Прибери':'Виж периода';detail.hidden=!open;});
}
function detail(day){selected=day;const r=current[day-1],ev=monthEvents().filter(e=>e.day===day&&(!$('cls').value||e.cls===$('cls').value)&&(!$('city').value||e.city===$('city').value));const names=$('city').value?[$('city').value]:[...new Set(['Sofia','Plovdiv','Varna','Burgas','Ruse',...ev.map(e=>e.city)])];$('detail').innerHTML=`<p class="eyebrow">${weekdays[weekday(day)]} · ${day} ${monthName()}</p><h2>${fmt(r.total)} операции</h2><p>${r.pickup} взимания · ${r.dropoff} връщания</p>${table(['Локация','Взим.','Връщ.'],names.map(c=>[esc(c),ev.filter(e=>e.city===c&&e.kind==='pickup').reduce((s,e)=>s+(e.count||1),0),ev.filter(e=>e.city===c&&e.kind==='dropoff').reduce((s,e)=>s+(e.count||1),0)]))}<p class="note">${holiday(day).map(h=>esc(h.name)+' · '+esc(h.market)).join('<br>')||'Няма въведено събитие.'}</p><p class="note">${iso(day)>D.sourceAsOf?'Бъдещи операции към експорта.':'По резервационния график; не е потвърждение за реално обслужване.'}</p>`}
function render(){const [year,month]=$('month').value.split('-').map(Number),a=1,b=new Date(Date.UTC(year,month,0)).getUTCDate(),isOctober=month===10,todayISO=today();$('operations-title').textContent='Взимания и връщания · '+monthName();if(!coveredMonth($('month').value)){
current=[];$('cards').innerHTML='<p>Няма заредени данни за '+esc(monthName())+'.</p>';
$('calendar').innerHTML='<span></span>'.repeat(weekday(1))+Array.from({length:b},(_,i)=>`<div class="day no-month-data ${iso(i+1)===todayISO?'today':''}"><small>${i+1}</small><b>—</b></div>`).join('');
$('detail').innerHTML='<h3>'+esc(monthName())+'</h3><p>Няма заредени данни за този месец.</p>';
renderTravelPeriods();for(const id of ['weekchart','weektable','ranking'])$(id).innerHTML='<p>Няма заредени данни за избрания месец.</p>';
$('export').disabled=true;renderYear();return;
}$('export').disabled=false;const c=$('city').value,k=$('cls').value,m=$('metric').value,match=r=>(!c||r[1]===c)&&(!k||r[2]===k);current=Array.from({length:b},(_,i)=>({day:i+1,pickup:0,dropoff:0,total:0,cap:null,rent:0,maint:0}));monthEvents().filter(e=>(!c||e.city===c)&&(!k||e.cls===k)).forEach(e=>{current[e.day-1][e.kind]+=e.count||1;current[e.day-1].total+=e.count||1});for(const [key,arr] of [['cap',D.capacityIso.filter(r=>r[0].startsWith($('month').value)).map(r=>[Number(r[0].slice(8)),...r.slice(1)])],['rent',D.rentalIso.filter(r=>r[0].startsWith($('month').value)).map(r=>[Number(r[0].slice(8)),...r.slice(1)])],['maint',D.physicalMaintenanceIso.filter(r=>r[0].startsWith($('month').value)).map(r=>[Number(r[0].slice(8)),...r.slice(1)])]])arr.filter(match).forEach(r=>{current[r[0]-1][key]=(current[r[0]-1][key]||0)+r[3]});const days=current.filter(r=>r.day>=a&&r.day<=b),sum=key=>days.reduce((s,r)=>s+(r[key]||0),0),peak=[...days].sort((x,y)=>y.total-x.total)[0];$('cards').innerHTML=[['Взимания',fmt(sum('pickup')),'По начало на наема'],['Връщания',fmt(sum('dropoff')),'По край на наема'],['Общо операции',fmt(sum('total')),'Предавания + приемания'],['Най-натоварен ден',peak.day+'.'+String(month).padStart(2,'0'),fmt(peak.total)+' операции']].map(r=>`<div class="card">${r[0]}<b>${r[1]}</b><small>${r[2]}</small></div>`).join('');const max=Math.max(1,...days.map(r=>r[m]));$('calendar').innerHTML='<span></span>'.repeat(weekday(1))+current.map(r=>{const level=r[m]/max,off=r.day<a||r.day>b;return `<button class="day ${weekday(r.day)>4?'weekend':''} ${iso(r.day)>D.sourceAsOf?'future':''} ${iso(r.day)===todayISO?'today':''}" data-day="${r.day}" ${iso(r.day)===todayISO?'aria-current="date"':''} style="${operationColor(level)}" aria-label="${r.day} ${monthName()}, ${r.pickup} взимания, ${r.dropoff} връщания"><span class="day-heading"><small>${r.day}</small><span class="day-total">Общо <strong>${fmt(r.total)}</strong></span></span><span class="day-operation"><span class="day-operation-label">${operationIcon(true)}Отдавания</span><strong>${fmt(r.pickup)}</strong></span><span class="day-operation"><span class="day-operation-label">${operationIcon(false)}Връщания</span><strong>${fmt(r.dropoff)}</strong></span>${holiday(r.day).length?'<span class="dot">●</span>':''}</button>`}).join('');document.querySelectorAll('[data-day]').forEach(el=>{for(const event of ['mouseenter','focus','click'])el.addEventListener(event,()=>detail(+el.dataset.day))});detail(selected>=a&&selected<=b?selected:a);
const week=weekdays.map((name,i)=>{const ds=days.filter(r=>weekday(r.day)===i);return {name,n:ds.length,p:ds.reduce((s,r)=>s+r.pickup,0),d:ds.reduce((s,r)=>s+r.dropoff,0)}}),wm=Math.max(1,...week.flatMap(w=>[w.p,w.d]));$('weekchart').innerHTML=week.map(w=>`<div class="bargroup"><div class="bar" style="height:${w.p/wm*85}%" title="${w.p} взимания"></div><div class="bar drop" style="height:${w.d/wm*85}%" title="${w.d} връщания"></div><span class="barlabel">${w.name}</span></div>`).join('');$('weektable').innerHTML=table(['Ден','Взим.','Връщ.','Дял операции','Средно/ден'],week.map(w=>[w.name,fmt(w.p),fmt(w.d),sum('total')?fmt(100*(w.p+w.d)/sum('total'))+'%':'—',w.n?fmt((w.p+w.d)/w.n):'—']));$('ranking').innerHTML=table(['Дата','Взим.','Връщ.','Общо','Събитие'],[...days].sort((x,y)=>y[m]-x[m]).slice(0,10).map(r=>[`${weekdays[weekday(r.day)]} ${r.day}.${month}${iso(r.day)>D.sourceAsOf?' *':''}`,r.pickup,r.dropoff,`<b>${r.total}</b>`,holiday(r.day).map(h=>`<span class="badge">${esc(h.name)}</span>`).join(' ')]));renderTravelPeriods();

renderYear();renderComparison();interactiveWeek();
}
$('issues').innerHTML=table(['Проверка — всички източници, без филтри','Брой'],Object.entries(D.issues).map(([k,v])=>[esc(k),fmt(v)]));$('sources').innerHTML='<p>Източници: '+D.sources.map(esc).join('<br>')+'</p>';
for(const id of ['city','cls','month','metric'])$(id).addEventListener('change',()=>{if(id==='month')annualView=false;render()});
$('export').onclick=()=>{const rows=current,csv='\ufeffДата;Взимания;Връщания;Общо;Автомобили;Наемни часове;Поддръжки часове\n'+rows.map(r=>[iso(r.day),r.pickup,r.dropoff,r.total,r.cap===null?'':r.cap,r.rent,iso(r.day)<=D.maintenanceCoverageByYear[$('month').value.slice(0,4)][1]?r.maint:''].join(';')).join('\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),el=document.createElement('a');el.href=url;el.download='Заетост-'+$('month').value+'.csv';el.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};render();

function renderComparison(){
  let button=$('compare-month'),panel=$('comparison-calendars');
  if(!button){button=document.createElement('button');button.id='compare-month';button.type='button';$('calendar-back').after(button);panel=document.createElement('div');panel.id='comparison-calendars';$('month-calendar').before(panel);button.onclick=()=>{compareMode=!compareMode;renderComparison()};}
  button.hidden=annualView;button.textContent=compareMode?'Изключи сравнението':'Сравни със същия месец миналата година';button.setAttribute('aria-pressed',String(compareMode));
  panel.hidden=!compareMode||annualView;$('month-calendar').hidden=annualView||compareMode;
  if(!compareMode||annualView)return;
  const month=$('month').value,previous=String(Number(month.slice(0,4))-1)+month.slice(4),metric=$('metric').value;
  const dataFor=m=>{const [y,mo]=m.split('-').map(Number),n=new Date(Date.UTC(y,mo,0)).getUTCDate();const ds=Array.from({length:n},(_,i)=>({day:i+1,pickup:0,dropoff:0,total:0}));D.eventsIso.filter(e=>e.date.startsWith(m)&&(!$('city').value||e.city===$('city').value)&&(!$('cls').value||e.cls===$('cls').value)).forEach(e=>{ds[e.day-1][e.kind]+=e.count;ds[e.day-1].total+=e.count});return ds;};
  const left=dataFor(previous),right=dataFor(month),max=Math.max(1,...left.map(r=>r[metric]),...right.map(r=>r[metric]));
  const calendar=(m,ds)=>{if(!coveredMonth(m))return `<div class="comparison-side"><h3>${monthLabel(m)}</h3><p>Няма заредени данни за този месец.</p></div>`;
    const offset=(new Date(m+'-01T12:00:00Z').getUTCDay()+6)%7;
    return `<div class="comparison-side"><h3>${monthLabel(m)}</h3><p>${fmt(ds.reduce((n,r)=>n+r.total,0))} операции · отдавания + връщания</p><div class="comparison-grid">${weekdays.map(w=>`<b>${w}</b>`).join('')}${'<span></span>'.repeat(offset)}${ds.map(r=>{const date=m+'-'+String(r.day).padStart(2,'0'),weekend=new Date(date+'T12:00:00Z').getUTCDay()%6===0;return `<button type="button" class="day comparison-day ${weekend?'weekend':''} ${date>D.sourceAsOf?'future':''} ${date===today()?'today':''}" style="${operationColor(r[metric]/max)}" data-compare-date="${date}" ${date===today()?'aria-current="date"':''} aria-label="${r.day} ${monthLabel(m)}, ${r.pickup} отдавания, ${r.dropoff} връщания"><span class="day-heading"><small>${r.day}</small><span class="day-total">Общо <strong>${fmt(r.total)}</strong></span></span><span class="day-operation"><span class="day-operation-label">${operationIcon(true)}Отдавания</span><strong>${fmt(r.pickup)}</strong></span><span class="day-operation"><span class="day-operation-label">${operationIcon(false)}Връщания</span><strong>${fmt(r.dropoff)}</strong></span></button>`;}).join('')}</div></div>`;};
  panel.innerHTML='<p class="note">Обща цветова скала за двата месеца. → Отдавания · ← Връщания. '+esc(D.sourceAsOf)+' е датата на актуализация на бъдещите резервации; бъдещите резервации не са окончателен резултат.</p><div class="comparison-pair">'+calendar(previous,left)+calendar(month,right)+'</div><div id="comparison-detail" aria-live="polite"></div>';
  let selectedComparisonDay=null;
  const comparisonCells=[...panel.querySelectorAll('[data-compare-date]')];
  comparisonCells.forEach(el=>{el.setAttribute('aria-pressed','false');el.onclick=()=>{
    const day=Number(el.dataset.compareDate.slice(8));
    selectedComparisonDay=selectedComparisonDay===day?null:day;
    comparisonCells.forEach(cell=>{const selected=Number(cell.dataset.compareDate.slice(8))===selectedComparisonDay;cell.classList.toggle('comparison-selected',selected);cell.setAttribute('aria-pressed',String(selected))});
    const detail=$('comparison-detail');if(selectedComparisonDay===null){detail.innerHTML='';return;}
    const oldRow=coveredMonth(previous)?left[day-1]:null,newRow=coveredMonth(month)?right[day-1]:null;
    const signed=n=>(n>0?'+':'')+fmt(n);
    const rows=[['Отдавания','pickup'],['Връщания','dropoff'],['Общо операции','total']].map(([label,key])=>{
      const available=oldRow&&newRow,difference=available?newRow[key]-oldRow[key]:null;
      const percent=!available?'—':oldRow[key]===0?(newRow[key]===0?'0%':'— (база 0)'):signed(100*difference/oldRow[key])+'%';
      return [label,oldRow?fmt(oldRow[key]):'Няма данни',newRow?fmt(newRow[key]):'Няма данни',available?signed(difference):'—',percent];
    });
    detail.innerHTML='<div class="comparison-detail-heading"><strong>'+day+'.'+month.slice(5)+' · '+previous.slice(0,4)+' / '+month.slice(0,4)+'</strong><button type="button" id="comparison-clear">Изчисти избора</button></div>'+table(['Показател',previous.slice(0,4),month.slice(0,4),'Разлика, брой','Разлика, %'],rows)+'<p class="note">Сравняваме една и съща календарна дата. Промяната е спрямо '+previous.slice(0,4)+'.'+(!oldRow||!newRow?' За единия период липсват данни или съответната дата.':'')+'</p>';
    $('comparison-clear').onclick=()=>{selectedComparisonDay=null;comparisonCells.forEach(cell=>{cell.classList.remove('comparison-selected');cell.setAttribute('aria-pressed','false')});detail.innerHTML='';el.focus()};
  }});

}
function interactiveWeek(){
  $('weekchart').closest('section').classList.add('rhythm-modern');
  let detailPanel=$('week-interaction');if(!detailPanel){detailPanel=document.createElement('div');detailPanel.id='week-interaction';detailPanel.setAttribute('aria-live','polite');$('weekchart').after(detailPanel);}
  detailPanel.innerHTML='';
  const groups=[...$('weekchart').querySelectorAll('.bargroup')];
  groups.forEach((group,i)=>{
    group.classList.remove('week-selected');group.tabIndex=0;group.setAttribute('role','button');group.setAttribute('aria-pressed','false');
    const ds=current.filter(r=>weekday(r.day)===i),p=ds.reduce((s,r)=>s+r.pickup,0),d=ds.reduce((s,r)=>s+r.dropoff,0);
    let counts=group.querySelector('.week-counts');if(!counts){counts=document.createElement('span');counts.className='week-counts';group.prepend(counts)}counts.textContent=fmt(p)+' / '+fmt(d);
    group.setAttribute('aria-label',`${weekdays[i]}: ${p} взимания, ${d} връщания. Разбивка по дати.`);group.title=`${weekdays[i]} · ${p} взимания · ${d} връщания · ${ds.length} дни`;
    const choose=()=>{if(group.classList.contains('week-selected')){group.classList.remove('week-selected');interactiveWeek();group.focus();return;}groups.forEach(g=>{g.classList.toggle('week-selected',g===group);g.setAttribute('aria-pressed',String(g===group))});detailPanel.innerHTML=`<div class="week-selection-heading"><strong>${weekdays[i]} · ${fmt(p)} взимания / ${fmt(d)} връщания</strong><button type="button" id="week-reset">Изчисти избора</button></div>`+table(['Дата','Взимания','Връщания','Общо'],ds.map(r=>[iso(r.day),r.pickup,r.dropoff,r.total]));$('week-reset').onclick=()=>{interactiveWeek();group.focus()};};
    group.onclick=choose;group.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}};
  });
}
