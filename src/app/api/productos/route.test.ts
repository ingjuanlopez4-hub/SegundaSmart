import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { deflateSync } from "node:zlib";

const mocks = vi.hoisted(() => ({
  requireApiUser: vi.fn(),
  createProduct: vi.fn(),
  storePhoto: vi.fn(),
  removePhoto: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag, unstable_cache: (fn: () => unknown) => fn }));

vi.mock("@/lib/auth", () => ({ requireApiUser: mocks.requireApiUser }));
vi.mock("@/lib/db", () => ({ db: { product: { create: mocks.createProduct } } }));
vi.mock("@/lib/photo-storage", () => ({ storeProductPhoto: mocks.storePhoto }));

import { POST } from "./route";

function productRequest(type: string, bytes: number[] | Uint8Array, overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "Silla",
    category: "Hogar",
    condition: "Buen estado",
    defects: "",
    description: "Silla usada de madera",
    cost: "100",
    price: "180",
    businessId: "business-owned",
    ...overrides,
  }))
    form.set(key, value);
  form.set("photo", new File([new Uint8Array(bytes)], "foto", { type }));
  return new Request("http://localhost/api/productos", { method: "POST", body: form });
}

const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const webpHeader = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
let png: Buffer;
let jpeg: Buffer;
let webp: Buffer;

function image(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#369" } });
}

// Real PNG/APNG chunks, including CRCs, so the fixtures do not depend on sharp's
// animation encoder (its PNG decoder only exposes the default image).
function pngChunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, body, checksum]);
}

function apngFixture(corruptSecondFrame: boolean) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6; // RGBA, 8 bits per channel.
  const animation = Buffer.alloc(8);
  animation.writeUInt32BE(2, 0);
  function frameControl(sequence: number) {
    const data = Buffer.alloc(26);
    data.writeUInt32BE(sequence, 0);
    data.writeUInt32BE(1, 4);
    data.writeUInt32BE(1, 8);
    data.writeUInt16BE(1, 20);
    data.writeUInt16BE(10, 22);
    return pngChunk("fcTL", data);
  }
  const firstFrame = deflateSync(Buffer.from([0, 255, 0, 0, 255]));
  const secondFrame = corruptSecondFrame ? Buffer.from([0, 0, 0]) : deflateSync(Buffer.from([0, 0, 255, 0, 255]));
  const sequence = Buffer.alloc(4);
  sequence.writeUInt32BE(2);
  const signature = Buffer.from(pngHeader);
  const ihdr = pngChunk("IHDR", header);
  const end = pngChunk("IEND", Buffer.alloc(0));
  return {
    bytes: Buffer.concat([
      signature,
      ihdr,
      pngChunk("acTL", animation),
      frameControl(0),
      pngChunk("IDAT", firstFrame),
      frameControl(1),
      pngChunk("fdAT", Buffer.concat([sequence, secondFrame])),
      end,
    ]),
    secondFramePng: Buffer.concat([signature, ihdr, pngChunk("IDAT", secondFrame), end]),
  };
}

function storedPhoto(): Uint8Array {
  return mocks.storePhoto.mock.calls[0][1];
}

beforeAll(async () => {
  [png, jpeg, webp] = await Promise.all([
    image(3, 2).png().toBuffer(),
    image(3, 2).jpeg().toBuffer(),
    image(3, 2).webp().toBuffer(),
  ]);
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireApiUser.mockResolvedValue({ businessId: "business-owned", business: { slug: "tienda-owned" } });
  mocks.createProduct.mockResolvedValue({ id: "product-created" });
  mocks.removePhoto.mockResolvedValue(undefined);
  mocks.storePhoto.mockResolvedValue({ url: "/photo.png", remove: mocks.removePhoto });
});

describe("validación de fotografías antes de efectos externos", () => {
  it.each([
    ["constructor", webpHeader],
    ["image/gif", webpHeader],
    ["image/png", pngHeader.slice(0, 4)],
    ["image/png", [...pngHeader.slice(0, 4), 0, 0, 0, 0]],
    ["image/png", pngHeader],
    ["image/webp", webpHeader],
    ["image/jpeg", [0xff, 0xd8, 0xff]],
    ["image/jpeg", []],
  ])("rechaza MIME/firma inválidos (%s, %j) sin almacenar", async (type, bytes) => {
    const response = await POST(productRequest(type, bytes));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: expect.any(String) });
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it.each([
    ["image/png", () => png, "png"],
    ["image/webp", () => webp, "webp"],
    ["image/jpeg", () => jpeg, "jpg"],
  ] as const)("crea un producto con una imagen real %s", async (type, fixture, extension) => {
    const bytes = fixture();
    const response = await POST(productRequest(type, bytes));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: "product-created" });
    expect(mocks.storePhoto).toHaveBeenCalledWith("business-owned", expect.any(Uint8Array), extension);
    const stored = await sharp(storedPhoto()).metadata();
    expect([stored.format, stored.width, stored.height]).toEqual([type.slice(6), 3, 2]);
    expect(mocks.createProduct).toHaveBeenCalledWith({
      data: expect.objectContaining({
        businessId: "business-owned",
        photoPath: "/photo.png",
        costCents: 10_000,
        priceCents: 18_000,
      }),
    });
    expect(mocks.revalidateTag).toHaveBeenCalledWith("catalog:tienda-owned");
  });

  it.each(["png", "jpeg", "webp"])(
    "rechaza una imagen %s truncada aunque conserve cabecera y metadatos",
    async (format) => {
      const original = format === "png" ? png : format === "jpeg" ? jpeg : webp;
      const truncated = original.subarray(0, original.length - (format === "jpeg" ? 20 : 15));
      const response = await POST(productRequest(`image/${format}`, truncated));
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ error: "El archivo no contiene una imagen válida" });
      expect(mocks.storePhoto).not.toHaveBeenCalled();
      expect(mocks.createProduct).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["image/jpeg", () => png],
    ["image/png", () => webp],
    ["image/webp", () => jpeg],
  ] as const)("rechaza una imagen real con MIME falso %s", async (mime, fixture) => {
    const response = await POST(productRequest(mime, fixture()));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it("rechaza un PNG con datos de píxeles incompletos aunque conserve IEND", async () => {
    const bytes = Buffer.concat([png.subarray(0, png.length - 25), png.subarray(-12)]);
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it("rechaza WebP animado en lugar de validar solamente su primer fotograma", async () => {
    const pixels = Buffer.from([255, 0, 0, 0, 255, 0]);
    const bytes = await sharp(pixels, { raw: { width: 1, height: 2, channels: 3, pageHeight: 1 } })
      .webp({ loop: 0, delay: [100, 100] })
      .toBuffer();
    expect((await sharp(bytes).metadata()).pages).toBe(2);
    const response = await POST(productRequest("image/webp", bytes));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it.each([false, true])("rechaza APNG incluso con segundo fotograma corrupto=%s", async (corrupt) => {
    const fixture = apngFixture(corrupt);
    // Establish that the first frame decodes, but says nothing about later frames.
    expect(await sharp(fixture.bytes).raw().toBuffer()).toEqual(Buffer.from([255, 0, 0, 255]));
    if (corrupt) {
      await expect(sharp(fixture.secondFramePng, { failOn: "warning" }).raw().toBuffer()).rejects.toThrow();
    } else {
      expect(await sharp(fixture.secondFramePng).raw().toBuffer()).toEqual(Buffer.from([0, 255, 0, 255]));
    }
    const response = await POST(productRequest("image/png", fixture.bytes));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "El archivo no contiene una imagen válida" });
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it("acepta PNG estático con nombres de chunks APNG dentro de texto, sin falsos positivos", async () => {
    const text = pngChunk("tEXt", Buffer.from("Comment\0acTL fcTL fdAT"));
    const bytes = Buffer.concat([png.subarray(0, -12), text, png.subarray(-12)]);
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(201);
    expect(mocks.storePhoto).toHaveBeenCalledWith("business-owned", expect.any(Uint8Array), "png");
    expect(Buffer.from(storedPhoto()).includes("tEXt")).toBe(false);
    expect(mocks.createProduct).toHaveBeenCalledOnce();
  });

  it.each(["acTL", "fcTL", "fdAT"])("rechaza el chunk de animación %s aun sin otros marcadores", async (type) => {
    const bytes = Buffer.concat([png.subarray(0, -12), pngChunk(type, Buffer.alloc(0)), png.subarray(-12)]);
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it.each([0x7fffffff, 0xffffffff])("rechaza un chunk PNG cuya longitud desborda el archivo (%i)", async (length) => {
    const text = pngChunk("tEXt", Buffer.from("Comment\0short"));
    text.writeUInt32BE(length, 0);
    const bytes = Buffer.concat([png.subarray(0, -12), text, png.subarray(-12)]);
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it.each([
    [8193, 1],
    [1, 8193],
    [4097, 4096],
  ])("rechaza dimensiones excesivas %i × %i en un PNG real comprimido", async (width, height) => {
    const bytes = await image(width, height).png().toBuffer();
    expect(bytes.length).toBeLessThan(5 * 1024 * 1024);
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it.each([
    [8192, 1],
    [4096, 4096],
  ])("acepta el límite de dimensiones/píxeles %i × %i", async (width, height) => {
    const bytes = await image(width, height).png().toBuffer();
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(201);
    expect(mocks.storePhoto).toHaveBeenCalledWith("business-owned", expect.any(Uint8Array), "png");
    const stored = await sharp(storedPhoto()).metadata();
    expect([stored.width, stored.height]).toEqual([width, height]);
  });

  it.each([
    ["otro negocio", { businessId: "business-other" }],
    ["sin negocio", { businessId: "" }],
  ] as const)(
    "rechaza con 409 si el negocio activo cambió (%s), sin procesar ni guardar",
    async (_label, overrides) => {
      const response = await POST(productRequest("image/png", png, overrides));
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({
        error: expect.stringMatching(/Cambiaste de negocio/),
        code: "BUSINESS_CHANGED",
      });
      expect(mocks.storePhoto).not.toHaveBeenCalled();
      expect(mocks.createProduct).not.toHaveBeenCalled();
    },
  );

  it("no procesa ni almacena fotografías sin sesión", async () => {
    mocks.requireApiUser.mockResolvedValue(null);
    const response = await POST(productRequest("image/png", png));
    expect(response.status).toBe(401);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([
    { name: "  " },
    { category: " " },
    { description: "          " },
    { condition: "Con detalles", defects: "  " },
    { cost: "1000000.01" },
    { price: "0" },
    { price: "1.001" },
  ])("valida los datos antes de guardar la foto (%j)", async (overrides) => {
    const response = await POST(productRequest("image/png", png, overrides));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it("rechaza con 413 un cuerpo mayor al límite sin procesarlo", async () => {
    const response = await POST(productRequest("image/png", new Uint8Array(5 * 1024 * 1024 + 70 * 1024)));
    expect(response.status).toBe(413);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it("valida los campos de texto antes de decodificar la imagen", async () => {
    // A corrupt image with an invalid name reports the name: decoding never ran.
    const response = await POST(productRequest("image/png", pngHeader, { name: " " }));
    expect(response.status).toBe(422);
    expect((await response.json()).error).not.toBe("El archivo no contiene una imagen válida");
  });

  it("rechaza fotos mayores a 5 MB antes de almacenarlas", async () => {
    const bytes = new Uint8Array(5 * 1024 * 1024 + 1);
    bytes.set(png);
    const response = await POST(productRequest("image/png", bytes));
    expect(response.status).toBe(422);
    expect(mocks.storePhoto).not.toHaveBeenCalled();
    expect(mocks.createProduct).not.toHaveBeenCalled();
  });

  it("elimina la foto si falla la persistencia y permite reintentar", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      mocks.createProduct.mockRejectedValueOnce(new Error("database unavailable"));
      const response = await POST(productRequest("image/png", png));
      expect(response.status).toBe(500);
      expect(mocks.removePhoto).toHaveBeenCalledOnce();
      expect(mocks.revalidateTag).not.toHaveBeenCalled();
      expect(await response.json()).toEqual({ error: "No pudimos completar la operación. Intenta de nuevo." });

      const retry = await POST(productRequest("image/png", png));
      expect(retry.status).toBe(201);
      expect(mocks.removePhoto).toHaveBeenCalledOnce();
    } finally {
      log.mockRestore();
    }
  });
});

describe("eliminación de metadatos en el servidor", () => {
  const exif = {
    IFD0: { Make: "Phone", Model: "Secret Model", Software: "Camera 1.0" },
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "19/1 25/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "99/1 8/1 0/1" },
  };

  it.each(["jpeg", "webp", "png"] as const)(
    "guarda %s sin EXIF/GPS ni XMP aunque el cliente los envíe",
    async (format) => {
      const bytes = await image(3, 2)
        .withExif(exif)
        .withXmp(
          '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>',
        )
        .toFormat(format)
        .toBuffer();
      const sent = await sharp(bytes).metadata();
      expect(sent.exif).toBeDefined();
      expect(Buffer.from(bytes).includes("Secret Model")).toBe(true);

      const response = await POST(productRequest(`image/${format}`, bytes));
      expect(response.status).toBe(201);
      const stored = await sharp(storedPhoto()).metadata();
      expect(stored.format).toBe(format);
      expect(stored.exif).toBeUndefined();
      expect(stored.xmp).toBeUndefined();
      expect(Buffer.from(storedPhoto()).includes("Secret Model")).toBe(false);
    },
  );

  it("aplica la orientación EXIF a los píxeles antes de descartarla", async () => {
    // Orientation 6 = rotate 90° clockwise to display; a 3×2 sensor image shows as 2×3.
    const bytes = await image(3, 2).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect((await sharp(bytes).metadata()).orientation).toBe(6);
    const response = await POST(productRequest("image/jpeg", bytes));
    expect(response.status).toBe(201);
    const stored = await sharp(storedPhoto()).metadata();
    expect([stored.width, stored.height, stored.orientation]).toEqual([2, 3, undefined]);
  });
});
