@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > kapal  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Kapal (Kendaraan Kapal): langsung ke server tanpa membuka layar.
REM   Baca ^& filter ^& cari, kewajaran data (batas keselamatan, kuota kelas, SKKP, GRT, IMO),
REM   detail = daftar, Setara SUP golongan, keamanan, validasi server (kode, angka, SKKP, mode,
REM   rujukan jenis/pelabuhan/kelas/golongan), siklus kapal uji QAKP (ubah, aktif/nonaktif, hapus).
REM   Kapal asli hanya dibaca. Kapal uji QAKP dihapus lagi.
REM  Test layar menu ini: jalankan-kapal.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KAPAL...
call npx playwright test --project=api "API.kapal"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kapal-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
