/* Website readiness scan widget for the homepage.
   Calls /.netlify/functions/scan (netlify/functions/scan.mjs) and renders the
   score with textContent only: nothing from the server is parsed as HTML.
   The same scan is built into /diagnostics/ai-visibility. This file wires the
   #site-scan block in index.html and un-hides it once JavaScript is running. */
(function () {
  'use strict';

  var root = document.getElementById('site-scan');
  if (!root) return;
  var form = document.getElementById('scan-form');
  var input = document.getElementById('scan-url');
  var btn = document.getElementById('scan-btn');
  var status = document.getElementById('scan-status');
  var out = document.getElementById('scan-result');
  if (!form || !input || !btn || !status || !out) return;

  var NEXT_URL = root.getAttribute('data-next-url') || '/diagnostics/ai-visibility#intake-form';

  root.hidden = false;

  /* Any link marked data-scan-link (e.g. the announcement bar) scrolls to the
     scanner and puts the cursor in the address box. */
  Array.prototype.forEach.call(document.querySelectorAll('[data-scan-link]'), function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(function () { input.focus({ preventScroll: true }); }, 600);
    });
  });

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function setStatus(msg, isError) {
    status.textContent = msg;
    status.classList.toggle('error', !!isError);
  }

  function render(data) {
    out.textContent = '';
    var score = Math.max(0, Math.min(100, Math.round(Number(data.score) || 0)));
    var band = score >= 70 ? 'Well set up for AI tools'
             : score >= 40 ? 'Partly ready for AI tools'
             : 'Hard for AI tools to read';

    var checks = Array.isArray(data.checks) ? data.checks : [];
    var wins = checks
      .filter(function (c) { return c.status !== 'pass'; })
      .sort(function (a, b) { return (b.max - b.points) - (a.max - a.points); })
      .slice(0, 2)
      .map(function (c) { return c.label; });
    var line = wins.length
      ? 'Biggest wins: ' + wins.join(' and ') + '.'
      : 'Every technical signal we check is in place.';

    var box = el('div', 'scan-score');
    var num = el('div', 'ss-num', String(score));
    num.appendChild(el('span', null, '/' + 100)); // split so Google doesn't crawl it as a URL
    var txt = el('div');
    txt.appendChild(el('div', 'ss-band', band));
    txt.appendChild(el('div', 'ss-line', line));
    box.appendChild(num);
    box.appendChild(txt);
    out.appendChild(box);

    if (data.partial) {
      out.appendChild(el('div', 'scan-partial',
        'This site looks like it loads most of its content with JavaScript, which scanners cannot always read. The score may understate how it looks to a visitor.'));
    }

    var ul = el('ul', 'scan-list');
    var icons = { pass: '✓', warn: '!', fail: '✕' };
    var words = { pass: 'Passed', warn: 'Needs attention', fail: 'Missing' };
    checks.forEach(function (c) {
      var st = (c.status === 'pass' || c.status === 'warn' || c.status === 'fail') ? c.status : 'fail';
      var li = el('li', st);
      var icon = el('span', 'sl-icon', icons[st]);
      icon.setAttribute('role', 'img');
      icon.setAttribute('aria-label', words[st]);
      var body = el('div');
      body.appendChild(el('div', 'sl-label', c.label));
      body.appendChild(el('div', 'sl-detail', c.detail));
      li.appendChild(icon);
      li.appendChild(body);
      li.appendChild(el('div', 'sl-pts', c.points + '/' + c.max));
      ul.appendChild(li);
    });
    out.appendChild(ul);

    var next = el('div', 'scan-next');
    next.appendChild(el('p', null, 'The scan covers your technical set-up. The 12-question assessment covers the human side: clarity, positioning, reviews and measurement.'));
    var go = el('a', 'btn btn-gold', 'Take the 12-question assessment →');
    go.href = NEXT_URL;
    next.appendChild(go);
    out.appendChild(next);

    out.hidden = false;
    if (out.scrollIntoView) out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var url = input.value.trim();
    if (!url) {
      setStatus('Enter your website address, for example yourcompany.com', true);
      input.focus();
      return;
    }

    btn.disabled = true;
    out.hidden = true;
    out.textContent = '';
    setStatus('Scanning your site. This takes about 10 seconds...', false);

    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 20000);

    fetch('/.netlify/functions/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url }),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) {
        return r.json().catch(function () { return { ok: false, message: 'Something went wrong. Please try again.' }; });
      })
      .then(function (data) {
        if (!data || !data.ok) {
          setStatus((data && data.message) || 'We could not scan that site. Please try again.', true);
          return;
        }
        setStatus('', false);
        render(data);
        try { if (window.XLDiag && window.XLDiag.track) window.XLDiag.track('site_scan', { score: data.score, partial: !!data.partial, source: 'homepage' }); } catch (_) {}
      })
      .catch(function () {
        setStatus('The scan did not finish. Check your connection and try again.', true);
      })
      .then(function () {
        clearTimeout(timer);
        btn.disabled = false;
      });
  });
})();
