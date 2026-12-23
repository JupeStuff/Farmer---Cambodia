@echo off
title Jomka — Godot 4.8 Editor
echo Opening Jomka in Godot 4.8...
set GODOT_EXE=
for /f "delims=" %%i in ('where godot 2^>nul') do set GODOT_EXE=%%i
if "%GODOT_EXE%"=="" (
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
