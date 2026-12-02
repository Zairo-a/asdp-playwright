@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Katalog > cabang  (TEST API)  -- dibuat 2 Des 2026
REM  Test API lama Cabang: daftar, tambah, edit, hapus, lanjutan, balapan (simpan bersamaan).
REM   Data uji berkode AUTO... dan dihapus lagi.
REM  Test layar menu ini: jalankan-cabang.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API CABANG...
call npx playwright test --project=api branch-

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-cabang-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
