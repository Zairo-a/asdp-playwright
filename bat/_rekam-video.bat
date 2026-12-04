@echo off
REM ============================================================
REM  REKAM VIDEO ALUR POSITIF - dipanggil otomatis oleh setiap .bat modul (3 Des 2026)
REM    call "%~dp0..\_rekam-video.bat" <nama-video> <hasil-test-layar>
REM  - <nama-video>  : awalan file di tests\video\ (mis. cabang -> tests\video\cabang-alur-*.spec.ts)
REM  - dilewati bila : QA_TANPA_VIDEO=1 (tombol "Run tanpa video" di dashboard) atau modul belum punya video.
REM  - test layar ada yang GAGAL -> video TETAP direkam, diberi tanda "MODUL PUNYA TEST GAGAL"
REM    (pita di pojok video + lencana di dashboard; daftar ID gagal dibaca dari hasil\kualitas-terbaru.json).
REM  Hasil: hasil\video\<modul>-alur-*.webm -> tonton di dashboard, halaman "Video Alur Positif".
REM  Memakai reporter "list" saja supaya laporan HTML test layar tidak tertimpa.
REM  (File ini sengaja di luar folder menu, jadi tidak muncul sebagai .bat terpisah di dashboard.)
REM ============================================================
setlocal
if "%QA_TANPA_VIDEO%"=="1" goto :tanpa
call npx playwright test --project=video "video.%~1-alur" --list --reporter=line >nul 2>&1
if errorlevel 1 goto :belum
set QA_UI_GAGAL=
if not "%~2"=="0" (
  set QA_UI_GAGAL=1
  echo [video] Catatan: ada test layar yang GAGAL - video tetap direkam dan diberi tanda peringatan.
)
echo [video] Merekam video alur positif "%~1" ...
call npx playwright test --project=video "video.%~1-alur" --reporter=list
echo [video] Selesai. Tonton di dashboard: halaman "Video Alur Positif" (folder hasil\video\).
exit /b 0
:tanpa
echo [video] Dilewati: run tanpa video.
exit /b 0
:belum
echo [video] Modul ini belum punya video alur positif.
exit /b 0
