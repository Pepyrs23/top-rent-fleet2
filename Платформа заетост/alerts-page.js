/* Separate hash-routed page, also works in the standalone file:// distribution. */
(() => {
  const dashboard=document.querySelector('main'),alerts=document.getElementById('fleet-alerts');
  if(!dashboard||!alerts)return;
  dashboard.id='dashboard-page';
  const page=document.createElement('main');page.id='alerts-page';page.hidden=true;
  const back=document.createElement('a');back.href='#dashboard';back.className='alerts-page-back';back.textContent='← Към основната страница';
  page.append(back);
  const panel=alerts.closest('.dashboard-section');
  // On its own page the alerts heading no longer needs a collapse container.
  if(panel){const heading=panel.querySelector('summary h2');if(heading)alerts.prepend(heading);panel.remove();}
  page.append(alerts);dashboard.after(page);
  const bell=document.createElement('a');bell.href='#alerts';bell.id='header-alerts';bell.title='Известия за заетост';bell.setAttribute('aria-label','Отвори страницата с известия');
  bell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9Z"/><path d="M9 21h6M12 1v2"/></svg><span>Известия</span>';
  document.querySelector('header').append(bell);
  function show(){
    const active=location.hash==='#alerts';dashboard.hidden=active;page.hidden=!active;
    if(active)bell.setAttribute('aria-current','page');else bell.removeAttribute('aria-current');
    document.title=active?'TOP • Известия за заетост':'TOP • Заетост на автопарка';
  }
  window.addEventListener('hashchange',()=>{show();window.scrollTo(0,0);});
  // Reveal the dashboard before existing navigation handlers scroll to a calendar.
  page.addEventListener('click',event=>{
    if(event.target.closest('[data-open]')){history.pushState(null,'','#dashboard');show();}
  },true);
  window.addEventListener('popstate',show);
  show();
})();
