import { launch, boot } from './browser.mjs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('./fixtures/replay-v9-container.bloxdreplay', import.meta.url));
const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1100, height: 720 } });
const page = await context.newPage(); page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const importedRecord = source => page.evaluate(source => {
  const record = STUDIO.objects.find(record => record.options?.replay?.source === source);
  return record ? {
    name: record.name, keys: record.character.keys.map(key => ({ time: key.time, position: key.position, rotation: key.rotation })),
    skinData: record.character.skinData || null, hasMap: !!record.character.material.map,
    mapSize: record.character.material.map?.image ? [record.character.material.map.image.width, record.character.material.map.image.height] : null,
  } : null;
}, source);

try {
  await boot(page);
  assert.equal(await page.locator('#import-replay').count(), 1, 'exactly one project-menu replay entry');
  await page.click('#open-project-menu');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#import-replay')]);
  await chooser.setFiles(fixture);
  await page.waitForFunction(() => document.querySelector('#replay-dialog').open);
  assert.equal(await page.inputValue('#replay-radius'), '32');
  assert.equal(await page.inputValue('#replay-optimization'), '0');
  await page.click('#replay-import');
  await page.waitForFunction(() => !document.querySelector('#replay-dialog').open);
  const imported = await importedRecord('replay-v9-container.bloxdreplay');
  assert(imported, 'binary replay creates a character record');
  assert.equal(imported.keys.length, 2); assert.equal(imported.keys[1].time, .05);
  assert.equal(await page.evaluate(() => STUDIO.world.get(5, 0, 5)), 'stone');
  assert(imported.hasMap); assert.equal(imported.skinData, null);

  // Import is one undoable scene operation, not a partial scene mutation.
  await page.evaluate(() => STUDIO.undo());
  assert.equal(await importedRecord('replay-v9-container.bloxdreplay'), null);
  await page.evaluate(() => STUDIO.redo());
  assert(await importedRecord('replay-v9-container.bloxdreplay'));

  // A valid 64×64 skin is embedded for the existing project/.bbmodel paths.
  const skin = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d'); context.fillStyle = '#e84b3c'; context.fillRect(0, 0, 64, 64);
    context.fillStyle = '#f2c14e'; context.fillRect(16, 16, 32, 32); return canvas.toDataURL('image/png');
  });
  const withSkin = { players: [{ id: 'skin', name: 'Skinned', skin, samples: [{ tick: 0, pos: [0, 0, 0], rot: [0, 0, 0] }] }], blocks: { '0,0,0': 'stone' } };
  await page.setInputFiles('#replay-file', { name: 'with-skin.bloxdreplay', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify(withSkin)) });
  await page.waitForFunction(() => document.querySelector('#replay-dialog').open);
  await page.click('#replay-import');
  await page.waitForFunction(() => !document.querySelector('#replay-dialog').open);
  const skinned = await importedRecord('with-skin.bloxdreplay');
  assert(skinned?.skinData.startsWith('data:image/png')); assert.deepEqual(skinned.mapSize, [64, 64]);

  // A malformed skin resolves to the default texture instead of rejecting.
  const bad = { players: [{ id: 'bad', name: 'Fallback', skin: 'data:image/png;base64,bm90LWEtcG5n', samples: [{ tick: 0, pos: [0, 0, 0], rot: [0, 0, 0] }] }], blocks: { '0,0,0': 'stone' } };
  await page.setInputFiles('#replay-file', { name: 'bad-skin.bloxdreplay', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify(bad)) });
  await page.waitForFunction(() => document.querySelector('#replay-dialog').open);
  await page.click('#replay-import');
  await page.waitForFunction(() => !document.querySelector('#replay-dialog').open);
  const fallback = await importedRecord('bad-skin.bloxdreplay');
  assert(fallback); assert.equal(fallback.skinData, null); assert(fallback.hasMap); assert.equal(fallback.keys.length, 1);

  // The slider is a percentage; full optimization must retain only endpoints.
  const dense = { players: [{ id: 'dense', name: 'Dense', samples: Array.from({ length: 5 }, (_, tick) => ({ tick, pos: [tick * .03, 0, 0], rot: [0, 0, 0] })) }], blocks: {} };
  await page.setInputFiles('#replay-file', { name: 'dense.bloxdreplay', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify(dense)) });
  await page.waitForFunction(() => document.querySelector('#replay-dialog').open);
  await page.locator('#replay-optimization').evaluate(element => { element.value = '100'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#replay-import');
  await page.waitForFunction(() => !document.querySelector('#replay-dialog').open);
  assert.equal((await importedRecord('dense.bloxdreplay'))?.keys.length, 2);

  const overlay = await page.evaluate(() => {
    const transfer = new DataTransfer(); transfer.items.add(new File([new Uint8Array([9])], 'drop.bloxdreplay'));
    window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: transfer, bubbles: true }));
    const result = { text: document.querySelector('#drop-overlay h2').textContent, hidden: document.querySelector('#drop-overlay').hidden };
    window.dispatchEvent(new DragEvent('dragleave', { dataTransfer: transfer, bubbles: true })); return result;
  });
  assert.equal(overlay.text, 'Drop .bloxdreplay to Import'); assert.equal(overlay.hidden, false);
  assert.deepEqual(errors, []);
  console.log('PASS Bloxd replay browser: menu/dialog, binary import, timeline, undo/redo, skin success/fallback and drag overlay.');
} finally { await browser.close(); }
