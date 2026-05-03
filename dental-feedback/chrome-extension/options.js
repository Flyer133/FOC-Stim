const $ = (id) => document.getElementById(id);
const statusEl = $('status');

async function load() {
  const data = await chrome.storage.sync.get(['server_url', 'api_key', 'selectors_by_host']);
  $('server_url').value = data.server_url || '';
  $('api_key').value = data.api_key || '';
  $('selectors').value = data.selectors_by_host
    ? JSON.stringify(data.selectors_by_host, null, 2)
    : '';
}

async function save() {
  statusEl.textContent = '';
  statusEl.className = 'status';

  const server_url = $('server_url').value.trim().replace(/\/$/, '');
  const api_key = $('api_key').value.trim();
  let selectors_by_host = null;
  const raw = $('selectors').value.trim();
  if (raw) {
    try { selectors_by_host = JSON.parse(raw); }
    catch (err) {
      statusEl.textContent = 'JSON invalide : ' + err.message;
      statusEl.className = 'status err';
      return;
    }
  }
  await chrome.storage.sync.set({ server_url, api_key, selectors_by_host });
  statusEl.textContent = 'Enregistré.';
  statusEl.className = 'status ok';
}

document.addEventListener('DOMContentLoaded', () => {
  load();
  $('save').addEventListener('click', save);
});
