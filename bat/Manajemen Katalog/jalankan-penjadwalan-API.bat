@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Katalog > penjadwalan  (TEST API)  -- dibuat 4 Des 2026
REM  Test API Penjadwalan: langsung ke server tanpa membuka layar.
REM   Daftar harian ^& mingguan, kartu ringkasan, filter outlet/rute/status, kecocokan dengan Jadwal ^& Rute,
REM   log aktivitas, export, keamanan (tanpa token / token palsu), aksi tidak valid,
REM   aksi Hold/Release, Delay/Batalkan, Offline/Online, Nonaktif/Aktif + dampak ke Keberangkatan.
REM   Aksi HANYA pada LMB-PGA-2100 tanggal 16 Mei 2027 (tanpa transaksi) dan selalu dikembalikan.
REM   TIDAK menguji Jadwal Extra, Reset Data, Atur Kendaraan ^& Kru (permanen).
REM  Test layar menu ini: jalankan-penjadwalan.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API PENJADWALAN...
call npx playwright test --project=api "API.penjadwalan"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-penjadwalan-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
