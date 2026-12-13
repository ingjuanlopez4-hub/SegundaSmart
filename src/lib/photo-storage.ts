import { del, put } from "@vercel/blob";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

type StoredPhoto = {
  url: string;
  remove: () => Promise<void>;
};

export async function storeProductPhoto(businessId: string, bytes: Uint8Array, extension: string): Promise<StoredPhoto> {
  const filename = `${crypto.randomUUID()}.${extension}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`products/${businessId}/${filename}`, Buffer.from(bytes), {
      access: "public",
      addRandomSuffix: false,
    });
    return {
      url: blob.url,
      remove: () => del(blob.url),
    };
  }

  const directory = path.join(process.cwd(), "public", "uploads", businessId);
  await mkdir(directory, { recursive: true });
  const savedPath = path.join(directory, filename);
  await writeFile(savedPath, bytes, { flag: "wx" });
  return {
    url: `/uploads/${businessId}/${filename}`,
    remove: () => unlink(savedPath),
  };
}

const localPhoto = /^\/uploads\/(c[a-z0-9]{24})\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:jpg|png|webp))$/;

/**
 * Borra una fotografía reemplazada, solo si pertenece al negocio indicado y
 * fue guardada por storeProductPhoto. Cualquier otra ruta (fotos de ejemplo,
 * otro negocio, URL ajena) se ignora. Devuelve si intentó borrar algo.
 */
export async function removeProductPhoto(businessId: string, url: string): Promise<boolean> {
  const local = localPhoto.exec(url);
  if (local) {
    if (local[1] !== businessId) return false;
    await unlink(path.join(process.cwd(), "public", "uploads", local[1], local[2]));
    return true;
  }
  let parsed: URL;
  try { parsed = new URL(url); } catch { return false; }
  if (!process.env.BLOB_READ_WRITE_TOKEN || parsed.protocol !== "https:"
    || !parsed.hostname.endsWith(".public.blob.vercel-storage.com")
    || !parsed.pathname.startsWith(`/products/${businessId}/`)) return false;
  await del(url);
  return true;
}
