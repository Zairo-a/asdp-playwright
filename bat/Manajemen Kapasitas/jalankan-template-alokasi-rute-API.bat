@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > template-alokasi-rute  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Template Alokasi Rute: langsung ke server tanpa membuka layar.
REM   Baca (Retail = 100 - Mitra - Korporasi, kelas/golongan ada di master) untuk AMR-KPN,
REM   LMB-PGA, PGA-LMB; keamanan; validasi server saat simpan; simpan template rute uji AMR-KPN
REM   dan dampaknya ke keberangkatan uji (tanpa override ikut, dengan override tetap).
REM   Template AMR-KPN dikembalikan persis seperti awal. Rute LMB-PGA hanya dibaca.
REM  Test layar menu ini: jalankan-template-alokasi-rute.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API TEMPLATE ALOKASI RUTE...
call npx playwright test --project=api "API.template-alokasi-rute"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-template-alokasi-rute-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
