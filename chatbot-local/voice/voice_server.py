"""Ask Dave's local voice: speaks answers in Dave's cloned voice with XTTS-v2.

Local only. XTTS-v2's license (Coqui Public Model License) is non-commercial,
so this never goes on the live site; ask.html falls back to the browser voice there.

Run from the site folder (chatbot-local\\start-ask-dave.ps1 does this for you):
    %USERPROFILE%\\askdave-voice\\venv\\Scripts\\python.exe chatbot-local\\voice\\voice_server.py
Then POST {"text": "..."} to http://localhost:8788/speak and get back a WAV.
"""
import io
import json
import re
import sys
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import torch
from TTS.api import TTS

HERE = Path(__file__).resolve().parent
SAMPLE = HERE / "sample.wav"          # Dave's recording (git-ignored)
PORT = 8788
ALLOWED_ORIGIN = "http://localhost:8787"
MAX_CHARS = 1500                      # CPU synthesis is slow; cap what gets spoken

if not SAMPLE.exists():
    sys.exit(f"Missing {SAMPLE}. Record yourself and save it there first.")

import torchaudio.functional as AF
import TTS.tts.models.xtts as xtts_module


def load_wav_without_torchcodec(path, sampling_rate):
    """Read the 16-bit mono WAV ourselves. Windows Application Control blocks
    torchcodec's DLL on this laptop, and torchaudio.load needs it."""
    with wave.open(str(path), "rb") as w:
        sr, n, ch = w.getframerate(), w.getnframes(), w.getnchannels()
        data = np.frombuffer(w.readframes(n), dtype="<i2").astype(np.float32) / 32768
    audio = torch.from_numpy(data.reshape(-1, ch).mean(axis=1)).unsqueeze(0)
    if sr != sampling_rate:
        audio = AF.resample(audio, sr, sampling_rate)
    return audio.clip_(-1, 1)


xtts_module.load_audio = load_wav_without_torchcodec

print("Loading XTTS-v2 (first run downloads ~1.9 GB)...", flush=True)
torch.set_num_threads(max(1, torch.get_num_threads()))
model = TTS("tts_models/multilingual/multi-dataset/xtts_v2").synthesizer.tts_model
print("Learning Dave's voice from sample.wav...", flush=True)
gpt_latent, speaker_emb = model.get_conditioning_latents(audio_path=[str(SAMPLE)])
SR = 24000


def speakable(text: str) -> str:
    """Strip markdown and code so the voice reads prose, not syntax."""
    text = re.sub(r"```.*?```", " (code shown on screen) ", text, flags=re.S)
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"[*_#>]+", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:MAX_CHARS]


def chunks(text: str, limit: int = 220):
    """Split into sentence-sized pieces ourselves. XTTS's own splitter needs spaCy,
    whose native files Windows Application Control blocks on this laptop."""
    piece = ""
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        while len(sentence) > limit:                      # very long sentence: cut at a comma or space
            cut = max(sentence.rfind(",", 0, limit), sentence.rfind(" ", 0, limit), 1)
            yield sentence[:cut + 1].strip()
            sentence = sentence[cut + 1:]
        if piece and len(piece) + len(sentence) > limit:
            yield piece
            piece = ""
        piece = f"{piece} {sentence}".strip()
    if piece:
        yield piece


def synthesize(text: str) -> bytes:
    pause = np.zeros(int(SR * 0.25), dtype=np.float32)
    parts = []
    for piece in chunks(text):
        out = model.inference(piece, "en", gpt_latent, speaker_emb, enable_text_splitting=False)
        parts += [np.asarray(out["wav"], dtype=np.float32), pause]
    pcm = (np.clip(np.concatenate(parts), -1, 1) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        if self.path != "/speak":
            self.send_error(404)
            return
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            text = speakable(str(body.get("text", "")))
            if not text:
                raise ValueError("no text")
            t0 = time.time()
            audio = synthesize(text)
            print(f"Spoke {len(text)} chars in {time.time() - t0:.1f}s", flush=True)
        except Exception as e:  # report, keep serving
            print("Error:", e, flush=True)
            self.send_response(500)
            self._cors()
            self.end_headers()
            return
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(audio)))
        self.end_headers()
        self.wfile.write(audio)

    def log_message(self, *args):
        pass


print(f"Dave's voice ready on http://localhost:{PORT}/speak", flush=True)
ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
