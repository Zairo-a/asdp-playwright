import { test, type APIRequestContext } from '@playwright/test';
import { getToken } from '../../helpers';

/**
 * Alat bantu bersama untuk test API per modul (tests/API/*.spec.ts).
 * - panggil(): kirim permintaan + cetak "→ permintaan / ← jawaban" (jadi bukti di laporan test API)
 * - catatTemuan(): catat bug berformat Langkah / Ekspektasi / Aktual TANPA menggagalkan test
 *   (sama seperti cekTemuan di test layar, tapi tanpa screenshot)
 */

export type Hdr = Record<string, string>;

export async function authHdr(request: APIRequestContext): Promise<Hdr> {
  return {
    Authorization: `Bearer ${await getToken(request)}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

export const HDR_TANPA_TOKEN: Hdr = { Accept: 'application/json', 'Content-Type': 'application/json' };

const jeda = (ms: number) => new Promise((s) => setTimeout(s, ms));
const potong = (s: string, n = 400) => (s.length > n ? s.slice(0, n) + ' …' : s);

export type Jawaban = { s: number; b: any };

/** Kirim permintaan (ulang maks 3x bila koneksi putus) dan cetak ringkasannya. `diam` = jangan cetak. */
export async function panggil(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  opt: { headers: Hdr; data?: any; params?: Record<string, string | number>; diam?: boolean },
): Promise<Jawaban> {
  let galat: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await request.fetch(url, {
        method,
        headers: opt.headers,
        params: opt.params as any,
        data: opt.data === undefined ? undefined : JSON.stringify(opt.data),
      });
      let b: any;
      try { b = await r.json(); } catch { b = undefined; }
      if (!opt.diam) {
        const q = opt.params ? '?' + new URLSearchParams(Object.entries(opt.params).map(([k, v]) => [k, String(v)])).toString() : '';
        const isi = opt.data === undefined ? '' : ' ' + potong(JSON.stringify(opt.data), 300);
        const jwb = b === undefined ? '(bukan JSON)' : potong(JSON.stringify({ message: b?.message, errors: b?.errors, result: b?.result }));
        console.log(`→ ${method} ${url}${q}${isi}\n← ${r.status()} ${jwb}`);
      }
      return { s: r.status(), b };
    } catch (e) {
      galat = e;
      await jeda(1000);
    }
  }
  throw galat;
}

export type TemuanAPI = {
  /** ID temuan, mis. "KGA-T01" */
  id: string;
  judul: string;
  langkah: string[];
  ekspektasi: string;
  aktual: string;
  /** true = sesuai ekspektasi (tidak ada bug) */
  lolos: boolean;
};

/** Catat temuan bila `lolos` false. Test tetap hijau; temuan tampil di "Temuan tercatat" di laporan. */
export function catatTemuan(t: TemuanAPI) {
  if (t.lolos) return false;
  const teks =
    `${t.id} — ${t.judul}\n` +
    `Langkah:\n${t.langkah.map((l, i) => `  ${i + 1}. ${l}`).join('\n')}\n` +
    `Ekspektasi: ${t.ekspektasi}\n` +
    `Aktual: ${t.aktual}`;
  test.info().annotations.push({ type: 'temuan', description: teks });
  console.log(`[TEMUAN] ${teks}`);
  return true;
}

/** Cari kunci `kunci` di mana pun di dalam objek JSON (untuk balasan yang dibungkus berlapis). */
export function cariKunci(o: any, kunci: string): any {
  if (!o || typeof o !== 'object') return undefined;
  if (kunci in o) return o[kunci];
  for (const v of Object.values(o)) {
    const x = cariKunci(v, kunci);
    if (x !== undefined) return x;
  }
  return undefined;
}

const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const acak = (n: number) => Array.from({ length: n }, () => HURUF[Math.floor(Math.random() * HURUF.length)]).join('');
