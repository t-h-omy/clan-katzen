/** First 32 bits behind the point of the cube roots of the first 64 primes. */
const ROUNDS = Uint32Array.of(
  ...[
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  ],
  ...[
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  ],
  ...[
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  ],
  ...[
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  ],
  ...[
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  ],
  ...[
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  ],
  ...[
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  ],
  ...[
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ],
);
/** The same of the square roots of the first eight primes. */
const START = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
] as const;
const BLOCK = 64;
const turn = (word: number, by: number) => (word >>> by) | (word << (32 - by));

/** The bytes, a mark for their end and their length in bits, filled up to whole blocks. */
function padded(bytes: Uint8Array): DataView {
  const length = Math.ceil((bytes.length + 9) / BLOCK) * BLOCK;
  const filled = new Uint8Array(length);
  filled.set(bytes);
  filled[bytes.length] = 0x80;
  const view = new DataView(filled.buffer);
  view.setUint32(length - 8, Math.floor(bytes.length / 2 ** 29));
  view.setUint32(length - 4, bytes.length << 3);
  return view;
}

/**
 * SHA-256 in plain code. A browser keeps its own for https and for the same machine. Somebody who
 * opens the game on a phone over the network at home would otherwise not be able to save.
 */
export function sha256(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const data = padded(bytes);
  const sums = Int32Array.from(START);
  const words = new Int32Array(BLOCK);
  const word = (at: number) => words[at] as number;
  for (let block = 0; block < data.byteLength; block += BLOCK) {
    for (let at = 0; at < 16; at += 1) words[at] = data.getInt32(block + at * 4);
    for (let at = 16; at < BLOCK; at += 1) {
      const [early, late] = [word(at - 15), word(at - 2)];
      const low = turn(early, 7) ^ turn(early, 18) ^ (early >>> 3);
      const high = turn(late, 17) ^ turn(late, 19) ^ (late >>> 10);
      words[at] = word(at - 16) + low + word(at - 7) + high;
    }
    let [a, b, c, d, e, f, g, h] = sums as unknown as [
      ...[number, number, number, number],
      ...[number, number, number, number],
    ];
    for (let at = 0; at < BLOCK; at += 1) {
      const choice = (e & f) ^ (~e & g);
      const mixed = turn(e, 6) ^ turn(e, 11) ^ turn(e, 25);
      const first = (h + mixed + choice + (ROUNDS[at] as number) + word(at)) | 0;
      const most = (a & b) ^ (a & c) ^ (b & c);
      const second = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + most) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + first) | 0;
      d = c;
      c = b;
      b = a;
      a = (first + second) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, at) => {
      sums[at] = (sums[at] as number) + value;
    });
  }
  const result = new DataView(new ArrayBuffer(32));
  sums.forEach((sum, at) => {
    result.setInt32(at * 4, sum);
  });
  return new Uint8Array(result.buffer);
}
