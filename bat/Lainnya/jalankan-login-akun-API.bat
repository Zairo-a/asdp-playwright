@echo off
REM ============================================================
REM  Sidebar CMS: Lainnya > login-akun  (TEST API)  -- dibuat 2 Des 2026
REM  Test API lama login CMS (auth/login, skenario gagal), profil, smoke,
REM   dan login web Ferizy (lookup / login-password, negatif). Hanya membaca.
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API LOGIN ^& AKUN...
call npx playwright test --project=api "tests.login\.spec" login-skenario profile smoke web-login

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-login-akun-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
