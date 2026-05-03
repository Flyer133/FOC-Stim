import { Router } from 'express';
import { db } from '../db.js';
import { requireAdmin, checkAdminCredentials, createSession, destroySession } from '../auth.js';

export const dashboardRouter = Router();

dashboardRouter.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'bad_request' });
  }
  if (!checkAdminCredentials(username, password)) {
    return res.status(401).json({ error: 'invalid_credentials' });
  }
  const sid = createSession(username);
  res.cookie('sid', sid, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 8,
  });
  res.json({ ok: true });
});

dashboardRouter.post('/logout', (req, res) => {
  destroySession(req.cookies?.sid);
  res.clearCookie('sid');
  res.json({ ok: true });
});

dashboardRouter.get('/me', requireAdmin, (req, res) => {
  res.json({ username: req.session.username });
});

function rangeWhere(days) {
  const d = Number.parseInt(days, 10);
  const safe = Number.isFinite(d) && d > 0 && d <= 3650 ? d : 90;
  return { days: safe, sql: `datetime('now', '-${safe} days')` };
}

dashboardRouter.get('/summary', requireAdmin, (req, res) => {
  const { days, sql } = rangeWhere(req.query.days);

  const sent = db
    .prepare(`SELECT COUNT(*) AS n FROM patients WHERE created_at >= ${sql}`)
    .get().n;
  const opened = db
    .prepare(`SELECT COUNT(*) AS n FROM patients WHERE opened_at IS NOT NULL AND created_at >= ${sql}`)
    .get().n;
  const submitted = db
    .prepare(`SELECT COUNT(*) AS n FROM patients WHERE submitted_at IS NOT NULL AND created_at >= ${sql}`)
    .get().n;

  const npsStats = db
    .prepare(
      `SELECT
         AVG(r.nps) AS avg_nps,
         SUM(CASE WHEN r.nps >= 9 THEN 1 ELSE 0 END) AS promoters,
         SUM(CASE WHEN r.nps BETWEEN 7 AND 8 THEN 1 ELSE 0 END) AS passives,
         SUM(CASE WHEN r.nps <= 6 THEN 1 ELSE 0 END) AS detractors,
         COUNT(*) AS total
       FROM responses r
       JOIN patients p ON p.id = r.patient_id
       WHERE p.created_at >= ${sql}`
    )
    .get();

  const total = npsStats.total || 0;
  const nps =
    total > 0 ? Math.round(((npsStats.promoters - npsStats.detractors) / total) * 100) : null;

  const ratingsRow = db
    .prepare(
      `SELECT
         AVG(r.rating_welcome) AS welcome,
         AVG(r.rating_wait) AS wait,
         AVG(r.rating_care) AS care,
         AVG(r.rating_cleanliness) AS cleanliness,
         AVG(r.rating_explanation) AS explanation
       FROM responses r
       JOIN patients p ON p.id = r.patient_id
       WHERE p.created_at >= ${sql}`
    )
    .get();

  res.json({
    days,
    sms_sent: sent,
    surveys_opened: opened,
    surveys_submitted: submitted,
    response_rate: sent > 0 ? submitted / sent : 0,
    open_rate: sent > 0 ? opened / sent : 0,
    nps,
    nps_breakdown: {
      promoters: npsStats.promoters || 0,
      passives: npsStats.passives || 0,
      detractors: npsStats.detractors || 0,
      total,
    },
    avg_nps: npsStats.avg_nps,
    avg_ratings: ratingsRow,
  });
});

dashboardRouter.get('/timeseries', requireAdmin, (req, res) => {
  const { days, sql } = rangeWhere(req.query.days);

  const rows = db
    .prepare(
      `SELECT
         date(p.created_at) AS day,
         COUNT(*) AS sent,
         SUM(CASE WHEN p.submitted_at IS NOT NULL THEN 1 ELSE 0 END) AS submitted,
         AVG(r.nps) AS avg_nps,
         SUM(CASE WHEN r.nps >= 9 THEN 1 ELSE 0 END) AS promoters,
         SUM(CASE WHEN r.nps <= 6 THEN 1 ELSE 0 END) AS detractors,
         COUNT(r.id) AS responses
       FROM patients p
       LEFT JOIN responses r ON r.patient_id = p.id
       WHERE p.created_at >= ${sql}
       GROUP BY day
       ORDER BY day ASC`
    )
    .all();

  res.json({ days, points: rows });
});

dashboardRouter.get('/issues', requireAdmin, (req, res) => {
  const { sql } = rangeWhere(req.query.days);
  const rows = db
    .prepare(
      `SELECT r.issues, r.nps
       FROM responses r
       JOIN patients p ON p.id = r.patient_id
       WHERE p.created_at >= ${sql} AND r.issues IS NOT NULL`
    )
    .all();

  const counts = new Map();
  for (const row of rows) {
    let arr = [];
    try {
      arr = JSON.parse(row.issues) || [];
    } catch {
      arr = [];
    }
    for (const k of arr) {
      const c = counts.get(k) || { count: 0, sum_nps: 0 };
      c.count += 1;
      c.sum_nps += row.nps;
      counts.set(k, c);
    }
  }
  const out = [...counts.entries()]
    .map(([key, v]) => ({ key, count: v.count, avg_nps: v.sum_nps / v.count }))
    .sort((a, b) => b.count - a.count);
  res.json({ issues: out });
});

dashboardRouter.get('/responses', requireAdmin, (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const onlyNeg = req.query.negative === '1';
  const where = onlyNeg ? 'AND r.nps <= 6' : '';
  const rows = db
    .prepare(
      `SELECT
         p.id, p.name, p.practitioner, p.created_at AS sent_at,
         p.submitted_at, r.nps,
         r.rating_welcome, r.rating_wait, r.rating_care,
         r.rating_cleanliness, r.rating_explanation,
         r.issues, r.comment, r.redirected_to_google
       FROM patients p
       JOIN responses r ON r.patient_id = p.id
       WHERE 1=1 ${where}
       ORDER BY p.submitted_at DESC
       LIMIT ?`
    )
    .all(limit);

  for (const r of rows) {
    try {
      r.issues = JSON.parse(r.issues || '[]');
    } catch {
      r.issues = [];
    }
  }
  res.json({ responses: rows });
});

dashboardRouter.get('/practitioners', requireAdmin, (req, res) => {
  const { sql } = rangeWhere(req.query.days);
  const rows = db
    .prepare(
      `SELECT
         COALESCE(p.practitioner, '(non renseigné)') AS practitioner,
         COUNT(r.id) AS responses,
         AVG(r.nps) AS avg_nps,
         SUM(CASE WHEN r.nps >= 9 THEN 1 ELSE 0 END) AS promoters,
         SUM(CASE WHEN r.nps <= 6 THEN 1 ELSE 0 END) AS detractors
       FROM patients p
       JOIN responses r ON r.patient_id = p.id
       WHERE p.created_at >= ${sql}
       GROUP BY practitioner
       ORDER BY responses DESC`
    )
    .all();
  res.json({
    practitioners: rows.map((r) => ({
      ...r,
      nps:
        r.responses > 0
          ? Math.round(((r.promoters - r.detractors) / r.responses) * 100)
          : null,
    })),
  });
});
