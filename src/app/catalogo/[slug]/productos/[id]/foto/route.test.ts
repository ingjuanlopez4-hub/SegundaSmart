import { afterEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import { GET, HEAD } from "./route";
const mocks = vi.hoisted(() => ({
  getPublicProduct: vi.fn(),
  readFile: vi.fn(),
}));
vi.mock("@/lib/public-products", () => ({
  getPublicProduct: mocks.getPublicProduct,
}));
vi.mock("node:fs/promises", () => ({ readFile: mocks.readFile }));
vi.mock("@/lib/db", () => ({ db: {} }));
const slug = "tienda";
const id = "cmvg996uc0000jf716pwmp7jx";
const file = id + "/43a3e8c5-bc9b-4a65-aafc-91ecb026f9a9.png";
const ctx = { params: Promise.resolve({ slug, id }) };
const req = new Request("https://ejemplo.test/foto");
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
it("devuelve una foto JPEG sin metadatos de cámara", async () => {
  const png = await sharp({
    create: { width: 50, height: 80, channels: 3, background: "green" },
  })
    .withExif({ IFD0: { Artist: "Privado" } })
    .png()
    .toBuffer();
  mocks.getPublicProduct.mockResolvedValue({ photoPath: "/uploads/" + file });
  mocks.readFile.mockResolvedValue(png);
  const response = await GET(req, ctx);
  expect(response.headers.get("content-type")).toBe("image/jpeg");
  expect(response.headers.get("cache-control")).toBe("no-store");
  const metadata = await sharp(
    Buffer.from(await response.arrayBuffer()),
  ).metadata();
  expect(metadata).toMatchObject({ format: "jpeg", width: 1080, height: 1080 });
  expect(metadata.exif).toBeUndefined();
});
it("verifica disponibilidad por negocio sin cargar la foto", async () => {
  mocks.getPublicProduct.mockResolvedValue({ photoPath: "/uploads/" + file });
  expect((await HEAD(req, ctx)).status).toBe(200);
  expect(mocks.getPublicProduct).toHaveBeenCalledWith({}, slug, id);
  expect(mocks.readFile).not.toHaveBeenCalled();
});
it("retira la vista previa cuando la pieza no está disponible", async () => {
  mocks.getPublicProduct.mockResolvedValue(null);
  expect((await HEAD(req, ctx)).status).toBe(410);
  expect((await GET(req, ctx)).status).toBe(410);
  expect(mocks.readFile).not.toHaveBeenCalled();
});
it("admite las fotos del almacén público de Vercel", async () => {
  const photoPath =
    "https://abc123.public.blob.vercel-storage.com/products/" + file;
  const png = await sharp({
    create: { width: 4, height: 6, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const fetcher = vi.fn().mockResolvedValue(new Response(new Uint8Array(png)));
  vi.stubGlobal("fetch", fetcher);
  mocks.getPublicProduct.mockResolvedValue({ photoPath });
  expect((await GET(req, ctx)).status).toBe(200);
  expect(fetcher).toHaveBeenCalledWith(
    photoPath,
    expect.objectContaining({ redirect: "error" }),
  );
});
it.each(["/uploads/../local.png", "https://example.org/products/" + file])(
  "omite orígenes no gestionados %s",
  async (photoPath) => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    mocks.getPublicProduct.mockResolvedValue({ photoPath });
    expect((await GET(req, ctx)).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
    expect(mocks.readFile).not.toHaveBeenCalled();
  },
);
