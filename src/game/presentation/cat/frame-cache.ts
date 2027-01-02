interface Entry<T> {
  value: T;
  users: number;
}

/** Keeps finished frames. Beyond `limit` it drops the longest unused ones, never those in use. */
export class FrameCache<T> {
  // A map keeps insertion order, so the first unused entry is the oldest.
  readonly #entries = new Map<string, Entry<T>>();
  readonly #limit: number;
  readonly #dispose: (value: T, key: string) => void;

  constructor(limit: number, dispose: (value: T, key: string) => void) {
    this.#limit = limit;
    this.#dispose = dispose;
  }

  get size(): number {
    return this.#entries.size;
  }

  has(key: string): boolean {
    return this.#entries.has(key);
  }

  /** Every call needs one `release` with the same key. */
  acquire(key: string, create: () => T): T {
    const entry = this.#entries.get(key) ?? { value: create(), users: 0 };
    entry.users += 1;
    this.#entries.delete(key);
    this.#entries.set(key, entry);
    this.#trim();
    return entry.value;
  }

  release(key: string): void {
    const entry = this.#entries.get(key);
    if (!entry || entry.users === 0) throw new Error(`Frame ${key} is not in use`);
    entry.users -= 1;
    this.#trim();
  }

  #trim(): void {
    for (const [key, { value, users }] of this.#entries) {
      if (this.#entries.size <= this.#limit) return;
      if (users > 0) continue;
      this.#entries.delete(key);
      this.#dispose(value, key);
    }
  }
}
