@echo off
REM ============================================================
REM  ASDP QA HUB - buka dashboard pengujian (dibuat 3 Des 2026)
REM  Klik dua kali file ini -> server lokal menyala -> browser membuka http://localhost:4477
REM  Dari dashboard semua .bat (folder bat\, jalankan-semua.bat, simpan-login-web.bat) bisa dijalankan
REM  tanpa mencari file / membuka VS Code.
REM  Bila dashboard SUDAH berjalan: server lama dimatikan lalu dinyalakan ulang (versi terbaru),
REM  KECUALI sedang ada test berjalan -> cukup membuka browser, server lama dibiarkan.
REM  BIARKAN jendela hitam ini terbuka selama memakai dashboard. Tutup jendela = dashboard mati
REM  (run yang sedang berjalan ikut berhenti).
REM ============================================================
cd /d "%~dp0"
title ASDP QA HUB (jangan ditutup selama dipakai)
where node >nul 2>&1
if errorlevel 1 (
  echo [!] Node.js tidak ditemukan. Install Node.js dulu.
  pause
  exit /b 1
)

REM --- server lama masih menyala? ---
powershell -NoProfile -Command "$c=Get-NetTCPConnection -LocalPort 4477 -State Listen -ErrorAction SilentlyContinue; if(-not $c){exit 0}; try{$s=Invoke-RestMethod -Uri 'http://127.0.0.1:4477/api/status' -TimeoutSec 3}catch{$s=$null}; if($s -and $s.aktif){exit 3}; foreach($x in $c){$p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$x.OwningProcess); if($p.CommandLine -like '*dashboard?server.js*'){Stop-Process -Id $x.OwningProcess -Force; Start-Sleep -Milliseconds 800}}; exit 0"
if errorlevel 3 (
  echo [i] Dashboard sedang menjalankan test - server lama dibiarkan. Membuka browser saja...
  start "" http://localhost:4477
  timeout /t 4 >nul
  exit /b 0
)

start "" /min cmd /c "timeout /t 2 >nul & start "" http://localhost:4477"
node dashboard\server.js
pause
