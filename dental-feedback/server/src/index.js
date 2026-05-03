import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { patientsRouter } from './routes/patients.js';
import { surveyRouter } from './routes/survey.js';
import { dashboardRouter } from './routes/dashboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..', '..', 'web');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());

const apiLimiter = rateLimit({ windowMs: 60_000, max: 120 });
const surveyLimiter = rateLimit({ windowMs: 60_000, max: 60 });
const loginLimiter = rateLimit({ windowMs: 10 * 60_000, max: 20 });

app.use('/api/patients', apiLimiter, patientsRouter);
app.use('/api/survey', surveyLimiter, surveyRouter);
app.use('/api/dashboard/login', loginLimiter);
app.use('/api/dashboard', dashboardRouter);

app.get('/healthz', (req, res) => res.json({ ok: true }));

// Pretty patient-facing URL: /s/:token serves the survey SPA, which then calls the API.
app.get('/s/:token', (req, res) => {
  res.sendFile(path.join(webRoot, 'survey', 'index.html'));
});

app.use('/survey', express.static(path.join(webRoot, 'survey')));
app.use('/dashboard', express.static(path.join(webRoot, 'dashboard')));
app.use('/shared', express.static(path.join(webRoot, 'shared')));

app.get('/', (req, res) => res.redirect('/dashboard/'));

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'internal_error' });
});

const port = parseInt(process.env.PORT, 10) || 3000;
app.listen(port, () => {
  console.log(`[server] listening on :${port}`);
  console.log(`[server] db ready, ${db.prepare('SELECT COUNT(*) AS n FROM patients').get().n} patients on file`);
});
