@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title JiangAn 08 - Local Review
set "PYTHONNOUSERSITE=1"
set "PYTHONDONTWRITEBYTECODE=1"
if not exist "runtime\python.exe" (
  echo Download the Windows x64 ZIP from GitHub Releases first.
  echo https://github.com/wangqianhui1314520-oss/JiangAn-SAIG08/releases/latest
  pause
  exit /b 1
)
if not exist "models\Qwen3VL-4B-Instruct-Q4_K_M.gguf" goto needsmodels
if not exist "models\mmproj-Qwen3VL-4B-Instruct-F16.gguf" goto needsmodels
"runtime\python.exe" -X utf8 -s -B app\server.py --cpu %*
set "rc=%ERRORLEVEL%"
if not "%rc%"=="0" pause
exit /b %rc%

:needsmodels
echo 请先运行同目录的“准备模型.bat”，校验完成后再启动工作台。
echo 如已备有完整离线包，请确认解压了整个 models 文件夹。
pause
exit /b 2
