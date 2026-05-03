import { Router } from 'express';
import { db } from '../db.js';
import { clampInt } from '../util.js';

export const surveyRouter = Router();

const ALLOWED_ISSUES = new Set([
  'wait_time',
  'reception',
  'cleanliness',
  'pain_management',
  'price',
  'explanation',
  'staff_attitude',
  'appointment_booking',
  'parking_access',
  'other',
]);

surveyRouter.get('/:token', (req, res) => {
  const row = db
    .prepare('SELECT id, name, submitted_at FROM patients WHERE token = ?')
    .get(req.params.token);
  if (!row) return res.status(404).json({ error: 'not_found' });
  if (!row.submitted_at) {
    db.prepare(
      `UPDATE patients SET opened_at = COALESCE(opened_at, datetime('now')) WHERE id = ?`
    ).run(row.id);
  }
  res.json({
    name: row.name,
    practice: process.env.PRACTICE_NAME || 'notre centre dentaire',
    google_review_url: process.env.GOOGLE_REVIEW_URL || null,
    submitted: !!row.submitted_at,
  });
});

surveyRouter.post('/:token', (req, res) => {
  const patient = db
    .prepare('SELECT id, submitted_at FROM patients WHERE token = ?')
    .get(req.params.token);
  if (!patient) return res.status(404).json({ error: 'not_found' });
  if (patient.submitted_at) return res.status(409).json({ error: 'already_submitted' });

  const nps = clampInt(req.body?.nps, 0, 10);
  if (nps === null) return res.status(400).json({ error: 'invalid_nps' });

  const ratings = {
    welcome: clampInt(req.body?.rating_welcome, 1, 5),
    wait: clampInt(req.body?.rating_wait, 1, 5),
    care: clampInt(req.body?.rating_care, 1, 5),
    cleanliness: clampInt(req.body?.rating_cleanliness, 1, 5),
    explanation: clampInt(req.body?.rating_explanation, 1, 5),
  };

  const issuesIn = Array.isArray(req.body?.issues) ? req.body.issues : [];
  const issues = [...new Set(issuesIn.filter((s) => ALLOWED_ISSUES.has(s)))].slice(0, 10);
  const comment = req.body?.comment ? String(req.body.comment).slice(0, 4000) : null;
  const redirected = req.body?.redirected_to_google ? 1 : 0;
  const ua = req.get('user-agent')?.slice(0, 300) || null;

  db.prepare(
    `INSERT INTO responses
       (patient_id, nps, rating_welcome, rating_wait, rating_care,
        rating_cleanliness, rating_explanation, issues, comment,
        redirected_to_google, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    patient.id,
    nps,
    ratings.welcome,
    ratings.wait,
    ratings.care,
    ratings.cleanliness,
    ratings.explanation,
    JSON.stringify(issues),
    comment,
    redirected,
    ua
  );
  db.prepare(`UPDATE patients SET submitted_at = datetime('now') WHERE id = ?`).run(patient.id);

  const isPromoter = nps >= 9;
  res.json({
    ok: true,
    is_promoter: isPromoter,
    google_review_url: isPromoter ? process.env.GOOGLE_REVIEW_URL || null : null,
  });
});
