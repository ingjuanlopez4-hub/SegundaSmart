import { afterEach, expect, it, vi } from "vitest";
import { whatsappAdapter } from "./whatsapp";

const download = whatsappAdapter("prueba").downloadPhoto!;
const max = 5 * 1024 * 1024;
const metadata = { id: "123", mime_type: "image/jpeg", file_size: max,
  url: "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123" };
const headers = { "Content-Type": "image/jpeg" };
afterEach(() => { vi.restoreAllMocks(); });

it.each([
  { url: "http://lookaside.fbsbx.com/whatsapp_business/attachments/" },
  { url: "https://lookaside.fbsbx.com.example.org/whatsapp_business/attachments/" },
  { url: "https://lookaside.fbsbx.com@localhost/whatsapp_business/attachments/" },
  { url: "https://lookaside.fbsbx.com:444/whatsapp_business/attachments/" },
  { url: "https://lookaside.fbsbx.com/otra-ruta" },
  { id: "999" }, { file_size: max + 1 }, { mime_type: "image/svg+xml" },
])("no envía el permiso a un destino o medio rechazado (%j)", async invalid => {
  const http = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ ...metadata, ...invalid }));
  expect(await download("112233", "123")).toBeNull();
  expect(http).toHaveBeenCalledTimes(1);
});

it("valida ambos identificadores antes de consultar Graph", async () => {
  const http = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error());
  expect(await download("112233", "../me")).toBeNull();
  expect(await download("112233&otro", "123")).toBeNull();
  expect(http).not.toHaveBeenCalled();
});

it.each([0, 1])("admite 5 MiB exactos y cancela al excederlos en un flujo sin longitud (+%i)", async extra => {
  const cancel = vi.fn();
  let reads = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (++reads === 1) controller.enqueue(new Uint8Array(max));
      else if (reads === 2 && extra) controller.enqueue(new Uint8Array(extra));
      else controller.close();
    }, cancel,
  }, { highWaterMark: 0 });
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(metadata))
    .mockResolvedValueOnce(new Response(stream, { headers }));
  const result = await download("112233", "123");
  expect(result?.length ?? null).toBe(extra ? null : max);
  expect(cancel).toHaveBeenCalledTimes(extra);
  expect(reads).toBe(2);
});

it.each([
  { "Content-Length": String(max + 1), ...headers },
  { "Content-Type": "text/html" },
])("cancela antes de leer una respuesta inválida (%j)", async invalid => {
  const cancel = vi.fn();
  const stream = new ReadableStream({ cancel }, { highWaterMark: 0 });
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(metadata))
    .mockResolvedValueOnce(new Response(stream, { headers: invalid }));
  expect(await download("112233", "123")).toBeNull();
  expect(cancel).toHaveBeenCalledOnce();
});
