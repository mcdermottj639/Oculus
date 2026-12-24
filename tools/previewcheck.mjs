// The launcher and the flat preview, in an ordinary browser with no headset. Run from the root:
//   npm ci --prefix tools && (cd tools && npx playwright install chromium)
//   node tools/previewcheck.mjs [--shots /outside/repo/results]
// Set CHROMIUM_PATH to use an existing Chromium. Everything runs on this checkout with made-up
// data (?sample=1). Nothing outside this folder is requested. Headset checks: tools/vrcheck.mjs.
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { chromium } = createRequire(import.meta.url)('playwright');
const { shots } = parseArgs({ options: { shots: { type: 'string' } } }).values;
if (shots) await mkdir(shots, { recursive: true });
const root = fileURLToPath(new URL('../', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(root, path === '/' ? 'index.html' : path);
  if (!file.startsWith(root.endsWith(sep) ? root : root + sep) || !(await stat(file).catch(() => null))?.isFile())
    return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
});

// xr: what navigator.xr answers. 'none' = no WebXR, 'silent' = it never answers.
async function open({ size = [500, 720], xr = 'no', query = '?sample=1', noWebGL = false, slow = 0, broken = false } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin + '/' !== base && url.protocol.startsWith('http')) return route.abort();
    if (url.pathname === '/src/main.js') {
      if (broken) return route.fulfill({ status: 404, body: '' });
      if (slow) await new Promise((later) => setTimeout(later, slow));
    }
    return route.continue();
  });
  await page.addInitScript(
    ([xr, noWebGL]) => {
      const answers = { yes: async () => true, no: async () => false, silent: () => new Promise(() => {}) };
      Object.defineProperty(navigator, 'xr', {
        value: xr === 'none' ? undefined : { isSessionSupported: answers[xr], addEventListener() {} },
      });
      if (!noWebGL) return;
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
      };
    },
    [xr, noWebGL],
  );
  const began = Date.now();
  await page.goto(base + query, { waitUntil: 'commit' });
  const says = async (words, within = 9000) => {
    await page.waitForFunction((w) => document.getElementById('support')?.textContent.includes(w), words, { timeout: within });
    return Date.now() - began;
  };
  return { page, errors, says, close: () => context.close() };
}
const shot = (page, name) => shots && page.screenshot({ path: join(shots, name + '.png') });
const previewOpen = (page) =>
  page.waitForFunction(() => document.getElementById('ui').hidden && !document.getElementById('flatdock').hidden);

// ---------- the launcher ----------
for (const xr of ['none', 'no']) {
  const { page, says, errors, close } = await open({ xr });
  await says('No headset found');
  assert(await page.locator('#enter-vr').isDisabled(), xr + ': Enter stays off without a headset');
  await page.click('#hide-menu');
  await previewOpen(page);
  assert.deepEqual(errors, [], xr);
  await close();
}
{
  const { page, says, errors, close } = await open({ xr: 'silent' });
  const after = await says('Nothing answered in 5 seconds');
  assert(after < 9000, 'a silent browser is not waited for');
  assert(await page.locator('#enter-vr').isEnabled(), 'a slow headset can still enter');
  await page.click('#hide-menu');
  await previewOpen(page);
  assert.deepEqual(errors, []);
  await close();
}
{
  // The page is up but the app is still on its way: say so, and remember an early tap.
  const { page, says, errors, close } = await open({ slow: 7000 });
  await says('The preview is still loading');
  await page.click('#hide-menu');
  await previewOpen(page);
  assert.deepEqual(errors, []);
  await close();
}
{
  const { page, says, close } = await open({ broken: true });
  await says('did not load');
  assert.equal(await page.textContent('#hide-menu'), 'Reload');
  await close();
}
{
  const { page, says, errors, close } = await open({ xr: 'yes' });
  await says('Headset ready.');
  assert(await page.locator('#enter-vr').isEnabled());
  assert(await page.locator('#ui').isVisible(), 'a headset stays on the launcher');
  assert.equal(await page.locator('#launch.no-headset').count(), 0);
  assert.deepEqual(errors, []);
  await close();
}
console.log('Launcher: no WebXR, no headset, silent, slow, broken and headset ready all answer.');

// ---------- the preview ----------
const zones = ['ops', 'invest', 'sports', 'study'];
// Everything a visitor can read in the page version: its size, and whether any of it is cut off.
const readPage = (page) =>
  page.evaluate(() => {
    const out = { words: [], small: [], cut: [], sideways: document.documentElement.scrollWidth - innerWidth };
    const box = document.querySelector('#reader article > div').getBoundingClientRect();
    const walk = document.createTreeWalker(document.querySelector('#reader .reading .sheet'), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const words = walk.currentNode.textContent.trim();
      if (!words) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      out.words.push(words);
      if (parseFloat(getComputedStyle(walk.currentNode.parentElement).fontSize) < 14) out.small.push(words);
      if (r.left < box.left - 1 || r.right > box.right + 1) out.cut.push(words);
    }
    return out;
  });
let panelsRead = 0;
for (const noWebGL of [false, true]) {
  const { page, says, errors, close } = await open({ noWebGL });
  await says(noWebGL ? 'cannot draw the 3D room' : 'No headset found');
  await shot(page, `500-launcher${noWebGL ? '-no-3d' : ''}`);
  await page.click('#hide-menu');
  await previewOpen(page);
  for (const zone of zones) {
    await page.click(`#flatdock [data-zone="${zone}"]`);
    const names = await page.locator('#paneldock button:visible').allTextContents();
    for (const [i, name] of names.entries()) {
      await page.locator('#paneldock button:visible').nth(i).click();
      await page.waitForTimeout(250);
      for (const large of [false, true]) {
        await page.waitForTimeout(60);
        const at = `${zone}, ${name}${large ? ', enlarged' : ''}${noWebGL ? ', no 3D' : ''}`;
        assert.equal(await page.locator('#reader article').count(), 1, at + ': one panel at a time');
        const { words, small, cut, sideways } = await readPage(page);
        assert(words.length > 3, at + ': the panel has words');
        assert.deepEqual(small, [], at + ': text under 14 px');
        assert.deepEqual(cut, [], at + ': cut off at the side');
        assert(sideways <= 0, at + ': the page scrolls sideways');
        assert.doesNotMatch(words.join(' | '), /\blive\b/i, at + ': sample data never says live');
        if (!noWebGL) await shot(page, `500-${zone}-${i + 1}${large ? '-enlarged' : ''}`);
        await page.click('#text-size');
      }
      panelsRead++;
    }
  }
  // A tap on the page does what the same tap does on the panel in the headset.
  for (const [zone, tap, then] of [
    ['sports', /^NFL.*Sample · /s, /Compare/],
    ['study', /Show answer/, /\bAnswer\b/],
    ['invest', /Healthcare/, /All sectors/],
    ['ops', /Failed/, /Failed · \d/],
  ]) {
    await page.click(`#flatdock [data-zone="${zone}"]`);
    await page.locator('#paneldock button:visible').first().click();
    await page.locator('#reader .sheet .r-tap', { hasText: tap }).first().click();
    await page.waitForFunction(
      ([source, flags]) => new RegExp(source, flags).test(document.querySelector('#reader .sheet').innerText),
      [then.source, then.flags],
    );
  }
  assert(await page.locator('#sample-tag').isVisible());
  assert.deepEqual(errors, []);
  await close();
}
console.log(`Preview at 500 px: ${panelsRead} panel views, each at both sizes, with and without 3D. Taps work.`);

for (const size of [
  [960, 676],
  [1440, 900],
]) {
  const { page, says, errors, close } = await open({ size });
  await says('No headset found');
  await shot(page, size[0] + '-launcher');
  await page.click('#hide-menu');
  await previewOpen(page);
  await page.waitForFunction(() => window.__shq?.status().built, null, { timeout: 60000 });
  for (const zone of zones) {
    await page.click(`#flatdock [data-zone="${zone}"]`);
    await page.waitForTimeout(1200);
    await shot(page, `${size[0]}-${zone}`);
  }
  // Folding the phone and opening it again keeps the visitor in the preview.
  await page.setViewportSize({ width: 500, height: 720 });
  await page.waitForFunction(() => document.body.classList.contains('one'));
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.waitForFunction(() => !document.body.classList.contains('one'));
  assert.deepEqual(errors, [], size.join('x'));
  await close();
}
{
  // Without ?sample=1 nothing is labelled a sample, and a feed that failed is never filled in.
  const { page, says, errors, close } = await open({ query: '' });
  await says('No headset found');
  await page.click('#hide-menu');
  await previewOpen(page);
  await page.click('#flatdock [data-zone="sports"]');
  await page.waitForTimeout(1500);
  assert(await page.locator('#sample-tag').isHidden());
  const { words } = await readPage(page);
  assert.doesNotMatch(words.join(' | '), /sample/i);
  assert.deepEqual(errors, []);
  await close();
}
console.log('Rooms at 960 and 1440 px, folding and opening, and the real app without samples: no page errors.');
await browser.close();
server.close();
