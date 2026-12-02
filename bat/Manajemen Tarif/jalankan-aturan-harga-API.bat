@echo off
REM ============================================================
REM  Sidebar CMS: Manajemen Tarif > aturan-harga  (TEST API)  -- dibuat 2 Des 2026
REM  Test API Aturan Harga (Diskon ^& Dynamic Price): langsung ke server tanpa membuka layar.
REM   Baca ^& filter, konsistensi status/tanggal/pengajuan, keamanan (tanpa token / token palsu),
REM   maker-checker (akun pengaju tidak boleh menolak pengajuannya sendiri).
REM   SAAT INI HANYA MEMBACA: bagian ajukan/tolak/hapus dilewati sampai ada akun PEMERIKSA kedua
REM   (QA_CMS_CHECKER_USER / QA_CMS_CHECKER_PASS di .env) - server menolak akun yang sama menolak
REM   pengajuannya sendiri, jadi aturan uji tidak bisa dibersihkan.
REM  Test layar menu ini: jalankan-aturan-harga.bat
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/2] Menjalankan test API ATURAN HARGA...
call npx playwright test --project=api "API.aturan-harga"

echo.
echo [2/2] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-aturan-harga-API-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
pause
