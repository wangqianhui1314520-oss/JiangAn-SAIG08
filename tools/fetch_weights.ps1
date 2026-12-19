# 江岸 · 08 —— 从 GitHub Releases 补全 3 个超出 GitHub 单文件 100 MiB 限制的本地模型权重
# 权重（Qwen3-VL-4B-Instruct GGUF / mmproj / Grounding-DINO-tiny）与 Shixun09-SAIG v1.0.0 Release 资产逐字节一致（SHA-256 相同）。
# 用法：双击 补全模型权重.cmd，或 powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch_weights.ps1
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root
$Base = 'https://github.com/wangqianhui1314520-oss/Shixun09-SAIG/releases/download/v1.0.0'

$Singles = @(
    @{ Path = 'models\mmproj-Qwen3VL-4B-Instruct-F16.gguf';     Asset = 'mmproj-Qwen3VL-4B-Instruct-F16.gguf';   Sha = '256f3a43bd4205ffef48d6b92715e1e70b5b0e9aef06522584967513a9985331' },
    @{ Path = 'models\grounding-dino-tiny\model.onnx';          Asset = 'grounding-dino-tiny-model.onnx';        Sha = '70bf2d3310d1ae73769c96a71e00cbf2861eb33a1f4d97d84a108a7bf02c03c9' }
)
$QwenPath  = 'models\Qwen3VL-4B-Instruct-Q4_K_M.gguf'
$QwenSha   = '66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a'
$QwenParts = @('Qwen3VL-4B-Instruct-Q4_K_M.gguf.part1', 'Qwen3VL-4B-Instruct-Q4_K_M.gguf.part2')

function Get-Sha256([string]$Path) {
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Test-File([string]$Path, [string]$Sha) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    try { return ((Get-Sha256 $Path) -eq $Sha) } catch { return $false }
}

function Get-Remote([string]$Url, [string]$OutFile) {
    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    if ($curl) {
        for ($attempt = 1; $attempt -le 3; $attempt++) {
            $a = @('-L', '--fail', '--retry', '3', '--retry-delay', '3', '--connect-timeout', '30', '-o', $OutFile)
            if (Test-Path -LiteralPath $OutFile) { $a += @('-C', '-') }
            $a += $Url
            & $curl.Source @a
            if ($LASTEXITCODE -eq 0) { return }
            if ($LASTEXITCODE -eq 33) { Remove-Item -LiteralPath $OutFile -Force -ErrorAction SilentlyContinue }
            Write-Host ("  第 $attempt 次下载未完成 (curl exit $LASTEXITCODE)，重试…")
            Start-Sleep -Seconds 2
        }
        throw "下载失败：$Url"
    }
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $OutFile
}

$failed = 0
foreach ($f in $Singles) {
    $target = Join-Path $Root $f.Path
    if (Test-File $target $f.Sha) { Write-Host ("已存在且校验通过：" + $f.Path); continue }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force }
    $tmp = "$target.part"
    Write-Host ("下载 " + $f.Asset + " → " + $f.Path)
    try {
        Get-Remote "$Base/$($f.Asset)" $tmp
        if (-not (Test-File $tmp $f.Sha)) { throw "SHA-256 校验不一致" }
        Move-Item -LiteralPath $tmp -Destination $target -Force
        Write-Host "  完成，校验通过。"
    } catch {
        Write-Host ("  失败：" + $_.Exception.Message)
        $failed++
    }
}

$qwen = Join-Path $Root $QwenPath
if (Test-File $qwen $QwenSha) {
    Write-Host ("已存在且校验通过：" + $QwenPath)
} else {
    $ok = $true
    $parts = @()
    foreach ($name in $QwenParts) {
        $p = Join-Path (Split-Path -Parent $qwen) $name
        $parts += $p
        Write-Host ("下载 " + $name)
        try { Get-Remote "$Base/$name" $p } catch { Write-Host ("  失败：" + $_.Exception.Message); $ok = $false }
    }
    if ($ok) {
        Write-Host "合并分卷并校验…"
        $out = "$qwen.merge"
        $fs = [System.IO.File]::Open($out, [System.IO.FileMode]::Create)
        foreach ($p in $parts) {
            $in = [System.IO.File]::OpenRead($p)
            $in.CopyTo($fs, 8MB)
            $in.Close()
        }
        $fs.Close()
        if (Test-File $out $QwenSha) {
            if (Test-Path -LiteralPath $qwen) { Remove-Item -LiteralPath $qwen -Force }
            Move-Item -LiteralPath $out -Destination $qwen -Force
            foreach ($p in $parts) { Remove-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }
            Write-Host "  完成，校验通过。"
        } else {
            Remove-Item -LiteralPath $out -Force -ErrorAction SilentlyContinue
            Write-Host "  合并后 SHA-256 不一致。"
            $failed++
        }
    } else { $failed++ }
}

if ($failed) { Write-Host "有 $failed 项未补齐，请检查网络后重试。"; exit 1 }
Write-Host "全部模型权重已就绪，可双击 一键启动.bat 离线运行。"