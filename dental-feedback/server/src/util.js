import crypto from 'node:crypto';

export function newToken() {
  return crypto.randomBytes(18).toString('base64url');
}

export function normalizePhone(raw, defaultCountry = '+33') {
  if (!raw) return null;
  let s = String(raw).trim().replace(/[\s.\-()]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (s.startsWith('+')) {
    return /^\+\d{8,15}$/.test(s) ? s : null;
  }
  // French number starting with 0
  if (/^0\d{9}$/.test(s)) return defaultCountry + s.slice(1);
  if (/^\d{8,15}$/.test(s)) return defaultCountry + s.replace(/^0+/, '');
  return null;
}

export function sanitizeName(raw) {
  if (!raw) return null;
  const s = String(raw).trim().replace(/\s+/g, ' ');
  if (s.length < 2 || s.length > 120) return null;
  return s;
}

export function clampInt(v, min, max) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, n));
}
