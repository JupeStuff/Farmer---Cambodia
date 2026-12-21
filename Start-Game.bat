@echo off
title Kampong Harvest — JUPE STUDIO
echo Starting Kampong Harvest local multiplayer server...
cd /d "%~dp0"
start "Kampong Harvest Server" cmd /k "node server/server.js"
timeout /t 2 >nul
start "" "http://localhost:3000"
exit
