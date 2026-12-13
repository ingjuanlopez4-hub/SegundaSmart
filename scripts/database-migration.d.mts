import type { Client } from "@libsql/client";

export function migrateWithClient(client: Pick<Client, "execute" | "executeMultiple">): Promise<{ changed: boolean }>;
export function ensureReservations(client: Client): Promise<{ changed: boolean }>;
export function backupTable(name: string): string;
