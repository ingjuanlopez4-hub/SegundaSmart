import { requireApiUser } from "@/lib/auth";
import { createBusiness } from "@/lib/business";
import { apiError, handleApiError, readJson } from "@/lib/http";
import { businessSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para crear un negocio", 401);
  try {
    const input = businessSchema.parse(await readJson(request));
    const business = await createBusiness(user.id, input);
    return Response.json({ id: business.id }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
