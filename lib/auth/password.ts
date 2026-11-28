import "server-only";

import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/*
 * Password hashing for Better Auth.
 * - New hashes: scrypt from node:crypto. It runs natively on Node and on
 *   Cloudflare Workers (nodejs_compat), unlike a pure-JS hash that would
 *   eat the Worker's CPU budget.
 * - Old hashes copied from Supabase Auth are bcrypt ($2a$/$2b$); they are
 *   still accepted, and rehashed with scrypt after the next sign-in.
 */

const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

function scrypt(password: string, salt: Buffer, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, KEY_LEN, { ...options, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export function isLegacyHash(hash: string) {
  return hash.startsWith("$2");
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  if (isLegacyHash(hash)) {
    const bcrypt = await import("bcryptjs");
    return bcrypt.compare(password, hash);
  }
  const [scheme, n, r, p, saltB64, keyB64] = hash.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const key = await scrypt(password, Buffer.from(saltB64, "base64"), { N: Number(n), r: Number(r), p: Number(p) });
  return key.length === expected.length && timingSafeEqual(key, expected);
}
