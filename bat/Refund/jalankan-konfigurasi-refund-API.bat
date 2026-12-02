@echo off
REM ============================================================
REM  Sidebar CMS: Refund > konfigurasi-refund  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Konfigurasi Refund: daftar ^& filter, keamanan, validasi (potongan 0-100, batas waktu,
REM  lini/touchpoint, Normal hanya Paid), aturan kembar, siklus aturan uji NONAKTIF (77 jam, Mitra
REM  Reduksi, Kiosk): tambah, ubah, aktif sekejap, hapus. Hanya aturan yang dibuat test yang dihapus.
REM  Test layar menu ini: jalankan-konfigurasi-refund.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KONFIGURASI REFUND...
call npx playwright test --project=api "API.refund" -g "RCA-"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-konfigurasi-refund-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
