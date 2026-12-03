#!/usr/bin/env python3
"""Build /our-work and the project showcase pages from one reusable template.

Run from the repo root:  python3 tools/build-showcase.py

The header, footer and base styles are copied from services/brand-positioning.html.
Each project is one entry in PROJECTS: its fields and a list of story blocks.
A new project brings its own blocks, accent styles (css) and claims; it
inherits nothing from another project. Edit here, not the generated HTML.
"""
import html
import json
import re

SITE = "https://xluxemarketing.com"
IMG = "/work/silverspoon-coco/"
e = html.escape

shell = open("services/brand-positioning.html", encoding="utf-8").read()


def part(pattern):
    return re.search(pattern, shell, re.S).group(0)


fonts = part(r'<link rel="preconnect".*?</noscript>')
base_css = part(r"<style>.*?</style>")
nav_head = part(r"<!-- Header: a slim bar.*?</script>")
nav = part(r'<nav class="site-nav">.*?</nav>').replace(' class="current"', "").replace("../images/", "/images/")
footer = part(r'<footer class="site-footer">.*?</footer>')


def page(path, title, desc, og_image, schema, css, body, script=""):
    url = SITE + path
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <script src="/consent.js" defer></script>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{e(title)}</title>
  <meta name="description" content="{e(desc)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="{url}" />
  <link rel="icon" href="/images/favicon.ico" sizes="any" />
  <link rel="icon" type="image/png" href="/images/favicon-32.png" sizes="32x32" />
  <link rel="apple-touch-icon" href="/images/favicon-180.png" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="XL Marketing Services" />
  <meta property="og:title" content="{e(title)}" />
  <meta property="og:description" content="{e(desc)}" />
  <meta property="og:url" content="{url}" />
  <meta property="og:image" content="{SITE}{og_image}" />
  <meta name="twitter:card" content="summary_large_image" />
  {fonts}
  {base_css}
  <style>{css}</style>
  <script type="application/ld+json">{json.dumps(schema)}</script>
  {nav_head}
</head>
<body>
  <div class="page-wrap">
    {nav}
    <main>
{body}
    </main>
    {footer}
  </div>
{script}
  <script src="/search.js" defer></script>
</body>
</html>
"""


def block(bid, label, inner, cls=""):
    lab = f'<div class="section-label">{label}</div>' if label else ""
    return f'<section class="section {cls}" id="{bid}">{lab}{inner}</section>'


def shot(name, alt, caption=""):
    """Portrait artwork, shown whole, with tap-to-enlarge (a plain link without JavaScript)."""
    cap = f"<strong>{caption}</strong>" if caption else ""
    return (f'<figure><a class="zoom" href="{IMG}{name}.jpg">'
            f'<img src="{IMG}{name}-540.jpg" srcset="{IMG}{name}-540.jpg 540w, {IMG}{name}.jpg 1080w" '
            f'sizes="(max-width: 520px) 90vw, 330px" width="540" height="{675}" alt="{e(alt)}" loading="lazy" decoding="async"></a>'
            + (f"<figcaption>{cap}</figcaption>" if cap else "") + "</figure>")


# ── Silverspoon Coco ────────────────────────────────────────────────
DISCLOSURE = ("Silverspoon Coco is a brand we co-founded. It launched in 2017, was retired in 2020 and is not an existing "
              "brand today. This showcase is a creative demonstration: we repurposed social and brand film material from "
              "that time to reimagine the brand for now.")
disclosure = f'<p class="disclosure">{DISCLOSURE}</p>'
CONTACT = "/contact?service=" + "Silverspoon%20Coco%20showcase%20enquiry" + "&amp;source=sc_showcase"


def invitation():
    rows = [("Guest of honour", "You.", "guest"), ("Date", "Any day you please.", "date"),
            ("Dress code", "Something beautiful.", "dress"), ("RSVP", "Entirely optional.", "rsvp")]
    dl = "".join(f'<div><dt>{k}</dt><dd data-f="{f}">{v}</dd></div>' for k, v, f in rows)
    return dl


def card(inner_id=""):
    return (f'<div class="invite" {inner_id}><img src="{IMG}monogram.jpg" width="96" height="96" alt="Silverspoon Coco SC monogram">'
            '<p class="wordmark">Silverspoon Coco</p><p class="inv-title">You are cordially invited.</p>'
            '<p class="inv-sub" data-f="sub">To an occasion of absolutely no significance.</p>'
            f'<dl>{invitation()}</dl><p class="inv-line">Don&rsquo;t save the good things.</p>'
            "<p><em>Because you&rsquo;re amazing.</em></p></div>")


def pairs(head, rows):
    out = "".join(f"<tr><th scope='row'>{a}</th><td>{b}</td></tr>" for a, b in rows)
    return f"<table><thead><tr><th scope='col'>{head[0]}</th><th scope='col'>{head[1]}</th></tr></thead><tbody>{out}</tbody></table>"


social = [
    ("had-places", "I had places to be.", "Product versatility and self-expression",
     "Woman in a black sports bra and cream trousers walking down a city street. Text: I had places to be."),
    ("special-sunday", "Special occasion: Sunday.", "Everyday enjoyment and brand personality",
     "Woman in a pink satin robe laughing over a cup of coffee. Text: Special occasion: Sunday."),
    ("out-of-office", "Out of office. Into something lovely.", "Holiday and swimwear buying occasion",
     "Woman in a striped swimsuit and open white shirt beside the sea. Text: Out of office. Into something lovely."),
    ("pilates-plans", "Pilates. Coffee. Plans.", "Activewear-to-casualwear styling",
     "Smiling woman in headphones and a black sports top with a towel. Text: Pilates. Coffee. Plans."),
    ("catch-up", "The catch-up that lasted six hours.", "Camaraderie and lifestyle storytelling",
     "Two friends laughing together at a café table. Text: The catch-up that lasted six hours."),
]

campaign = [
    ("to-me-from-me", "To me. From me.", "Self-gifting, with no date on the calendar.",
     "Woman opening a Silverspoon Coco gift box. Text: To me. From me. She has excellent taste."),
    ("c-places", "I had places to be.", "One top that carries on into the day.",
     "Woman in a black sports bra, cream shirt and trousers. Text: I had places to be."),
    ("c-pilates", "It had plans after Pilates.", "Activewear that moves into casualwear.",
     "Woman in a black sports top and long coat holding a green smoothie. Text: It had plans after Pilates."),
    ("c-brunch", "The catch-up that lasted six hours.", "Friendship as a reason in itself.",
     "Two friends laughing over coffee. Text: The catch-up that lasted six hours."),
]

caps = [
    ("Content Studio", "Social content, campaign creative, editorial and creative production.", "/working-with-us#content-studio"),
    ("Brand Positioning &amp; Messaging", "Distinctive identity, relevance and brand evolution.", "/services/brand-positioning"),
    ("Go-to-Market &amp; Product Marketing", "Buying situations, product relevance and launch strategy.", "/services/go-to-market-product-marketing"),
]

blocks = [
    # 01 Hero
    f'<header class="coco hero" id="invitation"><p class="kicker">XLMS / Owned-brand showcase</p>{card()}</header>{disclosure}',
    # 02 The question
    block("question", "The question",
          "<h1>What if ordinary life became a reason to buy something extraordinary?</h1>"
          "<p>We revisited Silverspoon Coco, a South African brand we co-founded, to explore how an established brand belief "
          "could create more reasons for customers to consider it.</p><p>This independent exploration reimagines how Silverspoon Coco would stay true to itself while evolving with cultural progress. We repurposed social and brand film material from the time to show how we could help a business respond to AI-era marketing and cultural change. It is not a commercial relaunch.</p>"),
    # 03 Meet Coco
    block("meet-coco", "Meet Silverspoon Coco",
          "<h2>A good day starts from within.</h2><div class='split'><div>"
          f"<img class='mono' src='{IMG}monogram.jpg' width='140' height='140' alt='Original Silverspoon Coco gold monogram' loading='lazy'>"
          "<p>Launched in 2017 and retired in 2020, Silverspoon Coco brought comfort, style and great fit together across lingerie, swimwear, sleepwear "
          "and versatile sports bras. Its personality was predominantly Innocent, with a touch of the Lover: joyful, curious, warm "
          "and playful. Its belief was &ldquo;Because you&rsquo;re amazing.&rdquo;</p></div>"
          + shot("special-sunday", social[1][3]) + "</div>"),
    # 04 Opportunity
    block("opportunity", "The opportunity",
          "<h2>The moments between the occasions</h2><p>Luxury is often reserved for special occasions. Yet much of life takes place "
          "in ordinary moments between them. Our creative exploration asks how Silverspoon Coco could become relevant to more of those moments, "
          "without losing the occasions that already mattered.</p>"
          "<div class='groups'><div><h3>Historical founder observations</h3><ul><li>Weddings, Valentine&rsquo;s Day, first dates</li>"
          "<li>Parties, holidays and travel</li><li>Gifting and occasion-led purchasing</li></ul></div>"
          "<div><h3>Proposed expansion</h3><ul><li>Everyday comfort, professional dressing</li><li>Versatile activewear and casual styling</li>"
          "<li>Friendship, self-gifting and just because</li></ul></div></div>"
          "<p class='feeds'>&darr; More reasons to think of Silverspoon Coco.</p>"
          "<p class='note'>These are founder observations and strategic hypotheses, not a measured category entry point study.</p>"),
    # 05 Creative platform
    block("platform", "The creative platform",
          "<h2>Don&rsquo;t save the good things.</h2><p>One idea, expressed through different moments in a woman&rsquo;s life.</p>"
          "<div class='gallery two'>" + "".join(shot(n, alt, f"{t} {c}") for n, t, c, alt in campaign) + "</div>", "coco"),
    # 06 Product marketing in action (archival image deferred until rights and cultural review)
    block("product", "Product marketing in action",
          "<h2>One product. More moments of relevance.</h2><p>The original multipurpose sports bra could be styled as a crop top "
          "as well as activewear. The two proposed executions below build on that. They are demonstrations: the campaign was not run, and the item is not on sale.</p>"
          "<div class='gallery two'>" + shot(social[0][0], social[0][3], social[0][1]) + shot(social[3][0], social[3][3], social[3][1]) + "</div>"),
    # 07 Social series
    block("social", "Content Studio: the social series",
          "<h2>Proposed social content series</h2><p>A demonstration series, not published on social media. Select any post to enlarge it.</p><div class='gallery'>"
          + "".join(shot(n, alt, f"{t} <em>{r}.</em>") for n, t, r, alt in social) + "</div>", "coco"),
    # 08 Diaries
    block("diaries", "Proposed editorial concepts",
          "<h2>The Silverspoon Coco Diaries</h2><p>A concept for an editorial space covering everyday joy, style, fit, craftsmanship, friendship and travel. The three stories below show the direction the content could take. They are headlines and summaries only: the articles have not been written or published.</p><div class='cards'>"
          "<article><h3>Why are we saving the good things?</h3><p>On the habit of waiting for an occasion, and what an ordinary weekday might deserve.</p></article>"
          "<article><h3>One top. A whole day of possibilities</h3><p>Fit and styling notes that take one sports bra from a class to the rest of the day.</p></article>"
          "<article><h3>A conversation with women who make things</h3><p>Craft, work and friendship, told by women about what they build.</p></article></div>"),
    # 09 Experience
    block("experience", "The experience",
          "<h2>Write your own Unoccasion</h2><p>Add your name, choose an occasion and an activity, then create your invitation. Nothing you type leaves your browser.</p>"
          "<div class='gen' id='gen' hidden><label for='g-name'>First name (optional)</label><input id='g-name' maxlength='30' autocomplete='off'>"
          "<label for='g-occasion'>Occasion</label><select id='g-occasion'><option>of absolutely no significance</option>"
          "<option>to celebrate an ordinary Tuesday</option><option>in honour of a quiet Sunday</option><option>to mark plans well kept</option>"
          "<option>for no reason at all</option></select>"
          "<label for='g-activity'>Celebratory activity</label><select id='g-activity'><option>Something beautiful.</option>"
          "<option>Coffee, taken slowly.</option><option>A long walk.</option><option>A six-hour catch-up.</option><option>A good book.</option></select>"
          "<div class='cta-row'><button type='button' class='btn btn-primary' id='g-make'>Create invitation</button>"
          "<button type='button' class='btn btn-ghost' id='g-copy'>Copy invitation</button>"
          "<button type='button' class='btn btn-ghost' id='g-share'>Share invitation</button>"
          "<button type='button' class='btn btn-ghost' id='g-reset'>Reset</button></div><p id='g-status' role='status'></p></div>"
          + card("id='g-card'").replace("<dt>Dress code</dt>", "<dt>The plan</dt>")
          + "<noscript><p class='note'>The invitation above works as it is. Personalising it needs JavaScript.</p></noscript>", "coco"),
    # 10 Behind the work (archive media deferred until rights are cleared)
    block("behind", "Behind the work",
          "<h2>Then and now</h2><div class='groups'><div><h3>Historical work</h3><p>The Silverspoon Coco brand guidelines, "
          "sports bra styling, behind-the-scenes photography and a Self Care Sunday film treatment, from 2017 to 2020. The brand film is below."
          "</p></div><div><h3>2026 reimagination</h3><p>The campaign, social series, editorial concepts and invitation on "
          "this page, built under our creative direction.</p></div></div>"
          "<h3>From the original brand film</h3><figure class='film'><video controls muted playsinline preload='none' width='960' height='540' "
          f"poster='{IMG}film-poster.jpg' aria-describedby='film-text'><source src='{IMG}film.mp4' type='video/mp4'></video>"
          "<figcaption id='film-text'>Silent edit, 13 seconds. A vinyl record player turns; a woman chooses a piece from its hanger and wears it; blossom; the line &ldquo;You are amazing&rdquo; appears; it closes on the SC monogram at an open window. Film visuals: VisualsByDaddyQue.</figcaption></figure>"),
    # 11 Idea to market
    block("journey", "From idea to market",
          "<h2>The decisions behind the work</h2><ol class='journey'><li>Understand buying situations</li><li>Decide the opportunity</li>"
          "<li>Design campaign, social and editorial</li><li>Prepare for market</li></ol><p>Historical distribution experience includes social "
          "commerce, markets and pop-ups. New demand creation is conceptual.</p>"),
    # 12 Invitation to engage
    block("engage", "It&rsquo;s all connected",
          "<h2>What could we discover in your brand?</h2><p>Bring us a brief for content you need delivered, or a brand or product challenge you "
          "want to explore. We can develop the strategic direction and turn it into work your business can use. Each capability can be commissioned "
          "on its own, or connected around a shared commercial objective.</p><div class='cards'>"
          + "".join(f"<article><h3><a href='{u}' data-track='service'>{t} &rarr;</a></h3><p>{d}</p></article>" for t, d, u in caps)
          + f"</div><div class='cta-row'><a class='btn btn-gold' href='{CONTACT}' data-track='enquiry'>Discuss your brief</a>"
          "<a class='btn btn-ghost' href='/working-with-us#content-studio' data-track='service'>Explore the Content Studio</a></div>" + disclosure),
]

COCO_CSS = """
.page-wrap { max-width: 1040px; }
main section p, main section li, main td { font-size: 16px; line-height: 1.7; }
main section h1 { font-family: 'Playfair Display', Georgia, serif; font-weight: 500; font-size: clamp(30px, 5vw, 46px); line-height: 1.2; color: var(--forest); margin-bottom: 18px; max-width: 22ch; }
main section h3 { font-size: 16px; color: var(--forest); margin-bottom: 8px; }
main section > p { max-width: 68ch; margin-bottom: 14px; }
.section { scroll-margin-top: 100px; }
.coco { background: #FBF5E8; color: #211B12; }
.section.coco { padding: 40px 24px; margin: 0; }
.hero { padding: 28px 16px 36px; margin-top: 20px; text-align: center; }
.kicker { font-family: 'IBM Plex Mono', monospace; font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: #75530A; margin-bottom: 18px; }
.invite { background: #FFFDF6; border: 1px solid #C4A35A; outline: 1px solid #DCC68F; outline-offset: -10px; max-width: 620px; margin: 0 auto; padding: 44px 24px; text-align: center; font-family: 'Playfair Display', Georgia, serif; overflow-wrap: anywhere; }
.invite img, .mono { mix-blend-mode: multiply; }
.invite img { display: block; margin: 0 auto; }
.invite .wordmark { font-style: italic; font-size: 24px; color: #75530A; margin: 8px 0 22px; }
.invite .inv-title { font-style: italic; font-size: clamp(28px, 6vw, 46px); line-height: 1.2; }
.invite .inv-sub { font-style: italic; margin: 10px 0 24px; }
.invite dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 18px; margin-bottom: 26px; }
.invite dt { font: 600 11px 'Inter', sans-serif; letter-spacing: .14em; text-transform: uppercase; color: #75530A; }
.invite dd { font-size: 19px; }
.invite .inv-line { font-style: italic; font-size: 24px; color: #6B4A08; border-top: 1px solid #DCC68F; padding-top: 20px; }
.disclosure { font-size: 13px !important; color: var(--muted); border-left: 3px solid var(--lemon); padding: 8px 14px; margin: 18px 0; }
.note { font-size: 14px !important; color: var(--muted); }
.split { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; align-items: start; }
.mono { margin-bottom: 16px; }
.gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 20px; }
.gallery.two { grid-template-columns: repeat(2, 1fr); }
.film video { display: block; width: 100%; height: auto; background: #000; }
figure img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 5; object-fit: contain; }
figcaption { padding-top: 8px; font-size: 14px; line-height: 1.5; }
figcaption strong { display: block; }
figcaption strong em { font-weight: 400; display: block; }
.groups, .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 18px 0; }
.cards { grid-template-columns: repeat(3, 1fr); }
.groups > div, .cards article { border: 1px solid var(--border-mid); padding: 18px; background: #fff; }
.groups ul { padding-left: 18px; }
.feeds { font-family: 'Playfair Display', Georgia, serif; font-size: 22px !important; text-align: center; max-width: none !important; }
.cards a { color: var(--forest); }
.journey { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; list-style-position: inside; margin-bottom: 18px; }
.journey li { border-top: 3px solid var(--lemon); padding-top: 10px; }
#g-card { scroll-margin-top: 90px; }
.gen { display: grid; gap: 6px; max-width: 420px; margin: 18px 0 24px; }
.gen[hidden] { display: none; }
.gen label { font-size: 13px; font-weight: 700; margin-top: 8px; }
.gen input, .gen select { font: 16px 'Inter', sans-serif; padding: 11px; border: 1px solid var(--stone); border-radius: 6px; background: #fff; width: 100%; }
.cta-row .btn { white-space: normal; }
dialog { margin: auto; border: 0; padding: 12px; max-width: min(94vw, 640px); }
dialog img { display: block; max-width: 100%; max-height: 78vh; margin: 0 auto; }
dialog p { font-size: 14px; padding: 10px 0; }
dialog::backdrop { background: rgba(20,17,15,.82); }
@media (max-width: 760px) { .gallery { grid-template-columns: repeat(2, 1fr); } .cards, .journey, .split, .groups { grid-template-columns: 1fr; } }
@media (max-width: 520px) { .gallery, .gallery.two { grid-template-columns: 1fr; } .section.coco { padding: 32px 16px; } }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
"""

SCRIPT = """  <dialog id="viewer" aria-label="Enlarged artwork">
    <form method="dialog"><button class="btn btn-ghost">Close</button></form>
    <img alt=""><p></p>
    <button type="button" class="btn btn-ghost" data-step="-1">&larr; Previous</button>
    <button type="button" class="btn btn-ghost" data-step="1">Next &rarr;</button>
  </dialog>
  <script>
  (function () {
    function track(name, params) { if (window.XLTrack) window.XLTrack(name, params); }
    window.addEventListener('load', function () { track('showcase_view', { project: 'silverspoon_coco' }); });
    document.querySelectorAll('[data-track]').forEach(function (a) {
      a.addEventListener('click', function () {
        track(a.dataset.track === 'enquiry' ? 'showcase_enquiry_click' : 'showcase_service_click', { project: 'silverspoon_coco', destination: a.pathname });
      });
    });

    var viewer = document.getElementById('viewer'), links = [].slice.call(document.querySelectorAll('a.zoom')), at = 0;
    function show(i) {
      at = (i + links.length) % links.length;
      var img = links[at].querySelector('img'), big = viewer.querySelector('img');
      big.src = links[at].href; big.alt = img.alt;
      viewer.querySelector('p').textContent = (links[at].parentNode.querySelector('figcaption') || {}).innerText || '';
    }
    if (viewer.showModal) {
      links.forEach(function (a, i) {
        a.addEventListener('click', function (e) {
          e.preventDefault(); show(i); viewer.showModal();
          track('showcase_campaign_expand', { artwork: a.pathname.split('/').pop() });
        });
      });
      viewer.querySelectorAll('[data-step]').forEach(function (b) { b.addEventListener('click', function () { show(at + Number(b.dataset.step)); }); });
      viewer.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
    }

    /* Invitation generator: everything stays in the page. Nothing typed is stored or tracked. */
    var gen = document.getElementById('gen'), card = document.getElementById('g-card');
    var name = document.getElementById('g-name'), occasion = document.getElementById('g-occasion'), activity = document.getElementById('g-activity');
    var status = document.getElementById('g-status');
    function field(f) { return card.querySelector('[data-f="' + f + '"]'); }
    function render() {
      var who = name.value.trim() || 'You';
      field('guest').textContent = who + '.';
      field('sub').textContent = 'To an occasion ' + occasion.value + '.';
      field('dress').textContent = activity.value;
    }
    gen.hidden = false;
    document.getElementById('g-make').addEventListener('click', function () { render(); status.textContent = 'Your invitation is ready below.';
      var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); track('showcase_invitation_generate'); });
    document.getElementById('g-reset').addEventListener('click', function () { name.value = ''; occasion.selectedIndex = 0; activity.selectedIndex = 0; render(); status.textContent = 'Invitation reset.'; });
    function invitationText() {
      render();
      return ['You are cordially invited.', field('sub').textContent, 'Guest of honour: ' + field('guest').textContent,
        'Date: Any day you please.', 'The plan: ' + field('dress').textContent, 'RSVP: Entirely optional.', 'Don\\u2019t save the good things.'].join('\\n');
    }
    /* The card drawn as a picture, in the browser: nothing is uploaded. */
    function cardImage() {
      render();
      var c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = 1080; c.height = 1350;
      x.fillStyle = '#FFFDF6'; x.fillRect(0, 0, 1080, 1350);
      x.strokeStyle = '#C4A35A'; x.lineWidth = 3; x.strokeRect(24, 24, 1032, 1302);
      x.strokeStyle = '#DCC68F'; x.lineWidth = 2; x.strokeRect(46, 46, 988, 1258);
      var mono = card.querySelector('img');
      if (mono.complete && mono.naturalWidth) { x.globalCompositeOperation = 'multiply'; x.drawImage(mono, 450, 100, 180, 180); x.globalCompositeOperation = 'source-over'; }
      x.textAlign = 'center';
      function line(text, y, size, colour, style, sans) {
        var family = sans ? 'Inter, sans-serif' : '"Playfair Display", Georgia, serif';
        do { x.font = (style || '') + ' ' + size + 'px ' + family; size -= 2; } while (x.measureText(text).width > 920 && size > 16);
        x.fillStyle = colour; x.fillText(text, 540, y);
      }
      var gold = '#75530A', ink = '#211B12';
      line('Silverspoon Coco', 340, 42, gold, 'italic');
      line('You are cordially invited.', 460, 70, ink, 'italic');
      line(field('sub').textContent, 525, 34, ink, 'italic');
      [['GUEST OF HONOUR', field('guest').textContent], ['DATE', 'Any day you please.'],
       ['THE PLAN', field('dress').textContent], ['RSVP', 'Entirely optional.']].forEach(function (row, n) {
        line(row[0], 615 + n * 120, 22, gold, '600', true);
        line(row[1], 660 + n * 120, 38, ink);
      });
      x.fillStyle = '#DCC68F'; x.fillRect(140, 1100, 800, 2);
      line('Don’t save the good things.', 1180, 46, '#6B4A08', 'italic');
      line('Because you’re amazing.', 1232, 32, ink, 'italic');
      line('An XL Marketing showcase · xluxemarketing.com/our-work/silverspoon-coco', 1286, 21, '#5B625D', '', true);
      var data = atob(c.toDataURL('image/png').split(',')[1]), bytes = new Uint8Array(data.length);
      for (var k = 0; k < data.length; k++) bytes[k] = data.charCodeAt(k);
      return new File([bytes], 'silverspoon-coco-invitation.png', { type: 'image/png' });
    }
    /* Share the picture through the visitor's own share menu, or save it where that is not supported. */
    document.getElementById('g-share').addEventListener('click', function () {
      var file = cardImage();
      function save() {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove();
        status.textContent = 'Invitation image downloaded. Attach it to a message to send it.';
      }
      track('showcase_invitation_share');
      if (!navigator.canShare || !navigator.canShare({ files: [file] })) return save();
      navigator.share({ files: [file], title: 'You are cordially invited' }).then(
        function () { status.textContent = 'Invitation shared.'; },
        function (err) { if (!err || err.name !== 'AbortError') save(); });
    });
    document.getElementById('g-copy').addEventListener('click', function () {
      var text = invitationText();
      function failed() { status.textContent = 'Copying is blocked here. Select the invitation text to copy it.'; }
      if (!navigator.clipboard) return failed();
      navigator.clipboard.writeText(text).then(function () { status.textContent = 'Invitation copied.'; }, failed);
    });
  })();
  </script>"""

PROJECTS = [{
    "slug": "silverspoon-coco",
    "title": "Silverspoon Coco | Creative Showcase | XL Marketing Services",
    "name": "Silverspoon Coco",
    "type": "Owned-brand work",
    "summary": "Explore an owned-brand creative reimagining of Silverspoon Coco, connecting brand positioning, social content creation and go-to-market strategy.",
    "og": IMG + "og.jpg",
    "status": "Conceptual creative exploration, not commercially launched",
    "css": COCO_CSS,
    "blocks": blocks,
    "script": SCRIPT,
}]

for p in PROJECTS:
    path = "/our-work/" + p["slug"]
    schema = {"@context": "https://schema.org", "@type": "CreativeWork", "name": p["name"] + " creative showcase",
              "description": p["summary"], "url": SITE + path, "creativeWorkStatus": p["status"],
              "publisher": {"@type": "Organization", "@id": SITE + "/#organization", "name": "XL Marketing Services"}}
    crumbs = ('<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span class="sep">/</span>'
              f'<a href="/our-work">Our Work</a><span class="sep">/</span><span class="current">{p["name"]}</span></nav>')
    open(f"our-work/{p['slug']}.html", "w", encoding="utf-8").write(
        page(path, p["title"], p["summary"], p["og"], schema, p["css"], crumbs + "\n".join(p["blocks"]), p["script"]))

# ── Our Work index (a category appears once it has a project) ───────
items = ""
for cat in ("Client work", "Owned-brand work", "Independent explorations"):
    cards = "".join(
        f'<a class="ow-card" href="/our-work/{p["slug"]}"><img src="{p["og"]}" width="320" height="308" alt="">'
        f'<span><strong>{p["name"]}</strong>{p["summary"]}</span></a>' for p in PROJECTS if p["type"] == cat)
    if cards:
        items += f'<section class="section"><h2>{cat}</h2>{cards}</section>'
desc = "Selected XL Marketing Services creative and strategy showcases."
open("our-work.html", "w", encoding="utf-8").write(page(
    "/our-work", "Our Work | XL Marketing Services", desc, PROJECTS[0]["og"],
    {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Our Work", "url": SITE + "/our-work"},
    ".ow-card{display:flex;flex-wrap:wrap;gap:20px;color:var(--ink);text-decoration:none;border:1px solid var(--border-mid);padding:18px}"
    ".ow-card img{width:220px;max-width:100%;height:auto}.ow-card span{flex:1;min-width:220px;line-height:1.7}.ow-card strong{display:block;color:var(--forest);font-size:19px}"
    "h1{font-family:'Playfair Display',Georgia,serif;font-weight:500;color:var(--forest);margin:32px 0 12px}",
    "<h1>Our Work</h1><p>" + desc + "</p>" + items))
print("built")
