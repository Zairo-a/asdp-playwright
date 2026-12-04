@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > riwayat-perubahan-tarif  (TEST API)  -- dibuat 4 Des 2026
REM  Test API Riwayat Perubahan Tarif: langsung ke server tanpa membuka layar.
REM   Daftar ^& halaman, filter rute/status/sumber, hitungan detail versi (selisih, persen, arah, statistik),
REM   pasangan versi rollback, hak rollback, versi terjadwal yang lewat waktu, keamanan (tanpa token / token palsu),
REM   id ^& parameter tidak valid, aturan rollback (rollback hasil rollback, rollback versi lama).
REM   Hanya mengubah SEL UJI kosong LMB-PGA / Lansia / EKONOMI / Water Taxi / ONLINE, lalu dikembalikan.
REM   TIDAK me-rollback versi milik orang lain. Jangan dijalankan bersamaan dengan jalankan-tarif-dasar-API.bat.
REM  Test layar menu ini: jalankan-riwayat-perubahan-tarif.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API RIWAYAT PERUBAHAN TARIF...
call npx playwright test --project=api "API.riwayat-tarif"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-riwayat-perubahan-tarif-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
