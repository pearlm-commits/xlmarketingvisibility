/* =====================================================================
   POST /.netlify/functions/scan
   Free "website readiness" scan for the AI Discovery Readiness Assessment
   (/diagnostics/ai-visibility). Takes { url } and returns a 0-100 score
   built from technical signals AI tools rely on, plus a pass/warn/fail
   checklist. No environment variables or third-party accounts needed.

   What it checks (points add up to 100):
     HTTPS ................ 10   final address is served over https
     AI crawler access .... 20   robots.txt does not block GPTBot,
                                 OAI-SearchBot, ClaudeBot, PerplexityBot,
                                 Google-Extended from the whole site
     llms.txt ............. 10   an AI-readable guide exists
     Structured data ...... 20   valid JSON-LD (12) + a business or
                                 person identity type (8)
     Page title ........... 5
     Meta description ..... 5
     One H1 ............... 5
     Canonical tag ........ 5
     Sitemap .............. 10
     Readable without JS .. 10   real text in the raw HTML

   It is a technical-signals score only: it cannot tell whether ChatGPT,
   Perplexity etc. actually cite the site, and the UI says so.

   SAFETY (this function fetches URLs supplied by visitors):
     - Only accepts requests from this site's own pages.
     - http/https only, ports 80/443 only, no credentials in the URL,
       no IP-address hosts, no localhost/.local/.internal-style names.
     - Every connection is made through a DNS lookup that rejects
       private, loopback, link-local and other non-public addresses, so
       a hostname that resolves internally (or is rebound) is refused at
       connect time. Redirects are followed manually (max 4) and every
       hop goes through the same checks.
     - Response size and time are capped. Fetched content is never
       returned: only derived numbers and fixed, whitelisted text.
     - Best-effort per-visitor rate limit (in memory, so it resets when
       the serverless instance recycles).
   ===================================================================== */

import dns from 'node:dns';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';

const UA = 'XLMarketingReadinessScan/1.0 (+https://xluxemarketing.com/diagnostics/ai-visibility)';
const MAX_BYTES = 1_500_000;
const MAIN_BUDGET_MS = 5000;
const EXTRA_BUDGET_MS = 3000;
const MAX_REDIRECTS = 4;

const RATE_LIMIT = 6; // scans
const RATE_WINDOW_MS = 10 * 60 * 1000;
const hits = new Map();

const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'];

const IDENTITY_TYPES = new Set([
  'Organization', 'LocalBusiness', 'Corporation', 'Person',
  'ProfessionalService', 'OnlineStore', 'Store', 'NGO'
]);
const KNOWN_TYPES = new Set([
  ...IDENTITY_TYPES,
  'WebSite', 'WebPage', 'Article', 'BlogPosting', 'NewsArticle', 'Product', 'Service',
  'FAQPage', 'BreadcrumbList', 'Review', 'Event', 'HowTo', 'Offer', 'ItemList',
  'CollectionPage', 'AboutPage', 'ContactPage', 'ImageObject', 'VideoObject'
]);

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

class ScanError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/* Only accept requests from this site's own pages (live domain, Netlify
   previews, local dev). Same rule as subscribe.mjs / crm-lead.mjs. */
function allowedOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    return hostname === 'xluxemarketing.com' ||
      hostname === 'www.xluxemarketing.com' ||
      hostname.endsWith('--xlai-visibility-audit.netlify.app') ||
      hostname === 'xlai-visibility-audit.netlify.app' ||
      hostname === 'localhost';
  } catch {
    return false;
  }
}

function clientIp(req) {
  return (
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown'
  );
}

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < RATE_WINDOW_MS)) hits.delete(k);
  }
  return false;
}

/* ── SSRF guard ─────────────────────────────────────────────────────── */

function isPrivateV4(ip) {
  const [a, b, c] = ip.split('.').map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function isPrivateIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateV4(ip);
  if (family === 6) {
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateV4(mapped[1]);
    if (/^::ffff:/.test(v)) return true; // hex form of a mapped address: refuse
    if (/^f[cd]/.test(v)) return true; // fc00::/7 unique local
    if (/^fe[89ab]/.test(v)) return true; // fe80::/10 link-local
    if (/^ff/.test(v)) return true; // multicast
    if (/^64:ff9b:/.test(v)) return true; // NAT64
    if (/^2001:(0?db8|0{0,3}:)/.test(v)) return true; // documentation / Teredo
    return false;
  }
  return true; // not an IP at all: refuse
}

/* Used as the `lookup` option on http(s).request, so the check runs on the
   addresses actually connected to (defeats DNS rebinding). */
function safeLookup(hostname, options, cb) {
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs || !addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
      return cb(new ScanError('invalid_url', 'blocked address'));
    }
    if (options && options.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

const BAD_SUFFIX = /\.(local|localhost|internal|lan|home|corp|intranet|test|invalid|example)$/;

function parseSafeUrl(input) {
  let s = String(input || '').trim();
  if (!s || s.length > 253) throw new ScanError('invalid_url', 'Enter a website address like yourcompany.com');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try {
    u = new URL(s);
  } catch {
    throw new ScanError('invalid_url', 'That does not look like a website address.');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    throw new ScanError('invalid_url', 'Only http and https addresses can be scanned.');
  }
  if (u.username || u.password) throw new ScanError('invalid_url', 'Remove any login details from the address.');
  if (u.port && u.port !== '80' && u.port !== '443') {
    throw new ScanError('invalid_url', 'That address cannot be scanned.');
  }
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host.length > 253 || host.startsWith('[') || net.isIP(host) || !host.includes('.') || BAD_SUFFIX.test(host)) {
    throw new ScanError('invalid_url', 'Enter a website address like yourcompany.com');
  }
  if (!/^[a-z0-9.-]+$/.test(host) && !/^[a-z0-9.\-\u00a1-\uffff]+$/i.test(host)) {
    throw new ScanError('invalid_url', 'That does not look like a website address.');
  }
  u.hash = '';
  return u;
}

/* ── Fetching ───────────────────────────────────────────────────────── */

function requestOnce(u, deadline) {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return reject(new ScanError('timeout', 'timed out'));

    const lib = u.protocol === 'https:' ? https : http;
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(val);
    };

    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || undefined,
        path: u.pathname + u.search,
        method: 'GET',
        lookup: safeLookup,
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.5',
          'Accept-Encoding': 'gzip, deflate, br'
        }
      },
      (res) => {
        const status = res.statusCode || 0;
        const headers = res.headers;
        const enc = String(headers['content-encoding'] || '').toLowerCase();
        let stream = res;
        if (enc === 'gzip') stream = res.pipe(zlib.createGunzip());
        else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());

        const chunks = [];
        let size = 0;
        const done = () => finish(resolve, { status, headers, body: Buffer.concat(chunks).toString('utf8') });

        stream.on('data', (c) => {
          size += c.length;
          if (size > MAX_BYTES) {
            chunks.push(c.subarray(0, Math.max(0, c.length - (size - MAX_BYTES))));
            res.destroy();
            stream.destroy();
            return done();
          }
          chunks.push(c);
        });
        stream.on('end', done);
        stream.on('close', done);
        stream.on('error', () => (chunks.length ? done() : finish(reject, new ScanError('unreachable', 'read error'))));
      }
    );

    const timer = setTimeout(() => {
      req.destroy();
      finish(reject, new ScanError('timeout', 'timed out'));
    }, remaining);

    req.on('error', (err) => {
      if (err instanceof ScanError) return finish(reject, err);
      if (err && (err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN')) {
        return finish(reject, new ScanError('not_found', 'not found'));
      }
      finish(reject, new ScanError('unreachable', 'request failed'));
    });
    req.end();
  });
}

/* GET with manual redirects; each hop re-validated. */
async function fetchFollow(startUrl, budgetMs) {
  const deadline = Date.now() + budgetMs;
  let u = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await requestOnce(u, deadline);
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
      u = parseSafeUrl(new URL(res.headers.location, u).toString());
      continue;
    }
    return { ...res, finalUrl: u };
  }
  throw new ScanError('unreachable', 'too many redirects');
}

/* Secondary files (robots, llms, sitemap): never throw, just report. */
async function tryFetch(path, origin) {
  try {
    const u = parseSafeUrl(origin + path);
    const res = await fetchFollow(u, EXTRA_BUDGET_MS);
    return res;
  } catch {
    return null;
  }
}

/* ── Parsing ────────────────────────────────────────────────────────── */

function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      if (current) current.rules.push({ type: key, path: val });
      lastWasAgent = false;
    } else if (key === 'sitemap') {
      sitemaps.push(val);
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps };
}

/* True when the whole site (root "/") is disallowed for this bot. */
function botBlocked(groups, bot) {
  const name = bot.toLowerCase();
  const group =
    groups.find((g) => g.agents.includes(name)) || groups.find((g) => g.agents.includes('*'));
  if (!group) return false;
  const disallowAll = group.rules.some((r) => r.type === 'disallow' && r.path === '/');
  const allowAll = group.rules.some((r) => r.type === 'allow' && (r.path === '/' || r.path === '/*'));
  return disallowAll && !allowAll;
}

function metaContent(html, name) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const nameRe = new RegExp(`\\bname\\s*=\\s*["']${name}["']`, 'i');
  for (const t of tags) {
    if (nameRe.test(t)) {
      const m = t.match(/\bcontent\s*=\s*"([^"]*)"/i) || t.match(/\bcontent\s*=\s*'([^']*)'/i);
      if (m) return m[1].trim();
    }
  }
  return '';
}

function jsonLdTypes(html) {
  const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].slice(0, 20);
  let valid = 0;
  const types = new Set();
  const visit = (node, depth = 0) => {
    if (!node || depth > 6) return;
    if (Array.isArray(node)) return node.forEach((n) => visit(n, depth + 1));
    if (typeof node !== 'object') return;
    const t = node['@type'];
    for (const v of Array.isArray(t) ? t : t ? [t] : []) {
      if (typeof v === 'string') types.add(v);
    }
    if (node['@graph']) visit(node['@graph'], depth + 1);
  };
  for (const [, body] of blocks) {
    if (body.length > 200_000) continue;
    try {
      visit(JSON.parse(body.trim()));
      valid++;
    } catch {
      /* invalid JSON-LD block: ignored */
    }
  }
  return { valid, types };
}

function visibleTextLength(html) {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length;
}

/* ── Scoring ────────────────────────────────────────────────────────── */

const check = (id, label, max, points, status, detail) => ({ id, label, max, points, status, detail });

function scorePage(html, finalUrl, robots, llms, sitemap) {
  const checks = [];

  /* 1. HTTPS */
  const https_ = finalUrl.protocol === 'https:';
  checks.push(check('https', 'Secure connection (HTTPS)', 10, https_ ? 10 : 0, https_ ? 'pass' : 'fail',
    https_ ? 'Your site loads securely.' : 'Your site loads over plain http. Browsers and AI tools trust https sites more.'));

  /* 2. AI crawler access */
  let robotsCheck;
  if (!robots || robots.status !== 200) {
    robotsCheck = check('robots', 'AI crawlers are allowed in', 20, 20, 'pass',
      'No restrictions found, so AI crawlers are not blocked.');
  } else {
    const { groups } = parseRobots(robots.body);
    const blocked = AI_BOTS.filter((b) => botBlocked(groups, b));
    const allowed = AI_BOTS.length - blocked.length;
    const pts = Math.round((20 * allowed) / AI_BOTS.length);
    robotsCheck = blocked.length === 0
      ? check('robots', 'AI crawlers are allowed in', 20, 20, 'pass', 'Your robots.txt does not block the main AI crawlers.')
      : check('robots', 'AI crawlers are allowed in', 20, pts, allowed === 0 ? 'fail' : 'warn',
          `Your robots.txt blocks ${blocked.join(', ')} from the whole site, so those AI tools cannot read it.`);
  }
  checks.push(robotsCheck);

  /* 3. llms.txt */
  const llmsOk = llms && llms.status === 200 &&
    !/html/i.test(String(llms.headers['content-type'] || '')) && llms.body.trim().length > 20;
  checks.push(check('llms', 'AI guide file (llms.txt)', 10, llmsOk ? 10 : 0, llmsOk ? 'pass' : 'fail',
    llmsOk ? 'Found an llms.txt guide for AI tools.' : 'No llms.txt found. It is optional, but it gives AI tools a short, clear summary of your site.'));

  /* 4. Structured data */
  const ld = jsonLdTypes(html);
  const hasIdentity = [...ld.types].some((t) => IDENTITY_TYPES.has(t));
  const shown = [...ld.types].filter((t) => KNOWN_TYPES.has(t)).slice(0, 6);
  let sdPts = 0;
  if (ld.valid > 0) sdPts += 12;
  if (hasIdentity) sdPts += 8;
  checks.push(check('schema', 'Structured data (schema)', 20, sdPts, sdPts === 20 ? 'pass' : sdPts > 0 ? 'warn' : 'fail',
    ld.valid === 0
      ? 'No structured data found. It tells AI tools exactly who you are and what you offer.'
      : hasIdentity
        ? `Structured data found${shown.length ? ': ' + shown.join(', ') : ''}.`
        : `Structured data found${shown.length ? ' (' + shown.join(', ') + ')' : ''}, but nothing that says who your business is. Add Organization details.`));

  /* 5. Title */
  const tm = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = tm ? tm[1].replace(/\s+/g, ' ').trim() : '';
  const tl = title.length;
  checks.push(check('title', 'Page title', 5, !tl ? 0 : tl >= 10 && tl <= 70 ? 5 : 3, !tl ? 'fail' : tl >= 10 && tl <= 70 ? 'pass' : 'warn',
    !tl ? 'No page title found.' : tl >= 10 && tl <= 70 ? 'Your page title is a good length.' : `Your page title is ${tl} characters. Aim for roughly 10 to 70.`));

  /* 6. Meta description */
  const dl = metaContent(html, 'description').length;
  checks.push(check('description', 'Meta description', 5, !dl ? 0 : dl >= 50 && dl <= 170 ? 5 : 3, !dl ? 'fail' : dl >= 50 && dl <= 170 ? 'pass' : 'warn',
    !dl ? 'No meta description found.' : dl >= 50 && dl <= 170 ? 'Your meta description is a good length.' : `Your meta description is ${dl} characters. Aim for roughly 50 to 170.`));

  /* 7. H1 */
  const stripped = html.replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const h1s = (stripped.match(/<h1[\s>]/gi) || []).length;
  checks.push(check('h1', 'One clear main heading (H1)', 5, h1s === 1 ? 5 : h1s > 1 ? 3 : 0, h1s === 1 ? 'pass' : h1s > 1 ? 'warn' : 'fail',
    h1s === 1 ? 'The page has a single main heading.' : h1s > 1 ? `The page has ${h1s} main headings. One is clearer.` : 'No main heading (H1) found.'));

  /* 8. Canonical */
  const links = html.match(/<link\b[^>]*>/gi) || [];
  const canonical = links.some((t) => /\brel\s*=\s*["']?canonical/i.test(t) && /\bhref\s*=\s*["'][^"']+["']/i.test(t));
  checks.push(check('canonical', 'Canonical tag', 5, canonical ? 5 : 0, canonical ? 'pass' : 'fail',
    canonical ? 'The page names its preferred address.' : 'No canonical tag. It stops duplicate versions of a page competing.'));

  /* 9. Sitemap */
  const smOk = sitemap && sitemap.status === 200 && /<(urlset|sitemapindex)\b/i.test(sitemap.body);
  checks.push(check('sitemap', 'Sitemap', 10, smOk ? 10 : 0, smOk ? 'pass' : 'fail',
    smOk ? 'A sitemap was found.' : 'No sitemap found. It helps crawlers discover every page.'));

  /* 10. Readable without JavaScript */
  const textLen = visibleTextLength(html);
  const readPts = textLen >= 600 ? 10 : textLen >= 200 ? 5 : 0;
  checks.push(check('readable', 'Text readable without JavaScript', 10, readPts, readPts === 10 ? 'pass' : readPts ? 'warn' : 'fail',
    readPts === 10 ? 'Your page text is in the page itself, where AI crawlers can read it.'
      : readPts ? 'Only a little text is in the page itself. AI crawlers may miss content that loads later.'
      : 'Almost no text in the page itself. AI crawlers that do not run JavaScript may see an empty page.'));

  const partial = readPts === 0 && /id\s*=\s*["'](root|__next|app)["']|ng-version|data-reactroot/i.test(html);
  const score = checks.reduce((n, c) => n + c.points, 0);
  return { score, partial, checks };
}

/* ── Handler ────────────────────────────────────────────────────────── */

export default async (req) => {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });
  if (!allowedOrigin(req)) return json(403, { ok: false, error: 'Forbidden' });

  let data;
  try {
    const text = await req.text();
    if (text.length > 2000) return json(413, { ok: false, code: 'invalid_url', message: 'Request too large.' });
    data = JSON.parse(text);
  } catch {
    return json(400, { ok: false, code: 'invalid_url', message: 'Invalid request.' });
  }

  let start;
  try {
    start = parseSafeUrl(data && data.url);
  } catch (err) {
    return json(400, { ok: false, code: 'invalid_url', message: err.message });
  }

  if (rateLimited(clientIp(req))) {
    return json(429, { ok: false, code: 'rate_limited', message: 'You have run a few scans already. Please try again in a few minutes.' });
  }

  try {
    const page = await fetchFollow(start, MAIN_BUDGET_MS);

    if ([401, 403, 429, 503].includes(page.status)) {
      return json(200, {
        ok: false, code: 'blocked',
        message: 'This site did not let our scanner in (it may block automated visits). That does not mean there is a problem. Carry on with the questions below.'
      });
    }
    if (page.status < 200 || page.status >= 300) {
      return json(200, { ok: false, code: 'unreachable', message: 'We could not load that page. Check the address and try again.' });
    }
    if (!/html|xml/i.test(String(page.headers['content-type'] || 'text/html'))) {
      return json(200, { ok: false, code: 'unreachable', message: 'That address is not a web page we can scan.' });
    }

    const origin = page.finalUrl.origin;
    const [robots, llms] = await Promise.all([tryFetch('/robots.txt', origin), tryFetch('/llms.txt', origin)]);

    let sitemapPath = '/sitemap.xml';
    if (robots && robots.status === 200) {
      const { sitemaps } = parseRobots(robots.body);
      for (const s of sitemaps) {
        try {
          const su = new URL(s);
          if (su.hostname === page.finalUrl.hostname) {
            sitemapPath = su.pathname + su.search;
            break;
          }
        } catch { /* ignore bad sitemap line */ }
      }
    }
    const sitemap = await tryFetch(sitemapPath, origin);

    const result = scorePage(page.body, page.finalUrl, robots, llms, sitemap);
    return json(200, { ok: true, host: page.finalUrl.hostname, ...result });
  } catch (err) {
    if (err instanceof ScanError) {
      const messages = {
        not_found: 'We could not find that website. Check the address and try again.',
        invalid_url: 'That address cannot be scanned.',
        timeout: 'That site took too long to respond. Try again, or carry on with the questions below.',
        unreachable: 'We could not load that site. Check the address and try again.'
      };
      return json(200, { ok: false, code: err.code, message: messages[err.code] || messages.unreachable });
    }
    console.error('scan: unexpected error', err);
    return json(500, { ok: false, code: 'error', message: 'Something went wrong. Please try again.' });
  }
};
