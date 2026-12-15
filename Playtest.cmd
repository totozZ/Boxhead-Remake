@echo off
setlocal
cd /d "%~dp0"
call npm.cmd run playtest
if errorlevel 1 pause
