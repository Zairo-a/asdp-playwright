@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > kategori-barang-hewan  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Kategori Barang ^& Hewan: langsung ke server tanpa membuka layar.
REM   Baca ^& filter ^& cari, aturan data (hewan/Ekor, curah/go-show), detail = daftar,
REM   pilihan form Kapal, Barang ^& Hewan di keberangkatan uji, keamanan, validasi server,
REM   siklus kategori uji "QA BARANG" (ubah, aktif/nonaktif, hapus), hapus kategori yang
REM   dipakai kapal uji QAKBP. Data asli hanya dibaca. Data uji dihapus lagi.
REM  Test layar menu ini: jalankan-kategori-barang-hewan.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KATEGORI BARANG ^& HEWAN...
call npx playwright test --project=api "API.kategori-barang-hewan"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kategori-barang-hewan-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
