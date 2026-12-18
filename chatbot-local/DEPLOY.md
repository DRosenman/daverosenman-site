# Putting Ask Dave live

How it fits together:

- `ask.html` (site root) is the chat page. It goes up with the rest of the site.
- `chatbot-local/worker.js` is the Cloudflare Worker `ask-dave` (ask-dave.daverosenman.workers.dev). It
  holds your key as a Cloudflare secret, and calls Claude. It is pasted into Cloudflare by hand.
- `chatbot-local/server.ps1` is the local stand-in for the Worker, for testing on this computer.
  It reads the persona from `worker.js`, so edit the persona there only.
- `chatbot-local/key.txt` is your key. Git ignores it and `make-upload.ps1` skips this folder.
  Never paste it into a page, a commit or a chat.

## 0. Test locally first

```powershell
powershell -ExecutionPolicy Bypass -File .\chatbot-local\server.ps1
```

Open http://localhost:8787/ask.html and ask a few questions. Ctrl+C stops it.

## 1. Set a spending cap (do this first)

Every visitor question bills your Anthropic account (about 1-2 cents each).
In the Claude Console (platform.claude.com): **Spending & usage -> Limits**, set a monthly
limit you are comfortable with (for example $20). If it is reached, the chat just stops
answering; nothing else on the site is affected.

Optional: create a second API key just for the website (**Keys -> Create key**, "Somewhere
else"), so you can delete it on its own without touching your local one.

## 2. Create the Worker

In the Cloudflare dashboard:

1. **Workers & Pages -> Create -> Create Worker**. Name it `ask-dave`, click **Deploy**.
2. Click **Edit code**. Select everything in the editor, delete it, paste all of
   `chatbot-local/worker.js`, click **Deploy**.
3. Go to the Worker's **Settings -> Variables and Secrets -> Add**.
   Type: **Secret**. Name: `ANTHROPIC_API_KEY`. Value: your key. **Deploy**.
No route on daverosenman.com: the site itself is the `daverosenman-site` Worker, so Ask Dave
lives at its own address, https://ask-dave.daverosenman.workers.dev, and `ask.html` calls that.

## 3. Optional hard rate limit

The Worker limits each visitor to 20 questions an hour, but only roughly. For a firm limit:
**daverosenman.com -> Security -> WAF -> Rate limiting rules -> Create rule**,
"Hostname equals ask-dave.daverosenman.workers.dev" (if offered; otherwise rely on the Worker limit), for example 20 requests per 10 minutes per IP, action Block.

## 4. Optional: answers in your own voice (ElevenLabs)

With this on, ticking "Read answers aloud" on the live page plays each sentence in your cloned
voice while the answer is still being written. Without it, the page uses the browser's voice.
The Worker only speaks sentences it wrote itself (each one is signed), so nobody can make
your voice say their own text.

1. At elevenlabs.io, create an account on a plan that includes Instant Voice Cloning (check
   their pricing page; cloning is not in the free plan as far as I know).
2. **Voices -> Add a new voice -> Instant Voice Clone**. Upload `chatbot-local/voice/sample.wav`
   (a minute or two of clean speech is enough). Open the new voice and copy its **Voice ID**.
3. **Developers -> API Keys -> Create key**. Give it access to Text to Speech only, and set a
   monthly credit limit on the key if offered. Copy the key.
4. Cloudflare -> ask-dave Worker -> **Settings -> Variables and Secrets -> Add**, twice:
   Secret `ELEVENLABS_API_KEY` (the key) and Secret `ELEVENLABS_VOICE_ID` (the Voice ID). **Deploy**.
5. **Edit code**, replace everything with the current `chatbot-local/worker.js`, **Deploy**.
   Upload the site too (next step), since `ask.html` changed with it.

Cost: ElevenLabs bills per character spoken. The Worker speaks at most 1,500 characters per
answer (`MAX_SPOKEN_CHARS`), skips code blocks, and only when a visitor ticks the box.
To turn the voice off, delete the two ElevenLabs secrets; the chat keeps working.

Local testing (`server.ps1`) is unchanged: it does not stream, and uses the XTTS voice in
`chatbot-local/voice` if that is running. The ElevenLabs voice only runs on the live Worker.

## 5. Upload the site

Run `make-upload.ps1` and upload `..\daverosenman-site-upload` as usual. It now includes
`ask.html` and never includes `chatbot-local/`. Then visit https://daverosenman.com/ask.html.

`ask.html` is not in the navbar yet, so only people with the link will find it.

## Undo

- **Stop the chatbot instantly:** Cloudflare -> ask-dave Worker -> Settings -> Domains & Routes -> disable the workers.dev
  address. The page stays but stops answering. Or delete the whole `ask-dave` Worker.
- **Kill the key:** Claude Console -> Keys -> delete it.
- **Kill the voice:** ElevenLabs -> API Keys -> delete the key (and delete the cloned voice if you want it gone).
- **Undo the site upload:** Pages project -> Deployments -> previous deployment -> ... -> Rollback.
- **Undo a commit:** GitHub Desktop -> History -> right-click the commit -> Revert changes in commit.
