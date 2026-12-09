/* XL Marketing Services: display-currency selector.

   Published prices are written in USD in the page HTML (so they stay readable
   without JavaScript and in search results). This script adds a discreet
   selector to the header and, when a visitor picks another currency, rewrites
   the USD amounts inside pricing elements as indicative converted amounts.

   - Which text is converted: elements matching PRICE_SELECTOR (below), i.e.
     the price classes already used on the site plus anything marked data-fx.
     Fixed-currency amounts are never converted: mark them data-fx-skip.
   - The choice is kept in localStorage (a display preference, not tracking)
     and applies on every page. No regional URLs are created.
   - Rates are a fixed table. To update: edit RATES and RATES_DATE below.
     AED is pegged to the USD at 3.6725, so it does not drift.
   - Elements with data-fx-note receive the "indicative" wording and the rate
     date. */
(function () {
  'use strict';

  /* Rates: units of each currency per 1 USD. Source: ECB reference rates via
     Frankfurter (EUR, GBP, ZAR); AED is the official peg. */
  var RATES_DATE = '2026-12-09';
  var RATES_DATE_LABEL = '9 December 2026';
  var RATES = { USD: 1, AED: 3.6725, GBP: 0.76645, EUR: 0.91912, ZAR: 17.3988 };

  var CURRENCIES = [
    { code: 'USD', name: 'US Dollar' },
    { code: 'AED', name: 'UAE Dirham' },
    { code: 'GBP', name: 'British Pound' },
    { code: 'EUR', name: 'Euro' },
    { code: 'ZAR', name: 'South African Rand' }
  ];

  var PREFIX = { USD: '$', AED: 'AED ', GBP: '£', EUR: '€', ZAR: 'R ' };
  var STORAGE_KEY = 'xl_currency';
  var PRICE_SELECTOR = '[data-fx], .pk-price, .rc-price, .sprint-price, .tier-price';
  var USD_RE = /\$\s?(\d[\d,]*(?:\.\d+)?)/g;

  function read() {
    try {
      var v = localStorage.getItem(STORAGE_KEY);
      return RATES[v] ? v : 'USD';
    } catch (e) { return 'USD'; }
  }
  function write(code) {
    try { localStorage.setItem(STORAGE_KEY, code); } catch (e) { /* ignore */ }
  }

  var current = read();

  function round(n) {
    if (n >= 10000) return Math.round(n / 10) * 10;
    return Math.round(n);
  }

  /* Format a USD amount in the given currency (default: the visitor's choice). */
  function format(usd, code) {
    code = code || current;
    var rate = RATES[code] || 1;
    var amount = code === 'USD' ? usd : round(usd * rate);
    return PREFIX[code] + amount.toLocaleString('en-US');
  }

  function convertText(text, code) {
    if (code === 'USD') return text;
    return text.replace(USD_RE, function (_, num) {
      var usd = parseFloat(num.replace(/,/g, ''));
      return isNaN(usd) ? _ : format(usd, code);
    });
  }

  function textNodes(root) {
    var out = [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) out.push(n);
    return out;
  }

  function apply() {
    var nodes = document.querySelectorAll(PRICE_SELECTOR);
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.closest('[data-fx-skip]')) return;
      textNodes(el).forEach(function (t) {
        if (t.__xlOrig === undefined) {
          if (!USD_RE.test(t.nodeValue)) { USD_RE.lastIndex = 0; return; }
          USD_RE.lastIndex = 0;
          t.__xlOrig = t.nodeValue;
        }
        t.nodeValue = convertText(t.__xlOrig, current);
      });
    });

    var notes = document.querySelectorAll('[data-fx-note]');
    Array.prototype.forEach.call(notes, function (n) {
      if (current === 'USD') {
        n.textContent = 'Prices are in US dollars. Your billing currency, any applicable taxes and the final fee are confirmed in your proposal.';
      } else {
        n.textContent = 'Amounts in ' + current + ' are indicative, converted from US dollar prices at rates dated ' + RATES_DATE_LABEL +
          '. Your billing currency, any applicable taxes and the final fee are confirmed in your proposal.';
      }
    });

    var selects = document.querySelectorAll('select.fx-select');
    Array.prototype.forEach.call(selects, function (s) { s.value = current; });
    document.documentElement.setAttribute('data-currency', current);
  }

  function set(code, fromUser) {
    if (!RATES[code]) return;
    current = code;
    write(code);
    apply();
    try { window.dispatchEvent(new CustomEvent('xl:currency', { detail: { currency: code } })); } catch (e) { /* ignore */ }
    if (fromUser) {
      try { if (typeof window.gtag === 'function') window.gtag('event', 'currency_selected', { currency: code }); } catch (e) { /* ignore */ }
    }
  }

  function injectStyles() {
    var css =
      '.fx-select-wrap{display:inline-flex;align-items:center;gap:6px;margin:0}' +
      '.fx-select{appearance:none;-webkit-appearance:none;font:inherit;font-size:12px;font-weight:600;letter-spacing:.04em;color:var(--muted,#6b645a);' +
      'background:transparent url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'6\' viewBox=\'0 0 10 6\'%3E%3Cpath d=\'M1 1l4 4 4-4\' fill=\'none\' stroke=\'%236b645a\' stroke-width=\'1.4\' stroke-linecap=\'round\'/%3E%3C/svg%3E") no-repeat right 9px center;' +
      'border:1px solid var(--border-mid,#D8CDB8);border-radius:999px;padding:5px 26px 5px 11px;cursor:pointer;line-height:1.2}' +
      '.fx-select:hover,.fx-select:focus-visible{color:var(--forest,#1f3a2f);border-color:var(--forest,#1f3a2f)}' +
      '.fx-select:focus-visible{outline:2px solid var(--forest,#1f3a2f);outline-offset:2px}' +
      '.fx-note{font-size:12.5px;line-height:1.55;color:var(--muted,#6b645a);margin-top:12px}' +
      '@media (max-width:860px){.nav-js .nav-links .fx-select-wrap{min-height:46px;border-bottom:.5px solid var(--border,rgba(216,205,184,.4))}.nav-js .nav-links .fx-select{font-size:14px}}';
    var s = document.createElement('style');
    s.textContent = css;
    document.head.appendChild(s);
  }

  function makeSelect(id) {
    var wrap = document.createElement('label');
    wrap.className = 'fx-select-wrap';
    var sel = document.createElement('select');
    sel.className = 'fx-select';
    sel.id = id;
    sel.setAttribute('aria-label', 'Display currency');
    CURRENCIES.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c.code;
      o.textContent = c.code;
      o.title = c.name;
      sel.appendChild(o);
    });
    sel.value = current;
    sel.addEventListener('change', function () { set(sel.value, true); });
    wrap.appendChild(sel);
    return wrap;
  }

  function injectHeaderSelector() {
    var links = document.querySelector('.nav-links');
    if (!links || links.querySelector('.fx-select')) return;
    var wrap = makeSelect('fx-header');
    var cta = links.querySelector('.nav-cta');
    if (cta) links.insertBefore(wrap, cta); else links.appendChild(wrap);
  }

  /* Public helper for pages with their own scripts (e.g. contact form). */
  window.XLCurrency = {
    format: format,
    get: function () { return current; },
    set: function (c) { set(c, false); },
    ratesDate: RATES_DATE,
    ratesDateLabel: RATES_DATE_LABEL
  };

  function init() {
    injectStyles();
    injectHeaderSelector();
    /* Inline selectors placed in pricing sections: <span data-fx-selector></span> */
    Array.prototype.forEach.call(document.querySelectorAll('[data-fx-selector]'), function (host, i) {
      if (!host.firstChild) host.appendChild(makeSelect('fx-inline-' + i));
    });
    apply();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
