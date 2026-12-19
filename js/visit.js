// Little A's Creation — privacy-friendly website visit counter.
// One anonymous record per page view: page name + day only. No names,
// no IP address, no cookies, no tracking across sites.
// Fails silently until the `visits` Firestore rules are published.
(function () {
  try {
    if (!window.LI_FIREBASE) return;
    var path = location.pathname.replace(/\/+$/, '');
    var page = path === '' || /index\.html$/.test(path) ? 'home'
      : /invites\.html$/.test(path) ? 'invites'
      : /templates\.html$/.test(path) ? 'templates'
      : /invite\.html$/.test(path) ? 'invite'
      : 'other';
    var now = new Date();
    var day = now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');
    // Count each page once per browser session, so refreshes don't inflate.
    var key = 'li-visit-' + page + '-' + day;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch (e) { /* private mode: still count once */ }
    var url = 'https://firestore.googleapis.com/v1/projects/' +
      window.LI_FIREBASE.projectId +
      '/databases/(default)/documents/visits?key=' + window.LI_FIREBASE.apiKey;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          page: { stringValue: page },
          day: { stringValue: day },
          createdAt: { stringValue: now.toISOString() }
        }
      }),
      keepalive: true
    }).catch(function () { /* silent until rules are published */ });
  } catch (e) { /* never break the page */ }
})();
