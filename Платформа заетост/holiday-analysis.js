/* Holiday demand: cohorts are pickups in start - 3 days through inclusive end. */
(function () {
  'use strict';
  const DAY = 86400000;
  const stamp = s => Date.parse(s + 'T00:00:00Z');
  const distance = (a, b) => Math.round((stamp(a) - stamp(b)) / DAY);
  const shift = (s, n) => new Date(stamp(s) + n * DAY).toISOString().slice(0, 10);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => Number(n).toLocaleString('bg-BG', {maximumFractionDigits:1});
  const short = s => s.slice(8, 10) + '.' + s.slice(5, 7);
  const sum = rows => rows.reduce((n, r) => n + Number(r[5] || 0), 0);
  function stats(rows, start, end, rules) {
    const known = rows.filter(r => r[4] && Number.isFinite(stamp(r[4])));
    const total = sum(rows), dated = sum(known);
    const cumulative = offset => sum(known.filter(r => distance(r[4], start) <= offset));
    const weeks = Array.from({length:12}, (_, i) => {
      const from = -84 + i * 7, to = from + 6;
      return {from, to, count:sum(known.filter(r => {const d = distance(r[4], start); return d >= from && d <= to;}))};
    });
    const baseline = weeks.slice(0, 4).reduce((n, w) => n + w.count, 0) / 4;
    const consecutive = rules.onsetConsecutiveWeeks || 2;
    let onset = null;
    if (dated >= (rules.minSample || 20) && baseline > 0) {
      for (let i = 4; i <= weeks.length - consecutive; i++) {
        if (weeks.slice(i, i + consecutive).every(w => w.count >= baseline * (rules.onsetMultiplier || 1.25))) {onset = weeks[i]; break;}
      }
    }
    const ordered = known.map(r => ({lead:-distance(r[4], start), count:Number(r[5])})).sort((a,b) => a.lead-b.lead);
    let acc = 0, median = null;
    for (const r of ordered) {acc += r.count; if (acc >= dated/2) {median=r.lead; break;}}
    const last7 = sum(known.filter(r => {const x=distance(r[4],start); return x>=-7 && x<=-1;}));
    return {total, dated, missing:total-dated, cumulative, weeks, onset, median, last7, endOffset:distance(end,start)};
  }
  function scenario(current, previous, stage, issues, rules) {
    const fraction = previous.total ? stage / previous.total : 0;
    if (issues || previous.total < (rules.minSample || 20) || fraction < (rules.forecastMinFraction || .1) || fraction > 1 || current <= 0) return null;
    return current / fraction;
  }
  const api = {stats, scenario, distance, shift};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;
  window.HOLIDAY_ANALYSIS = api;
  const root = document.getElementById('holiday-analysis'), D=window.FLEET_DATA;
  if (!root || !D) return;
  const catalog = D.holidayCatalog || [];
  if (!catalog.length) {root.innerHTML='<h2>Търсене около празници</h2><p>Няма зареден проверен календар на празничните периоди.</p>'; return;}
  const rules=D.holidayRules||{}, rows=D.holidayBookings||[], daily=D.holidayDaily||[], quality=D.holidayQuality||[];
  const cities=[...new Set([...rows,...daily].map(r=>r[2]).filter(c=>c && !/^\d{4}-/.test(c)).concat(daily.map(r=>r[3])))].sort();
  const style=document.createElement('style');
  style.textContent=`#holiday-analysis{margin:24px 0;padding:24px;background:#fff;border:1px solid #dce5f0;border-radius:14px;color:#173451}#holiday-analysis *{box-sizing:border-box}.ha-top{display:flex;justify-content:space-between;gap:15px;align-items:start}.ha-muted{color:#637991;font-size:12px;line-height:1.6}.ha-filters{display:flex;gap:14px;flex-wrap:wrap;margin:20px 0}.ha-filters label{display:grid;gap:6px;font-size:12px}.ha-filters select{max-width:100%;min-width:180px;padding:10px;border:1px solid #cbd9e9;border-radius:7px;background:#fff;color:#173451}.ha-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}.ha-card{padding:15px;background:#f2f6fc;border-radius:9px}.ha-card b{display:block;font-size:25px;margin:8px 0;color:#174b94}.ha-card span{font-size:12px}.ha-charts{display:grid;grid-template-columns:1fr 1fr;gap:22px}.ha-chart{min-width:0;border:1px solid #e1e8f0;border-radius:10px;padding:14px}.ha-chart h3{font-size:15px;margin:0 0 8px}.ha-chart svg{width:100%;height:auto;display:block}.ha-warning{background:#fff6df;border-left:4px solid #d9a52b;padding:12px;font-size:13px;line-height:1.6;margin:14px 0}.ha-insight{background:#eaf4f2;border-left:4px solid #338879;padding:14px;line-height:1.6;margin:14px 0}.ha-details{margin-top:20px}.ha-tables{display:grid;grid-template-columns:1fr 1fr;gap:20px}.ha-tables table{width:100%;font-size:12px;border-collapse:collapse}.ha-tables th,.ha-tables td{padding:8px;border-bottom:1px solid #e4ebf3;text-align:right}.ha-tables th:first-child,.ha-tables td:first-child{text-align:left}.ha-source{overflow-wrap:anywhere}.ha-chart-key{font-size:12px}.ha-chart-key span{display:inline-block;margin-right:16px}.ha-prev{color:#48627f}.ha-now{color:#1263d6}@media(max-width:950px){.ha-cards{grid-template-columns:repeat(2,1fr)}.ha-charts,.ha-tables{grid-template-columns:1fr}}@media(max-width:500px){#holiday-analysis{padding:12px}.ha-filters select{min-width:0;width:100%}.ha-filters label{width:100%}.ha-top{display:block}}`;
  root.appendChild(style);
  const body=document.createElement('div'); root.appendChild(body);
  const markets=[...new Set(catalog.map(h=>h.market))];
  const marketFlags={'България':'🇧🇬','Великобритания':'🇬🇧','Германия':'🇩🇪','Израел':'🇮🇱','Испания':'🇪🇸','Нидерландия':'🇳🇱','Полша':'🇵🇱','САЩ':'🇺🇸'};
  root.classList.add('ha-modern-table');
  body.innerHTML=`<div class="ha-top"><div><h2>Кога започва търсенето за празниците?</h2><p class="ha-muted">Сравнение 2025 / 2026 · по дата на създаване на потвърдените резервационни сегменти</p></div><p class="ha-muted">Данни към ${esc(D.sourceAsOf||'непосочена дата')}</p></div><div class="ha-filters"><label>Локация<select id="ha-city"><option value="">Всички локации</option>${cities.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label><label>ACRISS клас<select id="ha-class"><option value="">Всички класове</option>${(D.classes||[]).map(c=>`<option value="${esc(c)}">${esc(c)} ${esc((D.classModels||{})[c]||'')}</option>`).join('')}</select></label></div><div id="ha-result"></div>`;
  const q=id=>root.querySelector('#'+id);
  function chart(prev, now, cutoff, end) {
    const min=-(rules.leadDays||90), max=Math.max(0,end), top=Math.max(1,prev.cumulative(max),now.cumulative(Math.min(cutoff,max)));
    const x=d=>46+(d-min)/(max-min)*480, y=n=>190-n/top*150;
    const line=(s,limit)=>Array.from({length:Math.max(0,Math.min(max,limit)-min+1)},(_,i)=>`${x(min+i).toFixed(1)},${y(s.cumulative(min+i)).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 550 235" role="img" aria-label="Натрупани резервации по дни спрямо началото на празника">${[0,.5,1].map(f=>`<line x1="46" y1="${y(top*f)}" x2="526" y2="${y(top*f)}" stroke="#e0e7ef"/><text x="40" y="${y(top*f)+4}" text-anchor="end" font-size="10" fill="#637991">${fmt(top*f)}</text>`).join('')}<polyline points="${line(prev,max)}" fill="none" stroke="#7f91a8" stroke-width="3"/><polyline points="${line(now,cutoff)}" fill="none" stroke="#1263d6" stroke-width="3"/>${[min,-60,-30,-14,0].filter((v,i,a)=>v>=min&&a.indexOf(v)===i).map(d=>`<text x="${x(d)}" y="211" text-anchor="middle" font-size="10" fill="#637991">${d===0?'Начало':d+' дни'}</text>`).join('')}</svg>`;
  }
  function bars(prev,now,cutoff) {
    const max=Math.max(1,...prev.weeks.map(w=>w.count),...now.weeks.filter(w=>w.from<=cutoff).map(w=>w.count));
    return `<svg viewBox="0 0 550 235" role="img" aria-label="Нови резервации по седмици преди празника"><line x1="35" y1="190" x2="535" y2="190" stroke="#cbd9e9"/>${prev.weeks.map((w,i)=>{const x=39+i*41; const n=now.weeks[i];return `<rect x="${x}" y="${190-w.count/max*155}" width="14" height="${w.count/max*155}" fill="#94a4b8"><title>2025: ${w.from} до ${w.to} дни: ${w.count}</title></rect>${n.from<=cutoff?`<rect x="${x+16}" y="${190-n.count/max*155}" width="14" height="${n.count/max*155}" fill="#1263d6" opacity="${n.to>cutoff?.45:1}"><title>2026: ${n.from} до ${Math.min(n.to,cutoff)} дни: ${n.count}${n.to>cutoff?' (незавършена седмица)':''}</title></rect>`:''}<text x="${x+15}" y="209" text-anchor="middle" font-size="10" fill="#637991">${w.from}</text>`;}).join('')}<text x="275" y="230" text-anchor="middle" font-size="10" fill="#637991">Начало на седмицата, дни преди празника · бледа колона = непълна седмица</text></svg>`;
  }
  function renderDetail(h,target) {
    const city=q('ha-city').value,cls=q('ha-class').value;
    const p=h.periods['2025'],n=h.periods['2026'];
    if(!p||!n){target.innerHTML='<p>Липсва съпоставим период за една от годините.</p>';return;}
    const match=(r,y,ci=2,cl=3)=>r[0]===h.id&&String(r[1])===String(y)&&(!city||r[ci]===city)&&(!cls||r[cl]===cls);
    const asof=D.sourceAsOf||n.start,cutoff=distance(asof,n.start),future=asof<n.end;
    const pr=rows.filter(r=>match(r,2025)), nr=rows.filter(r=>match(r,2026)&&(!r[4]||r[4]<=asof));
    const a=stats(pr,p.start,p.end,rules),b=stats(nr,n.start,n.end,rules);
    const faults=quality.filter(r=>match(r,2025)||match(r,2026));
    const quarantines=faults.reduce((v,r)=>v+Number(r[4]||0),0),missing=Math.max(a.missing+b.missing,faults.reduce((v,r)=>v+Number(r[5]||0),0));
    const stage=a.cumulative(Math.min(cutoff,a.endOffset)),current=b.cumulative(Math.min(cutoff,b.endOffset));
    const previousDays=distance(p.end,p.start)+4,currentDays=distance(n.end,n.start)+4;
    const growth=stage>0?((current/currentDays)/(stage/previousDays)-1)*100:null;
    const estimate=future?scenario(current,a,stage,quarantines+missing,rules):null;
    const sourceLinks=(h.sources||[]).map((s,i)=>/^https?:\/\//.test(s)?`<a href="${esc(s)}" target="_blank" rel="noopener">Източник ${i+1}</a>`:'').filter(Boolean).join(' · ');
    const table=(year,period)=>{
      const selected=daily.filter(r=>match(r,year,3,4));
      const totals=new Map();for(const r of selected){const t=totals.get(r[2])||[0,0,0];t[0]+=Number(r[5]||0);t[1]+=Number(r[6]||0);t[2]+=Number(r[7]||0);totals.set(r[2],t);}
      return `<div><h4>${year}: ${short(shift(period.start,-3))}–${short(period.end)}</h4>${selected.length?`<table><thead><tr><th>Дата</th><th>Отдавания</th><th>Връщания</th><th>Наемни дни*</th></tr></thead><tbody>${[...totals].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,t])=>`<tr><td>${short(d)}</td><td>${fmt(t[0])}</td><td>${fmt(t[1])}</td><td>${fmt(t[2]/24)}</td></tr>`).join('')}</tbody></table>`:'<p class="ha-muted">Няма налични редове за този период и филтър; това само по себе си не доказва нулева активност.</p>'}</div>`;
    };
    target.innerHTML=`<h3>${esc(h.name)} · ${esc(h.market)}</h3><p class="ha-muted">${esc(h.reason||'')} ${h.scope?'· '+esc(h.scope):''}<br>Празник: ${p.start} – ${p.end} (2025) / ${n.start} – ${n.end} (2026). Анализираме отдаванията от 3 дни преди началото до последния ден включително.</p><p class="ha-muted">Прозорец: ${previousDays} дни през 2025 / ${currentDays} дни през 2026. На същия етап: ${fmt(stage/previousDays)} / ${fmt(current/currentDays)} сегмента на ден.<br>Кривите броят сегменти, включително допълнителни сегменти, а не уникални договори.<br>Пазарът обозначава празника, не националността на клиентите. Включени са всички клиенти при избраните локация и клас.</p>${quarantines||missing?`<div class="ha-warning">Частични данни: ${fmt(quarantines)} спорни записа и ${fmt(missing)} сегмента без надеждна дата на създаване (липсваща или след началото на наема). Линиите показват само записите с известна дата. Сценарият за очакване е изключен.</div>`:''}${!a.total||!b.total?'<div class="ha-warning">За една от годините няма резервации в избрания обхват. Проверете покритието на импорта, преди да тълкувате това като липса на търсене.</div>':''}<div class="ha-cards"><div class="ha-card"><span>2025 · общо в наличния импорт</span><b>${fmt(a.total)}</b><span>Резервационни сегменти за периода</span></div><div class="ha-card"><span>2025 · на същия етап</span><b>${fmt(stage)}</b><span>${cutoff<0?Math.abs(cutoff)+' дни преди началото':'Към съпоставимия ден на периода'}</span></div><div class="ha-card"><span>2026 · към ${esc(asof)}</span><b>${fmt(current)}</b><span>С известна дата на създаване</span></div><div class="ha-card"><span>Сегменти на ден · спрямо 2025</span><b>${growth===null?'—':(growth>0?'+':'')+fmt(growth)+'%'}</b><span>${growth===null?'Няма база за сравнение':'Същият етап, коригиран за дължината на периода'}</span></div></div><div class="ha-insight"><strong>Кога започна по-силното търсене през 2025?</strong><br>${a.onset?`От ${short(shift(p.start,a.onset.from))} до ${short(shift(p.start,a.onset.to))} — ${Math.abs(a.onset.from)}–${Math.abs(a.onset.to)} дни преди празника. Следват поне ${rules.onsetConsecutiveWeeks||2} последователни седмици с ≥${fmt(((rules.onsetMultiplier||1.25)-1)*100)}% над базата.`:'Не е установено устойчиво начало по избраното правило или извадката е недостатъчна.'}<br><span class="ha-muted">База: средно за седмиците от 84 до 57 дни преди празника. Минимум ${rules.minSample||20} датирани резервации. Това е индикатор, не доказателство за причинно влияние на празника.</span></div><div class="ha-chart-key"><span class="ha-prev">● 2025</span><span class="ha-now">● 2026 · до датата на импорта</span></div><div class="ha-charts"><div class="ha-chart"><h3>Как се натрупват резервациите</h3>${chart(a,b,cutoff,Math.max(a.endOffset,b.endOffset))}<p class="ha-muted">Линията включва и създадените преди показания прозорец. Сравнението е спрямо началото на празника, не по еднакви календарни дати.</p></div><div class="ha-chart"><h3>Кога пристигат новите резервации</h3>${bars(a,b,cutoff)}<p class="ha-muted">12 пълни седмици преди началото. Посочи колона за точния брой; незапочналите седмици за 2026 не се показват.</p></div></div><div class="ha-cards"><div class="ha-card"><span>2025 · през последните 7 дни преди празника</span><b>${a.dated?fmt(a.last7/a.dated*100)+'%':'—'}</b><span>От резервациите с известна дата</span></div><div class="ha-card"><span>2025 · медианна предварителност</span><b>${a.median===null?'—':fmt(a.median)+' дни'}</b><span>Спрямо началото на празника, не началото на всеки наем</span></div><div class="ha-card"><span>2026 · медианна предварителност досега</span><b>${b.median===null?'—':fmt(b.median)+' дни'}</b><span>Текуща, незавършена извадка</span></div><div class="ha-card"><span>Сценарий за окончателни резервации</span><b>${estimate===null?'—':fmt(Math.round(estimate))}</b><span>${estimate===null?'Няма приложим надежден сценарий':'Ако се повтори моделът от 2025'}</span></div></div><p class="ha-muted">Сценарий = текущи резервации ÷ миналогодишния дял, получен на същия етап. Показва се само за неприключил период, без установени пропуски, при минимум ${rules.minSample||20} миналогодишни резервации и дял поне ${fmt((rules.forecastMinFraction||.1)*100)}%. Една година не осигурява статистически сигурна прогноза.</p><details class="ha-details"><summary>Натоварване по дни · 2025 и 2026</summary><div class="ha-tables">${table(2025,p)}${table(2026,n)}</div><p class="ha-muted">* Еквивалентни автомобилодни = наемни часове / 24. Това не е процент заетост. Дневните операции обхващат целия период и могат да включват връщания от наеми, започнали по-рано.</p></details><details class="ha-details"><summary>Методика и източници</summary><p class="ha-muted">Историческите линии възстановяват създаването на запазените потвърдени резервации. Те не възстановяват отменени резервации или всички минали версии. Кривите броят отделни резервационни сегменти по собствената им дата на създаване, включително допълнителни сегменти. Те не са брой уникални клиенти или договори. Точните дубликати са премахнати, противоречивите застъпвания са изолирани. Застъпващи се празници могат да включват едни и същи резервации: броевете между празници не се сумират. По-дълъг празничен период може сам по себе си да има повече резервации. Цени, наличности и кампании също влияят.</p><p class="ha-muted ha-source">${sourceLinks||'Източници за датите не са посочени.'}</p></details>`;
  }

  style.textContent+=`.ha-overview{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px}.ha-overview th{background:#edf3fb;color:#506883;font-size:11px;text-align:right;padding:12px 8px;white-space:normal}.ha-overview td{padding:11px 8px;border-bottom:1px solid #e2eaf4;text-align:right;vertical-align:top;overflow-wrap:anywhere}.ha-overview th:first-child,.ha-overview td:first-child{text-align:left;width:25%}.ha-overview th:nth-child(6){width:18%}.ha-overview small{display:block;color:#6b7f95;font-size:10px;line-height:1.6;margin-top:4px}.ha-period-button{border:0;background:none;color:#174b94;font-weight:700;padding:0;text-align:left;cursor:pointer;font-size:12px}.ha-up{color:#087b65;font-weight:700}.ha-down{color:#b34e37;font-weight:700}.ha-market td{background:#f4f7fc;font-weight:700;text-align:left}.ha-expanded-row>td{padding:18px;background:#fafcff;text-align:left}.ha-overview td.ha-expanded-cell{width:auto}.ha-status{font-size:10px;color:#8a6524}.ha-overview .ha-card{text-align:left}@media(max-width:650px){.ha-overview th,.ha-overview td{padding:8px 3px;font-size:10px}.ha-period-button{font-size:11px}}`;
  style.textContent+=`.ha-overview>thead>tr>th{padding:8px 7px}.ha-overview>tbody>tr:not(.ha-expanded-row)>td{padding:6px 7px;vertical-align:middle}.ha-overview>tbody>tr.ha-market>td{padding:5px 7px}.ha-overview>tbody>tr:not(.ha-expanded-row)>td small{margin-top:1px;line-height:1.25}.ha-overview>tbody>tr:not(.ha-expanded-row)>td:first-child small{display:inline;margin-left:7px}.ha-overview .ha-compact-quality{display:inline;font-size:9px}.ha-overview>tbody>tr:not(.ha-expanded-row)>td:nth-child(4) small,.ha-overview>tbody>tr:not(.ha-expanded-row)>td:nth-child(5) small{display:none}.ha-overview .ha-expanded-row>td{padding:18px}.ha-overview .ha-period-button{line-height:1.3}`;
  function render(){
    const city=q('ha-city').value,cls=q('ha-class').value,asof=D.sourceAsOf;
    let content='';
    for(const market of markets){
      for(const h of catalog.filter(h=>h.market===market)){
        const p=h.periods['2025'],n=h.periods['2026'];if(!p||!n)continue;
        const match=(r,y)=>r[0]===h.id&&r[1]===y&&(!city||r[2]===city)&&(!cls||r[3]===cls);
        const a=stats(rows.filter(r=>match(r,2025)),p.start,p.end,rules);
        const b=stats(rows.filter(r=>match(r,2026)&&(!r[4]||r[4]<=asof)),n.start,n.end,rules);
        const cutoff=distance(asof,n.start),stage=a.cumulative(Math.min(cutoff,a.endOffset)),current=b.cumulative(Math.min(cutoff,b.endOffset));
        const pd=distance(p.end,p.start)+4,nd=distance(n.end,n.start)+4;
        const growth=stage?((current/nd)/(stage/pd)-1)*100:null;
        const faults=quality.filter(r=>match(r,2025)||match(r,2026));
        const issues=faults.reduce((t,r)=>t+(r[4]||0),0)+Math.max(a.missing+b.missing,faults.reduce((t,r)=>t+(r[5]||0),0));
        const estimate=asof<n.end?scenario(current,a,stage,issues,rules):null;
        content+=`<tr><td><button class="ha-period-button" data-holiday="${esc(h.id)}" aria-expanded="false">${esc(h.name)} <span class="ha-expand-symbol">＋</span><small><span class="travel-flag" aria-hidden="true">${marketFlags[market]||''}</span> ${esc(market)} · ${short(n.start)}–${short(n.end)}</small></button>${issues?'<span class="ha-status ha-compact-quality" title="Частични данни — подробности при разгъване"> · частични данни</span>':''}</td><td><span class="ha-stage-date" tabindex="0" title="Съпоставима дата: ${shift(p.start,Math.min(cutoff,a.endOffset))} · спрямо ${asof}" aria-label="${fmt(stage)} сегмента към ${shift(p.start,Math.min(cutoff,a.endOffset))}">${fmt(stage)}</span><small>${cutoff<0?Math.abs(cutoff)+' дни преди': 'Приключил период'}</small></td><td><strong>${fmt(current)}</strong><small>${asof<n.end?'Натрупани досега':'За периода'}</small></td><td class="${growth===null?'':growth>=0?'ha-up':'ha-down'}">${growth===null?'—':(growth>0?'+':'')+fmt(growth)+'%'}<small>На ден</small></td><td>${a.onset?`${short(shift(p.start,a.onset.from))}–${short(shift(p.start,a.onset.to))}<small>${Math.abs(a.onset.from)}–${Math.abs(a.onset.to)} дни преди</small>`:'—<small>Няма устойчив сигнал</small>'}</td></tr><tr hidden data-holiday-detail="${esc(h.id)}" class="ha-expanded-row"><td colspan="5" class="ha-expanded-cell"></td></tr>`;
      }
    }
    q('ha-result').innerHTML=`<p class="ha-muted">Сравнение на резервациите на същия етап преди празника · ${catalog.length} периода</p><div class="ha-overview-surface"><table class="ha-overview"><thead><tr><th>Период / пазар</th><th>2025 · същият етап</th><th>2026 · към ${short(asof)}</th><th>Промяна на ден</th><th>Начало на ръста<br>през 2025</th></tr></thead><tbody>${content}</tbody></table></div><p class="ha-muted">Прозорец: 3 дни преди периода до края му. Броим резервационни сегменти, не уникални договори. Промяната е на ден, за да отчита различната дължина на периодите. Пазарът обозначава календара. Общият брой за 2025 и очакването за 2026 са в подробностите при разгъване.</p>`;
    q('ha-result').querySelectorAll('[data-holiday]').forEach(button=>button.addEventListener('click',()=>{
      const h=catalog.find(h=>h.id===button.dataset.holiday);
      const row=[...q('ha-result').querySelectorAll('[data-holiday-detail]')].find(r=>r.dataset.holidayDetail===h.id);
      const open=row.hidden;row.hidden=!open;button.setAttribute('aria-expanded',String(open));button.querySelector('.ha-expand-symbol').textContent=open?'−':'＋';
      if(open&&!row.dataset.loaded){renderDetail(h,row.querySelector('td'));row.dataset.loaded='true';}
    }));
  }
  ['ha-city','ha-class'].forEach(id=>q(id).addEventListener('change',render));
  render();
})();
