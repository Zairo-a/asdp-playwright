@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > tarif-dasar  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Tarif Dasar: langsung ke server tanpa membuka layar.
REM   Baca ^& kelengkapan, keamanan (tanpa token / token palsu), validasi server saat simpan
REM   (desimal, minus, terlalu besar, huruf, kelas nonaktif, daftar kosong), simpan -^> riwayat -^> rollback,
REM   edge (Rp 0, batas maksimum, isian ganda).
REM   Hanya menyentuh SEL UJI kosong LMB-PGA / Lansia / EKONOMI / Water Taxi / ONLINE,
REM   setiap simpan langsung di-ROLLBACK. Tarif asli tidak diubah.
REM  Test layar menu ini: jalankan-tarif-dasar.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API TARIF DASAR...
call npx playwright test --project=api "API.tarif-dasar"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-tarif-dasar-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
