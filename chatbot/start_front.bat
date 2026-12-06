@echo off
cd /d "%~dp0front"
"..\servers\.venv\Scripts\python.exe" -m http.server 5500 --bind 127.0.0.1
pause
