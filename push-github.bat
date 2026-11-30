@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================
echo   Dang day code H-Design QLKH len GitHub...
echo   Neu hien cua so dang nhap GitHub, hay bam Sign in!
echo ====================================================
git add .gitignore index.html styles.css db.js app.js google-sheet-code.gs server.ps1 start.bat
git diff --cached --quiet || git commit -m "Update H-Design QLKH"
git push -u origin main
echo.
if %errorlevel%==0 (
    echo [THANH CONG] Da day len https://github.com/H-Design89/qlkh
) else (
    echo [LOI] Khong the day len GitHub. Hay kiem tra dang nhap va thu lai.
)
pause
