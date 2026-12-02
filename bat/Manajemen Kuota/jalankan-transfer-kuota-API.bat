@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kuota > transfer-kuota  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Transfer Kuota: HANYA BACA + PERIKSA KEBIJAKAN + KEAMANAN (menunggu perbaikan engineer).
REM   Tidak ada transfer yang diajukan / disetujui / dibatalkan.
REM  Test layar menu ini: jalankan-transfer-kuota.bat
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API TRANSFER KUOTA...
call npx playwright test --project=api "API.transfer-kuota"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-transfer-kuota-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
