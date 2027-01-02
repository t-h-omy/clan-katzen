import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { randomId } from '../../src/app/random.ts';
import { digest } from '../../src/game/persistence/codec.ts';
import { sha256 } from '../../src/game/persistence/sha256.ts';
import { sliceGame } from '../fixtures/game.ts';
import { codecFixture, encodeText } from '../fixtures/saves.ts';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('the hash for pages without https', () => {
  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
  ])('follows the example of the standard for "%s"', (words, hash) => {
    expect(hex(sha256(encodeText(words)))).toBe(hash);
  });

  it('agrees with the one of the system for every length around its blocks', () => {
    for (let length = 0; length < 200; length += 1) {
      const bytes = Uint8Array.from({ length }, (_, at) => (at * 31 + length * 7) & 255);
      expect(hex(sha256(bytes)), `length ${String(length)}`).toBe(
        createHash('sha256').update(bytes).digest('hex'),
      );
    }
  });

  it('agrees for as much as a save holds', () => {
    const bytes = Uint8Array.from({ length: 300_001 }, (_, at) => (at * at) & 255);
    expect(hex(sha256(bytes))).toBe(createHash('sha256').update(bytes).digest('hex'));
  });
});

describe('a page that the browser gives no cryptography', () => {
  const own = Object.getOwnPropertyDescriptor(crypto, 'subtle');
  afterEach(() => {
    if (own) Object.defineProperty(crypto, 'subtle', own);
    else Reflect.deleteProperty(crypto, 'subtle');
  });
  const takeAway = () => {
    Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true });
  };

  it('saves and loads the same files as every other page', async () => {
    const draft = { slotId: '1', parentSaveId: null, payload: sliceGame() } as const;
    const [hash, saved] = [await digest(draft.payload), await codecFixture().encode(draft)];
    takeAway();
    expect(crypto.subtle).toBeUndefined();
    expect(await digest(draft.payload)).toBe(hash);
    const again = await codecFixture().encode(draft);
    expect(again).toEqual(saved);
    if (!again.ok) throw new Error('not saved');
    expect(await codecFixture().decode(again.bytes, 'slot')).toMatchObject({ ok: true });
  });

  it('names every save differently, in letters that a file allows', () => {
    const names = Array.from({ length: 500 }, randomId);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[0-9a-f]{32}$/);
  });
});
