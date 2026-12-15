@echo off
setlocal
cd /d "%~dp0" || exit /b 1
docker compose up --build --wait --wait-timeout 300
if errorlevel 1 (
  echo Start Docker Desktop and check port 8080 before retrying.
  pause
  exit /b 1
)
start "" http://localhost:8080
