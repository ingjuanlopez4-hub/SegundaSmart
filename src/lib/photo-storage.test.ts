import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const blob = vi.hoisted(() => ({ del: vi.fn(), put: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

import { removeProductPhoto } from "./photo-storage";

const business = "c" + "a".repeat(24);
const other = "c" + "b".repeat(24);
const file = "123e4567-e89b-12d3-a456-426614174000.jpg";
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "fotos-"));
  vi.spyOn(process, "cwd").mockReturnValue(root);
  for (const id of [business, other]) {
    await mkdir(path.join(root, "public", "uploads", id), { recursive: true });
    await writeFile(path.join(root, "public", "uploads", id, file), "x");
  }
  blob.del.mockReset();
  vi.unstubAllEnvs();
});
afterEach(async () => { vi.restoreAllMocks(); vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }); });

const files = (id: string) => readdir(path.join(root, "public", "uploads", id));

it("borra una foto local del mismo negocio", async () => {
  expect(await removeProductPhoto(business, `/uploads/${business}/${file}`)).toBe(true);
  expect(await files(business)).toEqual([]);
});

it("ignora fotos de otro negocio, de ejemplo o con rutas manipuladas", async () => {
  for (const url of [`/uploads/${other}/${file}`, "/demo/chamarra.webp", `/uploads/${business}/../${other}/${file}`, `/uploads/${business}/foto.jpg`])
    expect(await removeProductPhoto(business, url)).toBe(false);
  expect(await files(business)).toEqual([file]);
  expect(await files(other)).toEqual([file]);
});

it("borra en Blob solo URLs del negocio dentro del almacén", async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "token-de-prueba");
  const own = `https://tienda.public.blob.vercel-storage.com/products/${business}/${file}`;
  expect(await removeProductPhoto(business, own)).toBe(true);
  expect(blob.del).toHaveBeenCalledWith(own);
  for (const url of [
    `https://tienda.public.blob.vercel-storage.com/products/${other}/${file}`,
    `https://ejemplo.com/products/${business}/${file}`,
    `http://tienda.public.blob.vercel-storage.com/products/${business}/${file}`,
  ]) expect(await removeProductPhoto(business, url)).toBe(false);
  expect(blob.del).toHaveBeenCalledTimes(1);
});
