@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kuota > kuota-skpt  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Kuota SKPT (FCAP): langsung ke server tanpa membuka layar.
REM   Daftar ^& filter, kewajaran data, detail = daftar, keamanan, validasi server
REM   (persen 0-100, tanggal, rute/jadwal, cakupan spesifik), siklus aturan uji di jadwal QA
REM   LMB-PGA-1015 2-3 Mei 2027 (tanpa penjualan) + dampaknya ke keberangkatan, aturan kembar.
REM   Hanya aturan yang dibuat test yang dihapus. Aturan asli hanya dibaca.
REM  Test layar menu ini: jalankan-kuota-skpt.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KUOTA SKPT...
call npx playwright test --project=api "API.kuota-skpt"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kuota-skpt-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
