@echo off
cd /d "%~dp0.."
echo Building StayInTop...
call npm run build
if errorlevel 1 (
  echo [FAILED] Check the errors above.
  pause
  exit /b 1
)
echo [DONE] The site is ready in dist.
echo Preview with "npm run serve" at http://127.0.0.1:8080/
pause
