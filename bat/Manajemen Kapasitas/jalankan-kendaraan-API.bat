@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > kendaraan  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Kendaraan (darat, travel/shuttle): langsung ke server tanpa membuka layar.
REM   Baca ^& filter ^& cari, data Kendaraan vs data Kapal, detail = daftar, pilihan Penjadwalan,
REM   keamanan, validasi server, siklus kendaraan uji QAKD (Nonaktif; ubah, sembunyikan,
REM   aktif sebentar, hapus), tipe kendaraan uji. Data asli hanya dibaca. Data uji dihapus lagi.
REM  Test layar menu ini: jalankan-kendaraan.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KENDARAAN...
call npx playwright test --project=api "API.kendaraan"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kendaraan-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
