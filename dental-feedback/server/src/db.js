import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'feedback.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    practitioner TEXT,
    appointment_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    sms_sent_at TEXT,
    sms_status TEXT,
    sms_error TEXT,
    opened_at TEXT,
    submitted_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_patients_created ON patients(created_at);
  CREATE INDEX IF NOT EXISTS idx_patients_submitted ON patients(submitted_at);

  CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL UNIQUE REFERENCES patients(id) ON DELETE CASCADE,
    nps INTEGER NOT NULL,
    rating_welcome INTEGER,
    rating_wait INTEGER,
    rating_care INTEGER,
    rating_cleanliness INTEGER,
    rating_explanation INTEGER,
    issues TEXT,
    comment TEXT,
    redirected_to_google INTEGER NOT NULL DEFAULT 0,
    user_agent TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_responses_created ON responses(created_at);
  CREATE INDEX IF NOT EXISTS idx_responses_nps ON responses(nps);
`);

export function withTransaction(fn) {
  const trx = db.transaction(fn);
  return trx();
}
