@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > promo  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Promo: daftar ^& filter, template per kategori, kinerja promo, promo tidak ada,
REM   keamanan, simpan kosong (422). TANPA uji simpan: simpan promo berisi lengkap diblokir
REM   WAF (403 HTML, PR-T01) - PRA-11/12/20/21/22 dilewati sampai WAF diperbaiki.
REM   Hanya membaca - tidak ada promo yang dibuat.
REM  Test layar menu ini: jalankan-promo.bat
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API PROMO...
call npx playwright test --project=api "API.promo"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-promo-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
