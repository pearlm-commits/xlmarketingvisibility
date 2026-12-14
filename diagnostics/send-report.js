/* Sends a completed diagnostic's details to Netlify Forms (form
   "diagnostic-report"), which emails the team. Netlify only records fields
   that appear in the hidden static form on each diagnostic page, so add any
   new field there too. Best-effort: a failure never affects the visitor. */
window.XLSendReport = function (fields) {
  var body = new URLSearchParams(Object.assign({ 'form-name': 'diagnostic-report' }, fields));
  fetch('/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    keepalive: true
  }).then(function (response) {
    if (!response.ok) console.warn('Diagnostic report submission failed:', response.status);
  }).catch(function () {});
};

/* One "label: value" line per entry, so the notification email stays readable. */
window.XLReportLines = function (obj, suffix) {
  return Object.keys(obj)
    .filter(function (k) { return obj[k] !== '' && obj[k] !== undefined && obj[k] !== null; })
    .map(function (k) { return k + ': ' + obj[k] + (suffix || ''); })
    .join('\n');
};
