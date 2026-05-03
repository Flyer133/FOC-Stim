// Service worker. Receives patient capture from content script or popup,
// then forwards it to the configured Dental Feedback server.

async function getConfig() {
  const { server_url, api_key } = await chrome.storage.sync.get(['server_url', 'api_key']);
  return { serverUrl: server_url || '', apiKey: api_key || '' };
}

async function notify(title, message) {
  try {
    await chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title,
      message: message || '',
    });
  } catch {
    // Notifications can fail silently if not granted; that's fine.
  }
}

async function sendPatient(payload) {
  const { serverUrl, apiKey } = await getConfig();
  if (!serverUrl || !apiKey) {
    throw new Error('extension non configurée (URL serveur + clé API requises)');
  }
  const url = serverUrl.replace(/\/$/, '') + '/api/patients';
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey },
    body: JSON.stringify(payload),
  });
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch {}
  if (!r.ok) {
    const msg = body?.error || ('http_' + r.status);
    throw new Error(msg);
  }
  return body;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== 'send_patient') return;
  (async () => {
    try {
      const data = await sendPatient(msg.payload);
      const note = data.deduplicated
        ? 'Patient déjà enregistré récemment.'
        : `SMS ${data.sms?.status || ''} → ${msg.payload.phone}`;
      await notify('Sondage envoyé : ' + msg.payload.name, note);
      sendResponse({ ok: true, data });
    } catch (err) {
      await notify('Échec envoi sondage', err.message || String(err));
      sendResponse({ ok: false, error: err.message || String(err) });
    }
  })();
  return true; // async response
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    chrome.runtime.openOptionsPage();
  }
});
