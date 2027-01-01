// Bloxd.io telemetry replay (.bloxdreplay) reader.
//
// A real replay file is a 4-byte little-endian format version (9), a 12-byte
// nonce, and a ChaCha20-encrypted raw-deflate Avro `RecordingState`. This module
// decodes that container, the terrain chunks, and per-tick player telemetry with
// a small schema-driven Avro reader. Plain JSON exports (raw, or gzip / zlib /
// deflate compressed) and unpacked Avro remain supported for files that another
// tool has already unpacked.
//
// The module is intentionally free of three.js / DOM imports: the studio passes
// its block resolver in, and the caller decides how to build meshes and keys.

import { gunzipSync, unzlibSync, inflateSync, strFromU8 } from '../vendor/fflate.js';
import { REPLAY_SCHEMA } from './replay-schema.js';
import { REPLAY_BLOCK_MAP } from './replay-blocks.js';

// replay-blocks.js stores [replayId, studioBlockId] pairs, kept as a compact
// array in source and turned into a lookup once at module load.
const REPLAY_BLOCK_LOOKUP = new Map(REPLAY_BLOCK_MAP);

export const REPLAY_VERSION = 9;
export const REPLAY_TICKS_PER_SECOND = 20;
export const REPLAY_EXTENSION = /\.bloxdreplay$/i;
export const REPLAY_MAX_BLOCKS = 1500000;

// Entity delta field indexes, from the public replay format documentation.
const ENTITY_FIELDS = { 0:'type', 1:'name', 2:'pos', 3:'rot', 4:'scale', 5:'speed', 8:'pitch', 10:'held', 11:'heldTier', 12:'pose', 21:'variation' };
const NEIGHBOURS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const finite = v => typeof v === 'number' && Number.isFinite(v);
const textOf = u8 => { try { return strFromU8(u8); } catch { return new TextDecoder().decode(u8); } };
const looksLikeJSON = u8 => { let i = 0; while (i < u8.length && i < 64 && (u8[i] === 0x20 || u8[i] === 0x09 || u8[i] === 0x0a || u8[i] === 0x0d)) i++; const c = u8[i]; return c === 0x7b || c === 0x5b; };

export function isBloxdReplayBytes(u8){
  // Current files use a little-endian uint32 version. A few exporters wrote a
  // single version byte instead, so accept that form as well.
  return !!(u8 && u8.length > 0 && u8[0] === REPLAY_VERSION);
}
export function isReplayFileName(name){ return REPLAY_EXTENSION.test(String(name || '')); }

// The reference format's version-9 key is a 64-character hexadecimal string,
// split into eight little-endian 32-bit words for ChaCha20. Keep the words here
// rather than pulling in a crypto dependency: the studio must work offline.
const REPLAY_V9_KEY_HEX = '4e5651c3a3ebb2a9a2ea2ed77e7bf39971af009cf18d92a46d38bd7550c566c1';
const REPLAY_V9_KEY = Uint32Array.from({ length: 8 }, (_, i) => parseInt(REPLAY_V9_KEY_HEX.slice(i * 8, i * 8 + 8), 16));
const CHACHA_CONSTANTS = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574];

function rotateLeft(value, bits){ return ((value << bits) | (value >>> (32 - bits))) >>> 0; }
function chachaQuarterRound(state, a, b, c, d){
  state[a] = (state[a] + state[b]) >>> 0; state[d] = rotateLeft(state[d] ^ state[a], 16);
  state[c] = (state[c] + state[d]) >>> 0; state[b] = rotateLeft(state[b] ^ state[c], 12);
  state[a] = (state[a] + state[b]) >>> 0; state[d] = rotateLeft(state[d] ^ state[a], 8);
  state[c] = (state[c] + state[d]) >>> 0; state[b] = rotateLeft(state[b] ^ state[c], 7);
}

// ChaCha20 with a 12-byte nonce and a 32-bit block counter. Encryption and
// decryption are the same operation; the reference starts at counter 1.
function chacha20Xor(key, nonce, input){
  if (nonce.length !== 12) throw new Error('Invalid replay nonce.');
  const initial = new Uint32Array(16);
  initial.set(CHACHA_CONSTANTS, 0); initial.set(key, 4);
  const nonceView = new DataView(nonce.buffer, nonce.byteOffset, nonce.byteLength);
  initial[13] = nonceView.getUint32(0, true); initial[14] = nonceView.getUint32(4, true); initial[15] = nonceView.getUint32(8, true);
  const output = new Uint8Array(input.length);
  const stream = new Uint8Array(64), streamView = new DataView(stream.buffer);
  let counter = 1;
  for (let offset = 0; offset < input.length; offset += 64, counter = (counter + 1) >>> 0){
    initial[12] = counter;
    const state = new Uint32Array(initial);
    for (let round = 0; round < 10; round++){
      chachaQuarterRound(state, 0, 4, 8, 12); chachaQuarterRound(state, 1, 5, 9, 13);
      chachaQuarterRound(state, 2, 6, 10, 14); chachaQuarterRound(state, 3, 7, 11, 15);
      chachaQuarterRound(state, 0, 5, 10, 15); chachaQuarterRound(state, 1, 6, 11, 12);
      chachaQuarterRound(state, 2, 7, 8, 13); chachaQuarterRound(state, 3, 4, 9, 14);
    }
    for (let i = 0; i < 16; i++) streamView.setUint32(i * 4, (state[i] + initial[i]) >>> 0, true);
    const count = Math.min(64, input.length - offset);
    for (let i = 0; i < count; i++) output[offset + i] = input[offset + i] ^ stream[i];
  }
  return output;
}

function isV9Container(u8){
  if (!u8 || u8.length < 4) return false;
  return new DataView(u8.buffer, u8.byteOffset, u8.byteLength).getUint32(0, true) === REPLAY_VERSION;
}

// Decode the actual v9 container: version (4), nonce (12), then encrypted raw
// deflate. The encrypted bytes are never passed to the generic decompressor.
function decodeV9Container(u8){
  if (u8.length < 16) throw new Error('Replay container is truncated.');
  const payload = u8.subarray(4);
  const decrypted = chacha20Xor(REPLAY_V9_KEY, payload.subarray(0, 12), payload.subarray(12));
  return inflateSync(decrypted);
}

// ── Decompression ────────────────────────────────────────────────────────────
// fflate is already vendored by the studio (the asset catalog uses it too), so
// replays decompress locally and work offline. gzip / zlib / raw deflate are all
// accepted; a stream that is already plain bytes is returned unchanged.
function tryDecompress(u8){
  const out = [];
  const push = fn => { try { const r = fn(u8); if (r && r.length) out.push(r); } catch {} };
  push(unzlibSync); push(gunzipSync); push(inflateSync);
  return out;
}

// ── Avro reader ──────────────────────────────────────────────────────────────
// Avro primitives: zig-zag varint ints, little-endian floats, length-prefixed
// bytes/strings, arrays and maps as count-delimited blocks, unions as an index.
class AvroReader {
  constructor(bytes){
    this.b = bytes; this.o = 0;
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  long(){
    let result = 0n, shift = 0n;
    for (let i = 0; i < 10; i++){
      if (this.o >= this.b.length) throw new Error('Truncated Avro integer');
      const byte = this.b[this.o++];
      result |= BigInt(byte & 0x7f) << shift;
      if (!(byte & 0x80)){
        const value = Number((result >> 1n) ^ -(result & 1n));
        if (!Number.isSafeInteger(value)) throw new Error('Avro integer overflow');
        return value;
      }
      shift += 7n;
    }
    throw new Error('Invalid Avro integer');
  }
  double(){ if (this.o + 8 > this.b.length) throw new Error('Truncated Avro float'); const v = this.dv.getFloat64(this.o, true); this.o += 8; return v; }
  float(){ if (this.o + 4 > this.b.length) throw new Error('Truncated Avro float'); const v = this.dv.getFloat32(this.o, true); this.o += 4; return v; }
  bytes(){ const n = this.long(); if (n < 0 || this.o + n > this.b.length) throw new Error('Invalid Avro byte length'); const s = this.b.subarray(this.o, this.o + n); this.o += n; return s; }
  string(){ return textOf(this.bytes()); }
  skipArray(itemType){ for (;;){ let n = this.long(); if (!n) return; if (n < 0){ n = -n; this.long(); } for (let i = 0; i < n; i++) this.read(itemType, false); } }
  skipMap(valueType){ for (;;){ let n = this.long(); if (!n) return; if (n < 0){ n = -n; this.long(); } for (let i = 0; i < n; i++){ this.string(); this.read(valueType, false); } } }
  // spec: false = skip, true/undefined = read everything, object = pick those record fields.
  read(type, spec){
    if (type === 'null') return null;
    if (typeof type === 'string'){
      switch (type){
        case 'boolean': if (this.o >= this.b.length) throw new Error('Truncated Avro boolean'); return this.b[this.o++] !== 0;
        case 'int': case 'long': return this.long();
        case 'float': return this.float();
        case 'double': return this.double();
        case 'bytes': return this.bytes();
        case 'string': return this.string();
        default: throw new Error('Unknown Avro type ' + type);
      }
    }
    if (Array.isArray(type)){
      const index = this.long();
      if (index < 0 || index >= type.length) throw new Error('Invalid Avro union index');
      const branch = type[index];
      if (branch === 'null') return null;
      if (spec === false){ this.read(branch, false); return undefined; }
      const value = this.read(branch, spec);
      const label = typeof branch === 'string' ? branch : (branch.name || branch.type);
      return { [label]: value };
    }
    if (isObj(type)){
      if (type.type === 'record'){
        if (spec === false){ for (const f of type.fields) this.read(f.type, false); return undefined; }
        const out = {};
        for (const f of type.fields){
          const child = isObj(spec) ? spec[f.name] : undefined;
          if (isObj(spec)){ if (child === undefined){ this.read(f.type, false); continue; } out[f.name] = this.read(f.type, child); }
          else out[f.name] = this.read(f.type, undefined);
        }
        return out;
      }
      if (type.type === 'array'){
        if (spec === false){ this.skipArray(type.items); return undefined; }
        const out = [];
        for (;;){ let n = this.long(); if (!n) break; if (n < 0){ n = -n; this.long(); } for (let i = 0; i < n; i++) out.push(this.read(type.items, spec)); }
        return out;
      }
      if (type.type === 'map'){
        if (spec === false){ this.skipMap(type.values); return undefined; }
        const out = {};
        for (;;){ let n = this.long(); if (!n) break; if (n < 0){ n = -n; this.long(); } for (let i = 0; i < n; i++){ const k = this.string(); out[k] = this.read(type.values, spec); } }
        return out;
      }
      if (type.type === 'enum') return this.long();
      if (type.type === 'fixed'){ const n = type.size; if (this.o + n > this.b.length) throw new Error('Truncated Avro fixed'); const s = this.b.subarray(this.o, this.o + n); this.o += n; return s; }
    }
    throw new Error('Unsupported Avro schema node');
  }
}

function readRoot(bytes, spec){ const r = new AvroReader(bytes); const value = r.read(REPLAY_SCHEMA, spec); if (r.o !== bytes.length) throw new Error('Replay has trailing unparsed bytes (' + (bytes.length - r.o) + ')'); return value; }

// ── Telemetry ────────────────────────────────────────────────────────────────
function findSkin(source){
  if (!isObj(source)) return null;
  for (const [key, value] of Object.entries(source)){
    if (typeof value !== 'string') continue;
    if (!/skin/i.test(key)) continue;
    const v = value.trim();
    if (/^https?:\/\//i.test(v) || v.startsWith('data:image/')) return v;
  }
  return null;
}

// Collect players from a decoded `ticks` array. Works for both the binary Avro
// shape ({entities:{id:[{i,v:{EV_string:{x:'Player'}}}]}}) and a plain JSON
// telemetry export.
export function collectTelemetry(ticks){
  const players = new Map();
  const state = new Map();
  const list = Array.isArray(ticks) ? ticks : [];
  for (let tick = 0; tick < list.length; tick++){
    const tickNumber = finite(list[tick]?.tick) ? list[tick].tick : tick;
    const entities = list[tick]?.entities;
    if (!entities) continue;
    const entries = Array.isArray(entities)
      ? entities.map(e => [e?.id ?? e?.entityId ?? String(e?.name ?? ''), { direct: e }])
      : Object.entries(entities).map(([id, deltas]) => [id, { deltas }]);
    for (const [id, payload] of entries){
      if (!id) continue;
      let st = state.get(id);
      if (!st){ st = { cosmetics: {} }; state.set(id, st); }
      if (payload.direct){
        const e = payload.direct;
        for (const [field, key] of Object.entries({ type:'type', name:'name', pos:'pos', position:'pos', rot:'rot', rotation:'rot', scale:'scale', speed:'speed', pitch:'pitch', held:'held', pose:'pose', state:'state' }))
          if (e[field] !== undefined && e[field] !== null) st[key] = e[field];
      } else {
        for (const d of payload.deltas || []){
          if (!d || !d.v) continue;
          const kind = Object.keys(d.v)[0];
          const inner = d.v[kind];
          if (kind === 'EV_cosmetics'){ if (inner && isObj(inner.x)) Object.assign(st.cosmetics, inner.x); continue; }
          if (kind === 'EV_armour'){ if (inner && isObj(inner.x)) st.armour = inner.x; continue; }
          if (kind === 'EV_other') continue;
          const key = ENTITY_FIELDS[d.i];
          if (!key) continue;
          const value = inner && Object.prototype.hasOwnProperty.call(inner, 'x') ? inner.x : inner;
          if (value === null || value === undefined) continue;
          st[key] = value;
        }
      }
      if (st.type !== 'Player' || typeof st.name !== 'string') continue;
      const pos = Array.isArray(st.pos) ? st.pos : (Array.isArray(st.position) ? st.position : null);
      let sample = null;
      if (pos && pos.length >= 3 && pos.slice(0, 3).every(finite)){
        const rot = Array.isArray(st.rot) ? st.rot : (Array.isArray(st.rotation) ? st.rotation : null);
        const stateValue = st.state ?? st.pose ?? st.held ?? null;
        sample = {
          tick: tickNumber,
          x: +pos[0], y: +pos[1], z: +pos[2],
          yaw: rot && finite(rot[1]) ? +rot[1] : 0,
          pitch: finite(st.pitch) ? +st.pitch : 0,
          speed: finite(st.speed) ? +st.speed : 0,
          state: typeof stateValue === 'string' ? stateValue : (stateValue == null ? null : String(stateValue)),
        };
      }
      let p = players.get(id);
      if (!p){ p = { id, name: st.name, skin: null, samples: [] }; players.set(id, p); }
      if (sample) p.samples.push(sample);
      if (!p.skin) p.skin = findSkin(st.cosmetics) || findSkin(st);
    }
  }
  for (const p of players.values()) p.samples.sort((a, b) => a.tick - b.tick);
  return [...players.values()];
}

// ── World chunks ─────────────────────────────────────────────────────────────
function readUVarint(buf, off){
  let result = 0, shift = 0;
  for (let i = 0; i < 10 && off < buf.length; i++){
    const byte = buf[off++];
    result += (byte & 0x7f) * Math.pow(2, shift);
    if (!(byte & 0x80)) return { value: result, next: off };
    shift += 7;
  }
  throw new Error('Invalid replay chunk run-length');
}

function chunkKey(x, y, z){ return x + ',' + y + ',' + z; }

// A chunk is exactly 32 x 32 x 32 cells. Zero-length runs are harmless and
// occur in some exporters, so skip them without treating them as the end of the
// stream. The reference decoder rejects any other total as malformed.
function readChunkRuns(buf){
  const runs = []; let offset = 0, total = 0;
  while (offset < buf.length){
    const run = readUVarint(buf, offset); offset = run.next;
    const id = readUVarint(buf, offset); offset = id.next;
    if (!Number.isSafeInteger(run.value) || !Number.isSafeInteger(id.value)) throw new Error('Invalid replay chunk run-length');
    total += run.value;
    if (total > 32768) throw new Error('Invalid chunk size');
    runs.push([run.value, id.value]);
  }
  if (total !== 32768) throw new Error('Invalid chunk size');
  return runs;
}

// Apply the initial chunks and the per-tick structural events, then expand only
// the part of the world that intersects the player area. Returns studio block ids.
function collectWorld(bytes, bounds, opts = {}){
  const root = readRoot(bytes, { initialChunks: true, ticks: { structuralEvents: true } });
  const chunks = new Map();       // chunkKey -> validated [run, block id] pairs
  const overrides = new Map();    // cellKey -> replay block id
  // A chunk replacement wipes any earlier block edits inside that chunk.
  const dropChunk = (x, y, z) => {
    chunks.delete(chunkKey(x, y, z));
    for (const k of [...overrides.keys()]){
      const [cx, cy, cz] = k.split(',').map(Number);
      if (Math.floor(cx / 32) === x && Math.floor(cy / 32) === y && Math.floor(cz / 32) === z) overrides.delete(k);
    }
  };
  const setChunk = (x, y, z, rle) => { dropChunk(x, y, z); chunks.set(chunkKey(x, y, z), readChunkRuns(rle)); };
  for (const c of root.initialChunks || []){
    if (!c || !Array.isArray(c.chunkPos) || !(c.rle instanceof Uint8Array)) continue;
    setChunk(c.chunkPos[0], c.chunkPos[1], c.chunkPos[2], c.rle);
  }
  for (const t of root.ticks || []){
    for (const e of t?.structuralEvents || []){
      if (!e) continue;
      if (e.wL){
        const p = e.wL.pos;
        if (Array.isArray(p) && p.length >= 3 && finite(e.wL.toBlockId)){
          const x = +p[0], y = +p[1], z = +p[2];
          if (chunks.has(chunkKey(Math.floor(x / 32), Math.floor(y / 32), Math.floor(z / 32)))) overrides.set(chunkKey(x, y, z), e.wL.toBlockId);
        }
      } else if ((e.chunkAdded || e.chunkRemoved) && (e.chunkAdded || e.chunkRemoved).rle instanceof Uint8Array){
        // The reference replaces the chunk for both event kinds. A removal
        // event carries the replacement/empty RLE in the same record.
        const c = e.chunkAdded || e.chunkRemoved;
        setChunk(c.chunkX, c.chunkY, c.chunkZ, c.rle);
      }
      // setBlockData only carries persisted block text, not geometry.
    }
  }

  const maxBlocks = Math.max(1000, opts.maxBlocks || REPLAY_MAX_BLOCKS);
  const cells = new Map();
  let dropped = 0, count = 0, area = 0;
  const inBounds = (x, y, z) => !bounds || (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY && z >= bounds.minZ && z <= bounds.maxZ);
  // Bound the number of cells inspected as well as the number of non-air
  // blocks. Otherwise a huge empty chunk grid could still freeze the tab.
  if (bounds) for (const key of chunks.keys()){
    const [cx, cy, cz] = key.split(',').map(Number);
    const x0 = Math.max(cx * 32, bounds.minX), x1 = Math.min(cx * 32 + 31, bounds.maxX);
    const y0 = Math.max(cy * 32, bounds.minY), y1 = Math.min(cy * 32 + 31, bounds.maxY);
    const z0 = Math.max(cz * 32, bounds.minZ), z1 = Math.min(cz * 32 + 31, bounds.maxZ);
    if (x0 > x1 || y0 > y1 || z0 > z1) continue;
    area += (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (area > maxBlocks) throw new Error('The replay area is too large. Lower the area radius and try again.');
  }
  for (const [key, runs] of chunks){
    const [cx, cy, cz] = key.split(',').map(Number);
    if (![cx, cy, cz].every(finite)) continue;
    if (bounds && (cx * 32 + 31 < bounds.minX || cx * 32 > bounds.maxX || cy * 32 + 31 < bounds.minY || cy * 32 > bounds.maxY || cz * 32 + 31 < bounds.minZ || cz * 32 > bounds.maxZ)) continue;
    let index = 0;
    for (const [run, id] of runs){
      const start = index; index += run;
      if (!id) continue;
      for (let cell = start; cell < index; cell++){
        const lx = Math.floor(cell / 1024), ly = Math.floor((cell % 1024) / 32), lz = cell % 32;
        const x = cx * 32 + lx, y = cy * 32 + ly, z = cz * 32 + lz;
        if (!inBounds(x, y, z)){ dropped++; continue; }
        const cellKey = chunkKey(x, y, z);
        if (!cells.has(cellKey)) count++;
        cells.set(cellKey, id);
        if (count > maxBlocks) throw new Error('The replay area is too large (over ' + maxBlocks.toLocaleString() + ' blocks). Lower the area radius and try again.');
      }
    }
  }
  for (const [key, id] of overrides){
    const [x, y, z] = key.split(',').map(Number);
    if (![x, y, z].every(finite) || !inBounds(x, y, z)) continue;
    if (id){
      if (!cells.has(key)) count++;
      cells.set(key, id);
    } else if (cells.delete(key)) count--;
    if (count > maxBlocks) throw new Error('The replay area is too large (over ' + maxBlocks.toLocaleString() + ' blocks). Lower the area radius and try again.');
  }
  return mapReplayBlocks(cells, opts.resolveBlock, { total: count, dropped });
}

// Official numeric replay block id -> studio block id. `resolve` may return null
// to reject a block (unknown, unavailable, or not wanted by the caller).
export function mapReplayBlocks(cells, resolve, stats = {}){
  const out = new Map(); const unmapped = new Set();
  const resolveId = target => {
    if (resolve){ const r = resolve(target); return r || null; }
    return target || null;
  };
  for (const [key, id] of cells){
    const target = typeof id === 'string' ? id : REPLAY_BLOCK_LOOKUP.get(id);
    if (target == null){ unmapped.add(id); continue; }
    const ours = resolveId(target);
    if (ours) out.set(key, ours);
    else unmapped.add(id);
  }
  return { cells: out, unmapped: [...unmapped], total: out.size, rawTotal: cells.size, dropped: stats.dropped || 0 };
}

// ── Public area / occlusion / keyframe helpers ───────────────────────────────
export function computeReplayBounds(players, radius = 0){
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity, found = false;
  for (const p of players || []) for (const s of p.samples || []){
    if (!finite(s.x) || !finite(s.y) || !finite(s.z)) continue;
    found = true;
    if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y; if (s.y > maxY) maxY = s.y;
    if (s.z < minZ) minZ = s.z; if (s.z > maxZ) maxZ = s.z;
  }
  if (!found) return null;
  const r = Math.max(0, radius || 0);
  return {
    minX: Math.floor(minX - r), minY: Math.floor(minY - r), minZ: Math.floor(minZ - r),
    maxX: Math.ceil(maxX + r), maxY: Math.ceil(maxY + r), maxZ: Math.ceil(maxZ + r),
  };
}

// Six-directional face/neighbour occlusion: a full cube whose six neighbours are
// all occluding cubes is internal and never visible, so it is discarded. Water
// and other non-occluding blocks are kept (the water mesh only draws exposed
// faces anyway).
export function cullHiddenBlocks(cells, isSolid){
  const solid = type => isSolid ? !!isSolid(type) : true;
  const out = new Map();
  for (const [key, type] of cells){
    if (!solid(type)){ out.set(key, type); continue; }
    const [x, y, z] = key.split(',').map(Number);
    let hidden = true;
    for (const [dx, dy, dz] of NEIGHBOURS){
      const n = cells.get(chunkKey(x + dx, y + dy, z + dz));
      if (!n || !solid(n)){ hidden = false; break; }
    }
    if (!hidden) out.set(key, type);
  }
  return out;
}

const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Keep the first and last sample, then only samples whose position moved more
// than `positionThreshold` blocks or whose yaw/pitch turned more than
// `rotationThreshold` degrees. `optimization` (0..1) adds extra tolerance on top
// of the base thresholds so the slider can remove even more redundant ticks.
export function reduceReplaySamples(samples, { positionThreshold = 0.05, rotationThreshold = 1.5, optimization = 0 } = {}){
  const list = Array.isArray(samples) ? samples : [];
  if (list.length < 2) return list.slice();
  const pos = Math.max(0, positionThreshold * (1 + optimization * 9));
  const rot = Math.max(0, rotationThreshold * Math.PI / 180 * (1 + optimization * 9));
  const out = [list[0]];
  for (let i = 1; i < list.length; i++){
    const a = out[out.length - 1], b = list[i];
    const distance = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const turn = Math.max(Math.abs(angleDelta(a.yaw, b.yaw)), Math.abs(angleDelta(a.pitch, b.pitch)));
    if (distance > pos || turn > rot) out.push(b);
  }
  const last = list[list.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

// ── JSON exports ─────────────────────────────────────────────────────────────
function normalizeJSONSample(s, index){
  if (!isObj(s)) return null;
  const pos = Array.isArray(s.pos) ? s.pos : (Array.isArray(s.position) ? s.position : (Array.isArray(s.xyz) ? s.xyz : null));
  if (!pos || pos.length < 3 || !pos.slice(0, 3).every(finite)) return null;
  const tick = finite(s.tick) ? s.tick : (finite(s.t) ? s.t : index);
  const rot = Array.isArray(s.rot) ? s.rot : (Array.isArray(s.rotation) ? s.rotation : null);
  let yaw = finite(s.yaw) ? s.yaw : (finite(s.yawDegrees) ? s.yawDegrees * Math.PI / 180 : (rot && finite(rot[1]) ? rot[1] : 0));
  let pitch = finite(s.pitch) ? s.pitch : (finite(s.pitchDegrees) ? s.pitchDegrees * Math.PI / 180 : 0);
  return {
    tick,
    x: +pos[0], y: +pos[1], z: +pos[2],
    yaw, pitch,
    speed: finite(s.speed) ? s.speed : 0,
    state: s.state ?? s.pose ?? s.held ?? null,
  };
}

function cellsFromJSONBlocks(source){
  const cells = new Map();
  const add = (x, y, z, type) => { x = Math.round(+x); y = Math.round(+y); z = Math.round(+z); if (finite(x) && finite(y) && finite(z) && type) cells.set(chunkKey(x, y, z), type); };
  if (isObj(source)){
    for (const [key, value] of Object.entries(source)){
      const p = key.split(/[,;\s]+/).filter(Boolean).map(Number);
      if (p.length !== 3 || !p.every(finite)) continue;
      add(p[0], p[1], p[2], typeof value === 'string' ? value : (value?.block ?? value?.name ?? value?.type));
    }
  } else if (Array.isArray(source)){
    for (const b of source){
      if (!isObj(b)) continue;
      const p = b.pos ?? b.position ?? b.xyz ?? (finite(b.x) ? [b.x, b.y, b.z] : null);
      if (Array.isArray(p) && p.length >= 3) add(p[0], p[1], p[2], b.block ?? b.type ?? b.name);
      else if (finite(b.x) && finite(b.y) && finite(b.z)) add(b.x, b.y, b.z, b.block ?? b.type ?? b.name);
    }
  }
  return cells;
}

function normalizeReplayJSON(data, name, opts = {}){
  if (!isObj(data)) throw new Error('Replay JSON is empty.');
  const meta = isObj(data.meta) ? data.meta : {};
  let players = [];
  if (Array.isArray(data.players)){
    for (const p of data.players){
      if (!isObj(p)) continue;
      const raw = Array.isArray(p.ticks) ? p.ticks : (Array.isArray(p.samples) ? p.samples : (Array.isArray(p.positions) ? p.positions : []));
      const samples = raw.map(normalizeJSONSample).filter(Boolean);
      if (samples.length) players.push({ id: p.id ?? p.entityId ?? p.name ?? 'player', name: String(p.name ?? p.id ?? 'Player'), skin: p.skin ?? p.skinURL ?? null, samples });
    }
  } else if (Array.isArray(data.ticks)){
    players = collectTelemetry(data.ticks);
  }
  // World: decoded replay JSON (initialChunks) or a plain block list.
  let world = null;
  const chunkSource = data.initialChunks ?? data.chunks ?? data.world?.chunks;
  if (Array.isArray(chunkSource)){
    const cells = new Map();
    const decodeRLE = rle => {
      const out = new Array(32768); let index = 0;
      for (const [run, id] of readChunkRuns(rle)){
        out.fill(id, index, index + run); index += run;
      }
      return out;
    };
    for (const c of chunkSource){
      if (!isObj(c)) continue;
      const pos = c.chunkPos ?? [c.chunkX, c.chunkY, c.chunkZ];
      const rle = c.rle instanceof Uint8Array ? c.rle : (Array.isArray(c.rle) ? Uint8Array.from(c.rle) : (typeof c.rle === 'string' ? Uint8Array.from(atob(c.rle), ch => ch.charCodeAt(0)) : null));
      if (!Array.isArray(pos) || !rle) continue;
      const arr = decodeRLE(rle);
      for (let i = 0; i < arr.length; i++){
        const lx = Math.floor(i / 1024), ly = Math.floor((i % 1024) / 32), lz = i % 32;
        if (arr[i]) cells.set(chunkKey(pos[0] * 32 + lx, pos[1] * 32 + ly, pos[2] * 32 + lz), arr[i]);
      }
    }
    world = mapReplayBlocks(cells, opts.resolveBlock);
  } else {
    const blockSource = data.world?.blocks ?? data.blocks ?? data.cells;
    if (blockSource){
      const cells = cellsFromJSONBlocks(blockSource);
      world = mapReplayBlocks(cells, opts.resolveBlock);
    }
  }
  const bounds = opts.radius === undefined ? null : computeReplayBounds(players, opts.radius);
  return { name, meta, players, world, bounds, format: 'json' };
}

// ── Entry point ──────────────────────────────────────────────────────────────
function decodeAvro(name, bytes, opts){
  // Pass 1: metadata + player telemetry. Pass 2: terrain around the players.
  const first = readRoot(bytes, { meta: true, ticks: { entities: true } });
  const players = collectTelemetry(first.ticks);
  const bounds = computeReplayBounds(players, opts.radius || 0);
  // With no player path there is no safe area to clamp to. Do not expand an
  // entire replay world in that case; the import can still report its players.
  const world = bounds ? collectWorld(bytes, bounds, opts) : mapReplayBlocks(new Map(), opts.resolveBlock);
  return { name, meta: first.meta || {}, players, world, bounds, format: 'avro', version: REPLAY_VERSION };
}

export function decodeReplay(name, bytes, opts = {}){
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!u8.length) throw new Error('This replay file is empty.');
  if (looksLikeJSON(u8)) return normalizeReplayJSON(JSON.parse(textOf(u8)), name, opts);

  // Try the genuine container before the legacy unpacked forms. In particular,
  // do not mistake its nonce or ciphertext for a zlib/raw-deflate header.
  let containerError = null;
  if (isV9Container(u8)){
    try {
      const body = decodeV9Container(u8);
      if (looksLikeJSON(body)) return normalizeReplayJSON(JSON.parse(textOf(body)), name, opts);
      return decodeAvro(name, body, opts);
    } catch (error) { containerError = error; }
  }

  const candidates = [], bodies = [];
  if (isBloxdReplayBytes(u8)){
    const addBody = body => {
      bodies.push(body);
      // Some unpacked exporters wrote a 12-byte header before raw deflate.
      if (body.length > 12) bodies.push(body.subarray(12));
    };
    // Try both version widths: a one-byte version can have a zero-filled header
    // that looks like the remaining bytes of a uint32 version.
    if (u8.length >= 4 && u8[1] === 0 && u8[2] === 0 && u8[3] === 0) addBody(u8.subarray(4));
    addBody(u8.subarray(1));
  }
  bodies.push(u8);
  for (const body of bodies) candidates.push(...tryDecompress(body), body);

  let lastError = null;
  for (const candidate of candidates){
    if (looksLikeJSON(candidate)){
      try { return normalizeReplayJSON(JSON.parse(textOf(candidate)), name, opts); } catch (error) { lastError = error; }
    }
    try { return decodeAvro(name, candidate, opts); } catch (error) { lastError = error; }
  }
  const error = containerError || lastError;
  throw new Error('This is not a readable .bloxdreplay file.' + (error ? ' ' + error.message : ''));
}

// Convenience for the studio: the decoded world is already mapped to studio
// block ids. Clamp JSON worlds here too; binary worlds were clamped while their
// chunks were expanded, and repeating the bounds check is harmless.
export function prepareReplayWorld(decoded, { radius = 0, isSolid = null, cull = true } = {}){
  const bounds = decoded.bounds || computeReplayBounds(decoded.players, radius);
  const raw = decoded.world?.cells ? new Map(decoded.world.cells) : new Map();
  if (bounds) for (const key of raw.keys()){
    const [x, y, z] = key.split(',').map(Number);
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY || z < bounds.minZ || z > bounds.maxZ) raw.delete(key);
  }
  const solid = isSolid || (type => type !== 'water');
  const cells = cull ? cullHiddenBlocks(raw, solid) : new Map(raw);
  return { bounds, cells, unmapped: decoded.world?.unmapped || [], total: cells.size, rawTotal: raw.size };
}
