@echo off
REM ============================================================
REM  Sidebar CMS: Refund > refund  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Refund (Ajukan Refund): daftar ^& kartu ringkasan, filter, validasi ajukan,
REM  booking/pengajuan yang tidak ada, keamanan. TIDAK membuat pengajuan refund (butuh booking lunas).
REM  Test layar menu ini: jalankan-refund.bat
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API REFUND...
call npx playwright test --project=api "API.refund" -g "RFA-"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-refund-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
