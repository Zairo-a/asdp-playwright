@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > pajak  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Pajak: langsung ke server tanpa membuka layar.
REM   Baca ^& filter, konsistensi versi, keamanan (tanpa token / token palsu), validasi server
REM   (tarif, kode, negara, perlakuan), siklus pajak uji QAPJA (ubah, versi terjadwal, batal,
REM   nonaktif/aktif), dampak ke pilihan pajak Komponen ^& Riwayat Perubahan Tarif, edge.
REM   Pajak asli (PPN dll.) hanya dibaca. Data uji QAPJA / QAKMA dihapus lagi.
REM  Test layar menu ini: jalankan-pajak.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API PAJAK...
call npx playwright test --project=api "API.pajak"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-pajak-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
