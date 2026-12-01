/* Star Battle — shared Supabase connection for game saves and the owner dashboard */
(function () {
  'use strict';

  const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
  const SDK_HASH = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';

  function projectURL(config) {
    if (!config || !/^sb_publishable_[\w-]+$/.test(config.publishableKey) || !crypto.randomUUID ||
        !/^https?:$/.test(location.protocol)) return null;
    try {
      const url = new URL(config.url);
      if (url.protocol === 'https:' && url.pathname === '/' && !url.username && !url.password &&
          !url.search && !url.hash) return url.origin;
    } catch (e) { /* project not configured */ }
    return null;
  }

  function loadSDK() {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SDK_URL;
      script.integrity = SDK_HASH;
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve(window.supabase);
      script.onerror = () => { script.remove(); reject(new Error('Sign-in could not load')); };
      document.head.append(script);
    });
  }

  function connect(namespace, onSession) {
    const config = window.SB_ONLINE_CONFIG;
    const project = projectURL(config);
    if (!project || window.__SB_TEST__) return null;

    const prefix = namespace + '.online:' + project + new URL('./', location.href).pathname;
    const storageKey = prefix + '.auth';
    let clientPromise;

    function hasStoredSession() {
      try { return !!localStorage.getItem(storageKey); } catch (e) { return false; }
    }

    function auth() {
      if (!clientPromise) {
        clientPromise = loadSDK().then(sdk => {
          const client = sdk.createClient(project, config.publishableKey, {
            auth: { flowType: 'pkce', storageKey }
          }).auth;
          // Run outside the SDK callback, which may still hold its auth lock.
          client.onAuthStateChange((event, session) => setTimeout(() => onSession(event, session), 0));
          return client;
        }).catch(error => { clientPromise = null; throw error; });
      }
      return clientPromise;
    }

    async function request(name, params, token, keepalive = false) {
      const headers = { apikey: config.publishableKey, 'Content-Type': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(project + '/rest/v1/rpc/' + name, {
          method: 'POST', headers, body: JSON.stringify(params), credentials: 'omit', cache: 'no-store',
          signal: controller.signal, keepalive
        });
        if (!response.ok) {
          const error = new Error('Cloud request failed');
          error.status = response.status;
          throw error;
        }
        return name === 'starbattle_track' ? null : await response.json();
      } finally { clearTimeout(timeout); }
    }

    return { prefix, auth, hasStoredSession, request };
  }

  window.SBSupabase = { connect };
})();
