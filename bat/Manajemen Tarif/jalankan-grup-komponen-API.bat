@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > grup-komponen  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Grup Komponen: langsung ke server tanpa membuka layar.
REM   Baca ^& filter, aturan urutan (komponen persen setelah Tarif Dasar) pada data asli,
REM   keamanan (tanpa token / token palsu), validasi server (kode, urutan, komponen nonaktif/ganda),
REM   siklus grup uji QAGRA (ubah urutan, lepas komponen, aktif/nonaktif, hapus), dampak komponen
REM   nonaktif di dalam grup ^& Riwayat Perubahan Tarif.
REM   Grup/komponen asli hanya dibaca. Data uji QAGRA / QAKMA dihapus lagi.
REM  Test layar menu ini: jalankan-grup-komponen.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API GRUP KOMPONEN...
call npx playwright test --project=api "API.grup-komponen"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-grup-komponen-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
