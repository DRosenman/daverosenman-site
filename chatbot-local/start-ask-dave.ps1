# One click: starts Ask Dave locally WITH Dave's cloned voice.
# Opens two windows (chat server + voice server), then the browser.
#   powershell -ExecutionPolicy Bypass -File .\chatbot-local\start-ask-dave.ps1
# Tick "Read answers aloud" on the page. The first answer waits for the voice model to load.
$here = $PSScriptRoot
Start-Process powershell -ArgumentList '-NoExit','-ExecutionPolicy','Bypass','-File',"$here\server.ps1" -WorkingDirectory (Split-Path $here -Parent)
Start-Process powershell -ArgumentList '-NoExit','-ExecutionPolicy','Bypass','-File',"$here\voice\start-voice.ps1" -WorkingDirectory (Split-Path $here -Parent)
Start-Sleep -Seconds 3
Start-Process 'http://localhost:8787/ask.html'
