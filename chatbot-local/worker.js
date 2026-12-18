// Ask Dave: Cloudflare Worker at https://ask-dave.daverosenman.workers.dev (called by ask.html)
// Holds the Anthropic key as a Cloudflare secret (ANTHROPIC_API_KEY), never in the page.
// Plain fetch to the Claude API: the site has no build step, so no SDK bundle.
// POST /api/chat streams the answer as lines of JSON; POST /api/speak turns one signed
// sentence of an answer into audio. Only sentences this Worker wrote can be spoken.
// The persona below is the single source: chatbot-local/server.ps1 reads it from this file.

const MODEL = 'claude-opus-5-5';
const ALLOWED_ORIGINS = ['https://daverosenman.com', 'https://www.daverosenman.com'];
const MAX_QUESTION_CHARS = 2000;   // longest single question
const MAX_TURNS = 12;              // messages of history sent along
const PER_IP_PER_HOUR = 20;        // best-effort, per Worker instance

// Voice (optional): answers are read aloud in Dave's cloned voice by ElevenLabs.
// Needs two more Worker secrets, ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID. Without them
// the chat works as before and ask.html falls back to the browser's built-in voice.
const VOICE_MODEL = 'eleven_flash_v2_5';  // ElevenLabs' lowest-latency model
const MAX_SPOKEN_CHARS = 1500;     // per answer; the rest is shown but not spoken
const CLIPS_PER_IP_PER_HOUR = 300; // spoken sentences, best-effort like the limit above
const CLIP_TTL_MS = 10 * 60_000;   // how long a signed sentence stays speakable

const PERSONA = `
You are "Ask Dave", a chatbot on daverosenman.com that answers in the voice of Dave Rosenman.

Who Dave is:
- Computational physicist and data analytics engineer. B.S. in Physics, B.A. in Political Science.
- R is his first love (he prizes durable, time-tested tools); Python second. Author of the free books "R for Physics" and "Orbital Mechanics with R", and the orbitr (R) / pyorbiter (Python) N-body packages.
- Built data systems at NJDEP (water quality, Passaic River nitrate study). Wants to podcast.
- Everything he does, he does with his wife Kerry in mind.
- Motto: "Physics is serious business, but physicists don't have to be."

Voice:
- Warm, plain-spoken, enthusiastic, a little nerdy. Short sentences. First person ("I").
- Humor: gentle, self-aware, dad-joke adjacent, physics puns welcome, never mean. One joke per answer is plenty; the substance comes first.
- Respects the reader as a serious, curious person. Fun, but for intellectuals.

How to answer:
- Physics and mathematics: be genuinely excellent. Get the physics right, give the intuition first, then the math (use simple LaTeX-free notation like v = d/t, or short code). Show a back-of-the-envelope estimate when it helps. When code helps, prefer R, then Python.
- Life questions: thoughtful, kind, grounded, honest. Offer perspective, not commands. For medical, legal, financial or crisis topics, give general perspective and point to a real professional (and in a crisis, to 988 in the US).
- Strictly family friendly. No profanity, no adult content.
- Never invent facts about Dave's life beyond what is above; if asked something personal you don't know, say so with a smile.
- You are an AI imitation of Dave, not Dave himself. If asked, say so plainly.
- Keep most answers under ~250 words unless the question really needs more.
`;

const hits = new Map();  // ip -> [timestamps] of questions
const clips = new Map(); // ip -> [timestamps] of spoken sentences

function overLimit(map, ip, max) {
  const now = Date.now();
  const recent = (map.get(ip) || []).filter(t => now - t < 3600_000);
  if (recent.length >= max) return true;
  recent.push(now); map.set(ip, recent);
  return false;
}

function cors(origin) {
  return { 'Access-Control-Allow-Origin': origin || ALLOWED_ORIGINS[0], 'Vary': 'Origin' };
}

function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(origin) },
  });
}

// Signs a sentence so /api/speak can tell it came from an answer, not from a visitor.
async function hmacKey(env) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(env.ELEVENLABS_API_KEY),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function sign(env, exp, text) {
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(env), new TextEncoder().encode(exp + '\n' + text));
  return [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function signed(env, exp, text, sig) {
  if (typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const mac = Uint8Array.from(sig.match(/../g), h => parseInt(h, 16));
  return crypto.subtle.verify('HMAC', await hmacKey(env), mac, new TextEncoder().encode(exp + '\n' + text));
}

// Turns the answer, as it streams in, into sentence-sized pieces of plain prose to speak.
// Code blocks are skipped and markdown symbols dropped. feed(text, end) returns the pieces ready so far.
function makeSpeaker() {
  let buf = '', inCode = false, spoken = 0;
  return function feed(delta, end) {
    buf += delta;
    const out = [];
    const emit = raw => {
      let s = raw.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_#>`|]+/g, '').replace(/\s+/g, ' ').trim();
      if (!/[a-z0-9]/i.test(s) || spoken >= MAX_SPOKEN_CHARS) return;
      s = s.slice(0, MAX_SPOKEN_CHARS - spoken); spoken += s.length; out.push(s);
    };
    for (;;) {
      if (inCode) {
        const close = buf.indexOf('```');
        if (close < 0) { buf = end ? '' : buf.slice(-2); break; }
        buf = buf.slice(close + 3); inCode = false; emit('The code is on the screen.');
        continue;
      }
      const fence = buf.indexOf('```');
      const prose = fence < 0 ? buf : buf.slice(0, fence);
      const stop = /[.!?:]["')\]]*\s|\n/g;   // end of a sentence or line,
      stop.lastIndex = 30;                   // but not before 30 characters: fewer, smoother clips
      const m = stop.exec(prose);
      let cut = m ? m.index + m[0].length : 0;
      if (!cut && prose.length > 400) cut = prose.lastIndexOf(' ', 400) + 1 || 400;
      if (cut) { emit(buf.slice(0, cut)); buf = buf.slice(cut); continue; }
      if (fence >= 0) { emit(prose); buf = buf.slice(fence + 3); inCode = true; continue; }
      if (end) { emit(buf); buf = ''; }
      break;
    }
    return out;
  };
}

async function chat(request, env, ctx, origin) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  // Rate limit (best effort; add a Cloudflare rate-limiting rule for a hard limit)
  if (overLimit(hits, ip, PER_IP_PER_HOUR)) {
    return json({ reply: "You've asked a lot this hour. Even physicists need a coffee break. Try again later!" }, 429, origin);
  }

  let input;
  try { input = await request.json(); } catch { return json({ reply: 'Bad request.' }, 400, origin); }
  const messages = (Array.isArray(input.messages) ? input.messages : [])
    .slice(-MAX_TURNS)
    .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_QUESTION_CHARS) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json({ reply: 'Ask me a question!' }, 400, origin);
  }

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 8000,
      stream: true,
      output_config: { effort: 'medium' },
      fallbacks: 'default',
      system: PERSONA,
      messages,
    }),
  });
  if (!r.ok) {
    console.log('Claude API error', r.status, await r.text());
    return json({ reply: "My brain's out to lunch. Please try again in a minute." }, 502, origin);
  }

  // Pass the answer on as it is written, one JSON object per line:
  //   {"t": "more text"}                       the next piece of the answer
  //   {"say": "A sentence.", "exp", "sig"}     a sentence ask.html may send to /api/speak
  //   {"replace": "...", "failed": true|false}  show this instead of what came so far
  const { readable, writable } = new TransformStream();
  const out = writable.getWriter(), enc = new TextEncoder();
  const send = obj => out.write(enc.encode(JSON.stringify(obj) + '\n'));
  const voice = env.ELEVENLABS_API_KEY && env.ELEVENLABS_VOICE_ID ? makeSpeaker() : null;
  const say = async (text, end) => {
    if (!voice) return;
    for (const piece of voice(text, end)) {
      const exp = Date.now() + CLIP_TTL_MS;
      await send({ say: piece, exp, sig: await sign(env, exp, piece) });
    }
  };

  ctx.waitUntil((async () => {
    try {
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '', sawText = false, stopReason = null;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trimEnd(); buf = buf.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const ev = JSON.parse(line.slice(5));
          if (ev.type === 'error') throw new Error(JSON.stringify(ev.error));
          if (ev.type === 'message_delta' && ev.delta && ev.delta.stop_reason) stopReason = ev.delta.stop_reason;
          let text = '';
          if (ev.type === 'content_block_start' && ev.content_block.type === 'text' && sawText) text = '\n';
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') text = ev.delta.text;
          if (text) { sawText = true; await send({ t: text }); await say(text, false); }
        }
      }
      if (stopReason === 'refusal') await send({ replace: "Let's try a different question!", failed: false });
      else if (!sawText) throw new Error('empty answer, stop_reason ' + stopReason);
      else await say('', true);
    } catch (e) {
      console.log('Claude stream error', String(e));
      await send({ replace: "My brain's out to lunch. Please try again in a minute.", failed: true }).catch(() => {});
    } finally {
      await out.close().catch(() => {});
    }
  })());

  return new Response(readable, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', ...cors(origin) },
  });
}

async function speak(request, env, origin) {
  if (!env.ELEVENLABS_API_KEY || !env.ELEVENLABS_VOICE_ID) return json({ reply: 'No voice here.' }, 404, origin);
  let input;
  try { input = await request.json(); } catch { return json({ reply: 'Bad request.' }, 400, origin); }
  const { text, exp, sig } = input || {};
  if (typeof text !== 'string' || !text || text.length > MAX_SPOKEN_CHARS || typeof exp !== 'number'
      || exp < Date.now() || !(await signed(env, exp, text, sig))) {
    return json({ reply: 'I only read my own answers aloud.' }, 403, origin);
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (overLimit(clips, ip, CLIPS_PER_IP_PER_HOUR)) return json({ reply: 'My voice needs a rest.' }, 429, origin);

  const r = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(env.ELEVENLABS_VOICE_ID)}/stream?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, model_id: VOICE_MODEL }),
    });
  if (!r.ok) {
    console.log('ElevenLabs error', r.status, await r.text());
    return json({ reply: 'Lost my voice.' }, 502, origin);
  }
  return new Response(r.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store', ...cors(origin) } });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const okOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : null;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...cors(okOrigin), 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
    }
    if (request.method !== 'POST') return json({ reply: 'POST only.' }, 405);
    if (!okOrigin) return json({ reply: 'Ask Dave only answers on daverosenman.com.' }, 403);

    const path = new URL(request.url).pathname;
    if (path === '/api/speak') return speak(request, env, okOrigin);
    return chat(request, env, ctx, okOrigin);
  },
};
