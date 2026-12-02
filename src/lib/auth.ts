import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { databaseMissing, one, sql } from "./db";

// Owner login without any secret in the environment:
//  - first visit to /admin sets the owner password (stored as a scrypt hash in the database)
//  - sessions are random IDs kept in the database (only their hash is stored)
//  - ADMIN_PASSWORD in the environment also works, as a recovery option

export const SESSION_COOKIE = "att_owner";
const SESSION_DAYS = 30;
const HASH_KEY = "ownerPasswordHash";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function safeEqual(a: string, b: string) {
  const x = Buffer.from(sha256(a));
  const y = Buffer.from(sha256(b));
  return timingSafeEqual(x, y);
}

async function storedHash(): Promise<string | null> {
  const r = await one<{ value: string }>("select value from settings where key = $1", [HASH_KEY]);
  if (!r) return null;
  try {
    return JSON.parse(r.value) as string;
  } catch {
    return null;
  }
}

export async function ownerConfigured() {
  return !!process.env.ADMIN_PASSWORD || !!(await storedHash());
}

/** Sets the owner password only if none exists yet. Returns false if someone already set it. */
export async function claimOwnerPassword(password: string): Promise<boolean> {
  if (process.env.ADMIN_PASSWORD) return false;
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  const rows = await sql(
    "insert into settings(key, value) values ($1, $2) on conflict (key) do nothing returning key",
    [HASH_KEY, JSON.stringify(`scrypt:${salt}:${hash}`)],
  );
  return rows.length > 0;
}

export async function checkOwnerPassword(password: string): Promise<boolean> {
  if (process.env.ADMIN_PASSWORD && safeEqual(password, process.env.ADMIN_PASSWORD)) return true;
  const stored = await storedHash();
  if (!stored) return false;
  const [, salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const got = scryptSync(password, salt, 64);
  const want = Buffer.from(hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function createSession() {
  const id = randomBytes(32).toString("base64url");
  await sql(`insert into sessions(id_hash, expires_at) values ($1, now() + make_interval(days => $2::int))`, [
    sha256(id),
    SESSION_DAYS,
  ]);
  await sql("delete from sessions where expires_at < now()").catch(() => {});
  return { id, maxAge: SESSION_DAYS * 24 * 3600 };
}

export async function destroySession(id: string | undefined) {
  if (id) await sql("delete from sessions where id_hash = $1", [sha256(id)]).catch(() => {});
}

async function sessionValid(id: string | undefined) {
  if (!id || id.length < 20) return false;
  const r = await one("select 1 as ok from sessions where id_hash = $1 and expires_at > now()", [sha256(id)]);
  return !!r;
}

export async function isOwner() {
  if (databaseMissing()) return false;
  const jar = await cookies();
  return sessionValid(jar.get(SESSION_COOKIE)?.value);
}

/** For server actions and API routes. */
export async function requireOwner() {
  if (!(await isOwner())) throw new Error("Not allowed");
}

/** For pages: anyone who isn't the logged-in owner is sent to the login page. */
export async function requireOwnerPage() {
  if (!(await isOwner())) redirect("/admin/login");
}

export function sessionCookie(id: string, maxAge: number, secure: boolean) {
  return { name: SESSION_COOKIE, value: id, httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge };
}
