import { describe, expect, it } from "vitest";
import { BodyTooLargeError, readBoundedFormData } from "./bounded-body";

function multipart(size: number) {
  const form = new FormData();
  form.set("name", "Silla");
  form.set("photo", new File([new Uint8Array(size)], "f.jpg", { type: "image/jpeg" }));
  return new Request("http://x", { method: "POST", body: form });
}

// A body streamed without Content-Length, like chunked transfer encoding.
async function chunked(request: Request) {
  const bytes = new Uint8Array(await request.arrayBuffer());
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 1024) c.enqueue(bytes.slice(i, i + 1024));
      c.close();
    },
  });
  return new Request("http://x", {
    method: "POST",
    body: stream,
    headers: { "content-type": request.headers.get("content-type")! },
    duplex: "half",
  } as RequestInit);
}

describe("readBoundedFormData", () => {
  it("lee un formulario dentro del límite con sus campos y archivo", async () => {
    const form = await readBoundedFormData(multipart(2000), 10_000);
    expect(form.get("name")).toBe("Silla");
    expect((form.get("photo") as File).size).toBe(2000);
  });

  it("rechaza por Content-Length antes de leer", async () => {
    const request = new Request("http://x", { method: "POST", body: "x", headers: { "content-length": "999999" } });
    await expect(readBoundedFormData(request, 1000)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("corta un cuerpo sin Content-Length en cuanto supera el límite", async () => {
    const request = await chunked(multipart(50_000));
    expect(request.headers.get("content-length")).toBeNull();
    await expect(readBoundedFormData(request, 10_000)).rejects.toBeInstanceOf(BodyTooLargeError);
    expect((await readBoundedFormData(await chunked(multipart(2000)), 10_000)).get("name")).toBe("Silla");
  });
});
