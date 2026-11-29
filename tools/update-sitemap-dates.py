#!/usr/bin/env python3
"""Set each <lastmod> in sitemap.xml to the date its page file last changed in git.

Run from the repo root after content changes are committed:
    python3 tools/update-sitemap-dates.py

Maps https://xluxemarketing.com/<path> to <path>.html (or <path>/index.html),
and "/" to index.html. Pages whose file can't be found are left unchanged.
Review the diff, then commit sitemap.xml.
"""
import os
import re
import subprocess
import sys

SITE = "https://xluxemarketing.com"
path = "sitemap.xml"
xml = open(path, encoding="utf-8").read()


def source_file(url):
    p = url[len(SITE):].strip("/")
    cands = ["index.html"] if p == "" else [p + ".html", p + "/index.html"]
    return next((c for c in cands if os.path.exists(c)), None)


def last_changed(f):
    out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", f],
                         capture_output=True, text=True).stdout.strip()
    return out or None


changed = 0


def fix(match):
    global changed
    block = match.group(0)
    loc = re.search(r"<loc>(.*?)</loc>", block)
    if not loc or not loc.group(1).startswith(SITE):
        return block
    f = source_file(loc.group(1))
    date = last_changed(f) if f else None
    if not date:
        print("skipped (no file or no git history):", loc.group(1), file=sys.stderr)
        return block
    new = re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{date}</lastmod>", block)
    if new != block:
        changed += 1
    return new


out = re.sub(r"<url>.*?</url>", fix, xml, flags=re.S)
open(path, "w", encoding="utf-8").write(out)
print(f"Updated {changed} lastmod dates in {path}")
