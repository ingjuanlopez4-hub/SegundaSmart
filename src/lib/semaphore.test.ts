import { describe, expect, it } from "vitest";
import { BusyError, createSemaphore } from "./semaphore";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("createSemaphore", () => {
  it("ejecuta como máximo N tareas a la vez, encola las siguientes y rechaza al llenarse la cola", async () => {
    const sem = createSemaphore(2, 1);
    const gates = [deferred(), deferred(), deferred()];
    let running = 0;
    let peak = 0;
    const task = (i: number) =>
      sem.run(async () => {
        running += 1;
        peak = Math.max(peak, running);
        await gates[i].promise;
        running -= 1;
        return i;
      });
    const results = [task(0), task(1), task(2)];
    await Promise.resolve();
    expect([sem.active, sem.queued]).toEqual([2, 1]);
    await expect(sem.run(async () => 99)).rejects.toBeInstanceOf(BusyError);
    gates.forEach((g) => g.resolve());
    expect(await Promise.all(results)).toEqual([0, 1, 2]);
    expect(peak).toBe(2);
    expect([sem.active, sem.queued]).toEqual([0, 0]);
  });

  it("libera el turno aunque la tarea falle", async () => {
    const sem = createSemaphore(1, 0);
    await expect(
      sem.run(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await sem.run(async () => "ok")).toBe("ok");
  });
});
