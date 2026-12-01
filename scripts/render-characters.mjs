import { mkdir, writeFile } from 'node:fs/promises';
import { CHARACTER_IDS } from '../src/characters/Characters.js';
import { assertNoPageErrors, attachDiagnostics, ensureServer, launchBrowser } from './lib/browserHarness.mjs';

// Bake the actual game models once. The start screen only loads the baked WebPs.
const server = await ensureServer(process.env.FPS_BASE_URL ?? 'http://127.0.0.1:4186');
let browser;
try {
  browser = await launchBrowser();
  const page = await browser.newPage();
  const diagnostics = attachDiagnostics(page);
  const url = new URL('/__character_portraits', server.baseURL).href;
  await page.route(url, (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta charset="utf-8"><script type="module" src="/scripts/lib/characterStudio.js"></script>',
  }));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.renderCharacterPortrait === 'function');
  const directory = new URL('../src/ui/character-art/', import.meta.url);
  await mkdir(directory, { recursive: true });
  for (const id of CHARACTER_IDS) {
    const portrait = await page.evaluate((id) => window.renderCharacterPortrait(id), id);
    const prefix = 'data:image/webp;base64,';
    if (!portrait.startsWith(prefix)) throw new Error(`Unable to encode ${id} portrait`);
    await writeFile(new URL(`${id}.webp`, directory), Buffer.from(portrait.slice(prefix.length), 'base64'));
  }
  assertNoPageErrors(diagnostics);
} finally {
  await browser?.close();
  await server.stop();
}
