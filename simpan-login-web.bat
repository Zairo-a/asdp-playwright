@echo off
REM ============================================================
REM  Simpan sesi login WEB FERIZY (pelanggan) ke web-auth.json
REM  Login web dijaga Cloudflare Turnstile, jadi LOGIN DILAKUKAN SENDIRI di browser yang terbuka.
REM  Jalankan ini sebelum test yang membuka web Ferizy (mis. folder bat, bagian Manajemen Notifikasi) bila sesi web sudah kedaluwarsa.
REM ============================================================
cd /d "%~dp0"
call node tests\simpan-login-web.js
pause
