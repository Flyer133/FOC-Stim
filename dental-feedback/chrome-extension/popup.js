const $ = (id) => document.getElementById(id);
const statusEl = $('status');

function setStatus(msg, kind) {
  statusEl.textContent = msg || '';
  statusEl.className = 'status' + (kind ? ' ' + kind : '');
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function scrape() {
  setStatus('Lecture de la page…');
  try {
    const tab = await activeTab();
    if (!tab?.id) throw new Error('aucun onglet actif');
    const reply = await chrome.tabs.sendMessage(tab.id, { type: 'scrape_patient' }).catch(() => null);
    if (!reply) throw new Error('Le content script n’a pas répondu (rechargez la page).');
    if (reply.name) $('name').value = reply.name;
    if (reply.phone) $('phone').value = reply.phone;
    if (reply.practitioner) $('practitioner').value = reply.practitioner;
    if (!reply.name && !reply.phone) setStatus('Aucune donnée trouvée — saisie manuelle.', 'err');
    else setStatus('Champs détectés.', 'ok');
  } catch (err) {
    setStatus(err.message || String(err), 'err');
  }
}

async function send() {
  const name = $('name').value.trim();
  const phone = $('phone').value.trim();
  const practitioner = $('practitioner').value.trim();
  if (!name || !phone) { setStatus('Nom et téléphone requis.', 'err'); return; }
  setStatus('Envoi…');
  $('send').disabled = true;
  try {
    const reply = await chrome.runtime.sendMessage({
      type: 'send_patient',
      payload: { name, phone, practitioner: practitioner || null },
    });
    if (!reply?.ok) throw new Error(reply?.error || 'erreur inconnue');
    if (reply.data?.deduplicated) setStatus('Patient déjà envoyé récemment.', 'ok');
    else setStatus('SMS programmé ✓', 'ok');
    $('name').value = ''; $('phone').value = ''; $('practitioner').value = '';
  } catch (err) {
    setStatus(err.message || String(err), 'err');
  } finally {
    $('send').disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('scrape').addEventListener('click', scrape);
  $('send').addEventListener('click', send);
  $('open-options').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });
  // Auto-attempt scraping when popup opens.
  scrape();
});
