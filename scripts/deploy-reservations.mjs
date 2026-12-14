import { createClient } from "@libsql/client";
import { ensureReservations } from "./database-migration.mjs";

if (process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production") {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
  if (!url || !authToken) throw new Error("Falta la conexión de producción a Turso.");
  const db = createClient({ url, authToken });
  try {
    const { changed } = await ensureReservations(db);
    console.log(changed ? "Apartados, pacas, cobros y altas únicas instalados y verificados." : "Esquema de apartados, pacas, cobros y altas únicas verificado.");
  } finally {
    db.close();
  }
}
