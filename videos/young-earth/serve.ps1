# serve.ps1: local server for the star-distances video.
# Serves this folder (the preview page) and saves the frames the page posts while rendering.
#   powershell -ExecutionPolicy Bypass -File .\serve.ps1 [-Port 8765] [-Frames <folder>]
param([int]$Port = 8765, [string]$Frames = '')

$root = $PSScriptRoot
if (-not $Frames) { $Frames = Join-Path $env:TEMP 'star-distances-frames' }
New-Item -ItemType Directory -Force -Path $Frames | Out-Null

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
"Serving $root at http://localhost:$Port/ (frames go to $Frames)"

$types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.md' = 'text/plain; charset=utf-8' }
while ($listener.IsListening) {
  $c = $listener.GetContext(); $rq = $c.Request; $rs = $c.Response
  try {
    $p = $rq.Url.AbsolutePath
    if ($rq.HttpMethod -eq 'POST' -and $p -eq '/frame') {
      $f = Join-Path $Frames ('f_{0:d6}.jpg' -f [int]$rq.QueryString['n'])
      $fs = [IO.File]::Create($f); $rq.InputStream.CopyTo($fs); $fs.Close()
      $rs.StatusCode = 204
    } elseif ($rq.HttpMethod -eq 'POST' -and $p -eq '/script') {
      $sr = New-Object IO.StreamReader($rq.InputStream, [Text.Encoding]::UTF8)
      [IO.File]::WriteAllText((Join-Path $root 'narration.md'), $sr.ReadToEnd(), (New-Object Text.UTF8Encoding($false)))
      $rs.StatusCode = 204
    } else {
      if ($p -eq '/') { $p = '/index.html' }
      $f = Join-Path $root ([IO.Path]::GetFileName($p))   # flat folder: file name only
      if (Test-Path -LiteralPath $f -PathType Leaf) {
        $b = [IO.File]::ReadAllBytes($f)
        $t = $types[[IO.Path]::GetExtension($f)]; if ($t) { $rs.ContentType = $t }
        $rs.Headers['Cache-Control'] = 'no-store'
        $rs.ContentLength64 = $b.Length; $rs.OutputStream.Write($b, 0, $b.Length)
      } else { $rs.StatusCode = 404 }
    }
  } catch { try { $rs.StatusCode = 500 } catch {} }
  try { $rs.Close() } catch {}
}
