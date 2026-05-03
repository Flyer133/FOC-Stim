import crypto from 'node:crypto';

const sessions = new Map();
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

function purge() {
  const now = Date.now();
  for (const [id, s] of sessions) if (s.expires < now) sessions.delete(id);
}

export function createSession(username) {
  purge();
  const id = crypto.randomBytes(32).toString('hex');
  sessions.set(id, { username, expires: Date.now() + SESSION_TTL_MS });
  return id;
}

export function destroySession(id) {
  if (id) sessions.delete(id);
}

export function getSession(id) {
  if (!id) return null;
  const s = sessions.get(id);
  if (!s) return null;
  if (s.expires < Date.now()) {
    sessions.delete(id);
    return null;
  }
  return s;
}

export function requireExtensionKey(req, res, next) {
  const expected = process.env.EXTENSION_API_KEY;
  if (!expected) return res.status(500).json({ error: 'extension_key_not_configured' });
  const provided = req.get('x-api-key');
  if (!provided || !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
}

export function requireAdmin(req, res, next) {
  const session = getSession(req.cookies?.sid);
  if (!session) return res.status(401).json({ error: 'unauthorized' });
  req.session = session;
  next();
}

export function checkAdminCredentials(username, password) {
  const u = process.env.ADMIN_USERNAME;
  const p = process.env.ADMIN_PASSWORD;
  if (!u || !p) return false;
  if (username.length !== u.length || password.length !== p.length) return false;
  return (
    crypto.timingSafeEqual(Buffer.from(username), Buffer.from(u)) &&
    crypto.timingSafeEqual(Buffer.from(password), Buffer.from(p))
  );
}
