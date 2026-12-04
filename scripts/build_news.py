"""Build news.html and the RSS feed (feed.xml) from news.json.

news.json is the single source of truth: a list of entries, each with
date (YYYY-MM-DD), tag, title, summary and link. Order doesn't matter;
entries are sorted newest first here.

    python scripts/build_news.py                  # rebuild from news.json
    python scripts/build_news.py --from-commit    # also add an entry from the
                                                  # latest commit, if its message
                                                  # starts with "News:" (see below)

A commit message like this becomes a news entry:

    News(Physics): Absurd Physics: Sixty-One Yards at the Linc

    How far could Jake Elliott kick a field goal? About 80 yards.
    Link: index.html#physics

The tag in parentheses is optional (defaults to Site), the body is the
summary, and the Link: line is optional (defaults to the home page).
"""

import html
import json
import re
import subprocess
import sys
from datetime import date, datetime, timezone
from email.utils import format_datetime
from pathlib import Path

SITE_URL = "https://daverosenman.com/"
SITE = Path(__file__).resolve().parent.parent
DATA = SITE / "news.json"
PAGE = SITE / "news.html"
FEED = SITE / "feed.xml"
NAV_SOURCE = SITE / "family.html"  # any sub-page whose navbar links point at index.html

# Topic colors for the tags; a new tag falls back to the default style
KNOWN_TAGS = ["Site", "Software", "Physics", "Chemistry", "Mathematics",
              "Geophysics", "Books", "Athletics", "Games"]


def load():
    return json.loads(DATA.read_text(encoding="utf-8"))


def save(items):
    DATA.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def entry_from_commit():
    """Turn the latest commit into a news entry if its subject starts with News:."""
    msg = subprocess.run(["git", "log", "-1", "--format=%B"], cwd=SITE,
                         capture_output=True, text=True, check=True).stdout.strip()
    when = subprocess.run(["git", "log", "-1", "--format=%cs"], cwd=SITE,
                          capture_output=True, text=True, check=True).stdout.strip()
    subject, _, body = msg.partition("\n")
    m = re.match(r"\s*news(?:\(([^)]+)\))?\s*:\s*(.+)", subject, re.I)
    if not m:
        return None
    link = "index.html"
    summary_lines = []
    for line in body.strip().splitlines():
        lm = re.match(r"\s*link:\s*(\S+)", line, re.I)
        if lm:
            link = lm.group(1)
        elif not re.match(r"\s*co-authored-by:", line, re.I):
            summary_lines.append(line.strip())
    return {
        "date": when,
        "tag": (m.group(1) or "Site").strip().title(),
        "title": m.group(2).strip(),
        "summary": " ".join(l for l in summary_lines if l),
        "link": link,
    }


def absolute(link):
    return link if re.match(r"https?://", link) else SITE_URL + link.lstrip("/")


def pretty_date(d):
    dt = date.fromisoformat(d)
    return f"{dt:%B} {dt.day}, {dt.year}"


def navbar():
    src = NAV_SOURCE.read_text(encoding="utf-8")
    return re.search(r'  <nav class="site-nav".*?</nav>', src, re.S).group(0)


def build_page(items):
    tags = []
    for it in items:
        if it["tag"] not in tags:
            tags.append(it["tag"])
    chips = "\n".join(
        f'      <button type="button" class="news-chip" data-tag="{html.escape(t)}">{html.escape(t)}</button>'
        for t in tags)
    cards = []
    for it in items:
        external = re.match(r"https?://", it["link"]) and not it["link"].startswith(SITE_URL)
        target = ' target="_blank"' if external else ""
        tag_class = "tag-" + it["tag"].lower() if it["tag"] in KNOWN_TAGS else ""
        summary = f'\n        <p>{html.escape(it["summary"])}</p>' if it["summary"] else ""
        cards.append(f'''      <article class="news-item" data-tag="{html.escape(it["tag"])}">
        <div class="news-meta"><time datetime="{it["date"]}">{pretty_date(it["date"])}</time><span class="news-tag {tag_class}">{html.escape(it["tag"])}</span></div>
        <h3><a href="{html.escape(it["link"])}"{target}>{html.escape(it["title"])}</a></h3>{summary}
      </article>''')
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>News | Dave Rosenman</title>
  <meta name="description" content="Everything new on daverosenman.com, newest first." />
  <link rel="alternate" type="application/rss+xml" title="Rosenman Industries News" href="feed.xml" />
  <link rel="stylesheet" href="styles.css" />
  <script src="nav.js" defer></script>
</head>
<body>

{navbar()}

  <section id="news">
    <div class="prose">
      <h1>News</h1>
      <p class="tagline">Everything new at Rosenman Industries</p>
      <p>Every addition to daverosenman.com, newest first: software, writing, books, athletics and site updates. <a href="feed.xml" class="rss-link">Subscribe via RSS</a></p>
    </div>

    <div class="news-filters" role="group" aria-label="Filter by topic">
      <button type="button" class="news-chip active" data-tag="all">All</button>
{chips}
    </div>

    <div class="news-list">
{chr(10).join(cards)}
    </div>
  </section>

  <footer>
    <p>© 2026 Dave Rosenman</p>
  </footer>

  <script>
    // Topic filter chips
    const chips = document.querySelectorAll(".news-chip");
    chips.forEach((chip) => chip.addEventListener("click", () => {{
      chips.forEach((c) => c.classList.toggle("active", c === chip));
      const tag = chip.dataset.tag;
      document.querySelectorAll(".news-item").forEach((item) => {{
        item.hidden = tag !== "all" && item.dataset.tag !== tag;
      }});
    }}));
  </script>

</body>
</html>
'''


def build_feed(items):
    def esc(s):
        return html.escape(s, quote=False)
    entries = []
    for it in items:
        pub = datetime.combine(date.fromisoformat(it["date"]), datetime.min.time(), timezone.utc)
        url = absolute(it["link"])
        entries.append(f'''    <item>
      <title>{esc(it["title"])}</title>
      <link>{esc(url)}</link>
      <guid isPermaLink="false">{esc(it["date"] + ":" + it["title"])}</guid>
      <pubDate>{format_datetime(pub)}</pubDate>
      <category>{esc(it["tag"])}</category>
      <description>{esc(it["summary"])}</description>
    </item>''')
    built = format_datetime(datetime.now(timezone.utc))
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Rosenman Industries News</title>
    <link>{SITE_URL}news.html</link>
    <atom:link href="{SITE_URL}feed.xml" rel="self" type="application/rss+xml" />
    <description>Everything new on daverosenman.com: software, science writing, books and athletics.</description>
    <language>en-us</language>
    <lastBuildDate>{built}</lastBuildDate>
{chr(10).join(entries)}
  </channel>
</rss>
'''


def main():
    items = load()
    if "--from-commit" in sys.argv:
        new = entry_from_commit()
        if new and not any(i["title"] == new["title"] and i["date"] == new["date"] for i in items):
            items.insert(0, new)  # ahead of older entries from the same day
            print(f'Added news entry: {new["title"]}')
    items.sort(key=lambda i: i["date"], reverse=True)  # stable: keeps order within a day
    save(items)
    PAGE.write_text(build_page(items), encoding="utf-8")
    FEED.write_text(build_feed(items), encoding="utf-8")
    print(f"Wrote {PAGE.name} and {FEED.name} with {len(items)} entries")


if __name__ == "__main__":
    main()
