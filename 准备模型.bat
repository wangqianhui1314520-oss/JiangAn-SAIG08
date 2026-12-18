@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title JiangAn 08 - Model Setup
if not exist "runtime\python.exe" (
  echo Please extract the entire Windows portable package first.
  pause
  exit /b 1
)
"runtime\python.exe" -X utf8 -s -B tools\fetch_models.py %*
set "rc=%ERRORLEVEL%"
if /I not "%~1"=="--check" pause
exit /b %rc%
