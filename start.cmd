@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title JiangAn 08 v2 - Dual Review
set "PYTHONNOUSERSITE=1"
set "PYTHONDONTWRITEBYTECODE=1"
if not exist "runtime\python.exe" (
  echo Extract the v2 offline package first. The v1 runtime is not compatible.
  pause
  exit /b 1
)
if not exist "models\Qwen3VL-4B-Instruct-Q4_K_M.gguf" goto needsmodels
if not exist "models\mmproj-Qwen3VL-4B-Instruct-F16.gguf" goto needsmodels
if not exist "models\grounding-dino-tiny\model.onnx" goto needsmodels
if not exist "models\grounding-dino-tiny\vocab.txt" goto needsmodels
"runtime\python.exe" -X utf8 -s -B app\server.py %*
set "rc=%ERRORLEVEL%"
if not "%rc%"=="0" pause
exit /b %rc%

:needsmodels
echo 请核对离线包完整性后再启动工作台。
echo 如已备有完整离线包，请确认解压了整个 models 文件夹。
pause
exit /b 2
