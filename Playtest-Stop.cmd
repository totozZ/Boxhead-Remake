@echo off
setlocal
cd /d "%~dp0"
if exist ".local" echo stop>".local\stop-online"
