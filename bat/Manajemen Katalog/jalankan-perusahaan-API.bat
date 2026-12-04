@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Katalog > Perusahaan  (TEST API)  -- dibuat 4 Des 2026
REM  Test API Perusahaan: langsung ke server tanpa membuka layar.
REM   Daftar, cari, filter status, urut ^& halaman, detail, export, keamanan (tanpa token / token palsu),
REM   Jumlah Kapal ^& Jumlah Cabang vs master, pilihan Perusahaan di form Kapal,
REM   validasi simpan (kosong, format kode, panjang, telepon, email), kode kembar,
REM   siklus perusahaan uji QAPR... (tambah, ubah, nonaktif/aktif) + kapal uji QAKPPR...:
REM   ganti kode ^& hapus perusahaan yang dipakai kapal, kapal dengan perusahaan nonaktif.
REM   Data uji SELALU dihapus lagi; perusahaan ^& kapal asli hanya dibaca.
REM  Test layar menu ini: jalankan-perusahaan.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API PERUSAHAAN...
call npx playwright test --project=api "API.perusahaan"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-perusahaan-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
