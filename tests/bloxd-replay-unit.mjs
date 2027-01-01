import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zlibSync, gzipSync, deflateSync, unzlibSync } from '../vendor/fflate.js';
import {
  decodeReplay, prepareReplayWorld, computeReplayBounds, cullHiddenBlocks,
  reduceReplaySamples, mapReplayBlocks, isBloxdReplayBytes, isReplayFileName,
} from '../lib/bloxd-replay.js';
import { replayTimelineKeys } from '../lib/replay-timeline.js';

const fixture = new Uint8Array(readFileSync(new URL('./fixtures/replay-v9.bloxdreplay', import.meta.url)));
const containerFixture = new Uint8Array(readFileSync(new URL('./fixtures/replay-v9-container.bloxdreplay', import.meta.url)));
const bytes = value => new TextEncoder().encode(value);

assert(isReplayFileName('match.BLOXDREPLAY'));
assert(!isReplayFileName('match.json'));
assert(isBloxdReplayBytes(new Uint8Array([9, 0, 0, 0])));
assert(isBloxdReplayBytes(new Uint8Array([9])));

// A standards-encoded Avro fixture: two player ticks, a 32³ RLE chunk and a
// structural edit. The area radius determines which part of the chunk is read.
const replay = decodeReplay('fixture.bloxdreplay', fixture, { radius: 8 });
assert.equal(replay.format, 'avro');
assert.equal(replay.players.length, 1);
assert.equal(replay.players[0].name, 'Bob');
assert.deepEqual(replay.players[0].samples.map(sample => sample.tick), [0, 1]);
assert.equal(replay.players[0].samples[1].x, 1);
assert.equal(replay.players[0].samples[1].yaw, Math.PI / 2);
assert.equal(replay.world.cells.get('0,0,0'), 'stone');
assert.equal(replay.world.cells.get('5,0,5'), 'stone');
assert.equal(replay.world.total, 28);
const visible = prepareReplayWorld(replay, { isSolid: () => true });
assert.equal(visible.total, 27); // the center of the 3×3×3 cube is hidden
assert(!visible.cells.has('1,1,1'));

// The same Avro payload in the genuine v9 container (4-byte version, nonce,
// ChaCha20 and raw deflate) must produce exactly the same replay data.
const genuine = decodeReplay('genuine.bloxdreplay', containerFixture, { radius: 8 });
assert.equal(genuine.format, 'avro');
assert.deepEqual(genuine.players, replay.players);
assert.deepEqual([...genuine.world.cells], [...replay.world.cells]);
assert.equal(genuine.world.total, 28);
assert.throws(() => decodeReplay('truncated.bloxdreplay', containerFixture.subarray(0, 12)), /not a readable/);

// Both version widths and the reference decoder's 12-byte raw-deflate header.
const avro = unzlibSync(fixture.subarray(4)), raw = deflateSync(avro);
for (const [name, version] of [['uint32', new Uint8Array([9, 0, 0, 0])], ['uint8', new Uint8Array([9])]]) {
  const file = new Uint8Array(version.length + 12 + raw.length);
  file.set(version); file.set(raw, version.length + 12);
  const decoded = decodeReplay(name + '.bloxdreplay', file, { radius: 8 });
  assert.equal(decoded.players.length, 1, name);
  assert.equal(decoded.world.cells.get('5,0,5'), 'stone', name);
}

// Plain JSON and all three common compression wrappers remain supported.
const json = {
  players: [{ id: 'p1', name: 'Alice', samples: [
    { tick: 0, pos: [1, 1, 1], rot: [0, 0, 0] },
    { tick: 20, pos: [2, 1, 1], rot: [0, Math.PI / 2, 0] },
  ] }],
  blocks: {},
};
for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) json.blocks[`${x},${y},${z}`] = 'stone';
const jsonBytes = bytes(JSON.stringify(json));
for (const [name, data] of [['raw', jsonBytes], ['zlib', zlibSync(jsonBytes)], ['gzip', gzipSync(jsonBytes)], ['deflate', deflateSync(jsonBytes)]]) {
  const decoded = decodeReplay(name + '.bloxdreplay', data, { radius: 2 });
  assert.equal(decoded.format, 'json', name);
  assert.equal(decoded.players[0].name, 'Alice', name);
  assert.equal(decoded.players[0].samples[1].tick, 20, name);
  assert.equal(prepareReplayWorld(decoded, { isSolid: () => true }).total, 26, name);
}

// Zero-length runs do not end a chunk, while incomplete chunks are malformed.
const chunkedJSON = {
  players: [{ id: 'chunk-player', name: 'Chunk Player', samples: [{ tick: 0, pos: [0, 0, 0] }] }],
  initialChunks: [{ chunkPos: [0, 0, 0], rle: [0, 99, 1, 28, 255, 255, 1, 0] }],
};
const chunked = decodeReplay('zero-run.bloxdreplay', bytes(JSON.stringify(chunkedJSON)));
assert.equal(chunked.world.cells.get('0,0,0'), 'stone');
assert.throws(() => decodeReplay('short-chunk.bloxdreplay', bytes(JSON.stringify({
  ...chunkedJSON, initialChunks: [{ chunkPos: [0, 0, 0], rle: [1, 28] }],
}))), /Invalid chunk size/);
const radiusZero = decodeReplay('radius-zero.bloxdreplay', jsonBytes, { radius: 0 });
assert.equal(prepareReplayWorld(radiusZero, { isSolid: () => true, cull: false }).total, 2);
const deferredRadius = decodeReplay('deferred-radius.bloxdreplay', jsonBytes);
assert.equal(prepareReplayWorld(deferredRadius, { radius: 0, isSolid: () => true, cull: false }).total, 2);
assert.equal(prepareReplayWorld(deferredRadius, { radius: 2, isSolid: () => true, cull: false }).total, 27);

const samples = [
  { tick: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 },
  { tick: 1, x: .01, y: 0, z: 0, yaw: 0, pitch: 0 },
  { tick: 2, x: .02, y: 0, z: 0, yaw: 0, pitch: 0 },
  { tick: 3, x: 1, y: 0, z: 0, yaw: 0, pitch: 0 },
  { tick: 4, x: 1, y: 0, z: 0, yaw: Math.PI / 2, pitch: 0 },
];
assert.deepEqual(reduceReplaySamples(samples).map(sample => sample.tick), [0, 3, 4]);
const keys = replayTimelineKeys(samples, { pose: sample => ({ head: [sample.yaw, 0, 0] }) });
assert.deepEqual(keys.map(key => key.time), [0, .15, .2]);
assert.deepEqual(keys[1].position, [1, 0, 0]);
assert.equal(keys[2].rotation[1], Math.PI / 2);
assert.equal(keys[2].pose.head[0], Math.PI / 2);
const dense = Array.from({ length: 5 }, (_, tick) => ({ tick, x: tick * .03, y: 0, z: 0, yaw: 0, pitch: 0 }));
assert.equal(replayTimelineKeys(dense).length, 3);
assert.equal(replayTimelineKeys(dense, { optimization: 1 }).length, 2); // full slider percentage is converted by the importer

const bounds = computeReplayBounds([{ samples: [{ x: 10, y: 20, z: 30 }] }], 32);
assert.deepEqual(bounds, { minX: -22, minY: -12, minZ: -2, maxX: 42, maxY: 52, maxZ: 62 });
const cube = new Map();
for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) cube.set(`${x},${y},${z}`, 'stone');
const culled = cullHiddenBlocks(cube, () => true);
assert.equal(culled.size, 26); assert(!culled.has('1,1,1'));
cube.set('3,1,1', 'water');
assert(cullHiddenBlocks(cube, type => type !== 'water').has('3,1,1'));
assert.equal(mapReplayBlocks(new Map([['0,0,0', 999999]])).cells.size, 0);
assert.throws(() => decodeReplay('bad.bloxdreplay', new Uint8Array([1, 2, 3])), /not a readable/);

console.log('PASS Bloxd replay: Avro/JSON, compression variants, terrain RLE/edits, occlusion, bounds, telemetry and timeline reduction.');
