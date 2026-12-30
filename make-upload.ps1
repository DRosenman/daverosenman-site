# make-upload.ps1: builds ..\daverosenman-site-upload, a copy of only this site's own
# files, ready to drag into Cloudflare. Upload that folder, never this repo folder:
# the repo folder also holds .git, editor settings and non-site sources (chatbot-local/,
# videos/), and Cloudflare would publish all of it.
#
# Run from PowerShell in this folder:
#   powershell -ExecutionPolicy Bypass -File .\make-upload.ps1

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$repo = $PSScriptRoot
if (-not $repo) { throw 'Run this as a script: powershell -File .\make-upload.ps1' }
$dest = Join-Path (Split-Path $repo -Parent) 'daverosenman-site-upload'

# Files git tracks, plus new files not committed yet, minus ignored files, dot-folders (.git, .Rproj.user) and files that aren't the website.
$skip  = @('CLAUDE.md', 'CNAME', 'make-upload.ps1')
# Physics for Voters, Part 1 is "Coming soon" on the site, so its PDF and EPUB stay out of the
# upload and off the live site. Delete the next line when the book is released.
$skip += 'physics-for-voters-part-1-energy.pdf', 'physics-for-voters-part-1-energy.epub'
$files = git -C $repo -c core.quotepath=false ls-files --cached --others --exclude-standard |
  Where-Object { $_ -notmatch '(^|/)\.' -and $skip -notcontains $_ } |
  Where-Object { $_ -notlike 'chatbot-local/*' } |   # Ask Dave Worker source + local test server
  Where-Object { $_ -notlike 'videos/*' } |          # YouTube video sources, not site pages
  Where-Object { $_ -notlike 'resume/*' } |          # job-search resume, not a site page
  Sort-Object -Unique

if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
$copied = 0
foreach ($f in $files) {
  $src = Join-Path $repo $f
  if (-not (Test-Path -LiteralPath $src)) { continue }   # deleted but not committed yet
  $out = Join-Path $dest $f
  New-Item -ItemType Directory -Force -Path (Split-Path $out -Parent) | Out-Null
  Copy-Item -LiteralPath $src -Destination $out
  $copied++
}
"Copied $copied files to $dest. Upload that folder to Cloudflare."
