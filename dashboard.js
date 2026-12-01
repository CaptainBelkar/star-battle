/* Star Battle — standalone owner dashboard */
(function () {
  'use strict';

  const I18n = window.SBI18n;
  const t = I18n.t;
  const $ = id => document.getElementById(id);
  const signIn = $('dashboardSignIn');
  const signOut = $('dashboardSignOut');
  const retry = $('dashboardRetry');
  const period = $('activityPeriod');
  const filters = $('activityFilters');
  const report = $('activityReport');
  const status = $('dashboardStatus');
  const difficulties = ['easy', 'medium', 'hard', 'expert', 'master', 'daily'];

  let language;
  try {
    language = localStorage.getItem('starbattle.v1.language') ||
      JSON.parse(localStorage.getItem('starbattle.v1') || 'null')?.settings?.language;
    const theme = localStorage.getItem('starbattle.v1.theme');
    if (theme && /^[a-z]+$/.test(theme)) document.body.classList.add('theme-' + theme);
  } catch (e) { /* use browser language and the default theme */ }
  I18n.use(language);
  I18n.apply(document.body);
  document.title = t('playerActivity') + ' · Star Battle';

  const backend = window.SBSupabase.connect('starbattle.dashboard.v1', setSession);
  if (!backend) { setStatus('activityNotConfigured'); return; }

  const page = new URL(location.href);
  const callback = page.searchParams.has('code') || page.searchParams.has('error') ||
    new URLSearchParams(page.hash.slice(1)).has('error');
  const redirectTo = new URL('./dashboard.html', page).href;
  let session = null;
  let requestNumber = 0;

  function setStatus(key) {
    status.textContent = key ? t(key) : '';
    status.hidden = !key;
  }

  function clearReport() {
    filters.hidden = true;
    report.replaceChildren();
  }

  function setSession(event, next) {
    const changed = next?.access_token !== session?.access_token;
    session = next;
    signIn.hidden = !!session;
    signOut.hidden = !session;
    if (!session) {
      ++requestNumber;
      clearReport();
      retry.hidden = true;
      setStatus(event === 'INITIAL_SESSION' && callback ? 'signInIncomplete' : 'activitySignIn');
    } else if (changed) {
      clearReport();
      refresh();
    }
  }

  function render(data) {
    const count = value => I18n.number(Number(value) || 0);
    const time = value => I18n.time((Number(value) || 0) * 1000);
    const total = data.total;
    const rows = difficulties.map(key => {
      const row = data.difficulties[key] || {};
      return `<tr><th scope="row">${t(key)}</th><td>${count(row.starts)}</td>
        <td>${count(row.solves)}</td><td>${time(row.seconds)}</td></tr>`;
    }).join('');
    report.innerHTML = `<div class="stats-streaks" role="group" aria-label="${t('activityTotals')}">
      <div><span>${t('activityBrowsers')}</span><strong>${count(total.browsers)}</strong></div>
      <div><span>${t('activityTime')}</span><strong>${time(total.seconds)}</strong></div>
      <div><span>${t('activityStarts')}</span><strong>${count(total.starts)}</strong></div>
      <div><span>${t('activitySolves')}</span><strong>${count(total.solves)}</strong></div></div>
      <div class="stats-table-wrap"><table class="stats-table activity-table" aria-label="${t('activityByDifficulty')}">
        <thead><tr><th scope="col">${t('difficulty')}</th><th scope="col">${t('startsColumn')}</th>
        <th scope="col">${t('solvedColumn')}</th><th scope="col">${t('activityTime')}</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`;
    filters.hidden = false;
  }

  async function refresh() {
    if (!session) return;
    const id = ++requestNumber;
    retry.hidden = true;
    setStatus('activityLoading');
    report.replaceChildren();
    try {
      // The database checks the owner on every report request.
      const data = await backend.request('starbattle_dashboard', { p_days: Number(period.value) }, session.access_token);
      if (id !== requestNumber) return;
      render(data);
      setStatus();
    } catch (error) {
      if (id !== requestNumber) return;
      clearReport();
      if (error.status === 403) setStatus('activityAccessDenied');
      else if (error.status === 401) setStatus('activitySessionExpired');
      else { setStatus('activityError'); retry.hidden = false; }
    }
  }

  signIn.addEventListener('click', async () => {
    signIn.disabled = true;
    try {
      const client = await backend.auth();
      const { error } = await client.signInWithOAuth({ provider: 'github', options: { redirectTo } });
      if (error) throw error;
    } catch (error) { setStatus('signInUnavailable'); }
    finally { signIn.disabled = false; }
  });

  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    try {
      const client = await backend.auth();
      const { error } = await client.signOut({ scope: 'local' });
      if (error) throw error;
      setSession('SIGNED_OUT', null);
    } catch (error) { setStatus('signOutError'); }
    finally { signOut.disabled = false; }
  });

  period.addEventListener('change', refresh);
  retry.addEventListener('click', refresh);
  window.addEventListener('focus', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', refresh);
  window.addEventListener('pagehide', () => { ++requestNumber; clearReport(); });
  window.addEventListener('pageshow', async event => {
    if (!event.persisted) return;
    session = null;
    if (!backend.hasStoredSession()) { setSession('SIGNED_OUT', null); return; }
    try {
      const client = await backend.auth();
      const { data, error } = await client.getSession();
      if (error) throw error;
      setSession('INITIAL_SESSION', data.session);
    } catch (error) { setSession('SIGNED_OUT', null); setStatus('signInConnection'); }
  });

  if (callback || backend.hasStoredSession()) {
    setStatus('activityLoading');
    backend.auth().catch(() => { signIn.hidden = false; setStatus('signInConnection'); });
  } else setSession('SIGNED_OUT', null);
})();
