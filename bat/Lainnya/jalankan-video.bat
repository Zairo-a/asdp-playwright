@echo off
REM ============================================================
REM  Sidebar CMS: Lainnya > video
REM  REKAM VIDEO ALUR POSITIF per modul -- dibuat 29 Nov 2026
REM   Tambah data -^> dampak ke modul lain -^> ubah -^> dampak -^> hapus -^> dampak.
REM   Data uji QA dibuat lalu DIHAPUS lagi di video. Hasil: folder hasil\video\
REM  Cara pakai:
REM    bat\Lainnya\jalankan-video.bat              = rekam SEMUA video modul
REM    bat\Lainnya\jalankan-video.bat pelabuhan    = rekam satu modul saja
REM  JANGAN login CMS di Chrome selama perekaman (1 akun = 1 sesi).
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
echo [2/3] Merekam video alur positif %1 ...
call npx playwright test --project=video %1

echo.
echo [3/3] Selesai. Membuka folder video...
if exist "hasil\video" start "" "hasil\video"
pause
