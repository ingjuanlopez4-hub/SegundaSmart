import type { z } from "zod";
import { db } from "./db";
import type { profileInput } from "./profile-input";

export async function saveProfile({ businessId, service, extra, baseline, ...rest }: z.output<typeof profileInput>) {
  const data = { ...rest, serviceCents: service, extraCents: extra, baselineMarginCents: baseline };
  await db.businessProfile.upsert({ where: { businessId }, create: { businessId, ...data }, update: data });
}
