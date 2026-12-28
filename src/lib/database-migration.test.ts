import { createClient, type Client } from "@libsql/client";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupTable, ensureReservations, migrateWithClient } from "../../scripts/database-migration.mjs";

let directory: string;
let client: Client;
const initialUrl = new URL("../../prisma/migrations/20260730000000_init/migration.sql", import.meta.url);

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "segunda-migration-"));
  client = createClient({ url: `file:${join(directory, "test.db")}` });
});
afterEach(async () => {
  client.close();
  await rm(directory, { recursive: true, force: true });
});

async function legacyFixture() {
  await client.executeMultiple(await readFile(initialUrl, "utf8"));
  await client.execute("INSERT INTO Business (id, name, slug) VALUES ('b', 'Negocio', 'negocio')");
  await client.execute(`INSERT INTO Product (id, businessId, name, category, condition, description, photoPath,
    costCents, priceCents, suggestedCents, status, createdAt, updatedAt)
    VALUES ('pieza', 'b', 'Mesa', 'Hogar', 'Usado', 'Mesa usada', '/foto.jpg', 1234, 4567, 4000,
    'SOLD', '2026-07-01 12:00:00', '2026-07-02 12:00:00')`);
  await client.execute("INSERT INTO Sale (id, businessId, productId, amountCents) VALUES ('venta', 'b', 'pieza', 4321)");
}
const schema = async () => (await client.execute("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name")).rows;
const products = async () => (await client.execute("SELECT * FROM Product ORDER BY id")).rows;
const sales = async () => (await client.execute("SELECT * FROM Sale ORDER BY id")).rows;
// Tras migrar, cada venta previa conserva sus campos y su medio de pago queda nulo: no se infiere.
const withoutMethod = (rows: Awaited<ReturnType<typeof sales>>) => rows.map(row => ({ ...row, method: null }));

describe("migraciones atómicas en SQLite temporal", () => {
  it.each([false, true])("añade propiedad conservando los datos existentes (referencias migradas=%s)", async (upgraded) => {
    await legacyFixture();
    await client.execute("INSERT INTO User (id,email,name,passwordHash,businessId) VALUES ('u','qa@example.test','QA','hash','b')");
    await client.execute("INSERT INTO Session (id,tokenHash,userId,expiresAt) VALUES ('s','token','u','2099-01-01')");
    if (upgraded) await client.executeMultiple(await readFile(new URL("../../prisma/migrations/20260730010000_product_reference_defects/migration.sql", import.meta.url), "utf8"));
    const users = (await client.execute("SELECT * FROM User")).rows;
    const businesses = (await client.execute("SELECT * FROM Business")).rows;
    const sessions = (await client.execute("SELECT * FROM Session")).rows;
    await migrateWithClient(client);
    expect((await client.execute("SELECT * FROM BusinessOwnership")).rows).toEqual([{ userId: "u", businessId: "b", requestKey: null }]);
    expect((await client.execute("SELECT * FROM User")).rows).toEqual(users);
    expect((await client.execute("SELECT * FROM Business")).rows).toEqual(businesses);
    expect((await client.execute("SELECT * FROM Session")).rows).toEqual(sessions);
    expect(await migrateWithClient(client)).toEqual({ changed: false });
  });

  it("revierte la migración de propiedad completa si falla el backfill y permite reintento", async () => {
    await legacyFixture();
    const before = await schema();
    await expect(migrateWithClient({
      execute: client.execute.bind(client),
      executeMultiple: (sql) => client.executeMultiple(sql.replace('SELECT "id", "businessId" FROM "User";', 'SELECT "id", "businessId" FROM "User"; SELECT * FROM forced_ownership_failure;')),
    })).rejects.toThrow(/forced_ownership_failure/);
    expect(await schema()).toEqual(before);
    expect(await sales()).toHaveLength(1);
    await migrateWithClient(client);
    expect(await migrateWithClient(client)).toEqual({ changed: false });
  });

  it("revierte también la creación inicial completa si falla antes de confirmar", async () => {
    await expect(migrateWithClient({
      execute: client.execute.bind(client),
      executeMultiple: (sql) => client.executeMultiple(sql.replace('DROP TABLE "Product";', 'DROP TABLE "Product"; SELECT * FROM forced_initial_failure;')),
    })).rejects.toThrow(/forced_initial_failure/);
    expect(await schema()).toEqual([]);
    await migrateWithClient(client);
    expect(await migrateWithClient(client)).toEqual({ changed: false });
  });

  it("falla sin tocar datos si el servidor no permite desactivar FK", async () => {
    await legacyFixture();
    await client.execute("PRAGMA foreign_keys=ON");
    const before = await schema();
    await expect(migrateWithClient({
      execute: client.execute.bind(client),
      executeMultiple: (sql) => client.executeMultiple(sql.replace("PRAGMA foreign_keys=OFF;", "")),
    })).rejects.toThrow(/CHECK constraint failed/);
    expect(await schema()).toEqual(before);
    expect(await sales()).toHaveLength(1);
  });

  it("rechaza cambios de esquema entre inspección y adquisición del bloqueo", async () => {
    await legacyFixture();
    await expect(migrateWithClient({
      execute: client.execute.bind(client),
      executeMultiple: async (sql) => {
        await client.execute("ALTER TABLE Business ADD COLUMN unexpected TEXT");
        await client.executeMultiple(sql);
      },
    })).rejects.toThrow(/CHECK constraint failed/);
    expect((await products())[0]).not.toHaveProperty("reference");
    expect(await sales()).toHaveLength(1);
  });

  it("crea el esquema completo desde vacío y es idempotente", async () => {
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    const before = await schema();
    expect(await migrateWithClient(client)).toEqual({ changed: false });
    expect(await schema()).toEqual(before);
    expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
    expect((await client.execute("PRAGMA foreign_keys")).rows[0].foreign_keys).toBe(1);
  });

  it("conserva todos los campos de producto y venta previos, incluidos centavos y fechas", async () => {
    await legacyFixture();
    const beforeProduct = (await products())[0];
    const beforeSales = await sales();
    await migrateWithClient(client);
    expect((await products())[0]).toEqual({ ...beforeProduct, reference: "PZ-PIEZA", defects: null, costPending: 0 });
    expect(await sales()).toEqual(withoutMethod(beforeSales));
    await client.execute("UPDATE Product SET defects='Rayón', reference='MESA-01' WHERE id='pieza'");
    const updated = await products();
    expect(await migrateWithClient(client)).toEqual({ changed: false });
    expect(await products()).toEqual(updated);
    await expect(client.execute("UPDATE Product SET status='INVALID' WHERE id='pieza'")).rejects.toThrow();
    await expect(client.execute("INSERT INTO Sale (id,businessId,productId,amountCents) VALUES ('otra','b','pieza',1)")).rejects.toThrow();
    await expect(client.execute("DELETE FROM Product WHERE id='pieza'")).rejects.toThrow();
  });

  it.each(['DROP TABLE "Product";', 'ALTER TABLE "new_Product" RENAME TO "Product";'])
    ("revierte un fallo tras %s y permite reintento íntegro", async (statement) => {
      await legacyFixture();
      const beforeSchema = await schema();
      const beforeProducts = await products();
      const beforeSales = await sales();
      // Fault injection changes only the sequence sent to real SQLite. No
      // persistence/transaction mock: failure occurs after destructive DDL.
      await expect(migrateWithClient({
        execute: client.execute.bind(client),
        executeMultiple: (sql) => client.executeMultiple(sql.replace(statement, `${statement}\nSELECT * FROM forced_migration_failure;`)),
      })).rejects.toThrow(/forced_migration_failure/);
      expect(await schema()).toEqual(beforeSchema);
      expect(await products()).toEqual(beforeProducts);
      expect(await sales()).toEqual(beforeSales);
      expect((await client.execute("PRAGMA foreign_keys")).rows[0].foreign_keys).toBe(1);
      await migrateWithClient(client);
      expect(await sales()).toEqual(withoutMethod(beforeSales));
      expect((await products())[0].reference).toBe("PZ-PIEZA");
    });

  it("restaura índices faltantes, incluida unicidad de referencia y venta", async () => {
    await legacyFixture();
    await migrateWithClient(client);
    const expected = await schema();
    await client.executeMultiple('DROP INDEX Product_businessId_reference_key; DROP INDEX Product_businessId_status_idx; DROP INDEX Sale_productId_key;');
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    expect(await schema()).toEqual(expected);
    expect(await migrateWithClient(client)).toEqual({ changed: false });
  });

  it("no confirma reparaciones si datos duplicados impiden recrear un índice único", async () => {
    await legacyFixture();
    await migrateWithClient(client);
    await client.executeMultiple("DROP INDEX Sale_productId_key; DROP INDEX Session_userId_idx; INSERT INTO Sale (id,businessId,productId,amountCents) VALUES ('duplicada','b','pieza',1);");
    const before = await schema();
    await expect(migrateWithClient(client)).rejects.toThrow(/UNIQUE/);
    expect(await schema()).toEqual(before);
    await client.execute("DELETE FROM Sale WHERE id='duplicada'");
    await migrateWithClient(client);
  });

  it("rechaza un índice con nombre correcto pero sin unicidad", async () => {
    await migrateWithClient(client);
    await client.executeMultiple('DROP INDEX Product_businessId_reference_key; CREATE INDEX Product_businessId_reference_key ON Product(businessId, reference);');
    await expect(migrateWithClient(client)).rejects.toThrow(/Índice incompatible/);
  });

  it("rechaza columnas parciales sin modificar ni perder filas", async () => {
    await legacyFixture();
    await client.execute("ALTER TABLE Product ADD COLUMN reference TEXT");
    const before = await schema();
    await expect(migrateWithClient(client)).rejects.toThrow(/Esquema parcial/);
    expect(await schema()).toEqual(before);
    expect(await sales()).toHaveLength(1);
  });

  it("rechaza un resto new_Product en vez de borrarlo o declararlo actualizado", async () => {
    await migrateWithClient(client);
    await client.execute("CREATE TABLE new_Product (id TEXT)");
    await expect(migrateWithClient(client)).rejects.toThrow(/new_Product/);
    expect((await client.execute("SELECT name FROM sqlite_master WHERE name='new_Product'")).rows).toHaveLength(1);
  });

  it("no confunde columnas completas con restricciones completas", async () => {
    const initial = await readFile(initialUrl, "utf8");
    const upgrade = await readFile(new URL("../../prisma/migrations/20260730010000_product_reference_defects/migration.sql", import.meta.url), "utf8");
    await client.executeMultiple(initial);
    await client.executeMultiple(upgrade.replace(' CHECK ("status" IN (\'AVAILABLE\', \'SOLD\'))', ""));
    await expect(migrateWithClient(client)).rejects.toThrow(/restricciones incompatibles en Product/);
  });

  it.each([false, true])("foreign_key_check impide confirmar con datos huérfanos (ya actualizado=%s)", async (current) => {
    await legacyFixture();
    if (current) await migrateWithClient(client);
    await client.executeMultiple("PRAGMA foreign_keys=OFF; UPDATE Sale SET productId='no-existe'; PRAGMA foreign_keys=ON;");
    const before = await schema();
    const beforeProducts = await products();
    await expect(migrateWithClient(client)).rejects.toThrow(/CHECK constraint failed/);
    expect(await schema()).toEqual(before);
    expect(await products()).toEqual(beforeProducts);
    await client.execute("UPDATE Sale SET productId='pieza'");
    await migrateWithClient(client);
  });
});

it("rechaza un esquema de apartados incompleto sin ocultar la pérdida de movimientos", async () => {
  await migrateWithClient(client);
  await client.execute("DROP TABLE ReservationEntry");
  const before = await schema();
  await expect(migrateWithClient(client)).rejects.toThrow(/parcial de apartados/);
  expect(await schema()).toEqual(before);
});

it("instala solo los apartados sobre la versión publicada y permite reintentos", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.executeMultiple("DROP TABLE ReservationEntry; DROP TABLE Reservation;");
  const existing = await schema();
  const before = [await products(), await sales()];
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  const after = await schema();
  expect(after).toHaveLength(existing.length + 3);
  expect(after).toEqual(expect.arrayContaining(existing));
  expect([await products(), await sales()]).toEqual(before);
});

it("revierte las tablas si el índice de apartados es incompatible", async () => {
  await migrateWithClient(client);
  await client.executeMultiple("DROP TABLE ReservationEntry; DROP TABLE Reservation; CREATE INDEX ReservationEntry_productId_createdAt_idx ON Product(name);");
  const before = await schema();
  await expect(ensureReservations(client)).rejects.toThrow(/incompatible/);
  expect(await schema()).toEqual(before);
});

it("no inicializa una base de destino vacía en el despliegue", async () => {
  await expect(ensureReservations(client)).rejects.toThrow();
  expect(await schema()).toEqual([]);
});

it("actualiza la versión original en sitio y conserva ventas, usuarios, productos y sus relaciones", async () => {
  await legacyFixture();
  await client.execute("INSERT INTO User (id,email,name,passwordHash,businessId) VALUES ('u','test@local.test','QA','hash','b')");
  const previous = (await products())[0];
  const previousSales = await sales();
  expect(await ensureReservations(client)).toEqual({changed:true});
  expect(await products()).toEqual([{...previous,reference:"PZ-PIEZA",defects:null,costPending:0}]);
  expect((await client.execute(`SELECT * FROM "${backupTable("Product")}"`)).rows).toEqual([previous]);
  expect(await sales()).toEqual(withoutMethod(previousSales));
  expect((await client.execute("SELECT * FROM BusinessOwnership")).rows).toEqual([{userId:"u",businessId:"b",requestKey:null}]);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
  await expect(client.execute("UPDATE Product SET status='INVALID'")).rejects.toThrow();
  expect(await ensureReservations(client)).toEqual({changed:false});
  expect(await migrateWithClient(client)).toEqual({changed:false});
});

it("revierte también las columnas nuevas si la instalación final falla", async () => {
  await legacyFixture();
  await client.execute("CREATE INDEX ReservationEntry_productId_createdAt_idx ON Product(name)");
  const before = await schema();
  const previous = await products();
  await expect(ensureReservations(client)).rejects.toThrow(/incompatible/);
  expect(await schema()).toEqual(before);
  expect(await products()).toEqual(previous);
});

it("no modifica variantes no reconocidas del inventario", async () => {
  await legacyFixture();
  await client.execute("ALTER TABLE Product ADD COLUMN extra TEXT");
  const before = await schema();
  await expect(ensureReservations(client)).rejects.toThrow(/desconocida/);
  expect(await schema()).toEqual(before);
});

it("agrega pacas a la base publicada sin alterar ventas ni tolerar tablas perdidas", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.executeMultiple("DROP TABLE BaleMovement; DROP TABLE BaleItem; DROP TABLE Bale;");
  const before = [await products(), await sales()];
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect([await products(), await sales()]).toEqual(before);
  await client.execute("DROP TABLE BaleMovement");
  await expect(ensureReservations(client)).rejects.toThrow(/parcial de pacas/);
  await expect(migrateWithClient(client)).rejects.toThrow(/parcial de pacas/);
});

it("instala cobros directos sobre ventas existentes sin inferir pagos", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.execute("DROP TABLE SaleMovement");
  const before = await sales();
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect(await sales()).toEqual(before);
  expect((await client.execute("SELECT * FROM SaleMovement")).rows).toHaveLength(0);
});

describe("claves de alta única", () => {
  const requestSchema = async () => (await client.execute("SELECT name, sql FROM sqlite_master WHERE tbl_name = 'ProductRequest' ORDER BY name")).rows;

  it("el despliegue agrega la tabla a la base publicada sin tocar piezas ni ventas, y es idempotente", async () => {
    await legacyFixture();
    await migrateWithClient(client);
    const expected = await requestSchema();
    await client.execute("DROP TABLE ProductRequest");
    const before = [await products(), await sales()];
    expect(await ensureReservations(client)).toEqual({ changed: true });
    expect(await ensureReservations(client)).toEqual({ changed: false });
    expect(await requestSchema()).toEqual(expected);
    expect([await products(), await sales()]).toEqual(before);
    expect((await client.execute("SELECT * FROM ProductRequest")).rows).toHaveLength(0);
  });

  it("la migración local también la agrega y restaura su índice único", async () => {
    await legacyFixture();
    await migrateWithClient(client);
    const expected = await requestSchema();
    await client.execute("DROP TABLE ProductRequest");
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    expect(await requestSchema()).toEqual(expected);
    await client.execute('DROP INDEX "ProductRequest_productId_key"');
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    expect(await requestSchema()).toEqual(expected);
  });

  it("rechaza una variante incompatible en lugar de aceptarla o borrarla", async () => {
    await legacyFixture();
    await migrateWithClient(client);
    await client.executeMultiple('DROP TABLE ProductRequest; CREATE TABLE "ProductRequest" ("businessId" TEXT NOT NULL, "requestKey" TEXT NOT NULL);');
    await expect(migrateWithClient(client)).rejects.toThrow(/incompatible en ProductRequest/);
    await expect(ensureReservations(client)).rejects.toThrow(/incompatible en ProductRequest/);
    expect((await client.execute("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'ProductRequest'")).rows[0].n).toBe(1);
  });
});

describe("medio de pago en ventas y cobros", () => {
  const initialSql = () => readFile(initialUrl, "utf8");
  const movementsUrl = new URL("../../prisma/migrations/20261213020000_sale_movements/migration.sql", import.meta.url);
  const movements = async () => (await client.execute("SELECT * FROM SaleMovement ORDER BY id")).rows;

  // Reconstruye la forma publicada antes de este módulo: Sale y SaleMovement sin method y sin copias.
  async function publishedFixture() {
    await legacyFixture();
    await migrateWithClient(client);
    await client.execute("INSERT INTO SaleMovement (id, saleId, amountCents) VALUES ('mov', 'venta', 2000)");
    const sale = (await initialSql()).match(/CREATE TABLE "Sale"[^;]+;/)![0];
    const movement = (await readFile(movementsUrl, "utf8")).match(/CREATE TABLE "SaleMovement"[^;]+;/)![0];
    await client.executeMultiple(`PRAGMA foreign_keys=OFF;
      DROP TABLE IF EXISTS "${backupTable("Sale")}"; DROP TABLE IF EXISTS "${backupTable("SaleMovement")}";
      DROP TABLE IF EXISTS "${backupTable("Product")}"; ALTER TABLE Product DROP COLUMN costPending;
      CREATE TABLE s_old AS SELECT id, businessId, productId, amountCents, soldAt FROM Sale;
      CREATE TABLE m_old AS SELECT id, saleId, amountCents, createdAt FROM SaleMovement;
      DROP TABLE SaleMovement; DROP TABLE Sale;
      ${sale} ${movement}
      INSERT INTO Sale SELECT * FROM s_old; INSERT INTO SaleMovement SELECT * FROM m_old;
      DROP TABLE s_old; DROP TABLE m_old;
      CREATE UNIQUE INDEX "Sale_productId_key" ON "Sale"("productId");
      CREATE INDEX "Sale_businessId_soldAt_idx" ON "Sale"("businessId", "soldAt");
      CREATE INDEX "SaleMovement_saleId_idx" ON "SaleMovement"("saleId");
      PRAGMA foreign_keys=ON;`);
  }

  it("agrega las columnas en la base publicada, respalda antes y no infiere valores", async () => {
    await publishedFixture();
    const [beforeSales, beforeMovements] = [await sales(), await movements()];
    expect(beforeSales[0]).not.toHaveProperty("method");
    expect(beforeMovements[0]).not.toHaveProperty("method");
    expect(await ensureReservations(client)).toEqual({ changed: true });
    expect(await sales()).toEqual(withoutMethod(beforeSales));
    expect(await movements()).toEqual(withoutMethod(beforeMovements));
    // Las copias conservan exactamente las filas previas a la migración.
    expect((await client.execute(`SELECT * FROM "${backupTable("Sale")}"`)).rows).toEqual(beforeSales);
    expect((await client.execute(`SELECT * FROM "${backupTable("SaleMovement")}"`)).rows).toEqual(beforeMovements);
    expect(await ensureReservations(client)).toEqual({ changed: false });
    expect(await migrateWithClient(client)).toEqual({ changed: false });
    await client.execute("UPDATE Sale SET method = 'Efectivo'");
    await client.execute("UPDATE SaleMovement SET method = 'Transferencia'");
    expect([(await sales())[0].method, (await movements())[0].method]).toEqual(["Efectivo", "Transferencia"]);
  });

  it("revierte columnas y copias si la instalación falla", async () => {
    await publishedFixture();
    await client.executeMultiple("DROP TABLE ReservationEntry; DROP TABLE Reservation; CREATE INDEX ReservationEntry_productId_createdAt_idx ON Product(name);");
    const before = await schema();
    const rows = [await sales(), await movements()];
    await expect(ensureReservations(client)).rejects.toThrow(/incompatible/);
    expect(await schema()).toEqual(before);
    expect(before.some(row => String(row.name).startsWith("Respaldo_"))).toBe(false);
    expect([await sales(), await movements()]).toEqual(rows);
  });

  it("no sobrescribe una copia previa ni migra si existe", async () => {
    await publishedFixture();
    await client.execute(`CREATE TABLE "${backupTable("Sale")}" (id TEXT)`);
    const before = await schema();
    await expect(ensureReservations(client)).rejects.toThrow(/Ya existe Respaldo_Sale_20261214/);
    expect(await schema()).toEqual(before);
  });

  it("crea desde vacío con las columnas y sin copias", async () => {
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    const names = (await schema()).map(row => String(row.name));
    expect(names.some(name => name.startsWith("Respaldo_"))).toBe(false);
    await client.execute("INSERT INTO Business (id, name, slug) VALUES ('b', 'N', 'n')");
    expect((await client.execute("SELECT method FROM Sale LIMIT 0")).columns).toEqual(["method"]);
    expect((await client.execute("SELECT method FROM SaleMovement LIMIT 0")).columns).toEqual(["method"]);
  });

  it("detiene el despliegue ante una variante desconocida de Sale o SaleMovement", async () => {
    for (const table of ["Sale", "SaleMovement"]) {
      await client.executeMultiple(`PRAGMA foreign_keys=OFF; ${(await schema()).filter(r => r.type === "table").map(r => `DROP TABLE "${r.name}";`).join(" ")} PRAGMA foreign_keys=ON;`);
      await legacyFixture();
      await migrateWithClient(client);
      await client.execute(`ALTER TABLE "${table}" ADD COLUMN "extra" TEXT`);
      const before = await schema();
      await expect(ensureReservations(client)).rejects.toThrow(new RegExp(`Versión de ${table} desconocida`));
      await expect(migrateWithClient(client)).rejects.toThrow(new RegExp(`incompatible.* ${table}`));
      expect(await schema()).toEqual(before);
    }
  });
});

describe("costo pendiente en piezas", () => {
  // Base publicada antes de este módulo: Product sin costPending y sin copia.
  async function publishedProduct(form: "rebuilt" | "inPlace") {
    await legacyFixture();
    if (form === "rebuilt") await migrateWithClient(client);
    else await ensureReservations(client);
    await client.executeMultiple(`DROP TABLE IF EXISTS "${backupTable("Product")}"; ALTER TABLE Product DROP COLUMN costPending;`);
    expect((await products())[0]).not.toHaveProperty("costPending");
  }

  it.each(["rebuilt", "inPlace"] as const)("agrega la columna en la versión publicada (%s), copia antes y conserva las piezas", async (form) => {
    await publishedProduct(form);
    const before = await products();
    expect(await ensureReservations(client)).toEqual({ changed: true });
    expect(await products()).toEqual(before.map(row => ({ ...row, costPending: 0 })));
    expect((await client.execute(`SELECT * FROM "${backupTable("Product")}"`)).rows).toEqual(before);
    expect(await ensureReservations(client)).toEqual({ changed: false });
    expect(await migrateWithClient(client)).toEqual({ changed: false });
    await client.execute("UPDATE Product SET costPending = true, costCents = 0");
    expect((await products())[0]).toMatchObject({ costPending: 1, costCents: 0 });
    await expect(client.execute("UPDATE Product SET costPending = NULL")).rejects.toThrow();
  });

  it("la migración local también copia y agrega la columna sin tocar otros datos", async () => {
    await publishedProduct("rebuilt");
    const before = await products();
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    expect(await products()).toEqual(before.map(row => ({ ...row, costPending: 0 })));
    expect((await client.execute(`SELECT * FROM "${backupTable("Product")}"`)).rows).toEqual(before);
    expect(await migrateWithClient(client)).toEqual({ changed: false });
  });

  it("no sobrescribe una copia de Product existente ni migra", async () => {
    await publishedProduct("rebuilt");
    await client.execute(`CREATE TABLE "${backupTable("Product")}" (id TEXT)`);
    const before = await schema();
    await expect(ensureReservations(client)).rejects.toThrow(/Ya existe Respaldo_Product_20261215/);
    await expect(migrateWithClient(client)).rejects.toThrow(/Ya existe Respaldo_Product_20261215/);
    expect(await schema()).toEqual(before);
  });

  it("revierte la columna y la copia si la instalación falla", async () => {
    await publishedProduct("rebuilt");
    await client.executeMultiple("DROP TABLE ReservationEntry; DROP TABLE Reservation; CREATE INDEX ReservationEntry_productId_createdAt_idx ON Product(name);");
    const before = await schema();
    const rows = await products();
    await expect(ensureReservations(client)).rejects.toThrow(/incompatible/);
    expect(await schema()).toEqual(before);
    expect(await products()).toEqual(rows);
  });

  it("crea desde vacío con la columna y sin copias", async () => {
    expect(await migrateWithClient(client)).toEqual({ changed: true });
    expect((await schema()).some(row => String(row.name).startsWith("Respaldo_"))).toBe(false);
    expect((await client.execute("SELECT costPending FROM Product LIMIT 0")).columns).toEqual(["costPending"]);
  });
});

it("agrega el CRM a una tienda con ventas y repite ambos ejecutores sin cambiar sus datos", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  const before = await sales();
  await client.executeMultiple("DROP TABLE Reminder; DROP TABLE ReplyDraft; DROP TABLE Inquiry; DROP TABLE Message; DROP TABLE Conversation; DROP TABLE CustomerInterest; DROP TABLE FollowUp; DROP TABLE ReservationLink; DROP TABLE CustomerConsent; DROP TABLE ContactEvent; DROP TABLE Opportunity; DROP TABLE Customer; DROP INDEX Product_businessId_id_key; DROP INDEX Sale_businessId_productId_id_key;");
  expect(await ensureReservations(client)).toEqual({ changed: true });
  await client.execute("INSERT INTO Customer (id, businessId, phone, name) VALUES ('c','b','+526620000000','Luz')");
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect((await migrateWithClient(client)).changed).toBe(false);
  expect((await client.execute("SELECT id FROM Customer")).rows).toEqual([{id:"c"}]);
  expect(await sales()).toEqual(before);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("actualiza clientes existentes sin conceder permisos y conserva las bajas", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.execute("DROP TABLE CustomerConsent");
  await client.execute("INSERT INTO Customer (id, businessId, phone, name) VALUES ('c','b','+526620000000','Luz')");
  const before = await sales();
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect((await client.execute("SELECT * FROM CustomerConsent")).rows).toEqual([]);
  await client.execute("INSERT INTO CustomerConsent (businessId, customerId, purpose, granted, source, actorId, owner, requestKey) VALUES ('b','c','Seguimiento',0,'Mostrador','u','Ana','r')");
  expect((await migrateWithClient(client)).changed).toBe(false);
  expect((await client.execute("SELECT granted FROM CustomerConsent")).rows).toEqual([{ granted: 0 }]);
  expect(await sales()).toEqual(before);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("agrega vínculos sin atribuir apartados existentes ni modificar saldos", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.executeMultiple(`
    DROP TABLE ReservationLink;
    DROP INDEX Opportunity_businessId_productId_id_key;
    INSERT INTO Product (id, businessId, name, category, condition, description, photoPath,
      costCents, priceCents, reference, updatedAt)
      VALUES ('otra', 'b', 'Silla', 'Hogar', 'Usada', 'Silla usada', '/foto.jpg', 100, 500, 'S', CURRENT_TIMESTAMP);
    INSERT INTO Reservation (productId, holder, paidCents, version) VALUES ('otra','Luz',200,'v');
  `);
  const before = await sales();
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect(await migrateWithClient(client)).toEqual({ changed: false });
  expect((await client.execute("SELECT * FROM ReservationLink")).rows).toEqual([]);
  expect((await client.execute("SELECT * FROM Reservation")).rows).toEqual([
    { productId: "otra", holder: "Luz", paidCents: 200, version: "v" },
  ]);
  expect(await sales()).toEqual(before);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("agrega la agenda sin inventar fechas a pendientes existentes ni cambiar ventas", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.executeMultiple(`
    DROP TABLE FollowUp;
    INSERT INTO Customer (id, businessId, phone, name) VALUES ('c','b','+526620000000','Luz');
    INSERT INTO Opportunity (id, businessId, customerId, productId, origin, amountCents, status, owner, nextAction, updatedAt)
      VALUES ('o','b','c','pieza','Mostrador',4567,'Seguimiento pendiente','Ana','Llamar',CURRENT_TIMESTAMP);
  `);
  const before = [await sales(), (await client.execute("SELECT * FROM Opportunity")).rows];
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect(await migrateWithClient(client)).toEqual({ changed: false });
  expect((await client.execute("SELECT * FROM FollowUp")).rows).toEqual([]);
  expect([await sales(), (await client.execute("SELECT * FROM Opportunity")).rows]).toEqual(before);
  await expect(client.execute("INSERT INTO FollowUp VALUES ('b','o','mañana')")).rejects.toThrow(/CHECK/);
  await expect(client.execute("INSERT INTO FollowUp VALUES ('otro','o','2026-12-30')")).rejects.toThrow(/FOREIGN KEY/);
  await client.execute("INSERT INTO FollowUp VALUES ('b','o','2026-12-30')");
  await client.execute("DELETE FROM Opportunity WHERE id='o'");
  expect((await client.execute("SELECT * FROM FollowUp")).rows).toEqual([]);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("agrega preferencias vacías a clientes existentes y las borra con el cliente", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.execute("DROP TABLE CustomerInterest");
  await client.execute("INSERT INTO Customer (id, businessId, phone, name) VALUES ('c','b','+526620000000','Luz')");
  const before = [await sales(), (await client.execute("SELECT * FROM Customer")).rows];
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect(await migrateWithClient(client)).toEqual({ changed: false });
  expect([await sales(), (await client.execute("SELECT * FROM Customer")).rows]).toEqual(before);
  expect((await client.execute("SELECT * FROM CustomerInterest")).rows).toEqual([]);
  const insert = (business: string, max: string) => client.execute(`INSERT INTO CustomerInterest
    (businessId, customerId, categoryKey, category, maxCents, owner) VALUES ('${business}','c','ropa','Ropa',${max},'Ana')`);
  await expect(insert("b", "0")).rejects.toThrow(/CHECK/);
  await expect(insert("otro", "NULL")).rejects.toThrow(/FOREIGN KEY/);
  await insert("b", "NULL");
  await client.execute("DELETE FROM Customer WHERE id='c'");
  expect((await client.execute("SELECT * FROM CustomerInterest")).rows).toEqual([]);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("agrega mensajería vacía y apagada, y rechaza cruces entre negocios", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.executeMultiple("DROP TABLE Reminder; DROP TABLE ReplyDraft; DROP TABLE Inquiry; DROP TABLE PendingPhoto; DROP TABLE MessagePhoto; DROP TABLE DeliveryStatus; DROP TABLE Message; DROP TABLE Conversation; DROP TABLE MessagingChannel;");
  await client.executeMultiple(`
    INSERT INTO Business (id, name, slug) VALUES ('otro', 'Otro', 'otro');
    INSERT INTO Customer (id, businessId, phone, name) VALUES ('c','b','+526620000000','Luz');
  `);
  const before = [await sales(), (await client.execute("SELECT * FROM Customer")).rows];
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect(await migrateWithClient(client)).toEqual({ changed: false });
  expect([await sales(), (await client.execute("SELECT * FROM Customer")).rows]).toEqual(before);
  expect((await client.execute("SELECT * FROM MessagingChannel")).rows).toEqual([]);
  await client.execute("INSERT INTO MessagingChannel (id, businessId, provider, externalId) VALUES ('m','otro','whatsapp','1')");
  expect((await client.execute("SELECT sendingEnabled FROM MessagingChannel")).rows).toEqual([{ sendingEnabled: 0 }]);
  await expect(client.execute("INSERT INTO MessagingChannel (id, businessId, provider, externalId) VALUES ('n','b','whatsapp','1')")).rejects.toThrow(/UNIQUE/);
  await expect(client.execute("INSERT INTO Conversation (id, businessId, channelId, externalUserId) VALUES ('x','b','m','u')")).rejects.toThrow(/FOREIGN KEY/);
  await expect(client.execute("INSERT INTO Conversation (id, businessId, channelId, externalUserId, customerId) VALUES ('x','otro','m','u','c')")).rejects.toThrow(/FOREIGN KEY/);
  expect((await client.execute("SELECT * FROM MessagePhoto")).rows).toEqual([]);
  await client.executeMultiple(`
    INSERT INTO Conversation (id, businessId, channelId, externalUserId) VALUES ('x','otro','m','u');
    INSERT INTO Message (id, businessId, channelId, conversationId, direction, status, sentAt)
      VALUES ('foto','otro','m','x','entrante','recibido',1);
    INSERT INTO MessagePhoto (messageId) VALUES ('foto');
    INSERT INTO PendingPhoto (messageId, mediaId) VALUES ('foto','medio');
  `);
  await expect(client.execute("INSERT INTO MessagePhoto (messageId) VALUES ('foto')")).rejects.toThrow(/UNIQUE/);
  await expect(client.execute("UPDATE MessagePhoto SET available=1, jpeg=zeroblob(524289)")).rejects.toThrow(/CHECK/);
  await client.execute("DELETE FROM Message WHERE id='foto'");
  expect((await client.execute("SELECT * FROM PendingPhoto")).rows).toEqual([]);
  expect((await client.execute("SELECT * FROM MessagePhoto")).rows).toEqual([]);
  await expect(client.execute("INSERT INTO DeliveryStatus VALUES ('m','w','b','enviado',1)")).rejects.toThrow(/FOREIGN KEY/);
  await expect(client.execute("INSERT INTO DeliveryStatus VALUES ('m','w','otro','sent',1)")).rejects.toThrow(/CHECK/);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});

it("agrega el perfil y las consultas a una base con conversaciones sin atribuirlas", async () => {
  await legacyFixture();
  await migrateWithClient(client);
  await client.executeMultiple(`DROP TABLE ServiceCost; DROP TABLE Attempt; DROP TABLE Reminder; DROP TABLE Automation; DROP TABLE AiCall; DROP TABLE AssistantSettings; DROP TABLE ReplyDraft; DROP TABLE Inquiry; DROP TABLE BusinessProfile; DROP INDEX Conversation_businessId_id_key;
    INSERT INTO Business (id, name, slug) VALUES ('otro', 'Otro', 'otro');
    INSERT INTO Customer (id, businessId, phone, name) VALUES ('c','b','+526620000000','Luz');
    INSERT INTO MessagingChannel (id, businessId, provider, externalId) VALUES ('m','b','whatsapp','1');
    INSERT INTO Conversation (id, businessId, channelId, externalUserId, customerId) VALUES ('x','b','m','u','c');
    INSERT INTO Opportunity (id, businessId, customerId, productId, origin, amountCents, status, owner, updatedAt)
      SELECT 'o', 'b', 'c', id, 'WhatsApp', 100, 'Nueva', 'Ana', 1 FROM Product WHERE businessId='b' LIMIT 1;`);
  const rows = async () => [await sales(), (await client.execute("SELECT * FROM Conversation")).rows, (await client.execute("SELECT * FROM Opportunity")).rows];
  const before = await rows();
  expect(before[2]).toHaveLength(1);
  expect(await ensureReservations(client)).toEqual({ changed: true });
  expect(await ensureReservations(client)).toEqual({ changed: false });
  expect(await migrateWithClient(client)).toEqual({ changed: false });
  expect(await rows()).toEqual(before);
  expect((await client.execute("SELECT (SELECT COUNT(*) FROM Inquiry) + (SELECT COUNT(*) FROM BusinessProfile) + (SELECT COUNT(*) FROM ReplyDraft) + (SELECT COUNT(*) FROM AiCall) + (SELECT COUNT(*) FROM AssistantSettings) + (SELECT COUNT(*) FROM Automation) + (SELECT COUNT(*) FROM Reminder) + (SELECT COUNT(*) FROM Attempt) + (SELECT COUNT(*) FROM ServiceCost) AS n")).rows).toEqual([{ n: 0 }]);
  await expect(client.execute("INSERT INTO Inquiry (businessId, conversationId, opportunityId) VALUES ('otro','x','o')")).rejects.toThrow(/FOREIGN KEY/);
  await client.execute("INSERT INTO Inquiry (businessId, conversationId, opportunityId) VALUES ('b','x','o')");
  await client.execute("DELETE FROM Conversation WHERE id='x'");
  expect((await client.execute("SELECT * FROM Inquiry")).rows).toEqual([]);
  expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
});
