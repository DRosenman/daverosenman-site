// Ask Dave: Cloudflare Worker at https://ask-dave.daverosenman.workers.dev (called by ask.html)
// Holds the Anthropic key as a Cloudflare secret (ANTHROPIC_API_KEY), never in the page.
// Plain fetch to the Claude API: the site has no build step, so no SDK bundle.
// The persona below is the single source: chatbot-local/server.ps1 reads it from this file.

const MODEL = 'claude-opus-5-5';
const ALLOWED_ORIGINS = ['https://daverosenman.com', 'https://www.daverosenman.com'];
const MAX_QUESTION_CHARS = 2000;   // longest single question
const MAX_TURNS = 12;              // messages of history sent along
const PER_IP_PER_HOUR = 20;        // best-effort, per Worker instance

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

const hits = new Map(); // ip -> [timestamps]

function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': origin || ALLOWED_ORIGINS[0],
      'Vary': 'Origin',
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const okOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : null;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        'Access-Control-Allow-Origin': okOrigin || ALLOWED_ORIGINS[0],
        'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
    }
    if (request.method !== 'POST') return json({ reply: 'POST only.' }, 405);
    if (!okOrigin) return json({ reply: 'Ask Dave only answers on daverosenman.com.' }, 403);

    // Rate limit (best effort; add a Cloudflare rate-limiting rule for a hard limit)
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter(t => now - t < 3600_000);
    if (recent.length >= PER_IP_PER_HOUR) {
      return json({ reply: "You've asked a lot this hour. Even physicists need a coffee break. Try again later!" }, 429, okOrigin);
    }
    recent.push(now); hits.set(ip, recent);

    let input;
    try { input = await request.json(); } catch { return json({ reply: 'Bad request.' }, 400, okOrigin); }
    const messages = (Array.isArray(input.messages) ? input.messages : [])
      .slice(-MAX_TURNS)
      .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, MAX_QUESTION_CHARS) }));
    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      return json({ reply: 'Ask me a question!' }, 400, okOrigin);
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
        output_config: { effort: 'medium' },
        fallbacks: 'default',
        system: PERSONA,
        messages,
      }),
    });
    if (!r.ok) {
      console.log('Claude API error', r.status, await r.text());
      return json({ reply: "My brain's out to lunch. Please try again in a minute." }, 502, okOrigin);
    }
    const data = await r.json();
    const text = data.stop_reason === 'refusal'
      ? "Let's try a different question!"
      : data.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    return json({ reply: text }, 200, okOrigin);
  },
};
