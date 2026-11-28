import type { APIRequestContext } from '@playwright/test';

/**
 * fetch dengan percobaan ulang KHUSUS gangguan jaringan server dev (ECONNRESET / socket hang up), maks 3 percobaan.
 * Bukan untuk menutupi bug: status HTTP apa pun (4xx/5xx) dikembalikan apa adanya, error lain langsung dilempar.
 */
export async function fetchUlang(req: APIRequestContext, url: string, opsi: Parameters<APIRequestContext['fetch']>[1] = {}) {
  for (let i = 1; ; i++) {
    try {
      return await req.fetch(url, opsi);
    } catch (e) {
      if (i >= 3 || !/ECONNRESET|socket hang up/i.test(String(e))) throw e;
      console.log(`[JARINGAN] ${url.split('?')[0]} putus, ulang ${i}/2`);
      await new Promise((r) => setTimeout(r, 2_000 * i));
    }
  }
}
