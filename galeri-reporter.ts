/**
 * GALERI REPORTER (3 Des 2026) — satu "album" screenshot untuk setiap run.
 *
 *  - Folder : hasil/bukti/run-<id>/  (id = QA_RUN_ID dari dashboard; tanpa dashboard = cap waktu)
 *             Satu .bat bisa memanggil Playwright beberapa kali (login, test, kelompok 1-3) → QA_RUN_ID sama → album sama.
 *  - Isi    : screenshot akhir tiap test UI (playwright.config: screenshot 'on') + daftar galeri.json
 *             Test API tidak punya layar → kartu berisi "cetakan" (permintaan & jawaban yang dicetak test).
 *  - Hemat  : foto test LULUS tanpa temuan diubah ke JPEG (kualitas 70) di akhir run; foto GAGAL/TEMUAN tetap PNG tajam.
 *  - Dibaca : dashboard (halaman Galeri) secara langsung selama run berjalan, dan kualitas-reporter (kolom "screenshot").
 * Folder hasil/ tidak masuk git (screenshot bisa memuat data pribadi).
 */
import type { FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const bersih = (s: string) =>
  s
    .replace(/\u001b\[[0-9;]*m/g, '')
    .replace(/Bearer\s+[^\s'"]+/gi, 'Bearer ***')
    .replace(/("?(?:password|pass|token|access_token|refresh_token)"?\s*[:=]\s*)"[^"]*"/gi, '$1"***"')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '***@***')
    .replace(/(?<![\d-])(?:\+?62|0)\d{8,12}(?!\d)/g, '***');
const dua = (n: number) => String(n).padStart(2, '0');

export type EntriGaleri = {
  kunci: string; no: number; idTest: string; berkas: string; nama: string; proyek: string;
  status: 'passed' | 'failed' | 'flaky' | 'skipped';
  temuan: string[]; durasiMs: number; percobaan: number; waktu: number;
  gambar: string[];   // path relatif folder hasil/, mis. bukti/run-x/007_VC-01_1.png (urut: foto langkah 1..n, lalu layar akhir)
  label: string[];    // keterangan tiap gambar (sejajar dengan gambar), mis. "toBeVisible · getByText('Berhasil')" / "Layar akhir test"
  bukti: string[];    // screenshot temuan yang diambil test sendiri (anotasi 'bukti')
  pesan: string;      // pesan galat singkat bila gagal
  cetakan: string;    // keluaran test (untuk test API)
};
type Manifest = { id: string; mulai: number; diperbarui: number; selesai: boolean; entri: EntriGaleri[] };

class GaleriReporter implements Reporter {
  private folder = '';
  private relFolder = '';
  private manifest!: Manifest;
  private cetakan = new Map<string, string[]>();
  private urut = 0;

  onBegin(_c: unknown, _s: Suite) {
    const d = new Date();
    const stempel = `${d.getFullYear()}${dua(d.getMonth() + 1)}${dua(d.getDate())}-${dua(d.getHours())}${dua(d.getMinutes())}${dua(d.getSeconds())}`;
    const id = (process.env.QA_RUN_ID || stempel).replace(/[^\w-]/g, '');
    this.relFolder = `bukti/run-${id}`;
    this.folder = path.join(process.cwd(), 'hasil', 'bukti', `run-${id}`);   // dibuat saat test pertama selesai
    try {
      this.manifest = JSON.parse(fs.readFileSync(path.join(this.folder, 'galeri.json'), 'utf8'));
      this.manifest.selesai = false;
    } catch {
      this.manifest = { id, mulai: Date.now(), diperbarui: Date.now(), selesai: false, entri: [] };
    }
    this.urut = this.manifest.entri.reduce((m, e) => Math.max(m, e.no), 0);
    (globalThis as any).__qaGaleri = (globalThis as any).__qaGaleri || {};
  }

  onStdOut(chunk: string | Buffer, test?: TestCase) {
    if (!test) return;
    const d = this.cetakan.get(test.id) ?? [];
    d.push(chunk.toString());
    this.cetakan.set(test.id, d);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    try { this.catat(test, result); } catch (e) { console.log('[galeri] gagal mencatat:', (e as Error).message); }
  }

  private catat(test: TestCase, result: TestResult) {
    const jalur = test.titlePath();
    const idx = jalur.findIndex((x) => /\.spec\.ts$/.test(x));
    const nama = jalur.slice(idx + 1).join(' > ');
    const berkas = idx >= 0 ? jalur[idx] : path.basename(test.location.file);
    const proyek = test.parent.project()?.name ?? '';
    const idTest = (test.title.match(/\b[A-Z]{1,5}-[A-Z]?\d+[A-Z]?\b/) ?? [])[0] ?? '';
    const anotasi = [...test.annotations, ...(result.annotations ?? [])];
    const temuan = [...new Set(anotasi.filter((a) => a.type === 'temuan').map((a) => bersih(a.description ?? '')))].filter(Boolean);
    const bukti = [...new Set(anotasi.filter((a) => a.type === 'bukti' && a.description).map((a) => a.description!.replace(/\\/g, '/')))];

    let status: EntriGaleri['status'] =
      result.status === 'passed' ? (result.retry > 0 ? 'flaky' : 'passed') : result.status === 'skipped' ? 'skipped' : 'failed';

    const kunci = test.id;
    const lama = this.manifest.entri.find((e) => e.kunci === kunci);
    const no = lama ? lama.no : ++this.urut;
    const slug = (idTest || 'test').replace(/[^\w-]/g, '');

    // salin foto percobaan ini (test-results/ dikosongkan tiap run baru → harus disalin):
    //  - "langkah: …" = foto di setiap pemeriksaan layar (tests/UI/pages/uji.ts), urut sesuai kejadian
    //  - "screenshot"  = layar akhir test (playwright.config: screenshot 'on'); dilewati bila sama persis dengan langkah terakhir
    fs.mkdirSync(this.folder, { recursive: true });
    const gambar: string[] = [];
    const label: string[] = [];
    let terakhir: Buffer | null = null;
    const foto = result.attachments.filter((a) => /^image\/(png|jpeg)$/.test(a.contentType) && (a.body || (a.path && fs.existsSync(a.path))));
    for (const a of foto.slice(0, 12)) {
      const isi: Buffer = a.body ?? fs.readFileSync(a.path!);
      const akhir = !a.name.startsWith('langkah:');
      if (akhir && terakhir && isi.equals(terakhir)) continue;
      terakhir = isi;
      const ext = a.contentType === 'image/jpeg' ? '.jpg' : '.png';
      const file = `${String(no).padStart(3, '0')}_${slug}${result.retry ? `_r${result.retry}` : ''}_${gambar.length + 1}${ext}`;
      fs.writeFileSync(path.join(this.folder, file), isi);
      gambar.push(`${this.relFolder}/${file}`);
      label.push(akhir ? 'Layar akhir test' : a.name.replace(/^langkah:\s*/, ''));
    }

    const pesan = status === 'failed'
      ? bersih((result.errors ?? []).map((e) => e.message ?? '').join('\n')).split('\n').filter((x) => x.trim()).slice(0, 8).join('\n')
      : '';
    const cetakan = proyek === 'api' ? bersih((this.cetakan.get(test.id) ?? []).join('').trim()).slice(-6000) : '';

    const entri: EntriGaleri = {
      kunci, no, idTest, berkas, nama, proyek, status, temuan, durasiMs: result.duration,
      percobaan: result.retry + 1, waktu: Date.now(),
      // test yang diulang (retry): foto percobaan sebelumnya tetap disimpan sebagai pembanding
      gambar: lama && status !== 'skipped' && result.retry > 0 ? [...lama.gambar, ...gambar] : gambar.length ? gambar : (lama?.gambar ?? []),
      label: lama && status !== 'skipped' && result.retry > 0
        ? [...(lama.label ?? lama.gambar.map(() => '')).map((l) => (l.startsWith('[percobaan') ? l : `[percobaan ${lama.percobaan}] ${l}`)), ...label.map((l) => `[percobaan ${result.retry + 1}] ${l}`)]
        : gambar.length ? label : (lama?.label ?? []),
      bukti, pesan: pesan || (status === 'flaky' ? lama?.pesan ?? '' : ''), cetakan,
    };
    if (lama) Object.assign(lama, entri); else this.manifest.entri.push(entri);
    (globalThis as any).__qaGaleri[test.id] = [...entri.gambar, ...entri.bukti];
    this.tulis();
  }

  private tulis() {
    this.manifest.diperbarui = Date.now();
    const tmp = path.join(this.folder, 'galeri.json.tmp');
    fs.writeFileSync(tmp, JSON.stringify(this.manifest, null, 1), 'utf8');
    fs.renameSync(tmp, path.join(this.folder, 'galeri.json'));
  }

  onEnd(_r: FullResult) {
    if (!this.manifest || !fs.existsSync(this.folder)) return; // --list / tidak ada test selesai → tidak membuat album kosong
    // foto test LULUS tanpa temuan → JPEG (hemat ruang); gagal / temuan / flaky tetap PNG
    const ubah: { e: EntriGaleri; i: number; abs: string }[] = [];
    for (const e of this.manifest.entri) {
      if (e.status !== 'passed' || e.temuan.length) continue;
      e.gambar.forEach((g, i) => { if (g.startsWith(this.relFolder + '/') && g.endsWith('.png')) ubah.push({ e, i, abs: path.join(this.folder, path.basename(g)) }); });
    }
    if (ubah.length) {
      const daftar = path.join(this.folder, 'ubah-jpeg.txt');
      fs.writeFileSync(daftar, ubah.map((u) => u.abs).join('\r\n'), 'utf8');
      const ps = `$ErrorActionPreference='Continue'; Add-Type -AssemblyName System.Drawing;
$enc=[System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' };
$p=New-Object System.Drawing.Imaging.EncoderParameters 1;
$p.Param[0]=New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality,[long]70);
foreach($f in [System.IO.File]::ReadAllLines('${daftar.replace(/'/g, "''")}')){ if(-not $f){continue}; try{ $img=[System.Drawing.Image]::FromFile($f); $img.Save(($f -replace '\\.png$','.jpg'),$enc,$p); $img.Dispose(); Remove-Item -LiteralPath $f }catch{} }`;
      try {
        execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { stdio: 'ignore', timeout: 5 * 60_000, windowsHide: true });
      } catch { /* gagal mengubah → foto PNG tetap dipakai */ }
      for (const u of ubah) {
        const jpg = u.abs.replace(/\.png$/, '.jpg');
        if (fs.existsSync(jpg) && !fs.existsSync(u.abs)) u.e.gambar[u.i] = u.e.gambar[u.i].replace(/\.png$/, '.jpg');
      }
      try { fs.unlinkSync(daftar); } catch {}
      for (const e of this.manifest.entri) (globalThis as any).__qaGaleri[e.kunci] = [...e.gambar, ...e.bukti];
    }
    this.manifest.selesai = true;
    this.tulis();
    const foto = this.manifest.entri.reduce((n, e) => n + e.gambar.length, 0);
    console.log(`\nGaleri screenshot: ${foto} foto · ${this.manifest.entri.length} test → hasil\\${this.relFolder.replace(/\//g, '\\')}\\\n`);
  }

  printsToStdio() { return false; }
}

export default GaleriReporter;
