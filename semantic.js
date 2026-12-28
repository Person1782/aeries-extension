// Quantized Model2Vec inference. For a cosine comparison, normalizing a sum gives
// the same result as normalizing a mean. No expanded float copy of the table.
function semanticIndex(buffer, descriptions) {
  const length = new DataView(buffer).getUint32(0, true);
  const tokens = new TextDecoder().decode(new Uint8Array(buffer, 4, length)).split('\n');
  const rows = new DataView(buffer, 4 + length);
  const dimension = 64, stride = 4 + dimension;
  if (rows.byteLength !== tokens.length * stride) throw Error('Incomplete navigation model');
  const offsets = new Map();
  tokens.forEach((word, i) => offsets.set(word, i * stride));
  const vectors = new Map();

  function encode(text) {
    const vector = new Float32Array(dimension);
    for (const word of text.match(/[a-z]+/g) || []) {
      // Greedy WordPiece with the model's own continuation tokens.
      let start = 0;
      while (start < word.length) {
        let end = word.length, offset;
        while (end > start) {
          offset = offsets.get((start ? '##' : '') + word.slice(start, end));
          if (offset !== undefined) break;
          end--;
        }
        if (offset === undefined) break;
        const scale = rows.getFloat32(offset, true);
        for (let j = 0; j < dimension; j++) vector[j] += scale * rows.getInt8(offset + 4 + j);
        start = end;
      }
    }
    const norm = Math.hypot(...vector) || 1;
    return vector.map(value => value / norm);
  }

  return (query, names) => {
    const input = encode(query);
    const matches = names.filter(name => descriptions.has(name)).map(name => {
      if (!vectors.has(name)) vectors.set(name, encode(name + ' ' + descriptions.get(name).toLowerCase()));
      const score = vectors.get(name).reduce((sum, x, i) => sum + x * input[i], 0);
      return { name, score };
    }).filter(match => match.score >= 0.50).sort((a, b) => b.score - a.score);
    return matches.filter(match => match.score >= matches[0].score - 0.07).map(match => match.name);
  };
}

if (typeof module !== 'undefined') module.exports = semanticIndex;
