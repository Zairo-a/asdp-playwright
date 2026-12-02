@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > keberangkatan-alokasi  (TEST API)  -- dibuat 2 Des 2026
REM  Test API lama Keberangkatan ^& Alokasi (cms/capacity/departures): daftar, detail, rumus,
REM   konsistensi, transaksi, tanggal jauh, simpan alokasi pax/kendaraan/saluran (+ reset).
REM   Test simpan hanya memakai keberangkatan uji khusus dan dikembalikan lagi.
REM  Test layar menu ini: jalankan-keberangkatan-alokasi.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KEBERANGKATAN ^& ALOKASI...
call npx playwright test --project=api "capacity\.spec" capacity-alokasi capacity-departures capacity-detail capacity-konsisten capacity-rumus capacity-simpan capacity-tanggal-jauh capacity-transaksi

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-keberangkatan-alokasi-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
