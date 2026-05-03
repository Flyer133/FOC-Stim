import { Router } from 'express';
import { db } from '../db.js';
import { newToken, normalizePhone, sanitizeName } from '../util.js';
import { sendSurveySms } from '../sms.js';
import { requireExtensionKey } from '../auth.js';

export const patientsRouter = Router();

patientsRouter.post('/', requireExtensionKey, async (req, res) => {
  const name = sanitizeName(req.body?.name);
  const phone = normalizePhone(req.body?.phone);
  const practitioner = req.body?.practitioner ? String(req.body.practitioner).slice(0, 120) : null;
  const appointmentAt = req.body?.appointment_at ? String(req.body.appointment_at).slice(0, 32) : null;

  if (!name) return res.status(400).json({ error: 'invalid_name' });
  if (!phone) return res.status(400).json({ error: 'invalid_phone' });

  // Avoid double-sending: check for a recent (<6h) entry for this phone.
  const recent = db
    .prepare(
      `SELECT id, token FROM patients
       WHERE phone = ? AND created_at > datetime('now', '-6 hours')
       ORDER BY id DESC LIMIT 1`
    )
    .get(phone);
  if (recent) {
    return res.status(200).json({ id: recent.id, token: recent.token, deduplicated: true });
  }

  const token = newToken();
  const insert = db.prepare(
    `INSERT INTO patients (token, name, phone, practitioner, appointment_at)
     VALUES (?, ?, ?, ?, ?)`
  );
  const result = insert.run(token, name, phone, practitioner, appointmentAt);
  const id = result.lastInsertRowid;

  const base = process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  const link = `${base.replace(/\/$/, '')}/s/${token}`;

  let smsResult = null;
  let smsError = null;
  try {
    smsResult = await sendSurveySms({ name, phone, link });
  } catch (err) {
    smsError = err?.message || String(err);
    console.error('[sms] send failed', err);
  }

  db.prepare(
    `UPDATE patients
       SET sms_sent_at = datetime('now'),
           sms_status = ?,
           sms_error = ?
     WHERE id = ?`
  ).run(smsResult?.status || 'failed', smsError, id);

  res.status(201).json({
    id,
    token,
    link,
    sms: { status: smsResult?.status || 'failed', error: smsError },
  });
});
