# Star Battle - tiny dependency-free static file server (Windows PowerShell).
# Usage:   powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 [-Port 8080]
# Then open http://localhost:8080  (on a phone, open http://<this-pc-ip>:8080
#   - binding to all interfaces requires running this script as Administrator).
param([int]$Port = 8080)

$root = (Resolve-Path $PSScriptRoot).Path
$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.png'  = 'image/png'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.txt'  = 'text/plain; charset=utf-8'
  '.md'   = 'text/plain; charset=utf-8'
}

$listener = New-Object System.Net.HttpListener
$prefixAll = "http://+:$Port/"
$prefixLocal = "http://localhost:$Port/"
try {
  $listener.Prefixes.Add($prefixAll)
  $listener.Start()
  Write-Output ("Serving {0} on http://localhost:{1} (all interfaces)" -f $root, $Port)
} catch {
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add($prefixLocal)
  $listener.Start()
  Write-Output ("Serving {0} on {1} (localhost only; run as Administrator for LAN access)" -f $root, $prefixLocal)
}

Write-Output "Press Ctrl+C to stop."
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
      $rel = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
      $path = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
      $rootPrefix = $root.TrimEnd('\') + '\'
      if (-not $path.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and $path -ne $root) {
        $ctx.Response.StatusCode = 403
        $ctx.Response.Close()
        continue
      }
      if ([System.IO.Directory]::Exists($path)) { $path = Join-Path $path 'index.html' }
      if (-not [System.IO.File]::Exists($path)) {
        $ctx.Response.StatusCode = 404
        $bytes = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
        $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
        $ctx.Response.ContentType = $type
        $ctx.Response.Headers['Cache-Control'] = 'no-cache'
        $data = [System.IO.File]::ReadAllBytes($path)
        $ctx.Response.ContentLength64 = $data.Length
        $ctx.Response.OutputStream.Write($data, 0, $data.Length)
      }
    } catch {
      $ctx.Response.StatusCode = 500
    } finally {
      $ctx.Response.Close()
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
