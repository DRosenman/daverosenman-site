"""Rebuild athletics.html from the YouTube channel's video feed.

YouTube's public feed only lists the 15 newest uploads, so this script keeps
every video already on the page and adds any new ones. Run it after uploading:

    python scripts/update_athletics.py
"""

import html
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

CHANNEL_ID = "UCLF1ikFcshG4Lwe34COjjBQ"
CHANNEL_URL = "https://www.youtube.com/drosenman87"
FEED_URL = f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL_ID}"

SITE = Path(__file__).resolve().parent.parent
PAGE = SITE / "athletics.html"
NAV_SOURCE = SITE / "family.html"  # any sub-page whose navbar links point at index.html

NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
}


def fetch_feed():
    req = urllib.request.Request(FEED_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        root = ET.fromstring(resp.read())
    videos = []
    for entry in root.findall("atom:entry", NS):
        videos.append({
            "id": entry.findtext("yt:videoId", namespaces=NS),
            "title": entry.findtext("atom:title", namespaces=NS).strip(),
            "published": entry.findtext("atom:published", namespaces=NS),
        })
    return videos


def existing_videos():
    if not PAGE.exists():
        return []
    m = re.search(r'<script type="application/json" id="video-data">(.*?)</script>',
                  PAGE.read_text(encoding="utf-8"), re.S)
    return json.loads(m.group(1)) if m else []


def navbar():
    src = NAV_SOURCE.read_text(encoding="utf-8")
    nav = re.search(r'  <nav class="site-nav".*?</nav>', src, re.S).group(0)
    # Add an Athletics entry before Resume, if the source navbar lacks one
    if 'href="athletics.html"' not in nav:
        nav = nav.replace(
            '        <li><a class="nav-link" href="cv.html">Resume</a></li>',
            '        <li><a class="nav-link" href="athletics.html">Athletics</a></li>\n'
            '        <li><a class="nav-link" href="cv.html">Resume</a></li>')
    return nav


def card(v):
    title = html.escape(v["title"])
    date = v["published"][:10]
    return f'''      <article class="video-card">
        <button class="video-thumb" type="button" data-id="{v["id"]}" aria-label="Play: {title}">
          <img src="https://i.ytimg.com/vi/{v["id"]}/mqdefault.jpg" alt="" loading="lazy" />
          <span class="play-icon" aria-hidden="true"></span>
        </button>
        <h3>{title}</h3>
        <time datetime="{v["published"]}">{date}</time>
      </article>'''


def build(videos):
    cards = "\n".join(card(v) for v in videos)
    data = json.dumps(videos, ensure_ascii=False, indent=1)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Athletics | Dave Rosenman</title>
  <meta name="description" content="Dave Rosenman's athletics videos, newest first." />
  <link rel="stylesheet" href="styles.css" />
  <script src="nav.js" defer></script>
</head>
<body>

{navbar()}

  <section id="athletics">
    <div class="prose">
      <h1>Athletics</h1>
      <p class="tagline">Workouts, drills and highlights</p>
      <p>Every video from my <a href="{CHANNEL_URL}" target="_blank">YouTube channel</a>, newest first. Click a video to play it here.</p>
      <p>From the newspaper archives: <a href="boxscores.html">box scores from my senior basketball season</a>.</p>
    </div>

    <div class="video-grid">
{cards}
    </div>
  </section>

  <footer>
    <p>© 2026 Dave Rosenman</p>
  </footer>

  <script type="application/json" id="video-data">{data}</script>
  <script>
    // Swap a thumbnail for the real player only when clicked, so the page loads fast
    document.querySelectorAll(".video-thumb").forEach((btn) => {{
      btn.addEventListener("click", () => {{
        const frame = document.createElement("iframe");
        frame.src = "https://www.youtube-nocookie.com/embed/" + btn.dataset.id + "?autoplay=1&rel=0";
        frame.title = btn.getAttribute("aria-label").replace("Play: ", "");
        frame.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture";
        frame.allowFullscreen = true;
        btn.replaceWith(frame);
      }});
    }});
  </script>

</body>
</html>
'''


def main():
    merged = {v["id"]: v for v in existing_videos()}
    for v in fetch_feed():
        merged[v["id"]] = v  # refresh titles of videos already listed
    videos = sorted(merged.values(), key=lambda v: v["published"], reverse=True)
    PAGE.write_text(build(videos), encoding="utf-8")
    print(f"Wrote {PAGE.name} with {len(videos)} videos")


if __name__ == "__main__":
    main()
