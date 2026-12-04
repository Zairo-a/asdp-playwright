@echo off
REM ============================================================
REM  Sidebar CMS: Lainnya > otorisasi
REM  Jalankan test OTORISASI (role terbatas)  -- Phase 3, 27 Nov 2026
REM   Otorisasi: role QA tanpa izin / izin Konten Website, akun QA aktif-nonaktif, buka URL & API tanpa izin,
REM              hapus role yang dipakai. Izin hanya diubah pada role QA. Semua akun & role QA dihapus lagi.
REM   (Batas Konfigurasi Refund dipindah ke jalankan-refund-config.bat)
REM  1) Login ulang otomatis -> sesi baru disimpan ke auth.json
REM  2) Jalankan test
REM  3) Buka laporan + metrik kualitas (hasil\kualitas-terbaru.md)
REM  JANGAN login CMS di Chrome selama test berjalan (1 akun = 1 sesi).
REM ============================================================
cd /d "%~dp0..\.."
set ALLOW_WRITE=1

echo.
echo [1/3] Login ulang untuk menyegarkan sesi (auth.json)...
call npx playwright test --project=ui keberangkatan-login-ubah -g "KL-02" --reporter=line
if errorlevel 1 (
  echo [!] Login ulang gagal. Cek QA_CMS_USER / QA_CMS_PASS di .env, atau koneksi ke server dev.
  pause
  exit /b 1
)

echo.
echo [2/3] Menjalankan test OTORISASI dan BATAS KONFIGURASI REFUND...
call npx playwright test --project=ui "UI.otorisasi-ubah"
set HASIL_UI=%errorlevel%

echo.
echo [video] Rekam video alur positif (bila ada test layar gagal, video diberi tanda peringatan)...
call "%~dp0..\_rekam-video.bat" otorisasi %HASIL_UI%

echo.
echo [3/3] Selesai. Membuka laporan...
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set TGL=%%i
set LAPORAN=hasil\laporan-otorisasi-%TGL%.html
if exist "hasil\laporan-terbaru.html" copy /y "hasil\laporan-terbaru.html" "%LAPORAN%" >nul
echo Laporan disimpan: %LAPORAN%  (file ini yang dilampirkan ke Notion)
if exist "%LAPORAN%" (
  start "" "%LAPORAN%"
) else (
  call npx playwright show-report
)
if exist "hasil\kualitas-terbaru.md" start "" "hasil\kualitas-terbaru.md"
pause
