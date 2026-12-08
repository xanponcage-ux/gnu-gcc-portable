@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js must be on PATH. Run this file from Windows Command Prompt.
  exit /b 1
)
node "%~dp0transfer\apply-office.cjs" %*
exit /b %errorlevel%
