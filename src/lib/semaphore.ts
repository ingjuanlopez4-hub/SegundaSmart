export class BusyError extends Error {}

/**
 * Per-instance limit for CPU/memory-heavy work (decoding up to 16 MP photos
 * uses ~64 MB each). Excess callers wait in a bounded queue; beyond it they are
 * refused so a burst cannot exhaust the instance.
 */
export function createSemaphore(maxActive: number, maxQueued: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  async function acquire() {
    if (active < maxActive) {
      active += 1;
      return;
    }
    if (queue.length >= maxQueued) throw new BusyError("busy");
    await new Promise<void>((resolve) => queue.push(resolve));
  }

  function release() {
    const next = queue.shift();
    if (next)
      next(); // Hand the slot over directly; `active` stays the same.
    else active -= 1;
  }

  return {
    async run<T>(task: () => Promise<T>): Promise<T> {
      await acquire();
      try {
        return await task();
      } finally {
        release();
      }
    },
    get active() {
      return active;
    },
    get queued() {
      return queue.length;
    },
  };
}
