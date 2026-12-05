import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAssets } from '../scripts/assets.mjs';
import { createApp } from '../src/worker.js';

test('About displays a real animated GIF without playback controls and serves a reduced-motion still', async () => {
  const app = createApp(readAssets());
  const get = path => app.fetch(new Request('https://tap.example.test' + path), {});
  const page = await get('/about');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.doesNotMatch(html, /data-tap-play|about-tap-demo|<video/);
  const gifPath = html.match(/<img class="about-stage-photo" src="(\/assets\/about-nfc-demo\.gif\?v=[a-f0-9]+)"/)?.[1];
  assert.ok(gifPath);
  const gif = await get(gifPath);
  assert.equal(gif.headers.get('content-type'), 'image/gif');
  const bytes = Buffer.from(await gif.arrayBuffer());
  assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a');
  const loopExtension = Buffer.from('21ff0b4e45545343415045322e300301000000', 'hex');
  assert.ok(bytes.includes(loopExtension), 'GIF must repeat indefinitely');
  assert.ok(bytes.length > 10000 && bytes.length < 4200000);
  const stillPath = html.match(/<source media="\(prefers-reduced-motion: reduce\)" srcset="(\/assets\/about-nfc-still\.jpg\?v=[a-f0-9]+)"/)?.[1];
  assert.ok(stillPath);
  assert.equal((await get(stillPath)).headers.get('content-type'), 'image/jpeg');
});
