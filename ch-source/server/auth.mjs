// Password hashing (scrypt) and in-memory cookie sessions.
import crypto from 'node:crypto';

const KEYLEN = 32;
export function hashPassword(plain) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(plain), salt, KEYLEN, { N: 16384, r: 8, p: 1 });
  return { algo: 'scrypt', salt: salt.toString('base64'), hash: hash.toString('base64') };
}
export function verifyPassword(plain, record) {
  if (!record || record.algo !== 'scrypt') return false;
  const expected = Buffer.from(record.hash, 'base64');
  const actual = crypto.scryptSync(String(plain), Buffer.from(record.salt, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, actual);
}

// Over HTTPS (directly or behind a proxy, see server.mjs) the cookie is marked Secure.
const secure = res => (res.secureCookies ? '; Secure' : '');

const SESSION_TTL = 12 * 60 * 60 * 1000;
const sessions = new Map();

export function readSession(req) {
  const cookie = req.headers.cookie || '';
  const m = /(?:^|;\s*)chsid=([A-Za-z0-9_-]{20,})/.exec(cookie);
  const s = m && sessions.get(m[1]);
  if (!s) return null;
  if (Date.now() - s.touched > SESSION_TTL) { sessions.delete(m[1]); return null; }
  s.touched = Date.now();
  return s;
}
// Cookies are per host, so a user signed in on both the public site and the manage.* site
// holds two sessions. They share a "family": signing out on either host ends both.
export function createSession(res, userId, { family, unlocked } = {}) {
  const id = crypto.randomBytes(24).toString('base64url');
  const s = { id, userId, family: family || id, unlocked: new Map(unlocked || []), touched: Date.now() };
  sessions.set(id, s);
  res.setHeader('Set-Cookie', `chsid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL / 1000}${secure(res)}`);
  return s;
}
export function destroySession(res, s) {
  if (s) for (const [id, other] of sessions) if (other.family === s.family) sessions.delete(id);
  res.setHeader('Set-Cookie', `chsid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure(res)}`);
}

// Single-use, 60-second tokens that carry a signed-in session across to the other host.
const HANDOFF_TTL = 60 * 1000;
const handoffs = new Map();
export function createHandoff(session) {
  const now = Date.now();
  for (const [t, x] of handoffs) if (x.expires < now) handoffs.delete(t);
  const token = crypto.randomBytes(24).toString('base64url');
  handoffs.set(token, { userId: session.userId, family: session.family, unlocked: [...session.unlocked], expires: now + HANDOFF_TTL });
  return token;
}
export function redeemHandoff(token) {
  const key = String(token || '');
  const x = handoffs.get(key);
  handoffs.delete(key);
  // The originating session must still be alive (not signed out in the meantime).
  if (!x || x.expires < Date.now() || ![...sessions.values()].some(s => s.family === x.family)) return null;
  return x;
}
export function dropUserSessions(userId, exceptId) {
  for (const [id, s] of sessions) if (s.userId === userId && id !== exceptId) sessions.delete(id);
}
