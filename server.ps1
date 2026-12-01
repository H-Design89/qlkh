param(
    [int]$Port = 8080
)

$Root = $PSScriptRoot
$MimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.ico'  = 'image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try {
    $listener.Start()
} catch {
    Write-Host "Khong the mo cong $Port. Thu dong ung dung dang chiem cong nay hoac doi cong." -ForegroundColor Red
    exit 1
}

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  H-Design QLKH dang chay tai: http://localhost:$Port" -ForegroundColor Green
Write-Host "  Giu cua so nay mo khi su dung. Nhan Ctrl+C de tat." -ForegroundColor Yellow
Write-Host "====================================================" -ForegroundColor Cyan

Start-Process "http://localhost:$Port/"

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $reqPath = $context.Request.Url.LocalPath
        if ($reqPath -eq '/' -or [string]::IsNullOrWhiteSpace($reqPath)) {
            $reqPath = '/index.html'
        }
        $safePath = $reqPath.TrimStart('/') -replace '/', '\'
        $filePath = Join-Path $Root $safePath

        if ((Test-Path $filePath -PathType Leaf) -and ([System.IO.Path]::GetFullPath($filePath).StartsWith([System.IO.Path]::GetFullPath($Root)))) {
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            $contentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { 'application/octet-stream' }
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            $context.Response.ContentType = $contentType
            $context.Response.Headers.Add("Cache-Control", "no-cache, no-store, must-revalidate")
            $context.Response.ContentLength64 = $bytes.Length
            $context.Response.StatusCode = 200
            $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $context.Response.StatusCode = 404
            $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $context.Response.OutputStream.Write($msg, 0, $msg.Length)
        }
        $context.Response.OutputStream.Close()
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
