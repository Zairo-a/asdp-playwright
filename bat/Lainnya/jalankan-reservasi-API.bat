@echo off
REM ============================================================
REM  Sidebar CMS: Lainnya > reservasi  (TEST API)  -- dibuat 2 Des 2026
REM  Test API lama data reservasi CMS: pelabuhan asal (outlet-pickup), tujuan (outlet-dropoff),
REM   jadwal dan detail jadwal. Hanya membaca.
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API RESERVASI...
call npx playwright test --project=api "tests.outlet\.spec" dropoff "tests.jadwal\.spec" jadwal-detail

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-reservasi-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
