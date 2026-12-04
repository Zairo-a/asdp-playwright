/*
 * ASDP QA HUB — server lokal (Fase 1, 3 Des 2026)
 * ------------------------------------------------------------
 * "Pelayan" kecil yang menghubungkan halaman dashboard dengan file .bat.
 * Browser tidak boleh menjalankan program, jadi tombol Run di dashboard mengirim
 * permintaan ke server ini, lalu server yang menjalankan .bat-nya.
 *
 * Cara pakai : klik dua kali buka-dashboard.bat (di folder utama proyek)
 * Alamat     : http://localhost:4477  (HANYA bisa dibuka dari komputer ini)
 * Kebutuhan  : Node.js saja — tanpa npm install.
 *
 * PENGAMAN
 *  - Server hanya mendengar di 127.0.0.1 (tidak terlihat dari jaringan).
 *  - Hanya .bat yang ada di folder bat\ + jalankan-semua.bat + simpan-login-web.bat yang bisa dijalankan
 *    (dipilih dari daftar, bukan perintah bebas).
 *  - Satu run sekaligus (sesuai aturan: jangan jalankan .bat lain selama test berjalan).
 *  - Permintaan yang mengubah sesuatu wajib membawa header X-QA-Hub (mencegah situs lain memicu run).
 *  - Riwayat & log run disimpan di hasil\dashboard\ (folder hasil\ tidak masuk git: bisa memuat data pribadi).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');

const PORT = Number(process.env.QA_HUB_PORT || 4477);
const VERSI = 5;                // naikkan bila server.js berubah → halaman minta buka ulang server lama
const MULAI_SERVER = Date.now();
const AKAR = path.resolve(__dirname, '..');           // folder proyek
const DIR_DASH = __dirname;
const DIR_BAT = path.join(AKAR, 'bat');
const DIR_HASIL = path.join(AKAR, 'hasil');
const DIR_DATA = path.join(DIR_HASIL, 'dashboard');
const DIR_LOG = path.join(DIR_DATA, 'log');
const FILE_RIWAYAT = path.join(DIR_DATA, 'riwayat.json');
const DIR_GALERI = path.join(DIR_HASIL, 'bukti');
const FILE_SUITE = path.join(DIR_DASH, 'data', 'suite.json');
fs.mkdirSync(DIR_LOG, { recursive: true });

/* ---------------- daftar .bat ---------------- */
function bacaKeterangan(file) {
  let teks = '';
  try { teks = fs.readFileSync(file, 'latin1'); } catch { return { ket: '', permanen: false }; }
  const rem = teks.split(/\r?\n/)
    .filter(b => /^REM\s/i.test(b))
    .map(b => b.replace(/^REM\s?/i, '').replace(/\^&/g, '&').replace(/\^>/g, '>').trim())
    .filter(b => b && !/^=+$/.test(b));
  return { ket: rem.join('\n'), permanen: /ALLOW_PERMANEN/i.test(teks) };
}

function daftarBat() {
  const hasil = [];
  const khusus = [
    { rel: 'jalankan-semua.bat', menu: '★ Semua Modul', nama: 'Run Semua Modul (CMS + API)' },
    { rel: 'simpan-login-web.bat', menu: '★ Sesi Login', nama: 'Simpan login web Ferizy' },
  ];
  for (const k of khusus) {
    const abs = path.join(AKAR, k.rel);
    if (fs.existsSync(abs)) hasil.push({ id: k.rel, menu: k.menu, nama: k.nama, jenis: 'KHUSUS', ...bacaKeterangan(abs) });
  }
  let menus = [];
  try { menus = fs.readdirSync(DIR_BAT, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); } catch {}
  for (const menu of menus) {
    for (const f of fs.readdirSync(path.join(DIR_BAT, menu)).filter(f => /\.bat$/i.test(f)).sort()) {
      const abs = path.join(DIR_BAT, menu, f);
      const jenis = /-API\.bat$/i.test(f) ? 'API' : /-VIDEO\.bat$/i.test(f) ? 'VIDEO' : 'UI';
      const nama = f.replace(/^jalankan-/i, '').replace(/\.bat$/i, '').replace(/-(API|VIDEO)$/i, '').replace(/-/g, ' ');
      hasil.push({ id: 'bat/' + menu + '/' + f, menu, nama, jenis, ...bacaKeterangan(abs) });
    }
  }
  return hasil;
}

function cariBat(id) {
  return daftarBat().find(b => b.id === id) || null;
}

/* ---------------- riwayat ---------------- */
function bacaRiwayat() {
  try { return JSON.parse(fs.readFileSync(FILE_RIWAYAT, 'utf8')); } catch { return []; }
}
function simpanRiwayat(r) {
  fs.writeFileSync(FILE_RIWAYAT, JSON.stringify(r.slice(-500), null, 2), 'utf8');
}

/* ---------------- membaca keluaran Playwright (reporter list) ---------------- */
const RE_ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
// contoh: "  ok 3 [ui] › ui\voucher.spec.ts:12:5 › Voucher › VC-01 daftar (3.2s)"
const RE_TEST = /^\s*(✓|ok|✘|x|-|°)\s+(\d+)\s+(.+?)(?:\s+\((\d+(?:\.\d+)?)(ms|s|m)\))?\s*$/;
const RE_TOTAL = /Running (\d+) tests? using/;
function urai(baris) {
  const m = RE_TEST.exec(baris);
  if (!m || !/›/.test(m[3])) return null;
  const tanda = m[1];
  const status = (tanda === '✓' || tanda === 'ok') ? 'passed' : (tanda === '✘' || tanda === 'x') ? 'failed' : 'skipped';
  let durasi = null;
  if (m[4]) durasi = Number(m[4]) * (m[5] === 'ms' ? 1 : m[5] === 's' ? 1000 : 60000);
  const judul = m[3].replace(/\s*\(retry #\d+\)\s*$/, '');
  const retry = /\(retry #(\d+)\)/.exec(m[3]);
  return { no: Number(m[2]), judul, status, durasi, retry: retry ? Number(retry[1]) : 0 };
}

/* ---------------- run & antrean ---------------- */
let aktif = null;        // run yang sedang berjalan
let antrean = [];        // [{id, permanen}]
const pendengar = new Set();

function kirim(ev, data) {
  const s = `event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of pendengar) { try { res.write(s); } catch {} }
}

function ringkasAktif() {
  if (!aktif) return null;
  const { proc, logStream, ...r } = aktif;
  return { ...r, log: undefined, jumlahLog: aktif.log.length };
}

function statusUmum() {
  return {
    aktif: ringkasAktif(),
    antrean: antrean.map(a => ({ id: a.id, nama: (cariBat(a.id) || {}).nama || a.id })),
    sesi: umurSesi(),
  };
}
function umurSesi() {
  const sesi = (f) => { try { return fs.statSync(path.join(AKAR, f)).mtimeMs; } catch { return null; } };
  return { cms: sesi('auth.json'), web: sesi('web-auth.json') };
}

function mulaiRun(id, permanen, tanpaVideo) {
  const bat = cariBat(id);
  if (!bat) throw new Error('File .bat tidak dikenal: ' + id);
  const abs = path.join(AKAR, ...id.split('/'));
  const runId = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const logFile = path.join(DIR_LOG, runId + '.txt');
  const env = { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', CI: '' };
  delete env.ALLOW_PERMANEN;
  if (permanen) env.ALLOW_PERMANEN = '1';
  delete env.QA_TANPA_VIDEO;
  if (tanpaVideo) env.QA_TANPA_VIDEO = '1';   // bat/_rekam-video.bat melewati perekaman video
  env.QA_RUN_ID = runId;   // galeri-reporter.ts -> album hasil/bukti/run-<runId>/
  // chcp 65001 → keluaran UTF-8; stdin diabaikan → "pause" di akhir .bat langsung lewat.
  const proc = spawn('cmd.exe', ['/d', '/s', '/c', `"chcp 65001 >nul & call "${abs}""`], {
    cwd: path.dirname(abs), env, windowsHide: true, windowsVerbatimArguments: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  aktif = {
    runId, id, nama: bat.nama, menu: bat.menu, jenis: bat.jenis, permanen: !!permanen, tanpaVideo: !!tanpaVideo,
    mulai: Date.now(), selesai: null, pid: proc.pid,
    total: 0, lulus: 0, gagal: 0, lewat: 0, testTerakhir: null, tests: [],
    log: [], dihentikan: false, proc, logStream: fs.createWriteStream(logFile, 'utf8'),
  };
  const run = aktif;
  let sisa = '';
  const olah = (chunk) => {
    sisa += chunk.toString('utf8');
    const baris = sisa.split(/\r?\n/);
    sisa = baris.pop();
    for (let b of baris) tambahBaris(run, b);
  };
  proc.stdout.on('data', olah);
  proc.stderr.on('data', olah);
  proc.on('close', (code) => { if (sisa) tambahBaris(run, sisa); selesaiRun(run, code); });
  proc.on('error', (e) => { tambahBaris(run, '[QA HUB] Gagal menjalankan: ' + e.message); });
  kirim('mulai', ringkasAktif());
  return runId;
}

function tambahBaris(run, b) {
  b = b.replace(RE_ANSI, '');
  run.log.push(b);
  if (run.log.length > 20000) run.log.splice(0, run.log.length - 20000);
  run.logStream.write(b + '\n');
  const t = RE_TOTAL.exec(b);
  if (t) run.total += Number(t[1]);
  const u = urai(b);
  if (u) {
    run.tests.push(u);
    // test yang diulang (retry) hanya dihitung hasil terakhirnya
    const sebelum = run.tests.slice(0, -1).reverse().find(x => x.judul === u.judul);
    if (sebelum) { if (sebelum.status === 'passed') run.lulus--; else if (sebelum.status === 'failed') run.gagal--; else run.lewat--; sebelum.diganti = true; }
    if (u.status === 'passed') run.lulus++; else if (u.status === 'failed') run.gagal++; else run.lewat++;
    run.testTerakhir = u.judul;
  }
  kirim('log', { runId: run.runId, baris: b, uji: u, hitung: { total: run.total, lulus: run.lulus, gagal: run.gagal, lewat: run.lewat } });
}

function berkasBaru(awalanRe, sejak) {
  try {
    return fs.readdirSync(DIR_HASIL).filter(f => awalanRe.test(f))
      .filter(f => { try { return fs.statSync(path.join(DIR_HASIL, f)).mtimeMs >= sejak - 1000; } catch { return false; } });
  } catch { return []; }
}

function selesaiRun(run, code) {
  run.selesai = Date.now();
  run.logStream.end();
  const kualitas = berkasBaru(/^kualitas-\d{4}-\d\d-\d\d_[\d-]+\.json$/, run.mulai).sort();
  const laporan = berkasBaru(/^laporan-.*\.html$/, run.mulai).filter(f => f !== 'laporan-terbaru.html').sort();
  // kegagalan + temuan dari kualitas-*.json milik run ini (pesan galat yang sudah rapi)
  const gagalDetail = [];
  let temuan = 0;
  for (const k of kualitas) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(DIR_HASIL, k), 'utf8'));
      for (const b of j.baris || []) {
        if (b.temuan && b.temuan.length) temuan += b.temuan.length;
        if (['FAIL', 'BLOCKED', 'FLAKY'].includes(b.status)) gagalDetail.push({ nama: b.nama, berkas: b.berkas, status: b.status, alasan: (b.alasan || '').slice(0, 3000), bukti: b.bukti || [] });
      }
    } catch {}
  }
  const catatan = {
    runId: run.runId, id: run.id, nama: run.nama, menu: run.menu, jenis: run.jenis, permanen: run.permanen,
    mulai: run.mulai, selesai: run.selesai, durasiMs: run.selesai - run.mulai, kodeKeluar: code, dihentikan: run.dihentikan,
    total: run.total, lulus: run.lulus, gagal: run.gagal, lewat: run.lewat, temuan,
    tests: run.tests.filter(t => !t.diganti).map(({ diganti, ...t }) => t),
    kualitas, laporan, gagalDetail,
    galeri: fs.existsSync(path.join(DIR_GALERI, 'run-' + run.runId)) ? 'run-' + run.runId : null,
    tanpaVideo: !!run.tanpaVideo,
    // video alur positif yang direkam selama run ini (hasil/video/*.webm yang berubah sejak run mulai)
    video: daftarVideo().filter(v => v.waktu >= run.mulai - 1000).map(v => v.file),
  };
  const r = bacaRiwayat(); r.push(catatan); simpanRiwayat(r);
  aktif = null;
  kirim('selesai', catatan);
  if (run.dihentikan) antrean = [];
  const berikut = antrean.shift();
  if (berikut) {
    try { mulaiRun(berikut.id, berikut.permanen, berikut.tanpaVideo); } catch (e) { kirim('galat', { pesan: e.message }); }
  }
  kirim('status', statusUmum());
}

function hentikan() {
  antrean = [];
  if (!aktif) return false;
  aktif.dihentikan = true;
  tambahBaris(aktif, '[QA HUB] Dihentikan oleh pengguna.');
  execFile('taskkill', ['/pid', String(aktif.pid), '/T', '/F'], { windowsHide: true }, () => {});
  return true;
}

/* ---------------- overview dari hasil\kualitas-*.json ---------------- */
function waktuDariNama(f) {
  const m = /kualitas-(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)\.json/.exec(f);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0;
}
let cacheOverview = { kunci: '', data: null };
function overview() {
  let files = [];
  try { files = fs.readdirSync(DIR_HASIL).filter(f => /^kualitas-\d{4}-.*\.json$/.test(f)); } catch {}
  files.sort((a, b) => waktuDariNama(a) - waktuDariNama(b));
  const kunci = files.join('|');
  if (cacheOverview.kunci === kunci && cacheOverview.data) return tambahLive(cacheOverview.data);
  const terakhirPerTest = new Map(); // nama lengkap -> {status, berkas, waktu}
  const runs = [];
  for (const f of files) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(DIR_HASIL, f), 'utf8')); } catch { continue; }
    const w = waktuDariNama(f);
    const st = (j.ringkasan && j.ringkasan.status) || {};
    const modul = [...new Set((j.baris || []).map(b => namaModul(b.berkas)))];
    runs.push({ file: f, waktu: w, total: (j.ringkasan || {}).total || (j.baris || []).length, status: st, modul: modul.slice(0, 6), jumlahModul: modul.length });
    for (const b of j.baris || []) terakhirPerTest.set(b.berkas + '::' + b.nama, { status: b.status, berkas: b.berkas, waktu: w, temuan: (b.temuan || []).length });
  }
  // status per modul (= per file spec)
  const modul = new Map();
  for (const [, t] of terakhirPerTest) {
    const k = namaModul(t.berkas);
    if (!modul.has(k)) modul.set(k, { modul: k, berkas: t.berkas, total: 0, PASS: 0, PASS_TEMUAN: 0, FLAKY: 0, FAIL: 0, BLOCKED: 0, SKIP_BERANTAI: 0, EKSPLORASI: 0, temuan: 0, waktu: 0 });
    const m = modul.get(k);
    m.total++; m[t.status] = (m[t.status] || 0) + 1; m.temuan += t.temuan; m.waktu = Math.max(m.waktu, t.waktu);
  }
  // spec yang belum punya hasil sama sekali = Pending
  const semuaSpec = cariSpec(path.join(AKAR, 'tests'));
  const sudah = new Set([...modul.values()].map(m => m.berkas.replace(/\//g, '\\').toLowerCase()));
  const pending = semuaSpec.filter(s => !sudah.has(s.toLowerCase()));
  const hitung = { PASS: 0, PASS_TEMUAN: 0, FLAKY: 0, FAIL: 0, BLOCKED: 0, SKIP_BERANTAI: 0, EKSPLORASI: 0 };
  for (const [, t] of terakhirPerTest) hitung[t.status] = (hitung[t.status] || 0) + 1;
  const data = {
    totalTestCase: terakhirPerTest.size,
    totalSpec: semuaSpec.length,
    totalBat: daftarBat().length,
    hitung,
    pending: pending.length,
    daftarPending: pending,
    modul: [...modul.values()].sort((a, b) => (b.FAIL + b.BLOCKED) - (a.FAIL + a.BLOCKED) || a.modul.localeCompare(b.modul)),
    runs: runs.slice(-60),
    jumlahRun: runs.length,
  };
  cacheOverview = { kunci, data };
  return tambahLive(data);
}
function tambahLive(d) {
  return { ...d, sesi: umurSesi(), riwayatDashboard: bacaRiwayat().slice(-15).reverse().map(({ tests, gagalDetail, ...r }) => r) };
}
function namaModul(berkas) {
  const b = String(berkas || '').replace(/\//g, '\\');
  const jenis = /^api\\/i.test(b) ? 'API' : /^ui\\/i.test(b) ? 'UI' : /^video\\/i.test(b) ? 'Video' : 'Lain';
  return jenis + ' · ' + path.basename(b).replace(/\.spec\.ts$/, '');
}
function cariSpec(dir, awal = dir) {
  let out = [];
  let isi = []; try { isi = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of isi) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (!/helpers|node_modules/i.test(d.name)) out = out.concat(cariSpec(p, awal)); }
    else if (/\.spec\.ts$/.test(d.name) && d.name !== 'example.spec.ts') out.push(path.relative(awal, p));
  }
  return out;
}

/* ---------------- galeri screenshot (hasil/bukti/run-*) ---------------- */
function ukuranFolder(dir) {
  let n = 0; try { for (const f of fs.readdirSync(dir)) { try { n += fs.statSync(path.join(dir, f)).size; } catch {} } } catch {}
  return n;
}
function namaAlbum() {
  try { return fs.readdirSync(DIR_GALERI, { withFileTypes: true }).filter(d => d.isDirectory() && /^run-[\w-]+$/.test(d.name)).map(d => d.name); } catch { return []; }
}
function mulaiAlbum(nama) {
  try { return JSON.parse(fs.readFileSync(path.join(DIR_GALERI, nama, 'galeri.json'), 'utf8')).mulai || 0; } catch { return 0; }
}
/**
 * Lengkapi riwayat dengan album galeri. Run yang dijalankan saat server versi lama (tanpa QA_RUN_ID)
 * punya album bernama cap waktu → dicocokkan lewat waktu: album yang DIMULAI selama run berjalan.
 */
function riwayatLengkap() {
  const r = bacaRiwayat();
  const album = namaAlbum().map(n => ({ n, mulai: mulaiAlbum(n) }));
  for (const x of r) {
    if (x.galeri && album.some(a => a.n === x.galeri)) continue;
    const cocok = album.filter(a => a.mulai >= x.mulai - 2000 && a.mulai <= (x.selesai || Date.now()) + 2000).sort((a, b) => a.mulai - b.mulai);
    x.galeri = cocok.length ? cocok[0].n : null;
  }
  return r;
}
function daftarGaleri() {
  const folder = namaAlbum();
  const riwayat = riwayatLengkap();
  return folder.map(nama => {
    const dir = path.join(DIR_GALERI, nama);
    let m = null; try { m = JSON.parse(fs.readFileSync(path.join(dir, 'galeri.json'), 'utf8')); } catch {}
    const entri = (m && m.entri) || [];
    const hit = (st) => entri.filter(e => e.status === st).length;
    const r = riwayat.find(x => x.galeri === nama);
    let waktu = m ? m.mulai : 0; if (!waktu) { try { waktu = fs.statSync(dir).mtimeMs; } catch {} }
    return { folder: nama, waktu, selesai: !!(m && m.selesai), nama: r ? r.nama : null, menu: r ? r.menu : null,
      test: entri.length, foto: entri.reduce((n, e) => n + (e.gambar || []).length, 0),
      lulus: hit('passed'), gagal: hit('failed'), flaky: hit('flaky'), lewat: hit('skipped'), temuan: entri.filter(e => e.temuan && e.temuan.length).length,
      ukuran: ukuranFolder(dir), aktif: !!(aktif && nama === 'run-' + aktif.runId) };
  }).sort((a, b) => b.waktu - a.waktu);
}
/** Video alur positif di hasil/video/ (+ keterangan <nama>.json dari tests/video/pages/narasi.ts), urut per modul. */
const DIR_VIDEO = path.join(DIR_HASIL, 'video');
function daftarVideo() {
  let isi = []; try { isi = fs.readdirSync(DIR_VIDEO).filter(f => /\.webm$/i.test(f)); } catch {}
  return isi.map(f => {
    const abs = path.join(DIR_VIDEO, f);
    const dasar = f.replace(/\.webm$/i, '');
    let ket = {}; try { ket = JSON.parse(fs.readFileSync(path.join(DIR_VIDEO, dasar + '.json'), 'utf8')); } catch {}
    let st = { size: 0, mtimeMs: 0 }; try { st = fs.statSync(abs); } catch {}
    const gagal = /-GAGAL$/.test(dasar);
    const inti = dasar.replace(/-GAGAL$/, '');
    const m = /^(.*?)-alur(?:-(\d+))?(?:-(.*))?$/.exec(inti) || [];
    const modul = (m[1] || inti).replace(/-/g, ' ');
    const urut = m[2] ? Number(m[2]) : 1;
    const judul = ket.judul || (!m[3] || m[3] === 'positif' ? 'Tambah → dampak → ubah → hapus' : m[3].replace(/-/g, ' '));
    return { file: 'video/' + f, modul, urut, judul, lulus: ket.lulus ?? !gagal, gagal, pesan: ket.pesan || '', lihatSaja: ket.lihatSaja || '', uiGagal: ket.uiGagal || null, durasiMs: ket.durasiMs || 0, waktu: ket.waktu || st.mtimeMs, ukuran: st.size };
  }).sort((a, b) => a.modul.localeCompare(b.modul) || a.urut - b.urut || a.file.localeCompare(b.file));
}
function bersihkanGaleri(sisakan, cekSaja) {
  const semua = daftarGaleri();
  const hapus = semua.slice(Math.max(0, sisakan)).filter(g => !g.aktif);
  const ringkas = { jumlah: hapus.length, ukuran: hapus.reduce((n, g) => n + g.ukuran, 0), folder: hapus.map(g => g.folder) };
  if (!cekSaja) for (const g of hapus) fs.rmSync(path.join(DIR_GALERI, g.folder), { recursive: true, force: true });
  if (!cekSaja) cacheOverview = { kunci: '', data: null };
  return ringkas;
}

/* ---------------- HTTP ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webm': 'video/webm', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };

function json(res, kode, data) {
  res.writeHead(kode, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function kirimFile(res, abs, dasar) {
  const nyata = path.resolve(abs);
  if (!nyata.startsWith(dasar + path.sep)) { res.writeHead(403); return res.end('Dilarang'); }
  fs.stat(nyata, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end('Tidak ditemukan'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(nyata).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(nyata).pipe(res);
  });
}
function bacaBody(req) {
  return new Promise((ok, gagal) => {
    let s = ''; req.on('data', c => { s += c; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { gagal(e); } });
  });
}

const server = http.createServer(async (req, res) => {
  // tolak host asing (mencegah DNS rebinding)
  const host = String(req.headers.host || '').toLowerCase();
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) { res.writeHead(403); return res.end('Host tidak diizinkan'); }
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);
  try {
    if (req.method === 'POST') {
      if (req.headers['x-qa-hub'] !== '1') return json(res, 403, { galat: 'Header X-QA-Hub wajib' });
      const body = await bacaBody(req);
      if (p === '/api/run') {
        const ids = Array.isArray(body.ids) ? body.ids : [body.id];
        for (const id of ids) if (!cariBat(id)) return json(res, 400, { galat: 'File .bat tidak dikenal: ' + id });
        if (aktif) return json(res, 409, { galat: 'Masih ada run yang berjalan: ' + aktif.nama + '. Tunggu selesai atau tekan Stop.' });
        antrean = ids.slice(1).map(id => ({ id, permanen: !!body.permanen, tanpaVideo: !!body.tanpaVideo }));
        const runId = mulaiRun(ids[0], !!body.permanen, !!body.tanpaVideo);
        kirim('status', statusUmum());
        return json(res, 200, { runId });
      }
      if (p === '/api/stop') { const ok = hentikan(); kirim('status', statusUmum()); return json(res, 200, { dihentikan: ok }); }
      if (p === '/api/galeri/bersihkan') {
        const sisakan = Math.max(1, Math.min(500, parseInt(body.sisakan, 10) || 10));
        return json(res, 200, bersihkanGaleri(sisakan, body.cekSaja !== false));
      }
      if (p === '/api/suite') {
        // body: { suite: [{nama, ids:[...]}] } — disimpan di dashboard\data\suite.json (ikut git, bisa dipakai QA lain)
        const daftar = (Array.isArray(body.suite) ? body.suite : [])
          .map(s => ({ nama: String(s.nama || '').slice(0, 80).trim(), ids: (Array.isArray(s.ids) ? s.ids : []).filter(id => cariBat(id)) }))
          .filter(s => s.nama && s.ids.length);
        fs.mkdirSync(path.dirname(FILE_SUITE), { recursive: true });
        fs.writeFileSync(FILE_SUITE, JSON.stringify(daftar, null, 2), 'utf8');
        return json(res, 200, daftar);
      }
      return json(res, 404, { galat: 'Tidak ada' });
    }
    if (p === '/' || p === '/index.html') return kirimFile(res, path.join(DIR_DASH, 'hub.html'), DIR_DASH);
    if (p === '/api/bat') {
      const riwayat = riwayatLengkap();
      const terakhir = {};
      for (const r of riwayat) terakhir[r.id] = { runId: r.runId, mulai: r.mulai, durasiMs: r.durasiMs, lulus: r.lulus, gagal: r.gagal, lewat: r.lewat, total: r.total, dihentikan: r.dihentikan, temuan: r.temuan, laporan: r.laporan || [], galeri: r.galeri, video: r.video || [] };
      return json(res, 200, daftarBat().map(b => ({ ...b, terakhir: terakhir[b.id] || null })));
    }
    if (p === '/api/status') return json(res, 200, statusUmum());
    if (p === '/api/suite') { try { return json(res, 200, JSON.parse(fs.readFileSync(FILE_SUITE, 'utf8'))); } catch { return json(res, 200, []); } }
    if (p === '/api/log-aktif') return json(res, 200, aktif ? { runId: aktif.runId, log: aktif.log.slice(-3000), tests: aktif.tests } : null);
    if (p === '/api/galeri') return json(res, 200, daftarGaleri());
    if (p === '/api/video') return json(res, 200, daftarVideo());
    if (p.startsWith('/api/galeri/')) {
      const nama = p.slice('/api/galeri/'.length);
      if (!/^run-[\w-]+$/.test(nama)) return json(res, 400, { galat: 'nama album salah' });
      try { return json(res, 200, JSON.parse(fs.readFileSync(path.join(DIR_GALERI, nama, 'galeri.json'), 'utf8'))); }
      catch { return json(res, 200, { id: nama, entri: [], selesai: false }); }
    }
    if (p === '/api/overview') return json(res, 200, overview());
    if (p === '/api/riwayat') return json(res, 200, riwayatLengkap().slice().reverse());
    // dipakai halaman untuk mendeteksi server versi lama (file server.js sudah diperbarui tapi jendela belum dibuka ulang)
    if (p === '/api/versi') {
      let ubah = 0; for (const f of [__filename, path.join(AKAR, 'galeri-reporter.ts')]) { try { ubah = Math.max(ubah, fs.statSync(f).mtimeMs); } catch {} }
      return json(res, 200, { versi: VERSI, perluBukaUlang: ubah > MULAI_SERVER });
    }
    if (p.startsWith('/api/log/')) {
      const id = p.slice('/api/log/'.length);
      if (!/^[\w-]+$/.test(id)) return json(res, 400, { galat: 'id salah' });
      return kirimFile(res, path.join(DIR_LOG, id + '.txt'), DIR_LOG);
    }
    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write(`event: status\ndata: ${JSON.stringify(statusUmum())}\n\n`);
      pendengar.add(res);
      const detak = setInterval(() => res.write(': detak\n\n'), 20000);
      req.on('close', () => { clearInterval(detak); pendengar.delete(res); });
      return;
    }
    if (p.startsWith('/hasil/')) return kirimFile(res, path.join(DIR_HASIL, p.slice('/hasil/'.length)), DIR_HASIL);
    if (p.startsWith('/dashboard/')) return kirimFile(res, path.join(DIR_DASH, p.slice('/dashboard/'.length)), DIR_DASH);
    res.writeHead(404); res.end('Tidak ditemukan');
  } catch (e) {
    json(res, 500, { galat: e.message });
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`\n[QA HUB] Port ${PORT} sudah dipakai — kemungkinan dashboard SUDAH berjalan di jendela lain.`);
    console.log(`         Buka saja: http://localhost:${PORT}\n`);
    process.exit(2);
  }
  throw e;
});
server.listen(PORT, '127.0.0.1', () => {
  console.log('============================================================');
  console.log(' ASDP QA HUB berjalan di  http://localhost:' + PORT);
  console.log(' Biarkan jendela ini TERBUKA selama memakai dashboard.');
  console.log(' Tutup jendela ini (atau Ctrl+C) untuk mematikan dashboard.');
  console.log('============================================================');
});
process.on('SIGINT', () => { hentikan(); process.exit(0); });
