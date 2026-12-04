@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Katalog > jadwal-rute  (TEST API)  -- dibuat 4 Des 2026
REM  Test API Jadwal ^& Rute: langsung ke server tanpa membuka layar.
REM   Daftar/detail rute ^& jadwal, filter, konsistensi (titik naik/turun, jam tiba, kuota kelas),
REM   keamanan (tanpa token / token palsu), id tidak valid, validasi SERVER saat simpan rute ^& jadwal
REM   (termasuk temuan layar RJ-T05/T06/T11/T14), dampak ke Keberangkatan, aksi nonaktif/sembunyikan/hapus.
REM   Hanya mengubah DATA UJI: pelabuhan "QA AUTO RUTEAPI A/B" + rute A-B + jadwalnya,
REM   dihapus lagi di awal ^& akhir. Rute asli hanya dibaca.
REM  Test layar menu ini: jalankan-jadwal-rute.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API JADWAL ^& RUTE...
call npx playwright test --project=api "API.rute-jadwal"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-jadwal-rute-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
