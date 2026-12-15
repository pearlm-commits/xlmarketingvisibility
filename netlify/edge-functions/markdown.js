/* =====================================================================
   Markdown for Agents (content negotiation)

   Browsers keep getting the normal HTML page. A request that asks for
   markdown (Accept: text/markdown) gets the same page as clean markdown
   instead, so AI agents don't have to dig through layout HTML.

   Try it:  curl -H "Accept: text/markdown" https://xluxemarketing.com/about

   - Works on every HTML page, with no extra files to maintain.
   - Converts only the <main> content (falls back to <body>); the menu,
     footer, forms, scripts and styles are left out.
   - Pages that aren't HTML (images, PDFs, scripts, JSON) pass through.
   - No dependencies: the converter below is plain JavaScript.
   ===================================================================== */

export const config = {
  path: '/*',
  excludedPath: [
    '/.netlify/*', '/images/*', '/fonts/*', '/work/*',
    '/*.js', '/*.css', '/*.json', '/*.pdf', '/*.xml', '/*.txt',
    '/*.png', '/*.jpg', '/*.jpeg', '/*.webp', '/*.svg', '/*.gif', '/*.ico', '/*.woff2',
  ],
};

/* Does the Accept header prefer markdown over HTML? */
function wantsMarkdown(accept) {
  if (!accept) return false;
  let md = -1;
  let html = -1;
  accept.split(',').forEach(function (part) {
    const bits = part.trim().split(';');
    const type = bits[0].trim().toLowerCase();
    let q = 1;
    bits.slice(1).forEach(function (p) {
      const m = /^\s*q\s*=\s*([0-9.]+)/i.exec(p);
      if (m) q = parseFloat(m[1]);
    });
    if (type === 'text/markdown') md = Math.max(md, q);
    if (type === 'text/html' || type === 'application/xhtml+xml') html = Math.max(html, q);
  });
  return md > 0 && md >= html;
}

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘',
  rdquo: '”', ldquo: '“', copy: '©', middot: '·', bull: '•', rarr: '→',
  larr: '←', times: '×', trade: '™', reg: '®', euro: '€', pound: '£',
};

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, function (all, ent) {
    if (ent.charAt(0) === '#') {
      const code = ent.charAt(1).toLowerCase() === 'x'
        ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      try { return String.fromCodePoint(code); } catch (e) { return all; }
    }
    const v = ENTITIES[ent.toLowerCase()];
    return v === undefined ? all : v;
  });
}

function attr(attrs, name) {
  const re = new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i');
  const m = re.exec(attrs);
  return m ? decode(m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3])) : '';
}

function resolve(href, base) {
  try { return new URL(href, base).href; } catch (e) { return href; }
}

export function htmlToMarkdown(html, baseUrl) {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decode(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';

  // Drop comments and everything that is not page content.
  let src = html.replace(/<!--[\s\S]*?-->/g, '');
  src = src.replace(/<(script|style|noscript|svg|template|iframe|form|nav|button|select|textarea)\b[\s\S]*?<\/\1\s*>/gi, '');

  const mainMatch = /<main\b[^>]*>([\s\S]*?)<\/main\s*>/i.exec(src);
  const bodyMatch = /<body\b[^>]*>([\s\S]*?)(?:<\/body\s*>|$)/i.exec(src);
  src = mainMatch ? mainMatch[1] : (bodyMatch ? bodyMatch[1] : src);

  let out = '';
  const lists = [];
  const links = [];
  const quotes = [];
  let inPre = false;
  let rowCells = 0;
  let rowHasHeader = false;
  let tableRows = 0;

  function line() { if (out && !/\n$/.test(out)) out += '\n'; }
  function block() { line(); if (out && !/\n\n$/.test(out)) out += '\n'; }

  const BLOCKS = /^(p|div|section|article|aside|header|footer|figure|figcaption|details|summary|dl|dt|dd|address|main|table|thead|tbody|tfoot|caption)$/;
  const tokenRe = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+|<)/g;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m[4] !== undefined) {
      let text = decode(m[4]);
      if (inPre) { out += text; continue; }
      text = text.replace(/\s+/g, ' ');
      if (/(^|\n)$/.test(out) || /\n $/.test(out)) text = text.replace(/^ /, '');
      out += text;
      continue;
    }
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';

    if (/^h[1-6]$/.test(tag)) {
      block();
      if (!closing) out += '#'.repeat(parseInt(tag.charAt(1), 10)) + ' ';
      else { out = out.replace(/[ \t]+$/, ''); block(); }
    } else if (BLOCKS.test(tag)) {
      block();
    } else if (tag === 'br') {
      out += '  \n';
    } else if (tag === 'hr') {
      block(); out += '---'; block();
    } else if (tag === 'strong' || tag === 'b') {
      out += '**';
    } else if (tag === 'em' || tag === 'i') {
      out += '*';
    } else if (tag === 'code' && !inPre) {
      out += '`';
    } else if (tag === 'pre') {
      if (!closing) { block(); out += '```\n'; inPre = true; }
      else { inPre = false; line(); out += '```'; block(); }
    } else if (tag === 'a') {
      if (!closing) {
        links.push({ pos: out.length, href: attr(attrs, 'href') });
      } else {
        const l = links.pop();
        if (l) {
          const text = out.slice(l.pos).replace(/\s+/g, ' ').trim();
          const href = l.href;
          out = out.slice(0, l.pos);
          if (!text) { /* empty link */ }
          else if (!href || /^(#|javascript:)/i.test(href)) out += text;
          else out += '[' + text + '](' + resolve(href, baseUrl) + ')';
        }
      }
    } else if (tag === 'img') {
      const alt = attr(attrs, 'alt').trim();
      const s = attr(attrs, 'src');
      if (alt && s) out += '![' + alt + '](' + resolve(s, baseUrl) + ')';
    } else if (tag === 'ul' || tag === 'ol') {
      if (!closing) { if (!lists.length) block(); else line(); lists.push({ ordered: tag === 'ol', n: 0 }); }
      else { lists.pop(); if (!lists.length) block(); else line(); }
    } else if (tag === 'li') {
      if (!closing && lists.length) {
        const cur = lists[lists.length - 1];
        cur.n += 1;
        line();
        out += '  '.repeat(lists.length - 1) + (cur.ordered ? cur.n + '. ' : '- ');
      }
    } else if (tag === 'blockquote') {
      if (!closing) { block(); quotes.push(out.length); }
      else {
        const start = quotes.pop();
        if (start !== undefined) {
          const body = out.slice(start).replace(/^\n+|\s+$/g, '');
          out = out.slice(0, start) + body.split('\n').map(function (l) { return '> ' + l; }).join('\n');
          block();
        }
      }
    } else if (tag === 'tr') {
      if (!closing) { line(); rowCells = 0; rowHasHeader = false; }
      else {
        out += '|'; line();
        if (tableRows === 0 && rowHasHeader && rowCells) out += '|' + ' --- |'.repeat(rowCells) + '\n';
        tableRows += 1;
      }
    } else if (tag === 'td' || tag === 'th') {
      if (!closing) { out += '| '; rowCells += 1; if (tag === 'th') rowHasHeader = true; }
      else out = out.replace(/[ \t]+$/, '') + ' ';
    }
    if (tag === 'table' && !closing) tableRows = 0;
  }

  let md = out
    .replace(/\*\*\s*\*\*/g, '')
    .replace(/[ \t]+\n/g, '\n').replace(/ {2}\n(?=\n)/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!/^# /m.test(md) && title) md = '# ' + title + '\n\n' + md;
  return md + '\n';
}

export default async function (request, context) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return;

  const response = await context.next();
  const type = response.headers.get('content-type') || '';
  if (response.status !== 200 || type.toLowerCase().indexOf('text/html') === -1) return response;

  // The same URL can now return two formats, so tell caches to key on Accept.
  if (!wantsMarkdown(request.headers.get('accept'))) {
    response.headers.append('Vary', 'Accept');
    return response;
  }

  const html = await response.text();
  const markdown = htmlToMarkdown(html, request.url);
  const headers = new Headers(response.headers);
  headers.set('Content-Type', 'text/markdown; charset=utf-8');
  headers.set('Vary', 'Accept');
  headers.set('X-Markdown-Tokens', String(Math.ceil(markdown.length / 4)));
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  headers.delete('ETag');
  return new Response(request.method === 'HEAD' ? null : markdown, { status: 200, headers: headers });
}
