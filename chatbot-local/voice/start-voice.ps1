# Starts Dave's local cloned voice for Ask Dave (http://localhost:8788/speak).
# Run from the site folder, in its own PowerShell window, next to server.ps1:
#   powershell -ExecutionPolicy Bypass -File .\chatbot-local\voice\start-voice.ps1
# Then open http://localhost:8787/ask.html and tick "Read answers aloud".
#
# One-time setup (already done on Dave's laptop): a Python virtual environment at
# %USERPROFILE%\askdave-voice\venv with torch (CPU) and coqui-tts installed, and the
# recording converted to chatbot-local\voice\sample.wav (git ignores it).
# XTTS-v2 is under the Coqui Public Model License: non-commercial, local use only.
$ErrorActionPreference = 'Stop'
$env:COQUI_TOS_AGREED = '1'                                  # Dave accepted the CPML on 2026-12-14
$env:TTS_HOME = "$env:USERPROFILE\askdave-voice\models"      # model download (~1.9 GB) lives here
$py = "$env:USERPROFILE\askdave-voice\venv\Scripts\python.exe"
& $py "$PSScriptRoot\voice_server.py"
