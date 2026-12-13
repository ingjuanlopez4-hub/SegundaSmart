// Validación de la foto elegida en el navegador, compartida por la cámara y la galería.
// El servidor vuelve a validar tipo, tamaño y contenido (lib/product-photo.ts).
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_ACCEPT = PHOTO_TYPES.join(",");
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function photoProblem(file: Pick<File, "type" | "size">): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "La fotografía debe ser JPG, PNG o WebP. Elige otro archivo.";
  if (file.size === 0) return "La fotografía está vacía. Elige otro archivo.";
  if (file.size > MAX_PHOTO_BYTES) return "La fotografía supera 5 MB. Elige una imagen más pequeña.";
  return null;
}

// Pasa la foto tomada con la cámara al campo que se envía. Devuelve false si el
// navegador no permite asignar archivos a un input; el formulario la envía entonces aparte.
export function moveIntoInput(file: File, input: HTMLInputElement): boolean {
  try {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    return input.files?.[0] === file || input.files?.length === 1;
  } catch {
    return false;
  }
}
