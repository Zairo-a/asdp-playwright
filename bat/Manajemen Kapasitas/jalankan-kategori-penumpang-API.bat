@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > kategori-penumpang  (TEST API)  -- dibuat 1 Des 2026
REM  Test API Kategori Penumpang: langsung ke server tanpa membuka layar.
REM   Baca ^& bentuk balasan, keamanan (tanpa token / token palsu), siklus data uji QK (Nonaktif),
REM   validasi server, edge, dampak ke pilihan penumpang web Ferizy (api/asmat/form_options).
REM   Kategori asli (Dewasa/Lansia/Anak/Bayi) hanya dibaca. Data uji QK dihapus lagi.
REM  Test layar menu ini: jalankan-kategori-penumpang.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KATEGORI PENUMPANG...
call npx playwright test --project=api "API.kategori-penumpang"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kategori-penumpang-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
