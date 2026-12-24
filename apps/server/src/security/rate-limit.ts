/**
 * Counts attempts for each key in a moving window of time.
 * The counts are in memory, which is correct because one install has one server.
 */
export class RateLimiter {
  readonly #limit: number;
  readonly #windowMs: number;
  readonly #attempts = new Map<string, number[]>();

  constructor(limit: number, windowMs: number) {
    this.#limit = limit;
    this.#windowMs = windowMs;
  }

  /** Records one attempt. Returns false when the key has no attempts left. */
  take(key: string, now = Date.now()) {
    const recent = (this.#attempts.get(key) ?? []).filter((time) => now - time < this.#windowMs);
    if (recent.length >= this.#limit) {
      this.#attempts.set(key, recent);
      return false;
    }
    recent.push(now);
    this.#attempts.set(key, recent);
    if (this.#attempts.size > 10_000) {
      this.#removeOldKeys(now);
    }
    return true;
  }

  #removeOldKeys(now: number) {
    for (const [key, times] of this.#attempts) {
      if (times.every((time) => now - time >= this.#windowMs)) {
        this.#attempts.delete(key);
      }
    }
  }
}
