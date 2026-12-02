@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > golongan-kendaraan  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Golongan Kendaraan: langsung ke server tanpa membuka layar.
REM   Baca ^& filter ^& cari, kewajaran data (urutan, SUP, maks penumpang), detail = daftar,
REM   golongan di semua kapal ada di master, pilihan form Kapal ^& SUP keberangkatan,
REM   pilihan golongan di web Ferizy, keamanan, validasi server, siklus golongan uji QAG
REM   (ubah, aktif/nonaktif, hapus), hapus golongan yang dipakai kapal uji QAGPK.
REM   Golongan ^& kapal asli hanya dibaca. Data uji QAG / QAGPK dihapus lagi.
REM  Test layar menu ini: jalankan-golongan-kendaraan.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API GOLONGAN KENDARAAN...
call npx playwright test --project=api "API.golongan-kendaraan"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-golongan-kendaraan-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
