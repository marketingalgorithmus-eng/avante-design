@echo off
title Avante Lab
cd /d "%~dp0"
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:5180/dashboard"
node servidor\servidor.js
pause
