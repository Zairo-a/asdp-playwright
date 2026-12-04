/**
 * FOTO DI SETIAP PEMERIKSAAN (3 Des 2026) — pengganti `import { test, expect } from '@playwright/test'` untuk test UI.
 *
 * Isi file ini SAMA dengan @playwright/test (semua diekspor ulang), bedanya `expect` dibungkus:
 * setiap pemeriksaan pada LAYAR yang LULUS — expect(locator|page).toBeVisible(), toHaveText(), toHaveURL(), .not.…, expect.soft(…) —
 * langsung difoto & dilampirkan ke test dengan label, mis. "toBeVisible · getByText('Berhasil disimpan')".
 * Foto = MOMEN HASIL (toast muncul, baris tampil, pesan validasi), bukan layar akhir setelah data uji dibersihkan.
 *
 * STATUS: default MATI (QA_MAKS_FOTO=0). Galeri kini hanya berisi test GAGAL & TEMUAN.
 * Aturan hemat (bila dinyalakan): maks QA_MAKS_FOTO foto per test; foto yang sama persis dengan foto sebelumnya dilewati.
 * Pemeriksaan biasa (expect(angka).toBe(…), expect.poll) tidak difoto — tidak ada layarnya.
 * Tidak pernah membuat test gagal: bila memotret gagal, diabaikan.
 * galeri-reporter.ts menyalin foto-foto ini (lampiran bernama "langkah: …") ke album hasil/bukti/run-<id>/.
 */
import { test, expect as expectAsli, type Page, type TestInfo } from '@playwright/test';

export * from '@playwright/test';

// (3 Des 2026, permintaan user) foto test LULUS tidak dipakai lagi → default MATI (0).
// Nyalakan sementara bila perlu: set QA_MAKS_FOTO=8 sebelum menjalankan .bat.
const MAKS_FOTO = Number(process.env.QA_MAKS_FOTO || 0);
const catatan = new WeakMap<TestInfo, { jumlah: number; terakhir?: Buffer }>();

function halamanDari(subjek: any): Page | null {
  if (!subjek || typeof subjek !== 'object') return null;
  try {
    if (typeof subjek.page === 'function' && typeof subjek.locator === 'function') return subjek.page(); // Locator
    if (typeof subjek.goto === 'function' && typeof subjek.screenshot === 'function') return subjek;      // Page
  } catch { /* bukan layar */ }
  return null;
}

async function foto(page: Page, label: string) {
  let info: TestInfo;
  try { info = test.info(); } catch { return; }              // di luar test (beforeAll dsb.)
  const c = catatan.get(info) ?? { jumlah: 0 };
  catatan.set(info, c);
  if (c.jumlah >= MAKS_FOTO || page.isClosed()) return;
  try {
    const buf = await page.screenshot({ timeout: 5000 });
    if (c.terakhir && buf.equals(c.terakhir)) return;        // layar tidak berubah → tidak perlu foto lagi
    c.terakhir = buf;
    c.jumlah++;
    await info.attach(`langkah: ${label}`.slice(0, 160), { body: buf, contentType: 'image/png' });
  } catch { /* abaikan: foto hanya pelengkap */ }
}

function labelSubjek(subjek: any) {
  try {
    if (typeof subjek.locator === 'function' && typeof subjek.page === 'function') return String(subjek).replace(/^locator\('?(.*?)'?\)$/, '$1');
    return 'halaman ' + new URL(subjek.url()).pathname;
  } catch { return ''; }
}

function bungkusMatcher(m: any, subjek: any, awalan: string): any {
  const page = halamanDari(subjek);
  if (!page) return m;
  return new Proxy(m, {
    get(target, prop, recv) {
      const v = Reflect.get(target, prop, recv);
      if (prop === 'not') return bungkusMatcher(v, subjek, awalan + 'not.');
      if (typeof v !== 'function' || typeof prop !== 'string') return v;
      return (...args: unknown[]) => {
        const r = v.apply(target, args);
        if (r && typeof r.then === 'function') {
          return r.then(async (hasil: unknown) => { await foto(page, `${awalan}${prop} · ${labelSubjek(subjek)}`); return hasil; });
        }
        return r;
      };
    },
  });
}

const expectFoto: typeof expectAsli = new Proxy(expectAsli, {
  apply(target, thisArg, args: any[]) {
    return bungkusMatcher(Reflect.apply(target, thisArg, args), args[0], '');
  },
  get(target, prop, recv) {
    const v = Reflect.get(target, prop, recv);
    if (prop === 'soft' && typeof v === 'function') {
      return (subjek: any, ...sisa: any[]) => bungkusMatcher(v.call(target, subjek, ...sisa), subjek, 'soft.');
    }
    return v;
  },
});

export { test, expectFoto as expect };
