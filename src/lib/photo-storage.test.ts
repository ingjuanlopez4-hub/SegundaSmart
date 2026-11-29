import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({ put: vi.fn(), del: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

import { storeProductPhoto } from "./photo-storage";

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "segunda-photos-"));
  vi.spyOn(process, "cwd").mockReturnValue(directory);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
  blob.put.mockReset();
  blob.del.mockReset();
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

describe("storeProductPhoto", () => {
  it("sin Blob guarda en public/uploads/<negocio> con nombre UUID y permite borrarla", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const stored = await storeProductPhoto("cbusiness", bytes, "jpg");
    expect(stored.url).toMatch(/^\/uploads\/cbusiness\/[0-9a-f-]{36}\.jpg$/);
    const file = path.join(directory, "public", stored.url);
    expect(new Uint8Array(await readFile(file))).toEqual(bytes);
    await stored.remove();
    await expect(stat(file)).rejects.toThrow();
    expect(blob.put).not.toHaveBeenCalled();
  });

  it("dos fotos del mismo negocio nunca comparten archivo", async () => {
    const [a, b] = await Promise.all([
      storeProductPhoto("cbusiness", new Uint8Array([1]), "png"),
      storeProductPhoto("cbusiness", new Uint8Array([2]), "png"),
    ]);
    expect(a.url).not.toBe(b.url);
  });

  it("con Blob sube a products/<negocio>/ como público y borra por su URL", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "token-de-prueba");
    blob.put.mockResolvedValue({ url: "https://x.public.blob.vercel-storage.com/products/cbusiness/f.webp" });
    const stored = await storeProductPhoto("cbusiness", new Uint8Array([9]), "webp");
    expect(blob.put).toHaveBeenCalledWith(
      expect.stringMatching(/^products\/cbusiness\/[0-9a-f-]{36}\.webp$/),
      expect.any(Buffer),
      {
        access: "public",
        addRandomSuffix: false,
      },
    );
    expect(stored.url).toBe("https://x.public.blob.vercel-storage.com/products/cbusiness/f.webp");
    await stored.remove();
    expect(blob.del).toHaveBeenCalledWith(stored.url);
  });
});
