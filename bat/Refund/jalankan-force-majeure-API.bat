@echo off
REM ============================================================
REM  Sidebar CMS: Refund > force-majeure  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Force Majeure: riwayat ^& filter, daftar keberangkatan ^& tiket, validasi tandai,
REM  keberangkatan/tiket yang tidak ada, keamanan. TIDAK menandai tiket.
REM  Test layar menu ini: jalankan-force-majeure.bat
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API FORCE MAJEURE...
call npx playwright test --project=api "API.refund" -g "FMA-"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-force-majeure-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
