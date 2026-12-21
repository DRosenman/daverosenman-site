# narrate.ps1: speaks narration.md in Dave's ElevenLabs voice, one MP3 per scene, then
# writes timing.js (scene lengths that fit the audio) and narration.wav (the full track).
#
# Needs elevenlabs.txt in this folder (git ignores it): line 1 the API key, line 2 the Voice ID.
# A scene whose audio\NN.mp3 already exists is not spoken again: delete the file to redo it.
#   powershell -ExecutionPolicy Bypass -File .\narrate.ps1
# -Speed slows or quickens the voice (ElevenLabs allows 0.7 to 1.2). -Only N speaks just scene N.
param([string]$Model = 'eleven_multilingual_v2', [double]$Lead = 0.8, [double]$Tail = 1.8, [double]$Speed = 0.76, [int]$Only = 0)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$here = $PSScriptRoot
$cfg = Join-Path $here 'elevenlabs.txt'
if (-not (Test-Path $cfg)) { throw 'Create elevenlabs.txt: line 1 the API key, line 2 the Voice ID.' }
$lines = @(Get-Content $cfg | ForEach-Object { $_.Trim() } | Where-Object { $_ })
if ($lines.Count -lt 2) { throw 'elevenlabs.txt needs two lines: the API key, then the Voice ID.' }
$key = $lines[0]; $voice = $lines[1]

# The scenes: each "## N. title" heading in narration.md, then its paragraph.
$md = [IO.File]::ReadAllLines((Join-Path $here 'narration.md'), [Text.Encoding]::UTF8)
$says = @()
for ($i = 0; $i -lt $md.Count; $i++) {
  if ($md[$i] -match '^## \d+\. ') {
    $j = $i + 1; while ($j -lt $md.Count -and -not $md[$j].Trim()) { $j++ }
    $says += $md[$j].Trim()
  }
}
"$($says.Count) scenes, $(($says | ForEach-Object { $_.Length } | Measure-Object -Sum).Sum) characters."

$audio = Join-Path $here 'audio'
New-Item -ItemType Directory -Force -Path $audio | Out-Null
$utf8 = New-Object Text.UTF8Encoding($false)
for ($i = 0; $i -lt $says.Count; $i++) {
  $out = Join-Path $audio ('{0:d2}.mp3' -f ($i + 1))
  if ((Test-Path $out) -or ($Only -and $Only -ne $i + 1)) { continue }
  $body = @{ text = $says[$i]; model_id = $Model; voice_settings = @{ speed = $Speed } }
  if ($i -gt 0) { $body.previous_text = $says[$i - 1] }                 # keeps the delivery
  if ($i -lt $says.Count - 1) { $body.next_text = $says[$i + 1] }       # consistent across scenes
  $bytes = $utf8.GetBytes(($body | ConvertTo-Json -Compress))
  Invoke-WebRequest -UseBasicParsing -Method Post -OutFile $out -Body $bytes `
    -Uri "https://api.elevenlabs.io/v1/text-to-speech/$voice`?output_format=mp3_44100_128" `
    -Headers @{ 'xi-api-key' = $key } -ContentType 'application/json'
  "spoke scene $($i + 1)"
}

if ($Only) { return }

# Scene length = pause + audio + pause, rounded up to a whole frame (30 fps).
$durs = @(); $inputs = @(); $filters = @(); $labels = ''
for ($i = 0; $i -lt $says.Count; $i++) {
  $f = Join-Path $audio ('{0:d2}.mp3' -f ($i + 1))
  $len = [double](& ffprobe -v error -show_entries format=duration -of csv=p=0 $f)
  $d = [Math]::Ceiling(($Lead + $len + $Tail) * 30) / 30
  $durs += $d
  $inputs += @('-i', $f)
  $ms = [int]($Lead * 1000)
  $filters += ('[{0}:a]aresample=48000,aformat=channel_layouts=mono,adelay={1}:all=1,apad=whole_dur={2},atrim=0:{2}[a{0}]' -f $i, $ms, $d.ToString('0.#####', [Globalization.CultureInfo]::InvariantCulture))
  $labels += "[a$i]"
}
$inv = [Globalization.CultureInfo]::InvariantCulture
[IO.File]::WriteAllText((Join-Path $here 'timing.js'),
  "// Written by narrate.ps1: seconds per scene, fitted to the narration audio.`nwindow.TIMING = [" +
  (($durs | ForEach-Object { $_.ToString('0.#####', $inv) }) -join ', ') + "];`n", $utf8)
$graph = ($filters -join ';') + ";$labels" + "concat=n=$($says.Count):v=0:a=1[out]"
& ffmpeg -y -hide_banner -loglevel error @inputs -filter_complex $graph -map '[out]' (Join-Path $here 'narration.wav')
if ($LASTEXITCODE) { throw 'ffmpeg failed building narration.wav' }
"Total {0:0.0} s. Wrote timing.js and narration.wav." -f (($durs | Measure-Object -Sum).Sum)
