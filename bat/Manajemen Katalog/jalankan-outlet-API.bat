@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Katalog > Outlet / Pelabuhan  (TEST API)  -- dibuat 4 Des 2026
REM  Test API Pelabuhan: langsung ke server tanpa membuka layar.
REM   Daftar, cari, filter status, urut ^& halaman, detail, export, cek kode, keamanan (tanpa token / token palsu),
REM   kewajaran data (zona waktu, koordinat, kode dermaga), pilihan pelabuhan = pelabuhan Aktif,
REM   validasi simpan (kosong, kota, format ^& panjang kode, koordinat, kapasitas, mode 24 jam, dermaga),
REM   siklus pelabuhan uji QAPLA... (tambah, kode kembar, ubah + dermaga, nonaktif/aktif, hapus, hapus massal).
REM   Data uji SELALU dihapus lagi; pelabuhan asli hanya dibaca.
REM  Test layar menu ini: jalankan-outlet.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API OUTLET / PELABUHAN...
call npx playwright test --project=api "API.outlet"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-outlet-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
