import { readFile } from "node:fs/promises";

// Controlled versioned SQL: no triggers or semicolons inside literals.
const statements = (sql) => sql.split(";").map((s) => s.trim()).filter(Boolean);
// Keep token boundaries and literal values: "business Id" is not businessId,
// and CHECK(status IN ('available')) is not the versioned uppercase constraint.
const canonical = (sql) => JSON.stringify((sql.match(/'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|[a-zA-Z_][\w$]*|\d+|[^\s]/g) ?? []).map((token) => {
  if (token.startsWith("'")) return token;
  if (['"', "`", "["].includes(token[0])) return token.slice(1, -1).replaceAll('""', '"').replaceAll("``", "`").toLowerCase();
  return token.toLowerCase();
}));
const literal = (value) => `'${value.replaceAll("'", "''")}'`;
const schemaQuery = "SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' ORDER BY type, name";

function definitions(sql, type) {
  return new Map(statements(sql).flatMap((statement) => {
    const match = statement.match(type === "table" ? /^CREATE TABLE "([^"]+)"/ : /^CREATE (?:UNIQUE )?INDEX "([^"]+)"/);
    return match ? [[match[1], statement]] : [];
  }));
}

// SQLite appends new columns before the first table constraint.
const referenceColumn = `"reference" TEXT NOT NULL DEFAULT '' CHECK ("status" IN ('AVAILABLE', 'SOLD'))`;
const defectsColumn = '"defects" TEXT';
function additiveProduct(initialProduct) {
  return initialProduct.replace('CONSTRAINT "Product_businessId_fkey"',
    `${referenceColumn}, ${defectsColumn}, CONSTRAINT "Product_businessId_fkey"`);
}

// Medio de pago declarado en ventas y cobros (20261214000000_sale_method,
// 20261214010000_sale_movement_method). SQLite inserta la columna antes de la
// primera restricción de la tabla.
const methodColumn = '"method" TEXT';
const methodAnchor = { Sale: 'CONSTRAINT "Sale_businessId_fkey"', SaleMovement: 'CONSTRAINT "SaleMovement_saleId_fkey"' };
const withMethod = (name, sql) => sql.replace(methodAnchor[name], `${methodColumn}, ${methodAnchor[name]}`);
const addMethod = (name) => `ALTER TABLE "${name}" ADD COLUMN ${methodColumn}`;
const additiveSale = (initialSale) => withMethod("Sale", initialSale);
// Copia de seguridad en la misma base y transacción antes de alterar una tabla
// con datos. Si ya existe una copia, algo quedó a medias: no se sobrescribe.
const backupDates = { Sale: "20261214", SaleMovement: "20261214", Product: "20261215" };
export const backupTable = (name) => `Respaldo_${name}_${backupDates[name]}`;
function backup(name, schema) {
  if (schema.has(backupTable(name))) throw new Error(`Ya existe ${backupTable(name)}. Revisa el respaldo antes de continuar.`);
  return `CREATE TABLE "${backupTable(name)}" AS SELECT * FROM "${name}"`;
}
function backupThenAddMethod(name, schema) {
  return [backup(name, schema), addMethod(name)];
}

// Costo pendiente (20261215000000_product_cost_pending). Las dos versiones
// conocidas de Product (reconstruida o ampliada en sitio) tienen la misma
// primera restricción, así que la columna queda en el mismo lugar.
const costColumn = '"costPending" BOOLEAN NOT NULL DEFAULT false';
const productAnchor = 'CONSTRAINT "Product_businessId_fkey"';
const withCost = (sql) => sql.replace(productAnchor, `${costColumn}, ${productAnchor}`);
const addCost = `ALTER TABLE "Product" ADD COLUMN ${costColumn}`;
function checkBales(schema) {
  const count = ["Bale", "BaleItem", "BaleMovement"].filter(name => schema.has(name)).length;
  if (count && count !== 3) throw new Error("Esquema parcial de pacas. Revisa el respaldo antes de continuar.");
}

/**
 * Requires a backup and an exclusive maintenance window. Check real table
 * constraints and index definitions, not a ledger or just column presence.
 * Unknown/partial tables are never guessed at or deleted.
 *
 * executeMultiple is NOT atomic by itself. One sequence pins PRAGMA OFF and
 * BEGIN/COMMIT to the same connection, including Hrana/HTTP. client.batch()
 * begins before its statements (too late for foreign_keys=OFF); execute() and
 * transaction() need not share a remote connection either.
 */
export async function migrateWithClient(client) {
  const initial = await readFile(new URL("../prisma/migrations/20260730000000_init/migration.sql", import.meta.url), "utf8");
  const upgrade = await readFile(new URL("../prisma/migrations/20260730010000_product_reference_defects/migration.sql", import.meta.url), "utf8");
  const ownership = await readFile(new URL("../prisma/migrations/20261022000000_business_ownership/migration.sql", import.meta.url), "utf8");
  const additions = (await Promise.all(["20261213000000_reservations", "20261213010000_bales", "20261213020000_sale_movements", "20261216000000_product_requests", "20261227000000_crm", "20261227010000_consent", "20261227020000_reservation_link", "20261227030000_follow_up", "20261227040000_customer_interest", "20261227050000_messaging", "20261227060000_delivery_status", "20261228000000_message_photo", "20261228010000_pending_photo", "20261228020000_business_profile", "20261228030000_inquiry", "20261228040000_reply_draft", "20261228050000_assistant", "20261228060000_reminder", "20261228070000_attempts", "20261228080000_service_cost"]
    .map(name => readFile(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8")))).join("\n");
  const oldTables = definitions(initial, "table");
  const tables = new Map(oldTables);
  tables.set("Product", definitions(upgrade, "table").get("new_Product").replace('"new_Product"', '"Product"'));
  const indexes = new Map([...definitions(initial, "index"), ...definitions(upgrade, "index"), ...definitions(ownership, "index"), ...definitions(additions, "index")]);
  const snapshot = (await client.execute(schemaQuery)).rows;
  const actualTables = new Map(snapshot.filter((r) => r.type === "table").map((r) => [r.name, r.sql]));
  checkBales(actualTables);
  const empty = snapshot.length === 0;
  const legacy = !empty && canonical(actualTables.get("Product") ?? "") === canonical(oldTables.get("Product"));
  const additive = additiveProduct(oldTables.get("Product"));
  const actualProduct = canonical(actualTables.get("Product") ?? "");
  if (actualProduct === canonical(additive)) tables.set("Product", additive);
  const productWithCost = [withCost(tables.get("Product")), withCost(additive)].find(sql => canonical(sql) === actualProduct);
  if (productWithCost) tables.set("Product", productWithCost);
  const saleWithMethod = additiveSale(oldTables.get("Sale"));
  const saleHasMethod = canonical(actualTables.get("Sale") ?? "") === canonical(saleWithMethod);
  if (saleHasMethod) tables.set("Sale", saleWithMethod);
  if (actualTables.has("BusinessOwnership")) {
    const definition = definitions(ownership, "table").get("BusinessOwnership");
    if (canonical(actualTables.get("BusinessOwnership")) !== canonical(definition)) throw new Error("Esquema incompatible en BusinessOwnership; requiere revisión.");
  }

  if (!empty) {
    if (actualTables.has("new_Product")) throw new Error("Esquema parcial: existe new_Product; requiere recuperación desde respaldo.");
    for (const [name, sql] of legacy ? oldTables : tables) {
      if (canonical(actualTables.get(name) ?? "") !== canonical(sql)) {
        throw new Error(`Esquema parcial o restricciones incompatibles en ${name}; requiere revisión y respaldo.`);
      }
    }
  }

  const changes = [];
  if (empty) changes.push(...statements(initial));
  // La versión original se reconstruye: se copia antes, en la misma transacción.
  if (legacy) changes.push(backup("Product", actualTables));
  if (empty || legacy) changes.push(...statements(upgrade).filter((s) => !/^PRAGMA /i.test(s)));
  if (!productWithCost) changes.push(...(empty || legacy ? [addCost] : [backup("Product", actualTables), addCost]));
  if (!actualTables.has("BusinessOwnership")) changes.push(...statements(ownership));
  if (!saleHasMethod) changes.push(...(actualTables.has("Sale") ? backupThenAddMethod("Sale", actualTables) : [addMethod("Sale")]));
  if (actualTables.has("Reservation") !== actualTables.has("ReservationEntry")) {
    throw new Error("Esquema parcial de apartados. Revisa el respaldo antes de continuar.");
  }
  for (const [name, sql] of definitions(additions, "table")) {
    const current = actualTables.get(name);
    const target = methodAnchor[name] ? withMethod(name, sql) : null;
    if (!current) changes.push(sql, ...(target ? [addMethod(name)] : []));
    else if (target && canonical(current) === canonical(target)) continue;
    else if (canonical(current) !== canonical(sql)) throw new Error(`Esquema incompatible en ${name}; requiere revisión.`);
    else if (target) changes.push(...backupThenAddMethod(name, actualTables));
  }
  // Missing indexes are recoverable. Existing names with different constraints
  // must not be silently accepted (nor dropped automatically).
  for (const [name, sql] of indexes) {
    const existing = snapshot.find((r) => r.type === "index" && r.name === name);
    if (existing && canonical(existing.sql) !== canonical(sql)) throw new Error(`Índice incompatible: ${name}; requiere revisión.`);
    const created = changes.some((s) => canonical(s) === canonical(sql));
    if (!existing && !created) changes.push(sql);
  }

  // Recheck the inspected snapshot under the write lock, avoiding a schema race.
  const schemaMatches = snapshot.map((r) => `(type=${literal(r.type)} AND name=${literal(r.name)} AND sql=${literal(r.sql)})`).join(" OR ") || "0";
  const guard = (condition) => `INSERT INTO temp.migration_guard VALUES (CASE WHEN ${condition} THEN 1 ELSE 0 END)`;
  const sql = [
    "PRAGMA foreign_keys=OFF",
    "BEGIN IMMEDIATE",
    "CREATE TEMP TABLE migration_guard (ok INTEGER CHECK (ok = 1))",
    guard(`(SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%') = ${snapshot.length} AND (SELECT COUNT(*) FROM sqlite_master WHERE ${schemaMatches}) = ${snapshot.length}`),
    // Fail closed if the server refuses FK OFF on this pinned connection.
    guard("(SELECT foreign_keys FROM pragma_foreign_keys) = 0"),
    ...changes,
    guard("NOT EXISTS (SELECT 1 FROM pragma_foreign_key_check)"),
    "DROP TABLE temp.migration_guard",
    "COMMIT",
    "PRAGMA foreign_keys=ON",
  ].join(";\n") + ";";

  try {
    await client.executeMultiple(sql);
  } finally {
    // Local executeMultiple rolls back on error. Remote stream closure rolls
    // back an uncommitted sequence. Restore the local connection as well.
    await client.execute("PRAGMA foreign_keys=ON");
  }
  return { changed: changes.length > 0 };
}

// Production builds must never run the general schema rebuild. Only add
// missing objects to known versions, using a single SQLite write transaction.
export async function ensureReservations(client) {
  const migration = (name) => readFile(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8");
  const [initial, upgrade, ownership, reservations, bales, payments, requests, crm, consent, links, followUps, interests, messaging, delivery, photos, pendingPhotos, profile, inquiry, drafts, assistant, reminder, attempts, serviceCost] = await Promise.all([
    "20260730000000_init", "20260730010000_product_reference_defects",
    "20261022000000_business_ownership", "20261213000000_reservations", "20261213010000_bales", "20261213020000_sale_movements",
    "20261216000000_product_requests", "20261227000000_crm", "20261227010000_consent", "20261227020000_reservation_link",
    "20261227030000_follow_up", "20261227040000_customer_interest",
    "20261227050000_messaging", "20261227060000_delivery_status", "20261228000000_message_photo", "20261228010000_pending_photo",
    "20261228020000_business_profile", "20261228030000_inquiry", "20261228040000_reply_draft", "20261228050000_assistant",
    "20261228060000_reminder", "20261228070000_attempts",
    "20261228080000_service_cost",
  ].map(migration));
  const original = definitions(initial, "table").get("Product");
  const upgraded = definitions(upgrade, "table").get("new_Product").replace('"new_Product"', '"Product"');
  const additive = additiveProduct(original);
  const originalSale = definitions(initial, "table").get("Sale");
  const saleWithMethod = additiveSale(originalSale);
  const expected = new Map([
    ...definitions(ownership, "table"), ...definitions(ownership, "index"),
    ...definitions(bales, "table"), ...definitions(bales, "index"),
    ...definitions(payments, "table"), ...definitions(payments, "index"),
    ...definitions(reservations, "table"), ...definitions(reservations, "index"),
    ...definitions(requests, "table"), ...definitions(requests, "index"),
    ...definitions(crm, "table"), ...definitions(crm, "index"),
    ...definitions(consent, "table"), ...definitions(consent, "index"),
    ...definitions(links, "table"), ...definitions(links, "index"),
    ...definitions(followUps, "table"), ...definitions(followUps, "index"),
    ...definitions(interests, "table"),
    ...definitions(messaging, "table"), ...definitions(messaging, "index"),
    ...definitions(delivery, "table"),
    ...definitions(photos, "table"),
    ...definitions(pendingPhotos, "table"),
    ...definitions(profile, "table"),
    ...definitions(inquiry, "table"), ...definitions(inquiry, "index"),
    ...definitions(drafts, "table"), ...definitions(drafts, "index"),
    ...definitions(assistant, "table"), ...definitions(assistant, "index"),
    ...definitions(reminder, "table"), ...definitions(reminder, "index"),
    ...definitions(attempts, "table"), ...definitions(attempts, "index"),
    ...definitions(serviceCost, "table"),
    ...[...definitions(upgrade, "index")].filter(([name]) => name === "Product_businessId_reference_key"),
  ]);
  const tx = await client.transaction("write");
  try {
    const readSchema = async () => new Map((await tx.execute(schemaQuery)).rows.map(row => [row.name, row.sql]));
    const before = await readSchema();
    checkBales(before);
    const product = canonical(before.get("Product") ?? "");
    const legacy = product === canonical(original);
    const hasCost = [withCost(upgraded), withCost(additive)].some(sql => canonical(sql) === product);
    if (!legacy && !hasCost && product !== canonical(upgraded) && product !== canonical(additive)) {
      throw new Error("Versión de Product desconocida. Despliegue detenido.");
    }
    if (before.has("new_Product") || before.has("Reservation") !== before.has("ReservationEntry")) {
      throw new Error("Esquema parcial. Despliegue detenido.");
    }
    const sale = canonical(before.get("Sale") ?? "");
    if (sale !== canonical(originalSale) && sale !== canonical(saleWithMethod)) {
      throw new Error("Versión de Sale desconocida. Despliegue detenido.");
    }
    const originalMovement = definitions(payments, "table").get("SaleMovement");
    const movementWithMethod = withMethod("SaleMovement", originalMovement);
    const movement = before.has("SaleMovement") ? canonical(before.get("SaleMovement")) : null;
    if (movement !== null && movement !== canonical(originalMovement) && movement !== canonical(movementWithMethod)) {
      throw new Error("Versión de SaleMovement desconocida. Despliegue detenido.");
    }
    const requestTable = definitions(requests, "table").get("ProductRequest");
    if (before.has("ProductRequest") && canonical(before.get("ProductRequest")) !== canonical(requestTable)) {
      throw new Error("Esquema incompatible en ProductRequest. Despliegue detenido.");
    }
    const changes = [];
    if (sale === canonical(originalSale)) changes.push(...backupThenAddMethod("Sale", before));
    if (!hasCost) changes.push(backup("Product", before));
    if (legacy) {
      const triggers = await tx.execute("SELECT 1 FROM sqlite_master WHERE type='trigger' AND tbl_name='Product' LIMIT 1");
      if (triggers.rows.length) throw new Error("Revisar los triggers de Product antes de migrar.");
      changes.push(
        `ALTER TABLE "Product" ADD COLUMN ${referenceColumn}`,
        `ALTER TABLE "Product" ADD COLUMN ${defectsColumn}`,
        `UPDATE "Product" SET "reference" = 'PZ-' || UPPER("id") WHERE "reference" = ''`,
      );
    }
    if (!hasCost) changes.push(addCost);
    for (const [name, statement] of expected) {
      if (before.has(name)) continue;
      changes.push(statement);
      if (name === "BusinessOwnership") {
        changes.push('INSERT INTO "BusinessOwnership" ("userId", "businessId") SELECT "id", "businessId" FROM "User"');
      }
    }
    if (movement === null) changes.push(addMethod("SaleMovement"));
    else if (movement === canonical(originalMovement)) changes.push(...backupThenAddMethod("SaleMovement", before));
    await tx.batch([
      ...changes,
      'SELECT id, businessId, priceCents, costCents, costPending, reference, defects, status FROM Product LIMIT 0',
      'SELECT productId, businessId, amountCents, method FROM Sale LIMIT 0',
      'SELECT id, saleId, amountCents, method FROM SaleMovement LIMIT 0',
      'SELECT businessId, requestKey, fingerprint, productId FROM ProductRequest LIMIT 0',
    ]);
    const after = await readSchema();
    const productBefore = legacy ? additive : before.get("Product");
    expected.set("Product", hasCost ? productBefore : withCost(productBefore));
    expected.set("Sale", saleWithMethod);
    expected.set("SaleMovement", movementWithMethod);
    for (const [name, statement] of expected) {
      if (canonical(after.get(name) ?? "") !== canonical(statement)) throw new Error(`Esquema incompatible en ${name}.`);
    }
    await tx.commit();
    return { changed: changes.length > 0 };
  } finally {
    tx.close();
  }
}
