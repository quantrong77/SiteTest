<#
.SYNOPSIS
  OCR biên bản scan (PDF) bằng MinerU chạy trên máy này, tạo tệp <tên>.mineru.json cạnh PDF cho trang "Nhập BBTN cũ".
.DESCRIPTION
  Không gửi tài liệu ra ngoài: chỉ chạy mineru-kit trên máy, không dùng --remote / --remote-url.
  PDF đã có tệp kèm đúng mã băm thì bỏ qua (dùng -Force để chạy lại). Tệp kèm chứa số liệu thật: không đưa lên Git.
.EXAMPLE
  .\tools\ocr-mineru.ps1 "D:\BBTN\AT1.pdf"
.EXAMPLE
  .\tools\ocr-mineru.ps1 "D:\BBTN" -Force
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true, Position = 0)][string]$Path,
  [string]$MineruKit = 'D:\MinerU\venv\Scripts\mineru-kit.exe',
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path -LiteralPath $MineruKit)) {
  Write-Host "Không thấy MinerU tại: $MineruKit" -ForegroundColor Red
  Write-Host 'Cài theo docs/HUONG_DAN_SU_DUNG.md (mục BBTN scan), hoặc chỉ đường dẫn bằng -MineruKit.'
  exit 2
}
if (-not (Test-Path -LiteralPath $Path)) { Write-Host "Không thấy tệp hoặc thư mục: $Path" -ForegroundColor Red; exit 2 }

$item = Get-Item -LiteralPath $Path
if ($item.PSIsContainer) { $pdfs = @(Get-ChildItem -LiteralPath $item.FullName -Recurse -File | Where-Object { $_.Extension -ieq '.pdf' } | Sort-Object FullName) }
elseif ($item.Extension -ieq '.pdf') { $pdfs = @($item) }
else { Write-Host 'Chỉ nhận tệp .pdf hoặc thư mục có tệp .pdf.' -ForegroundColor Red; exit 2 }
if (-not $pdfs.Count) { Write-Host 'Thư mục không có tệp .pdf nào.'; exit 0 }

$env:PYTHONUTF8 = '1'
$env:MINERU_TELEMETRY_DISABLED = '1'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('sitetest-mineru-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$done = 0; $skipped = 0; $failed = @(); $n = 0

function Get-SidecarHash([string]$file) {
  # mã băm nằm ở đầu tệp: chỉ đọc phần đầu, không nạp cả kết quả OCR
  $sr = New-Object IO.StreamReader($file, $utf8)
  try { $buf = New-Object char[] 4096; $len = $sr.Read($buf, 0, 4096) } finally { $sr.Close() }
  $m = [regex]::Match((New-Object string($buf, 0, $len)), '"sha256"\s*:\s*"([0-9a-fA-F]{64})"')
  if ($m.Success) { return $m.Groups[1].Value.ToLower() }
  return ''
}

try {
  foreach ($pdf in $pdfs) {
    $n++
    $out = [IO.Path]::ChangeExtension($pdf.FullName, $null).TrimEnd('.') + '.mineru.json'
    try {
      $sha = (Get-FileHash -LiteralPath $pdf.FullName -Algorithm SHA256).Hash.ToLower()
      if (-not $Force -and (Test-Path -LiteralPath $out) -and (Get-SidecarHash $out) -eq $sha) {
        Write-Host "[$n/$($pdfs.Count)] Bỏ qua (đã OCR): $($pdf.Name)"; $skipped++; continue
      }
      Write-Host "[$n/$($pdfs.Count)] Đang OCR: $($pdf.Name)"
      $sw = [Diagnostics.Stopwatch]::StartNew()
      # tên tạm không dấu: tránh lỗi mã ký tự khi chuyển tên tệp tiếng Việt sang chương trình khác
      $in = Join-Path $tmp "in$n.pdf"; $mid = Join-Path $tmp "out$n.json"; $log = Join-Path $tmp "log$n.txt"
      Copy-Item -LiteralPath $pdf.FullName -Destination $in
      $p = Start-Process -FilePath $MineruKit -NoNewWindow -Wait -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.err" `
        -ArgumentList @('parse', "`"$in`"", '-o', "`"$mid`"", '--tier', 'standard', '--ocr-mode', 'ocr', '--format', 'middle_json')
      if ($p.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $mid)) {
        $tail = (@(Get-Content -LiteralPath "$log.err" -Tail 3 -Encoding UTF8) -join ' ') -replace '\x1b\[[0-9;]*m', '' -replace '^.*?(Error:)', '$1'
        throw "MinerU dừng với mã $($p.ExitCode). $tail"
      }
      $json = [IO.File]::ReadAllText($mid, $utf8).Trim()
      if ($json -notmatch '"schema"\s*:\s*"docvortex\.middle"') { throw 'Kết quả MinerU không đúng định dạng docvortex.middle (cần MinerU 4.5.7).' }
      $name = ConvertTo-Json -InputObject $pdf.Name -Compress
      # ghi qua tệp tạm rồi đổi tên: dừng giữa chừng không để lại tệp kèm hỏng
      $part = "$out.tmp"
      [IO.File]::WriteAllText($part, "{`"format`":`"sitetest.mineru`",`"version`":1,`"source`":{`"name`":$name,`"sha256`":`"$sha`"},`"middle`":$json}", $utf8)
      Move-Item -LiteralPath $part -Destination $out -Force
      Write-Host ("    Xong sau {0:n0} giây" -f $sw.Elapsed.TotalSeconds) -ForegroundColor Green
      $done++
    } catch {
      Write-Host "    LỖI $($pdf.Name): $($_.Exception.Message)" -ForegroundColor Red
      $failed += $pdf.Name
    } finally {
      Get-ChildItem -LiteralPath $tmp -File | Remove-Item -Force
    }
  }
} finally { Remove-Item -LiteralPath $tmp -Recurse -Force }

Write-Host "Đã OCR $done, bỏ qua $skipped, lỗi $($failed.Count) / $($pdfs.Count) tệp PDF."
if ($failed.Count) { Write-Host ('Tệp lỗi: ' + ($failed -join '; ')) -ForegroundColor Red; exit 1 }
