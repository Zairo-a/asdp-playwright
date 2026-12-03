import type { FullResult, Reporter, Suite, TestCase } from '@playwright/test/reporter';
import fs from 'fs';
import path from 'path';

/**
 * REPORTER METRIK KUALITAS (Phase 3 · FW-01/FW-02, 27 Nov 2026)
 * Memisahkan status yang selama ini tercampur:
 *   PASS          lulus percobaan pertama, tanpa temuan
 *   PASS_TEMUAN   lulus tetapi mencatat temuan (bug terbuka / perlu konfirmasi) — BUKAN bukti fitur benar
 *   FLAKY         gagal lalu lulus saat diulang
 *   FAIL          gagal
 *   BLOCKED       dilewati karena prasyarat/gerbang (ALLOW_WRITE, data permanen, akun checker, web, data blocked, fixme)
 *   SKIP_BERANTAI dilewati karena test sebelumnya di rantai serial gagal
 *   EKSPLORASI    hanya mencetak, tidak menilai
 * Temuan & bukti diambil dari SEMUA percobaan (bukan hanya yang terakhir).
 * Keluaran: hasil/kualitas-terbaru.md + hasil/kualitas-terbaru.json (+ salinan bercap waktu .json).
 */

type Status = 'PASS' | 'PASS_TEMUAN' | 'FLAKY' | 'FAIL' | 'BLOCKED' | 'SKIP_BERANTAI' | 'EKSPLORASI';
type Baris = { berkas: string; nama: string; status: Status; alasan: string; temuan: string[]; bukti: string[]; percobaan: number; screenshot: string[] };

const EKSPLORASI = /\[Eksplorasi\]|\(lihat |lihat struktur|lihat keadaan|lihat nilai|yang dikirim server|\(menunggu/i;
const BERANTAI = /\bgagal\b|failed/i;
const idTemuan = (t: string) => (t.match(/^([A-Z]{2,4}-T\d+[A-Z]?)/) ?? [])[1] ?? t.split('\n')[0].slice(0, 60);
const dua = (n: number) => String(n).padStart(2, '0');

class KualitasReporter implements Reporter {
  private suite?: Suite;
  onBegin(_c: unknown, suite: Suite) { this.suite = suite; }

  onEnd(_r: FullResult) {
    const tests = this.suite?.allTests() ?? [];
    if (!tests.some((t) => t.results.length > 0)) return; // --list / tidak ada yang dijalankan

    const baris: Baris[] = tests.map((t: TestCase) => {
      const jalur = t.titlePath();
      const idx = jalur.findIndex((x) => /\.spec\.ts$/.test(x));
      const nama = jalur.slice(idx + 1).join(' > ');
      const berkas = idx >= 0 ? jalur[idx] : path.basename(t.location.file);
      const semuaAnotasi = [...t.annotations, ...t.results.flatMap((r) => r.annotations ?? [])];
      const temuan = [...new Set(semuaAnotasi.filter((a) => a.type === 'temuan').map((a) => a.description ?? ''))].filter(Boolean);
      const bukti = [...new Set(semuaAnotasi.filter((a) => a.type === 'bukti').map((a) => (a.description ?? '').replace(/\\/g, '/')))].filter(Boolean);
      const alasan = [...new Set(semuaAnotasi.filter((a) => a.type === 'skip' || a.type === 'fixme').map((a) => a.description ?? a.type))].join(' | ');
      const hasil = t.outcome();
      let status: Status;
      // skip TANPA alasan = dilewati otomatis karena test sebelumnya di grup serial gagal
      if (hasil === 'skipped') status = !alasan || (BERANTAI.test(alasan) && !/ALLOW_|PERMANEN|CHECKER|FERIZY|Blocked/i.test(alasan)) ? 'SKIP_BERANTAI' : 'BLOCKED';
      else if (hasil === 'unexpected') status = 'FAIL';
      else if (hasil === 'flaky') status = 'FLAKY';
      else if (EKSPLORASI.test(nama)) status = 'EKSPLORASI';
      else status = temuan.length ? 'PASS_TEMUAN' : 'PASS';
      // screenshot album run (diisi galeri-reporter.ts, path relatif folder hasil/)
      const screenshot: string[] = ((globalThis as any).__qaGaleri?.[t.id] ?? []).filter((x: string) => !bukti.includes(x));
      return { berkas, nama, status, alasan, temuan, bukti, percobaan: t.results.length, screenshot };
    });

    const hit = (s: Status) => baris.filter((b) => b.status === s).length;
    const dijalankan = baris.filter((b) => !['BLOCKED', 'SKIP_BERANTAI'].includes(b.status)).length;
    const menilai = dijalankan - hit('EKSPLORASI');
    const persen = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '-');
    const temuanUnik = new Map<string, string>();
    baris.forEach((b) => b.temuan.forEach((t) => temuanUnik.set(idTemuan(t), t.split('\n')[0])));
    const flakyTemuan = baris.filter((b) => b.status === 'FLAKY' && b.temuan.length);

    const d = new Date();
    const waktu = `${dua(d.getDate())}-${dua(d.getMonth() + 1)}-${d.getFullYear()} ${dua(d.getHours())}:${dua(d.getMinutes())}`;
    const stempel = `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}_${dua(d.getHours())}-${dua(d.getMinutes())}-${dua(d.getSeconds())}`;

    const ringkasan = {
      waktu, total: baris.length, dijalankan, menilai,
      status: { PASS: hit('PASS'), PASS_TEMUAN: hit('PASS_TEMUAN'), FLAKY: hit('FLAKY'), FAIL: hit('FAIL'), BLOCKED: hit('BLOCKED'), SKIP_BERANTAI: hit('SKIP_BERANTAI'), EKSPLORASI: hit('EKSPLORASI') },
      executionPassRate: persen(hit('PASS') + hit('PASS_TEMUAN') + hit('FLAKY'), menilai),
      cleanPassRate: persen(hit('PASS'), menilai),
      defectUnik: temuanUnik.size,
    };

    const tabel = (s: Status, judul: string, isi: (b: Baris) => string) => {
      const xs = baris.filter((b) => b.status === s);
      return xs.length ? `\n## ${judul} (${xs.length})\n${xs.map((b) => `- ${b.berkas} › ${b.nama}${isi(b)}`).join('\n')}\n` : '';
    };
    const md = [
      `# Metrik kualitas run · ${waktu}`,
      '',
      '> Metrik dipisah — jangan disamakan. **Execution pass rate** = (PASS + PASS_TEMUAN + FLAKY) / test yang menilai. **Clean pass rate** = PASS murni / test yang menilai. Automation coverage & requirement coverage TIDAK dihitung di sini (lihat audit coverage).',
      '',
      '| Status | Jumlah |', '|---|---|',
      ...Object.entries(ringkasan.status).map(([k, v]) => `| ${k} | ${v} |`),
      `| **Total test** | ${ringkasan.total} |`,
      '',
      `- Test yang benar-benar menilai: **${menilai}** (dijalankan ${dijalankan}, minus eksplorasi)`,
      `- Execution pass rate: **${ringkasan.executionPassRate}** · Clean pass rate: **${ringkasan.cleanPassRate}**`,
      `- Defect unik tercatat (ID temuan): **${ringkasan.defectUnik}**${flakyTemuan.length ? ` · ${flakyTemuan.length} test FLAKY juga mencatat temuan di percobaan awal` : ''}`,
      tabel('FAIL', 'FAIL', () => ''),
      tabel('FLAKY', 'FLAKY (lulus setelah diulang — selidiki, jangan dianggap hijau)', (b) => (b.temuan.length ? ` · temuan: ${b.temuan.map(idTemuan).join(', ')}` : '')),
      tabel('PASS_TEMUAN', 'PASS + TEMUAN (bug terbuka / perlu konfirmasi)', (b) => ` · ${b.temuan.map(idTemuan).join(', ')}${b.bukti.length ? ` · bukti: ${b.bukti.join(', ')}` : ''}`),
      tabel('BLOCKED', 'BLOCKED (prasyarat/gerbang)', (b) => ` · ${b.alasan || '-'}`),
      tabel('SKIP_BERANTAI', 'SKIP BERANTAI (test sebelumnya gagal)', (b) => ` · ${b.alasan || '-'}`),
      temuanUnik.size ? `\n## Defect unik\n${[...temuanUnik].map(([id, j]) => `- ${j}`).join('\n')}\n` : '',
    ].join('\n');

    const folder = path.join(process.cwd(), 'hasil');
    fs.mkdirSync(folder, { recursive: true });
    const json = JSON.stringify({ ringkasan, baris }, null, 2);
    fs.writeFileSync(path.join(folder, 'kualitas-terbaru.md'), md, 'utf8');
    fs.writeFileSync(path.join(folder, 'kualitas-terbaru.json'), json, 'utf8');
    fs.writeFileSync(path.join(folder, `kualitas-${stempel}.json`), json, 'utf8');
    console.log(`\nMetrik kualitas: PASS ${ringkasan.status.PASS} · PASS+TEMUAN ${ringkasan.status.PASS_TEMUAN} · FLAKY ${ringkasan.status.FLAKY} · FAIL ${ringkasan.status.FAIL} · BLOCKED ${ringkasan.status.BLOCKED} · SKIP_BERANTAI ${ringkasan.status.SKIP_BERANTAI} → hasil\\kualitas-terbaru.md\n`);
  }
}

export default KualitasReporter;
