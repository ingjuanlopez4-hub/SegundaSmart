import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { firstZodError } from "./validation";

export function apiError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

class InvalidJsonError extends Error {}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) throw new InvalidJsonError();
    throw error;
  }
}

export function handleApiError(error: unknown) {
  if (error instanceof InvalidJsonError) return apiError("Envía datos válidos", 422);
  if (error instanceof ZodError) return apiError(firstZodError(error), 422);
  console.error(error);
  return apiError("No pudimos completar la operación. Intenta de nuevo.", 500);
}
