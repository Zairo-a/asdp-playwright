@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > jenis-kapal  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Jenis Kapal: langsung ke server tanpa membuka layar.
REM   Baca ^& filter ^& cari, kewajaran data (jenis muatan, nama, kode), "Dipakai N kapal",
REM   kecocokan kapal dengan jenis muatannya, pilihan jenis di form Kapal, keamanan,
REM   validasi server, siklus jenis uji QAJK (ubah, aktif/nonaktif, hapus), hapus jenis
REM   yang dipakai kapal uji QAJKP. Data asli hanya dibaca. Data uji dihapus lagi.
REM  Test layar menu ini: jalankan-jenis-kapal.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API JENIS KAPAL...
call npx playwright test --project=api "API.jenis-kapal"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-jenis-kapal-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
