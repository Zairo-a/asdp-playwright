@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > voucher  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Voucher: langsung ke server tanpa membuka layar.
REM   Daftar ^& filter, template, voucher tidak ada, keamanan, validasi buat (kuota, cetak,
REM   nilai, periode, prefix), buat 1 voucher uji QAVC (cetak 1, Aktivasi OFF) lalu dihapus.
REM   PENGAMAN: permintaan buat voucher dikirim SATU KALI (tanpa kirim-ulang) - riwayat 25 Nov
REM   (22 voucher QA tercipta). Hanya voucher berprefix QAVC yang dihapus.
REM  Test layar menu ini: jalankan-voucher.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API VOUCHER...
call npx playwright test --project=api "API.voucher"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-voucher-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
