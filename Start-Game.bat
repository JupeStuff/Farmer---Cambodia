@echo off
title Jomka — Local Multiplayer Server
echo Starting Jomka v3 local multiplayer server...
cd /d "%~dp0"
start "Jomka Server" cmd /k "node server/server.js"
timeout /t 2 >nul
start "" "http://localhost:3000"
exit
