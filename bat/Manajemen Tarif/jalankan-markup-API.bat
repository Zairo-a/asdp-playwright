@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > markup  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Markup: daftar ^& filter, template, kode otomatis, markup tidak ada,
REM   keamanan, simpan kosong (422). TANPA uji simpan: simpan markup berisi lengkap diblokir
REM   WAF (403 HTML, MK-T02) - MKA-11/20/21 dilewati sampai WAF diperbaiki.
REM   Hanya membaca - tidak ada markup yang dibuat.
REM  Test layar menu ini: jalankan-markup.bat
REM ============================================================
cd /d "%~dp0..\.."

echo.
echo [1/2] Menjalankan test API MARKUP...
call npx playwright test --project=api "API.markup"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-markup-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
