import twilio from 'twilio';

let client = null;
const sid = process.env.TWILIO_ACCOUNT_SID;
const token = process.env.TWILIO_AUTH_TOKEN;
const from = process.env.TWILIO_FROM_NUMBER;

if (sid && token && from) {
  client = twilio(sid, token);
} else {
  console.warn('[sms] Twilio not configured — SMS will be logged only.');
}

export async function sendSurveySms({ name, phone, link }) {
  const practice = process.env.PRACTICE_NAME || 'votre centre dentaire';
  const template =
    process.env.SMS_TEMPLATE ||
    'Bonjour {{name}}, merci pour votre visite au {{practice}}. Pourriez-vous noter votre experience ? {{link}}';
  const body = template
    .replaceAll('{{name}}', name)
    .replaceAll('{{practice}}', practice)
    .replaceAll('{{link}}', link);

  if (!client) {
    console.log(`[sms:dev] -> ${phone}: ${body}`);
    return { status: 'dev', sid: null };
  }

  const msg = await client.messages.create({ to: phone, from, body });
  return { status: msg.status, sid: msg.sid };
}
