# Local test server for Ask Dave (ask.html). Stands in for the Cloudflare Worker
# (worker.js) on this computer, using the same persona, model and /api/chat contract.
# Put your key alone in chatbot-local\key.txt (git ignores it), then run from the site folder:
#   powershell -ExecutionPolicy Bypass -File .\chatbot-local\server.ps1
# and open http://localhost:8787/ask.html
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$here = $PSScriptRoot
$root = Split-Path $here -Parent
$key  = $env:ANTHROPIC_API_KEY
if (-not $key -and (Test-Path "$here\key.txt")) { $key = (Get-Content "$here\key.txt" -Raw).Trim() }
if (-not $key) { throw 'Set ANTHROPIC_API_KEY or create chatbot-local\key.txt' }
$worker = [IO.File]::ReadAllText("$here\worker.js", [Text.Encoding]::UTF8)
$persona = [regex]::Match($worker, '(?s)const PERSONA = `(.*?)`;').Groups[1].Value.Trim()
if (-not $persona) { throw "Could not read PERSONA from worker.js" }

$types = @{ '.html'='text/html'; '.css'='text/css'; '.js'='text/javascript'; '.svg'='image/svg+xml';
            '.png'='image/png'; '.jpg'='image/jpeg'; '.json'='application/json' }
$l = [Net.HttpListener]::new()
$l.Prefixes.Add('http://localhost:8787/')   # localhost only
$l.Start()
"Ask Dave running: http://localhost:8787/ask.html  (Ctrl+C to stop)"

function Send($ctx, [byte[]]$bytes, $type, $code = 200) {
  $ctx.Response.StatusCode = $code; $ctx.Response.ContentType = $type
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length); $ctx.Response.Close()
}

while ($l.IsListening) {
  $ctx = $l.GetContext(); $req = $ctx.Request
  try {
    if ($req.HttpMethod -eq 'POST' -and $req.Url.AbsolutePath -eq '/api/chat') {
      $in = ([IO.StreamReader]::new($req.InputStream, [Text.Encoding]::UTF8)).ReadToEnd() | ConvertFrom-Json
      $msgs = @($in.messages | Select-Object -Last 20 | ForEach-Object { @{ role = $_.role; content = [string]$_.content } })
      $body = @{
        model = 'claude-opus-5-5'; max_tokens = 8000
        output_config = @{ effort = 'medium' }
        fallbacks = 'default'
        system = $persona; messages = $msgs
      } | ConvertTo-Json -Depth 10
      $w = Invoke-WebRequest -UseBasicParsing -TimeoutSec 180 -Uri 'https://api.anthropic.com/v1/messages' -Method Post `
        -Headers @{ 'x-api-key' = $key; 'anthropic-version' = '2023-06-01'; 'anthropic-beta' = 'server-side-fallback-2026-07-01' } `
        -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
      $r = [Text.Encoding]::UTF8.GetString($w.RawContentStream.ToArray()) | ConvertFrom-Json
      $text = if ($r.stop_reason -eq 'refusal') { "Let's try a different question!" } else {
        ($r.content | Where-Object type -eq 'text' | ForEach-Object text) -join "`n" }
      Send $ctx ([Text.Encoding]::UTF8.GetBytes((@{ reply = $text } | ConvertTo-Json))) 'application/json; charset=utf-8'
    } else {
      $p = [Uri]::UnescapeDataString($req.Url.AbsolutePath.TrimStart('/')); if (-not $p) { $p = 'index.html' }
      $f = [IO.Path]::GetFullPath((Join-Path $root $p))
      if ($f.StartsWith($root) -and (Test-Path $f -PathType Leaf)) {
        $t = $types[[IO.Path]::GetExtension($f)]; if (-not $t) { $t = 'application/octet-stream' }
        Send $ctx ([IO.File]::ReadAllBytes($f)) $t
      } else { Send $ctx ([Text.Encoding]::UTF8.GetBytes('Not found')) 'text/plain' 404 }
    }
  } catch {
    Write-Warning $_
    $msg = "Server error: $($_.Exception.Message) $($_.ErrorDetails.Message)"
    Send $ctx ([Text.Encoding]::UTF8.GetBytes((@{ reply = $msg } | ConvertTo-Json))) 'application/json' 500
  }
}
