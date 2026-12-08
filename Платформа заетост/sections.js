/* Presentation only: retain the existing nodes, IDs and event handlers. */
(() => {
  const wrap = (container, heading) => {
    if (!container || !heading) return;
    const panel = document.createElement('details');
    panel.className = 'dashboard-section';
    panel.open = true;
    const summary = document.createElement('summary');
    summary.className = 'dashboard-section-heading';
    container.before(panel);
    summary.append(heading);
    const hint = document.createElement('span');
    hint.className = 'dashboard-section-hint';
    hint.setAttribute('aria-hidden', 'true');
    summary.append(hint);
    panel.append(summary, container);
    container.classList.add('dashboard-section-body');
    const update = () => { hint.textContent = panel.open ? 'Прибери −' : 'Разгъни +'; };
    panel.addEventListener('toggle', update);
    update();
  };
  // A shared filter bar stays visible while individual panels can collapse.
  const operations = document.getElementById('operations-title');
  if (operations) {
    const group=document.createElement('div');group.id='operations-workspace';
    operations.before(group);
    const heading=document.createElement('h2');heading.textContent='Операции и периоди за пътуване';
    const context=document.createElement('div');context.className='operations-context';context.setAttribute('aria-live','polite');
    const filterBar=operations.nextElementSibling;
    group.append(heading,context,filterBar);
    const totals=document.createElement('div');totals.append(operations);
    // The source's following siblings now start with the coverage note and cards.
    let next=group.nextElementSibling;
    while(next && next.id!=='holiday-analysis'){
      const following=next.nextElementSibling;
      if(next.tagName==='P'||next.id==='cards')totals.append(next);else group.append(next);
      next=following;
    }
    filterBar.after(totals);wrap(totals,operations);
    const note=document.createElement('p');note.className='operations-filter-help';
    note.textContent='Общи филтри за разделите по-долу. Празничните периоди следват месеца; локацията и класът филтрират операциите.';
    filterBar.after(note);
    const updateContext=()=>{
      const month=document.getElementById('month'),city=document.getElementById('city'),cls=document.getElementById('cls');
      const label=month.selectedOptions[0]?.textContent||month.value;
      context.textContent=label+' · '+(city.selectedOptions[0]?.textContent||'Всички локации')+' · '+(cls.selectedOptions[0]?.textContent||'Всички класове');
      for(const [id,title] of [['weekchart','Ритъмът на седмицата'],['ranking','Най-натоварени дати'],['holidays','Периоди за пътуване']]){
        const section=document.getElementById(id)?.closest('.dashboard-section');
        const h=section?.querySelector('summary h2');if(h)h.textContent=title+' · '+label;
      }
    };
    for(const id of ['month','city','cls','operations-year'])document.getElementById(id).addEventListener('change',updateContext);
    // Calendar month clicks also change the shared selection.
    group.addEventListener('click',e=>{if(e.target.closest('[data-open-month]'))updateContext()});
    group.updateContext=updateContext;
  }
  for (const section of [...document.querySelectorAll('main section')]) {
    const heading = section.querySelector('h2');
    if (heading) wrap(section, heading);
  }
  document.getElementById('operations-workspace')?.updateContext();
  const methodology = document.querySelector('main > details:not(.dashboard-section)');
  if (methodology) methodology.open = false;
  // The header dates always follow the loaded data, not a hard-coded export.
  const data=window.FLEET_DATA;
  const dateLabel=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?value.split('-').reverse().join('.'):'непосочена дата';
  if(data){
    const status=document.createElement('div');status.className='data-freshness';
    status.textContent='Резервации към '+dateLabel(data.sourceAsOf)+' · Дневни бройки до '+dateLabel(data.capacityCoverage?.[1]);
    if(data.capacityForecast)status.textContent+=' · Прогнозна база: '+dateLabel(data.capacityForecast.sourceDate);
    document.querySelector('header').append(status);
    const subtitle=document.querySelector('main > .heading h1 + p');
    if(subtitle)subtitle.textContent='Реални справки и прогнозни периоди · '+(data.years||[]).join(', ');
  }
  const operationsBar=document.querySelector('#operations-workspace > .filters');
  const occupancyBar=document.querySelector('.occ-toolbar');
  for(const bar of [operationsBar,occupancyBar])if(bar)bar.classList.add('sticky-context-filters');
  if(occupancyBar&&typeof ResizeObserver!=='undefined'){
    new ResizeObserver(()=>document.getElementById('occupancy').style.setProperty('--occ-filter-height',occupancyBar.offsetHeight+'px')).observe(occupancyBar);
  }
})();
