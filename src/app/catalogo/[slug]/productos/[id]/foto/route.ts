import sharp from "sharp";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getPublicProduct } from "@/lib/public-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ slug: string; id: string }> };
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
async function lookup({ params }: Context) {
  const { slug, id } = await params;
  if (!slug || slug.length > 160 || !/^c[a-z0-9]{20,80}$/i.test(id))
    return null;
  return getPublicProduct(db, slug, id);
}
export async function HEAD(_request: Request, context: Context) {
  const product = await lookup(context);
  return new Response(null, {
    status: product ? 200 : 410,
    headers: product ? { ...headers, "X-Price-Cents": String(product.priceCents) } : headers,
  });
}

async function source(photoPath: string) {
  // Solo las dos ubicaciones que genera storeProductPhoto.
  if (
    /^\/uploads\/c[a-z0-9]{24}\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(photoPath)
  ) {
    return readFile(path.join(process.cwd(), "public", photoPath));
  }
  if (
    !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/products\/c[a-z0-9]{24}\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(
      photoPath,
    )
  )
    throw new Error("Origen no válido");
  const response = await fetch(photoPath, {
    redirect: "error",
    signal: AbortSignal.timeout(7000),
    cache: "no-store",
  });
  if (!response.ok || Number(response.headers.get("content-length")) > 5242880)
    throw new Error("Foto no disponible");
  return Buffer.from(await response.arrayBuffer());
}
export async function GET(_request: Request, context: Context) {
  const product = await lookup(context);
  if (!product) return new Response(null, { status: 410, headers });
  try {
    const bytes = await source(product.photoPath);
    // JPEG compatible con mensajería, sin EXIF ni recortes de la prenda.
    const photo = await sharp(bytes, { limitInputPixels: 16777216 })
      .rotate()
      .resize(1080, 1080, { fit: "contain", background: "#f6f8f6" })
      .flatten({ background: "#f6f8f6" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(photo), {
      headers: {
        ...headers,
        "Content-Type": "image/jpeg",
        "Content-Disposition": 'inline; filename="pieza.jpg"',
      },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
