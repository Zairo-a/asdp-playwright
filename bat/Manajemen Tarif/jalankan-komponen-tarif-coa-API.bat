@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > komponen-tarif-coa  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Komponen Tarif (COA): langsung ke server tanpa membuka layar.
REM   Baca ^& filter, detail = daftar, keamanan (tanpa token / token palsu), validasi server
REM   (kode, nilai, persen di atas 100%%, COA, pajak), siklus komponen uji QAKMA, dampak ke pilihan
REM   komponen (Grup / Aturan Harga), pemakaian pajak, Riwayat Perubahan Tarif, hapus saat dipakai grup.
REM   Komponen/pajak/grup asli hanya dibaca. Data uji QAKMA / QAPJA / QAGRA dihapus lagi.
REM  Test layar menu ini: jalankan-komponen-tarif-coa.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API KOMPONEN TARIF (COA)...
call npx playwright test --project=api "API.komponen-tarif"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-komponen-tarif-coa-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
