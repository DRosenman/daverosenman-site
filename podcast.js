// Podcast episode list: reads the show's RSS feed (Spotify for Creators allows
// cross-site reads) and lists every episode, newest first, with an inline player.
// If the feed can't load, the fallback text and links in index.html stay.
(function () {
  var list = document.getElementById('pod-episodes');
  if (!list || !window.fetch || !window.DOMParser) return;

  function text(el, tag) {
    var n = el.getElementsByTagName(tag)[0];
    return n ? n.textContent.trim() : '';
  }
  function plain(html) {
    var d = new DOMParser().parseFromString('<body>' + html, 'text/html');
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function duration(s) {
    if (!s) return '';
    var p = s.split(':').map(Number), secs = 0;
    p.forEach(function (v) { secs = secs * 60 + v; });
    if (!secs && !/^\d+$/.test(s)) return '';
    var m = Math.round(secs / 60);
    return m >= 60 ? Math.floor(m / 60) + ' hr ' + (m % 60) + ' min' : Math.max(m, 1) + ' min';
  }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt) e.textContent = txt;
    return e;
  }

  fetch(list.getAttribute('data-feed'))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(function (xml) {
      var doc = new DOMParser().parseFromString(xml, 'application/xml');
      var items = Array.prototype.slice.call(doc.getElementsByTagName('item'));
      if (!items.length) throw new Error('no episodes');

      var eps = items.map(function (it) {
        var enc = it.getElementsByTagName('enclosure')[0];
        return {
          title: text(it, 'title'),
          date: new Date(text(it, 'pubDate')),
          dur: duration(text(it, 'itunes:duration')),
          desc: plain(text(it, 'description')),
          audio: enc ? enc.getAttribute('url') : ''
        };
      }).sort(function (a, b) { return b.date - a.date; });

      var fmt = { month: 'short', day: 'numeric', year: 'numeric' };
      var latest = eps[0];
      document.getElementById('pod-latest-title').textContent = latest.title;
      document.getElementById('pod-latest-label').textContent =
        'Latest episode · ' + latest.date.toLocaleDateString('en-US', fmt) + (latest.dur ? ' · ' + latest.dur : '');
      document.getElementById('pod-count').textContent = eps.length + ' episode' + (eps.length === 1 ? '' : 's');

      list.textContent = '';
      eps.forEach(function (ep, i) {
        var li = el('li', 'ep');
        var btn = el('button', 'ep-play');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Play ' + ep.title);
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
        var main = el('div', 'ep-main');
        main.appendChild(el('span', 'ep-num', 'Ep ' + (eps.length - i)));
        main.appendChild(el('span', 'ep-title', ep.title));
        main.appendChild(el('span', 'ep-meta', ep.date.toLocaleDateString('en-US', fmt) + (ep.dur ? ' · ' + ep.dur : '')));
        if (ep.desc) main.appendChild(el('span', 'ep-desc', ep.desc));
        li.appendChild(btn);
        li.appendChild(main);
        if (ep.audio) {
          btn.addEventListener('click', function () {
            var open = li.querySelector('audio');
            if (open) { open.paused ? open.play() : open.pause(); return; }
            list.querySelectorAll('audio').forEach(function (a) { a.pause(); a.parentNode.classList.remove('playing'); a.remove(); });
            var a = el('audio');
            a.controls = true; a.preload = 'none'; a.src = ep.audio;
            li.appendChild(a); li.classList.add('playing');
            a.play();
          });
        } else {
          btn.disabled = true;
        }
        list.appendChild(li);
      });
    })
    .catch(function () { /* keep the fallback links */ });
})();
