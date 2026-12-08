/* Independent occupancy view. October data adapter; ISO dates in the view model. */
(function(root){
  const iso=d=>d.toISOString().slice(0,10),date=s=>new Date(s+'T00:00:00Z');
  function periods(anchor,weeks=4){
    const monday=date(anchor);monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    const out=[];
    for(let i=0;i<14+weeks*7;){const length=i<14?1:7,start=new Date(monday);start.setUTCDate(start.getUTCDate()+i);const dates=Array.from({length},(_,j)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+j);return iso(d)});out.push({dates,weekly:length===7});i+=length}
    return out;
  }
  function monthWeeks(month){
    const first=date(month+'-01'),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0));
    const monday=new Date(first);monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    const out=[];
    for(let d=new Date(monday);d<=last;d.setUTCDate(d.getUTCDate()+7)){
      const dates=Array.from({length:7},(_,i)=>{const day=new Date(d);day.setUTCDate(day.getUTCDate()+i);return iso(day)});
      const thursday=date(dates[3]),weekYear=thursday.getUTCFullYear(),yearStart=new Date(Date.UTC(weekYear,0,1));
      const weekNumber=Math.ceil((((thursday-yearStart)/86400000)+1)/7);
      out.push({dates,weekly:true,weekNumber,weekYear});
    }
    return out;
  }
  const durationCache=new Map();
  function dayHours(day){
    if(durationCache.has(day))return durationCache.get(day);
    const offset=d=>{const v=new Intl.DateTimeFormat('en',{timeZone:'Europe/Sofia',timeZoneName:'shortOffset'}).formatToParts(d).find(p=>p.type==='timeZoneName').value;return Number(v.replace('GMT',''))||0};
    const a=date(day),b=new Date(+a+86400000),hours=24+offset(a)-offset(b);durationCache.set(day,hours);return hours;
  }
  function summarize(dates,city,cls,cap,rent,coverage=['2026-10-01','2026-10-31'],prep=new Map()){
    let numerator=0,preparation=0,denominator=0,missing=0,uncovered=0,cars=[];
    for(const day of dates){const key=JSON.stringify([day,city,cls]),covered=day>=coverage[0]&&day<=coverage[1];
      if(!covered)uncovered++;else {numerator+=rent.get(key)||0;preparation+=prep.get(key)||0;}
      if(!cap.has(key)){missing++;continue}const n=cap.get(key);cars.push(n);denominator+=n*dayHours(day);
    }
    return {numerator,preparation,total:numerator+preparation,denominator,missing,uncovered,cars,ratio:missing||uncovered||!denominator?null:(numerator+preparation)/denominator};
  }
  const physicalCache=new WeakMap();
  function occupancyColor(ratio,expanded=false){
    const t=Math.max(0,Math.min(1,ratio)),pivot=.8;
    const a=t<=pivot?[190,235,202]:[255,229,143],b=t<=pivot?[255,229,143]:[244,143,143];
    const u=t<=pivot?t/pivot:(t-pivot)/(1-pivot);
    const rgb=a.map((v,i)=>Math.round((v+(b[i]-v)*u)*(expanded?.94:1)));
    return `background:rgb(${rgb.join(',')});color:#243529`;
  }
  function summarizePhysical(dates,city,cls,cap,data){
    if(dates.length>1){
      const daily=dates.map(d=>({date:d,...summarizePhysical([d],city,cls,cap,data)}));
      const valid=daily.filter(s=>s.ratio!==null),invalid=daily.filter(s=>s.ratio===null);
      const sum=key=>valid.reduce((n,s)=>n+s[key],0);
      const denominator=sum('denominator');
      return {numerator:sum('numerator'),preparation:sum('preparation'),maintenance:sum('maintenance'),total:sum('total'),denominator,
        ratio:denominator?sum('total')/denominator:null,validDays:valid.length,partial:invalid.length>0,
        excludedDates:invalid.map(s=>s.date),missing:daily.reduce((n,s)=>n+s.missing,0),uncovered:daily.reduce((n,s)=>n+s.uncovered,0),
        cars:valid.flatMap(s=>s.cars),reasons:[...new Set(daily.flatMap(s=>s.reasons))],notices:[...new Set(daily.flatMap(s=>s.notices))]};
    }
    if(!physicalCache.has(data))physicalCache.set(data,{});const cache=physicalCache.get(data);
    const maps=key=>cache[key]||(cache[key]=new Map((data[key]||[]).map(([d,c,k,v])=>[JSON.stringify([d,c,k]),v])));
    const s=summarize(dates,city,cls,cap,maps('physicalRentalIso'),data.rentalCoverage,maps('physicalPreparationIso'));
    const maintenance=maps('physicalMaintenanceIso'),errors=maps('physicalReasons'),notes=maps('physicalNotices');
    s.maintenance=0;s.reasons=[];s.notices=[];
    for(const d of dates){const key=JSON.stringify([d,city,cls]);s.maintenance+=maintenance.get(key)||0;s.reasons.push(...(errors.get(key)||[]));s.notices.push(...(notes.get(key)||[]));
      const mc=data.maintenanceCoverageByYear?.[d.slice(0,4)]||data.maintenanceCoverage;if(!mc||d<mc[0]||d>mc[1])s.reasons.push('Няма пълен обхват на поддръжките');}
    s.total+=s.maintenance;s.reasons=[...new Set(s.reasons)];s.notices=[...new Set(s.notices)];
    s.ratio=s.ratio===null?null:s.total/s.denominator;
    if(s.ratio>1+1e-8){s.reasons.push('Блокираното време надвишава капацитета');}
    return s;
  }
  const api={dayHours,monthWeeks,periods,summarize,summarizePhysical};root.FLEET_OCCUPANCY=api;if(typeof module!=='undefined')module.exports=api;
  if(typeof document==='undefined')return;
  const D=root.FLEET_DATA,$=id=>document.getElementById(id),f=n=>new Intl.NumberFormat('bg-BG',{maximumFractionDigits:1}).format(n),short=s=>s.slice(8)+'.'+s.slice(5,7),names={Sofia:'София',Plovdiv:'Пловдив',Varna:'Варна',Burgas:'Бургас',Ruse:'Русе'};
  const cap=new Map(D.capacityIso.map(([d,c,k,v])=>[JSON.stringify([d,c,k]),v])),rent=new Map(D.physicalRentalIso.map(([d,c,k,v])=>[JSON.stringify([d,c,k]),v]));
  $('occ-month').innerHTML=D.reservationMonths.map(m=>`<option value="${m}" ${m===D.defaultMonth?'selected':''}>${new Intl.DateTimeFormat('bg-BG',{month:'long',year:'numeric',timeZone:'UTC'}).format(date(m+'-01'))}</option>`).join('');
  const prep=new Map(D.physicalPreparationIso.map(([d,c,k,v])=>[JSON.stringify([d,c,k]),v]));
  const all=D.classes,groups=D.classGroups;
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  document.querySelector('.occ-legend').innerHTML='<span><i style="background:#beebca"></i>Свободно</span><span><i style="background:#ffe58f"></i>Натоварено</span><span><i style="background:#f48f8f"></i>Пълно</span><span title="Частичен период / липсващи данни">* / —</span>';
  $('occ-class').innerHTML='<option value="">Всички ACRISS</option>'+all.map(c=>`<option value="${escape(c)}">${escape(c)} · ${escape(D.classModels[c])}</option>`).join('');
  let selectedWeek=null,selectedCity=null;
  const collapsedGroups=new Map();
  const groupOpen=(city,g)=>!collapsedGroups.has(city+'|'+g.name)?g.name==='Top Rent a Car':!collapsedGroups.get(city+'|'+g.name);
  let modern=true;
  const controls=document.createElement('div');controls.className='occ-interactive-controls';
  controls.innerHTML='<div class="occ-view-switch"><button type="button" id="occ-new" aria-pressed="true">Нов изглед</button><button type="button" id="occ-classic" aria-pressed="false">Класически</button></div><label class="occ-modern-control">Търсене<input id="occ-search" type="search" placeholder="ACRISS или модел"></label><label class="occ-modern-control">Покажи<select id="occ-busy"><option value="all">Всички класове</option><option value="busy">Най-заети</option></select></label><button type="button" id="occ-collapse" class="occ-modern-control">Прибери групите</button><button type="button" id="occ-expand" class="occ-modern-control">Разгъни групите</button>';
  $('occ-tables').before(controls);
  $('occupancy').classList.add('occ-modern');
  function switchView(value){modern=value;$('occupancy').classList.toggle('occ-modern',value);$('occ-new').setAttribute('aria-pressed',String(value));$('occ-classic').setAttribute('aria-pressed',String(!value));render()}
  $('occ-new').onclick=()=>switchView(true);$('occ-classic').onclick=()=>switchView(false);
  $('occ-search').oninput=()=>render();$('occ-busy').onchange=()=>render();
  for(const [id,closed] of [['occ-collapse',true],['occ-expand',false]])$(id).onclick=()=>{for(const city of Object.keys(names))for(const g of groups)collapsedGroups.set(city+'|'+g.name,closed);render()};
  const menu=document.createElement('div');menu.id='occ-context';menu.hidden=true;menu.setAttribute('role','menu');document.body.appendChild(menu);
  let contextCell=null;
  const closePanels=()=>{menu.hidden=true;$('occ-detail').hidden=true};
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!$('occ-detail').contains(e.target))closePanels()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){closePanels();const selected=document.querySelector('.occ-selected');document.querySelectorAll('.occ-detail-row').forEach(n=>n.remove());selected?.classList.remove('occ-selected');(selected||contextCell)?.focus()}});
  window.addEventListener('scroll',closePanels,{passive:true});
  function render(){
    menu.hidden=true;
    const month=$('occ-month').value;if(!/^\d{4}-\d{2}$/.test(month))return;
    const mode=$('occ-mode').value,ps=monthWeeks(month),cities=$('occ-city').value?[$('occ-city').value]:Object.keys(names),filter=$('occ-class').value;
    document.querySelector('.occ-legend').style.display=mode==='days'?'none':'flex';
    function tableView(ps,cities){return cities.map(city=>{
      const query=modern?$('occ-search').value.trim().toLocaleLowerCase():'';
      const cs=all.filter(k=>(!filter||k===filter)&&(!query||(k+' '+D.classModels[k]).toLocaleLowerCase().includes(query))).filter(k=>!modern||$('occ-busy').value!=='busy'||ps.some(p=>{const result=summarizePhysical(p.dates,city,k,cap,D);return result.ratio!==null&&result.ratio>=(D.fleetWarning??.8)}));
      const expanded=selectedCity===city&&selectedWeek!==null;
      const columns=ps.flatMap((p,i)=>expanded&&selectedWeek===i?p.dates.map(d=>({dates:[d],weekly:false,weekIndex:i})):[{...p,weekIndex:i}]);
      const weekButton=(p,i,open)=>`<button type="button" class="occ-week-select" data-week="${i}" data-city="${city}" aria-expanded="${open}">Седмица ${p.weekNumber}<br>${short(p.dates[0])} – ${short(p.dates.at(-1))}<span class="occ-week-chevron" aria-hidden="true">${open?'⌃':'›'}</span></button>`;
      const headers=ps.map((p,i)=>expanded&&selectedWeek===i?`<th colspan="${p.dates.length}" class="occ-expanded occ-expanded-title">${weekButton(p,i,true)}</th>`:`<th ${expanded?'rowspan="2"':''}>${weekButton(p,i,false)}</th>`).join('');
      const dayHeaders=expanded?'<tr>'+ps[selectedWeek].dates.map((d,j)=>`<th class="occ-expanded ${j===0?'occ-expanded-start':''} ${j===6?'occ-expanded-end':''}">${new Intl.DateTimeFormat('bg-BG',{weekday:'short',timeZone:'UTC'}).format(date(d))}<br>${short(d)}</th>`).join('')+'</tr>':'';
      return `<h3 class="occ-location-heading">${names[city]} <span class="occ-month-label">${escape(new Intl.DateTimeFormat('bg-BG',{month:'long',year:'numeric',timeZone:'UTC'}).format(date(month+'-01')))}</span></h3>${cs.length?`<div class="occ-scroll"><table class="occ-table occ-month-table ${expanded?'occ-has-expanded':''}"><thead><tr><th ${expanded?'rowspan="2"':''}>ACRISS / Модел</th>${headers}</tr>${dayHeaders}</thead><tbody>${cs.map((k,index)=>(index===0||groups.find(g=>g.codes.includes(cs[index-1]))!==groups.find(g=>g.codes.includes(k))?`<tr class="occ-brand"><th colspan="${columns.length+1}" style="border-left:5px solid ${groups.find(g=>g.codes.includes(k)).color}"><button type="button" class="occ-brand-toggle" data-brand="${groups.findIndex(g=>g.codes.includes(k))}" data-brand-city="${city}" aria-expanded="${!!filter||!!query||groupOpen(city,groups.find(g=>g.codes.includes(k)))}"><span aria-hidden="true">${filter||query||groupOpen(city,groups.find(g=>g.codes.includes(k)))?'⌄':'›'}</span>${escape(groups.find(g=>g.codes.includes(k)).name)}<small>${groups.find(g=>g.codes.includes(k)).codes.length} класа</small></button></th></tr>`:'')+`<tr ${!filter&&!query&&!groupOpen(city,groups.find(g=>g.codes.includes(k)))?'hidden':''}><th class="occ-class-label">`+'<strong>'+escape(k)+'</strong><small>'+escape(D.classModels[k])+'</small></th>'+columns.map(p=>{
        const i=p.weekIndex;

        const forecast=D.capacityForecast&&p.dates.some(d=>d>=D.capacityForecast.start);
        const s=mode==='days'?summarize(p.dates,city,k,cap,rent,D.rentalCoverage,prep):summarizePhysical(p.dates,city,k,cap,D),status=s.ratio!==null?f(s.ratio*100)+'%'+(s.partial?'*':''):s.reasons?.length?'За проверка':s.uncovered?'Извън обхвата':s.missing?'Липсват бройки':'Нулев капацитет';
        const tone=mode==='days'?(s.uncovered===p.dates.length?'empty':'normal'):s.ratio===null?'empty':s.ratio>1?'over':s.ratio>=(D.fleetCritical??.95)?'critical':s.ratio>=(D.fleetWarning??.8)?'high':'normal';
        const carCounts=p.dates.map(d=>cap.get(JSON.stringify([d,city,k]))).filter(n=>n!==undefined);
        const averageCars=carCounts.length?carCounts.reduce((a,b)=>a+b,0)/carCounts.length:null;
        const carsLabel=averageCars===null?'Автопарк: —':'Автопарк: '+f(averageCars)+(carCounts.length<p.dates.length?'*':'');
        let detail=`${names[city]} · ${k} · ${D.classModels[k]} · ${p.dates[0]}${p.weekly?' до '+p.dates.at(-1):''}\n${status}\nКапацитет: ${s.denominator?f(s.denominator):'няма данни'} автомобилни часа\nНаемни часове: ${f(s.numerator)}\nПодготовка (3 ч. след окончателно връщане): ${f(s.preparation)} ч.\nПоддръжка без застъпвания: ${f(s.maintenance||0)} ч.\nОбщо блокирано време: ${f(s.total)} ч.\n${p.weekly?'Средна дневна бройка':'Налични автомобили'}: ${averageCars===null?'няма данни':f(averageCars)}\nДни с бройки: ${carCounts.length}/${p.dates.length}${p.weekly?'\nДни в процента: '+s.validDays+'/'+p.dates.length:''}${s.excludedDates?.length?'\nДни извън средния процент: '+s.excludedDates.join(', '):''}`;
        if(p.weekly&&mode!=='days'&&s.validDays===0)detail=`${names[city]} · ${k} · ${p.dates[0]} до ${p.dates.at(-1)}\nНяма достатъчно данни за процент\nКапацитет: няма съпоставими данни\nНаемни часове за изчислението: няма съпоставими дни\nСредна дневна бройка: ${averageCars===null?'няма данни':f(averageCars)}\nДни с бройки: ${carCounts.length}/${p.dates.length}\nРазгъни седмицата за дневните часове.`;
        if(mode==='days')detail=`${names[city]} · ${k} · ${p.dates[0]}\n${f(s.numerator/24)} резервирани авт. дни\nКапацитет: ${f(s.denominator)} автомобилни часа\nНаемни часове: ${f(s.numerator)}\n${p.weekly?'Средна дневна бройка':'Налични автомобили'}: ${averageCars===null?'няма данни':f(averageCars)}\nБез подготовка и поддръжка.`;
        if(forecast)detail+='\nПрогнозен капацитет по бройките от '+D.capacityForecast.sourceDate+'; само известните поддръжки.';
        return `<td style="${mode!=='days'&&s.ratio!==null?occupancyColor(s.ratio,!p.weekly):''}" class="${tone} ${p.weekly?'weekly':'occ-day-expanded'} ${!p.weekly&&p.dates[0]===ps[i].dates[0]?'occ-expanded-start':''} ${!p.weekly&&p.dates[0]===ps[i].dates.at(-1)?'occ-expanded-end':''}"><button type="button" class="occ-cell" ${!p.weekly?'':`data-week="${i}" data-city="${city}" aria-expanded="${selectedWeek===i&&selectedCity===city}"`} aria-label="${escape(detail)}" data-detail="${escape(detail)}">${mode==='days'?(s.uncovered===p.dates.length?'—':f(s.numerator/24)+(s.uncovered?'*':'')):(s.ratio!==null?status:'—')}<span class="occ-car-count">${carsLabel}${forecast?' <span class="occ-forecast-tag">прогноза</span>':''}</span></button></td>`;
      }).join('')+'</tr>').join('')}</tbody></table></div>`:'<p>Няма записи за този клас в локацията.</p>'}`;
    }).join('');}
    $('occ-city-tabs').innerHTML=Object.entries(names).concat([['','Всички']]).map(([key,label])=>`<button type="button" data-location="${key}" aria-pressed="${$('occ-city').value===key}">${label}</button>`).join('');
    $('occ-city-tabs').querySelectorAll('button').forEach(button=>button.onclick=()=>{$('occ-city').value=button.dataset.location;selectedWeek=null;render()});
    $('occ-tables').innerHTML=tableView(ps,cities);
    $('occ-tables').querySelectorAll('[data-brand]').forEach(button=>button.onclick=()=>{const g=groups[Number(button.dataset.brand)],city=button.dataset.brandCity;collapsedGroups.set(city+'|'+g.name,groupOpen(city,g));render();$('occ-tables').querySelector(`[data-brand="${button.dataset.brand}"][data-brand-city="${city}"]`)?.focus()});
    document.querySelectorAll('[data-week]').forEach(el=>el.addEventListener('click',()=>{
      const week=Number(el.dataset.week),city=el.dataset.city;
      selectedWeek=selectedWeek===week&&selectedCity===city?null:week;selectedCity=city;render();
      $('occ-tables').querySelector(`.occ-week-select[data-week="${week}"][data-city="${city}"]`)?.focus({preventScroll:true});
    }));
    const tip=$('occ-detail');tip.hidden=true;
    function hide(){tip.hidden=true}
    function show(el){
      if(modern){
        const row=el.closest('tr'),table=el.closest('table');
        document.querySelectorAll('.occ-selected').forEach(n=>n.classList.remove('occ-selected'));el.classList.add('occ-selected');
        let dock=$('occ-dock');if(!dock){dock=document.createElement('div');dock.id='occ-dock';dock.setAttribute('role','region');dock.setAttribute('aria-label','Подробности за заетостта');}
        // Place details directly after the selected row so they never cover cells.
        const detailRow=document.createElement('tr');detailRow.className='occ-detail-row';const cell=document.createElement('td');cell.colSpan=row.cells.length;detailRow.appendChild(cell);
        document.querySelectorAll('.occ-detail-row').forEach(n=>n.remove());row.after(detailRow);cell.appendChild(dock);
        const lines=el.dataset.detail.split('\n');dock.innerHTML='<button type="button" class="occ-info-close" aria-label="Затвори подробностите">×</button><h4>'+escape(lines[0])+'</h4><div class="occ-dock-metrics"><div><small>Показател</small><strong>'+escape(lines[1])+'</strong></div>'+lines.slice(2).map(line=>{const i=line.indexOf(':');return '<div><small>'+escape(i<0?'':line.slice(0,i))+'</small><strong>'+escape(i<0?line:line.slice(i+1).trim())+'</strong></div>'}).join('')+'</div>';
        dock.querySelector('button').onclick=()=>{detailRow.remove();el.classList.remove('occ-selected');el.focus()};
        dock.querySelector('button').focus();return;
      }
      const lines=el.dataset.detail.split('\n');
      tip.innerHTML='<button type="button" class="occ-info-close" aria-label="Затвори информацията">×</button><div class="tip-heading">'+escape(lines[0])+'</div><strong class="tip-value">'+escape(lines[1])+'</strong>'+lines.slice(2).map(line=>'<div class="tip-row">'+escape(line)+'</div>').join('');
      tip.setAttribute('role','dialog');tip.setAttribute('aria-label','Подробности за заетостта');tip.querySelector('button').onclick=()=>{hide();el.focus()};
      tip.hidden=false;const r=el.getBoundingClientRect(),box=tip.getBoundingClientRect();
      tip.style.left=Math.max(10,Math.min(r.left+r.width/2-box.width/2,window.innerWidth-box.width-10))+'px';
      tip.style.top=(r.bottom+12+box.height<window.innerHeight?r.bottom+12:Math.max(10,r.top-box.height-12))+'px';
      tip.querySelector('button').focus();
    }
    document.querySelectorAll('.occ-cell').forEach(el=>{
      el.setAttribute('aria-haspopup','menu');
      if(modern&&!el.hasAttribute('data-week'))el.addEventListener('click',()=>{
        if(el.classList.contains('occ-selected')&&$('occ-dock')){
          document.querySelectorAll('.occ-detail-row').forEach(n=>n.remove());
          el.classList.remove('occ-selected');el.focus();
        }else show(el);
      });
      function clearTrace(){el.closest('table').querySelectorAll('.occ-trace,.occ-header-trace,.occ-column-trace').forEach(n=>n.classList.remove('occ-trace','occ-header-trace','occ-column-trace'))}
      function highlight(){if(!modern)return;const table=el.closest('table');clearTrace();el.closest('tr').classList.add('occ-trace');const index=el.closest('td').cellIndex;for(const row of table.tBodies[0].rows){if(!row.hidden&&row.querySelector('.occ-class-label'))row.cells[index]?.classList.add('occ-column-trace')}let offset=0;for(const h of table.tHead.rows[0].cells){if(index>=offset&&index<offset+h.colSpan)h.classList.add('occ-header-trace');offset+=h.colSpan}if(table.tHead.rows.length>1&&!el.hasAttribute('data-week')){const row=el.closest('tr'),days=[...row.querySelectorAll('.occ-day-expanded')],dayIndex=days.indexOf(el.closest('td'));table.tHead.rows[1].cells[dayIndex]?.classList.add('occ-header-trace')}}
      el.addEventListener('pointerenter',highlight);el.addEventListener('focus',highlight);
      el.addEventListener('pointerleave',()=>{if(modern&&document.activeElement!==el)clearTrace()});
      el.addEventListener('blur',()=>{if(modern)clearTrace()});
      el.addEventListener('keydown',e=>{
        if(!modern)return;
        if(e.key==='Escape'){
          document.querySelectorAll('.occ-detail-row').forEach(n=>n.remove());
          document.querySelectorAll('.occ-selected').forEach(n=>n.classList.remove('occ-selected'));
          clearTrace();return;
        }
        const direction={ArrowLeft:-1,ArrowRight:1}[e.key];
        let next;
        if(direction){const cells=[...el.closest('tr').querySelectorAll('.occ-cell')];next=cells[cells.indexOf(el)+direction]}
        if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          const rows=[...el.closest('tbody').rows].filter(r=>!r.hidden&&r.querySelector('.occ-class-label'));
          const row=rows[rows.indexOf(el.closest('tr'))+(e.key==='ArrowDown'?1:-1)];
          next=row?.cells[el.closest('td').cellIndex]?.querySelector('.occ-cell');
        }
        if(next){e.preventDefault();next.focus({preventScroll:true});next.scrollIntoView({block:'nearest',inline:'nearest'})}
      });
      const openMenu=e=>{
        e.preventDefault();hide();contextCell=el;
        const expanded=!el.hasAttribute('data-week');
        menu.innerHTML='<button type="button" role="menuitem">'+(expanded?'Свий до седмица':'Разгъни по дни')+'</button><button type="button" role="menuitem">Повече информация</button>';
        const buttons=menu.querySelectorAll('button');
        buttons[0].onclick=()=>{menu.hidden=true;if(expanded){selectedWeek=null;render()}else el.click()};
        buttons[1].onclick=()=>{menu.hidden=true;show(el)};
        menu.hidden=false;const r=el.getBoundingClientRect(),box=menu.getBoundingClientRect();
        menu.style.left=Math.max(8,Math.min(e.clientX||r.left,window.innerWidth-box.width-8))+'px';
        menu.style.top=Math.max(8,Math.min(e.clientY||r.bottom,window.innerHeight-box.height-8))+'px';
        buttons[0].focus();
      };
      el.addEventListener('contextmenu',openMenu);
      el.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))openMenu(e)});
    });

  }
  window.addEventListener('scroll',()=>{$('occ-detail').hidden=true},{passive:true});
  window.addEventListener('resize',()=>{$('occ-detail').hidden=true});
  window.addEventListener('fleet-open-period',event=>{
    const {city,cls,day}=event.detail,month=day.slice(0,7);
    if(!D.reservationMonths.includes(month)||!D.classes.includes(cls))return;
    $('occ-month').value=month;$('occ-city').value=city;$('occ-class').value=cls;$('occ-mode').value='percent';
    $('occ-search').value='';$('occ-busy').value='all';selectedCity=city;
    selectedWeek=monthWeeks(month).findIndex(w=>w.dates.includes(day));if(selectedWeek<0)selectedWeek=null;
    const panel=$('occupancy').closest('details');if(panel)panel.open=true;render();$('occupancy').scrollIntoView({behavior:'smooth'});
  });

  for(const id of ['occ-month','occ-city','occ-class','occ-mode'])$(id).addEventListener('change',()=>{selectedWeek=null;render()});render();
})(typeof window!=='undefined'?window:globalThis);
