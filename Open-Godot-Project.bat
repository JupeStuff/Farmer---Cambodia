@echo off
title Kampong Harvest — Godot 4 Editor (JUPE STUDIO)
echo Opening Kampong Harvest in Godot 4...
set GODOT_EXE=
for /f "delims=" %%i in ('where godot 2^>nul') do set GODOT_EXE=%%i
if "%GODOT_EXE%"=="" (
  echo Checking WinGet Godot package folder...
  for /r "%LOCALAPPDATA%\Microsoft\WinGet\Packages" %%f in (Godot_v4*.exe) do (
    echo %%f | findstr /i "console" >nul || set GODOT_EXE=%%f
  )
)
if "%GODOT_EXE%"=="" (
  echo Godot 4 not found on PATH yet. Please restart terminal or run: winget install GodotEngine.GodotEngine
  pause
  exit /b 1
)
start "" "%GODOT_EXE%" --editor --path "%~dp0godot"
exit
