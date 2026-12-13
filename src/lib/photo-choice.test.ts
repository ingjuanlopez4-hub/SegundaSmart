import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES, PHOTO_ACCEPT, moveIntoInput, photoProblem } from "./photo-choice";

describe("foto elegida desde cámara o galería", () => {
  it("acepta JPG, PNG y WebP de hasta 5 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(photoProblem({ type, size: 1 })).toBeNull();
    expect(photoProblem({ type: "image/jpeg", size: MAX_PHOTO_BYTES })).toBeNull();
    expect(PHOTO_ACCEPT).toBe("image/jpeg,image/png,image/webp");
  });
  it("rechaza otros formatos, archivos vacíos y mayores a 5 MB con un mensaje claro", () => {
    expect(photoProblem({ type: "image/heic", size: 10 })).toMatch(/JPG, PNG o WebP/);
    expect(photoProblem({ type: "", size: 10 })).toMatch(/JPG, PNG o WebP/);
    expect(photoProblem({ type: "image/png", size: 0 })).toMatch(/vacía/);
    expect(photoProblem({ type: "image/png", size: MAX_PHOTO_BYTES + 1 })).toMatch(/supera 5 MB/);
  });
  it("informa que no pudo mover la foto si el navegador no tiene DataTransfer", () => {
    const input = {} as HTMLInputElement;
    expect(typeof globalThis.DataTransfer).toBe("undefined");
    expect(moveIntoInput(new File(["x"], "a.jpg", { type: "image/jpeg" }), input)).toBe(false);
  });
});
