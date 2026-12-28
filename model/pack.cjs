// Optional maintainer tool. Rebuild the bundled Model2Vec table from the pinned upstream files.
const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');

function source(file, sha) {
  const data = readFileSync(join(process.argv[2], file));
  assert.equal(createHash('sha256').update(data).digest('hex'), sha, file);
  return data;
}

const weights = source('model.safetensors', 'f95ffde02ad06f63ae38eb9d400038cd5ccaf8411ec3cb650c6025113f96cbb8');
const vocab = source('vocab.txt', '1394523a67ddd404a825428018c0582a6998bcfa044ecbcbf1f4d71adb94c61c');
const data = 8 + Number(weights.readBigUInt64LE());
const tokens = vocab.toString().trimEnd().split('\n');
const dimensions = 64;
assert.equal(weights.length - data, tokens.length * dimensions * 4);

// Only normalized English words and continuation pieces reach this model.
// Store one little-endian float scale followed by 64 signed bytes per token.
const words = [], rows = [];
tokens.forEach((token, i) => {
  if (!/^(##)?[a-z]+$/.test(token)) return;
  const vector = Array.from({ length: dimensions }, (_, j) => weights.readFloatLE(data + (i * dimensions + j) * 4));
  const scale = Math.max(...vector.map(Math.abs)) / 127 || 1;
  const row = Buffer.alloc(4 + dimensions);
  row.writeFloatLE(scale);
  vector.forEach((x, j) => row.writeInt8(Math.round(x / scale), j + 4));
  words.push(token);
  rows.push(row);
});
const vocabulary = Buffer.from(words.join('\n'));
const size = Buffer.alloc(4);
size.writeUInt32LE(vocabulary.length);
writeFileSync(join(__dirname, 'potion.bin'), Buffer.concat([size, vocabulary, ...rows]));
