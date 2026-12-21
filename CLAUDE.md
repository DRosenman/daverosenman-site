# daverosenman.com

Static site for Dave Rosenman / Rosenman Industries, served by Cloudflare at
daverosenman.com. Dave puts changes live himself: `make-upload.ps1` copies only the
site's own files to `..\daverosenman-site-upload`, and he uploads that folder to
Cloudflare. Never upload this repo folder itself: it also holds `.git`, editor settings
and non-site sources (`chatbot-local/`, `videos/`), and Cloudflare would publish all of it. GitHub
(`DRosenman/daverosenman-site`, `main`) is only the source backup: pushing there does
not change the live site. Plain HTML + `styles.css` + `nav.js`. No build step and no
Python: every change is a direct edit to the static files.

## Keep the News page current

Whenever you add or meaningfully change content on the site (a new article, page, app,
package, video section, book update, etc.), add a news entry in the same change, by hand,
in all three places, newest first:

1. `news.json`: an object with `date` (today, `YYYY-MM-DD`), `tag`, `title`, `summary`
   (one sentence) and `link` (site-relative like `index.html#physics`, or a full URL).
2. `news.html`: a new `<article class="news-item">` at the top of `.news-list`, copying
   the markup of the existing entries (tag class is `tag-<lowercase tag>`).
3. `feed.xml`: a new `<item>` right after `<lastBuildDate>`, copying the existing items
   (links are absolute `https://daverosenman.com/...`).

Use an existing tag when one fits: Site, Software, Physics, Chemistry, Mathematics,
Geophysics, Books, Athletics, Games. A new tag has no color until a `.tag-*` rule is added
to `styles.css`.

Small fixes (typos, styling, link updates) don't need an entry.

## Athletics videos

`athletics.html` lists the YouTube videos by hand. When Dave sends a new video link, add a
card for it at the top, copying the markup of the existing video cards.

## Navbar

The same navbar markup appears in `index.html`, `cv.html`, `ai.html`, `family.html`,
`inquiries.html`, `pong.html`, `news.html`, `athletics.html` and `boxscores.html`
(sub-pages link to `index.html#section`). Change all of them together.

## Business inquiries

`inquiries.html` has no backend: its forms build an email with a tagged subject line
(`[Inquiry: Speaking] Org - date`) and open it in the visitor's mail app, so Dave can
filter inquiries in Gmail. Keep the `[Inquiry: Type]` subject format if you change it.

## Commits

Dave commits and pushes himself. Don't commit unless asked.
