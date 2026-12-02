@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kuota > limit-transaksi  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Limit Transaksi: langsung ke server tanpa membuka layar.
REM   Daftar ^& filter, kewajaran data (batas, satuan waktu, aturan aktif kembar), detail = daftar,
REM   keamanan, validasi server (kode, batas 0/-1/huruf, 1 ^& 999.999 ^& 1.000.000, rujukan),
REM   kode dobel, siklus aturan uji QA-LIM yang SELALU NONAKTIF (tambah, ubah, hapus).
REM   Aturan asli hanya dibaca. Aturan uji dihapus lagi.
REM  Test layar menu ini: jalankan-limit-transaksi.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API LIMIT TRANSAKSI...
call npx playwright test --project=api "API.limit-transaksi"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-limit-transaksi-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
