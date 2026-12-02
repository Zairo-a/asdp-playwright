@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Kapasitas > kelas-penumpang  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Kelas Penumpang (Layanan): langsung ke server tanpa membuka layar.
REM   Baca ^& filter ^& cari, kewajaran data (kode, nama kembar), detail = daftar,
REM   kuota kelas di semua kapal merujuk kelas yang ada, pilihan kelas di form Kapal,
REM   keamanan (tanpa token / token palsu), validasi server, siklus kelas uji QAK
REM   (ubah, aktif/nonaktif, hapus), hapus kelas yang dipakai kapal uji QAKPK.
REM   Kelas ^& kapal asli hanya dibaca. Data uji QAK / QAKPK dihapus lagi.
REM  Test layar menu ini: jalankan-kelas-penumpang.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KELAS PENUMPANG...
call npx playwright test --project=api "API.kelas-penumpang"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-kelas-penumpang-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
