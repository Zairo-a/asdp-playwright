@echo off
REM ============================================================
REM  Jalankan test TARIF FASE 3: MARKUP, VOUCHER, PROMO
REM   Isi: tampilan, template, validasi form, 12 jenis promo dibuka. Percobaan simpan 1x per modul (25 Nov: 403 Forbidden dari server/WAF). Data QA dihapus lagi.
REM   (Gabungan semua menu.) Per menu: jalankan-markup.bat, jalankan-voucher.bat, jalankan-promo.bat
REM  1) Login ulang otomatis -> sesi baru disimpan ke auth.json
REM  2) Test read-only, lalu test ubah data QA (dengan pembersihan otomatis)
REM  3) Buka laporan
REM  JANGAN login CMS di Chrome selama test berjalan (1 akun = 1 sesi).
REM ============================================================
cd /d "%~dp0"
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
echo [2/3] Menjalankan test TARIF FASE 3...
call npx playwright test --project=ui "UI.tarif-promo"

echo.
echo [3/3] Selesai. Membuka laporan...
if exist "hasil\laporan-terbaru.html" (
  start "" "hasil\laporan-terbaru.html"
) else (
  call npx playwright show-report
)
pause
