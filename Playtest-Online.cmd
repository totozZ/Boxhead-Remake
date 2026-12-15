@echo off
setlocal
cd /d "%~dp0"
call npm.cmd run playtest -- --public
if errorlevel 1 pause
