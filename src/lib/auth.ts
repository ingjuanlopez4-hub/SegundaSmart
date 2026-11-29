import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = "segunda_session";
const SESSION_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(key, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

// Hash of a random password, created once per process. Login verifies against
// it when the email does not exist, so both cases cost one scrypt and response
// time does not reveal which emails are registered.
let dummyHash: Promise<string> | undefined;

/** Verifies a login attempt, spending the same work whether or not the user exists. */
export async function verifyLoginPassword(password: string, storedHash: string | undefined): Promise<boolean> {
  if (storedHash) return verifyPassword(password, storedHash);
  dummyHash ??= hashPassword(randomBytes(32).toString("hex"));
  await verifyPassword(password, await dummyHash);
  return false;
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  // Expired sessions are never valid again; prune them on login/registration
  // (indexed by expiresAt) so the table does not grow without bound.
  await db.session.deleteMany({ where: { expiresAt: { lte: now } } });
  await db.session.create({ data: { userId, tokenHash: tokenHash(token), expiresAt } });
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: tokenHash(token) } });
  jar.delete(COOKIE_NAME);
}

export async function getCurrentUser() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: tokenHash(token) },
    include: { user: { include: { business: true, ownedBusinesses: { select: { businessId: true } } } } },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  const { ownedBusinesses, ...user } = session.user;
  // The active business must still be owned. Selection already enforces this,
  // but ownership could be removed later: never act on a business the account
  // no longer owns. Fall back to another owned business, or reject the session.
  if (ownedBusinesses.some((owned) => owned.businessId === user.businessId)) return user;
  const fallback = ownedBusinesses[0];
  if (!fallback) return null;
  return db.user.update({
    where: { id: user.id },
    data: { businessId: fallback.businessId },
    include: { business: true },
  });
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For route handlers: returns null instead of redirecting, so the API can answer 401. */
export async function requireApiUser() {
  return getCurrentUser();
}
