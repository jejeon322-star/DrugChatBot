@echo off
cd /d "%~dp0servers"
".venv\Scripts\python.exe" -X utf8 main.py
pause
