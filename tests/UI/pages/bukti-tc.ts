import fs from 'fs';
import path from 'path';
import type { Page } from '@playwright/test';

/**
 * Simpan screenshot bukti bernama TC ID sheet, mis. buktiTC(page, 'TC-FNM-01-01')
 * → hasil/bukti-tc/TC-FNM-01-01.png ; kalau sudah ada → _2, _3, dst.
 * Panggil di MOMEN HASIL (toast, tabel berubah, pesan validasi).
 * Tidak pernah membuat test gagal: kalau screenshot gagal, hanya dicatat di log.
 */
export async function buktiTC(page: Page, tcId: string): Promise<string | undefined> {
  const folder = path.join(process.cwd(), 'hasil', 'bukti-tc');
  try {
    fs.mkdirSync(folder, { recursive: true });
    let file = path.join(folder, `${tcId}.png`);
    for (let n = 2; fs.existsSync(file); n++) file = path.join(folder, `${tcId}_${n}.png`);
    await page.screenshot({ path: file, fullPage: false });
    return file;
  } catch (e) {
    console.warn(`buktiTC ${tcId} gagal: ${(e as Error).message}`);
    return undefined;
  }
}
