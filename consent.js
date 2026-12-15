/* XL Marketing Services — cookie/tracking consent banner + gated analytics loader.
   Loads Google Tag Manager, Google Analytics, Microsoft Clarity (heatmaps and session recordings),
   Ahrefs Web Analytics and the Leadsy.ai visitor-ID pixel only after the visitor accepts, or
   immediately if they've already accepted previously.
   Respects the Global Privacy Control signal by treating it as a decline. */
(function () {
  var GA_ID = 'G-SXKT6Z7P78';
  var GTM_ID = 'GTM-N8TBLBR6';
  var CLARITY_ID = 'ysymrgwzlj';
  var LEADSY_PID = 'IXhkLX0Vq0SNEFvX';
  var LEADSY_VERSION = '062024';
  var AHREFS_KEY = 'y8TJDXNTPzaYYQm2zrthMA';
  /* Bumped to _v2 when Clarity (session recording) was added, so everyone is
     asked again and their consent covers the purposes now disclosed. */
  var STORAGE_KEY = 'xl_consent_v2';

  function getStoredConsent() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }
  function setStoredConsent(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* ignore */ }
  }

  /* Source attribution: remembers which campaign link or external site first
     brought a visitor here, so an enquiry can be traced back to its channel.
     Runs only after consent (it is called from loadTrackers), keeps data on
     the visitor's device for up to 30 days, and ignores the site's own pages
     so internal navigation is never counted as a referral. */
  var ATTR_KEY = 'xl_attr_v1';
  var ATTR_DAYS = 30;
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

  function cleanAttr(v) {
    return typeof v === 'string' ? v.replace(/[^\x20-\x7E]|[<>]/g, '').trim().slice(0, 100) : '';
  }
  function readAttr() {
    try {
      var d = JSON.parse(localStorage.getItem(ATTR_KEY) || 'null');
      if (d && d.exp && d.exp > Date.now()) return d;
    } catch (e) { /* ignore */ }
    return null;
  }
  function captureAttribution() {
    try {
      var params = new URLSearchParams(window.location.search);
      var touch = { landing: window.location.pathname, ts: new Date().toISOString() };
      UTM_KEYS.forEach(function (k) { var v = cleanAttr(params.get(k) || ''); if (v) touch[k] = v; });

      var ref = '';
      if (document.referrer) {
        var host = new URL(document.referrer).hostname.replace(/^www\./, '');
        var own = window.location.hostname.replace(/^www\./, '');
        if (host && host !== own) ref = host;
      }
      if (ref) touch.ref = cleanAttr(ref);

      var informative = !!(touch.utm_source || touch.utm_medium || touch.utm_campaign || touch.ref);
      var data = readAttr();
      if (!data) data = { exp: Date.now() + ATTR_DAYS * 86400000, first: touch, last: null };
      else if (informative && !(data.first.utm_source || data.first.utm_medium || data.first.utm_campaign || data.first.ref)) {
        data.first = touch; /* a first visit with no known source is replaced by the first one that has one */
      }
      if (informative) data.last = touch;
      localStorage.setItem(ATTR_KEY, JSON.stringify(data));
    } catch (e) { /* storage unavailable: attribution is simply skipped */ }
  }

  window.XLAttribution = {
    get: function () {
      if (getStoredConsent() !== 'granted') return null;
      var d = readAttr();
      return d ? { first: d.first, last: d.last } : null;
    }
  };

  /* GA4 events. window.gtag only exists after consent (see loadTrackers), so
     XLTrack does nothing for visitors who have not accepted analytics. */
  function track(name, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* ignore */ }
  }
  window.XLTrack = track;

  function linkLocation(el) {
    if (el.closest('.sticky-cta')) return 'sticky_bar';
    if (el.closest('footer')) return 'footer';
    if (el.closest('nav, .site-nav')) return 'navigation';
    if (el.closest('.announce')) return 'announcement_bar';
    if (el.closest('.wts-grid')) return 'home_routes';
    if (el.closest('#content-studio')) return 'content_studio';
    if (el.closest('.hero')) return 'hero';
    return 'page';
  }

  /* Clicks are tracked under their own names so they are never confused with
     completed submissions (generate_lead on the contact form, diagnostic_complete
     in the diagnostics). Links that carry data-track are already reported by
     their own page script and are skipped here. */
  function trackClicks() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.hasAttribute('data-track')) return;
      var href = a.getAttribute('href') || '';
      var where = linkLocation(a);
      if (href.indexOf('tel:') === 0) return track('phone_click', { link_location: where });
      if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) return track('whatsapp_click', { link_location: where });
      if (href.indexOf('mailto:') === 0) return track('email_click', { link_location: where });
      var u;
      try { u = new URL(href, window.location.href); } catch (err) { return; }
      if (u.origin !== window.location.origin) return;
      var path = u.pathname.replace(/\.html$/, '').replace(/\/$/, '');
      if (path === '/contact') {
        track('enquiry_click', {
          service_interest: u.searchParams.get('service') || u.searchParams.get('package') || (u.searchParams.get('meeting') ? 'meeting_request' : ''),
          link_location: where
        });
      } else {
        var d = path.match(/^\/diagnostics(?:\/(ai-visibility|marketing-readiness|wellness-growth))?$/);
        if (d) track('diagnostic_link_click', { diagnostic: d[1] || 'overview', link_location: where });
      }
    }, true);
  }

  var trackersLoaded = false;
  function loadTrackers() {
    if (trackersLoaded) return;
    trackersLoaded = true;

    captureAttribution();

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('config', GA_ID);
    trackClicks();

    /* Google Tag Manager: standard install, loaded only after consent like
       everything else here. The <noscript> iframe from Google's snippet is
       deliberately left out: it would load without consent. */
    window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    var gtm = document.createElement('script');
    gtm.async = true;
    gtm.src = 'https://www.googletagmanager.com/gtm.js?id=' + GTM_ID;
    document.head.appendChild(gtm);

    var ga = document.createElement('script');
    ga.async = true;
    ga.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(ga);

    /* Microsoft Clarity: standard install snippet */
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CLARITY_ID);

    var leadsy = document.createElement('script');
    leadsy.id = 'vtag-ai-js';
    leadsy.async = true;
    leadsy.src = 'https://r2.leadsy.ai/tag.js';
    leadsy.dataset.pid = LEADSY_PID;
    leadsy.dataset.version = LEADSY_VERSION;
    document.head.appendChild(leadsy);

    /* Ahrefs Web Analytics */
    var ahrefs = document.createElement('script');
    ahrefs.async = true;
    ahrefs.src = 'https://analytics.ahrefs.com/analytics.js';
    ahrefs.setAttribute('data-key', AHREFS_KEY);
    document.head.appendChild(ahrefs);
  }

  var STYLE = '\
    .xl-consent-bar{position:fixed;left:0;right:0;bottom:0;z-index:900;\
      display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:16px;\
      background:#1E3D2B;color:#FFFBF1;padding:16px 24px;\
      padding-bottom:calc(16px + env(safe-area-inset-bottom));\
      box-shadow:0 -2px 16px rgba(0,0,0,0.18);\
      font-family:Inter,system-ui,sans-serif;font-size:13.5px;line-height:1.5;\
      transform:translateY(100%);transition:transform .25s ease;}\
    .xl-consent-bar.is-visible{transform:translateY(0);}\
    .xl-consent-text{max-width:560px;color:#FFFBF1;}\
    .xl-consent-text a{color:#FFFBF1;text-decoration:underline;}\
    .xl-consent-actions{display:flex;gap:10px;flex-wrap:wrap;flex-shrink:0;}\
    .xl-consent-btn{font-family:Inter,system-ui,sans-serif;font-size:13px;font-weight:700;\
      padding:9px 20px;border-radius:999px;white-space:nowrap;cursor:pointer;border:none;}\
    .xl-consent-accept{background:#C1442A;color:#fff;}\
    .xl-consent-accept:hover{background:#922A20;}\
    .xl-consent-decline{background:transparent;color:#FFFBF1;border:1.5px solid rgba(255,255,255,0.55);}\
    .xl-consent-decline:hover{background:rgba(255,255,255,0.12);}\
    @media (max-width:600px){.xl-consent-bar{justify-content:flex-start;text-align:left;}}\
  ';

  var barEl = null;

  function injectStyle() {
    if (document.getElementById('xl-consent-style')) return;
    var style = document.createElement('style');
    style.id = 'xl-consent-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  function toggleStickyCta(hide) {
    var sticky = document.getElementById('sticky-cta');
    if (!sticky) return;
    if (hide) sticky.style.setProperty('display', 'none', 'important');
    else sticky.style.removeProperty('display');
  }

  function hideBanner() {
    if (!barEl) return;
    barEl.classList.remove('is-visible');
    toggleStickyCta(false);
    /* The sticky CTA bar (see the inline script near the end of <body>)
       only re-checks its own visibility on the next scroll event. Nudge
       it now so it floats back immediately instead of waiting for the
       visitor to scroll again. */
    window.dispatchEvent(new Event('scroll'));
  }

  function showBanner() {
    injectStyle();
    if (!barEl) {
      barEl = document.createElement('div');
      barEl.className = 'xl-consent-bar';
      barEl.setAttribute('role', 'region');
      barEl.setAttribute('aria-label', 'Cookie consent');
      barEl.innerHTML =
        '<div class="xl-consent-text">We use cookies for site analytics, heatmaps and session recordings, and a visitor-identification pixel to spot prospective business customers. See our <a href="/privacy">Privacy Policy</a>.</div>' +
        '<div class="xl-consent-actions">' +
          '<button type="button" class="xl-consent-btn xl-consent-decline">Decline</button>' +
          '<button type="button" class="xl-consent-btn xl-consent-accept">Accept</button>' +
        '</div>';
      document.body.appendChild(barEl);

      barEl.querySelector('.xl-consent-accept').addEventListener('click', function () {
        setStoredConsent('granted');
        loadTrackers();
        hideBanner();
      });
      barEl.querySelector('.xl-consent-decline').addEventListener('click', function () {
        setStoredConsent('denied');
        hideBanner();
      });
    }
    toggleStickyCta(true);
    requestAnimationFrame(function () {
      barEl.classList.add('is-visible');
    });
  }

  function init() {
    var gpc = navigator.globalPrivacyControl === true;
    var stored = getStoredConsent();

    if (stored === 'granted') {
      loadTrackers();
      return;
    }
    if (stored === 'denied' || gpc) {
      return;
    }
    showBanner();
  }

  window.XLConsent = {
    open: showBanner,
    grant: function () { setStoredConsent('granted'); loadTrackers(); hideBanner(); },
    deny: function () { setStoredConsent('denied'); hideBanner(); },
    status: getStoredConsent
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
