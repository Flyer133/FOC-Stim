// Content script: tries to scrape the patient's name and phone number from the
// dental practice management software (DPMS) page. Also exposes a context-menu-
// like helper triggered by the popup.
//
// DPMS UIs vary widely (Doctolib, Logos, Julie, Veasy…), so this script
// uses a few heuristics:
//   1. data-* attributes (data-patient-name, data-patient-phone)
//   2. aria-labels containing "patient"
//   3. selector overrides configured per-host in chrome.storage.sync
//   4. fallback: regex over the whole document text for FR phone numbers
//      next to a likely name token.
//
// Configure custom selectors in the extension Options page if your DPMS
// uses a specific DOM structure.

(function () {
  'use strict';

  const FR_PHONE_RE = /(?:\+33|0033|0)\s*[1-9](?:[\s.-]?\d{2}){4}/;

  function textOf(node) {
    if (!node) return '';
    return (node.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function tryAttribute(name) {
    const el = document.querySelector(`[data-patient-${name}]`);
    if (el) return textOf(el) || el.getAttribute(`data-patient-${name}`);
    return null;
  }

  function tryConfigured(selectors) {
    if (!selectors) return null;
    const out = {};
    for (const key of ['name', 'phone', 'practitioner']) {
      const sel = selectors[key];
      if (!sel) continue;
      try {
        const el = document.querySelector(sel);
        if (el) out[key] = textOf(el) || el.getAttribute('value') || '';
      } catch {
        // bad selector
      }
    }
    return out;
  }

  function tryAria() {
    const out = {};
    document.querySelectorAll('[aria-label]').forEach((el) => {
      const label = el.getAttribute('aria-label').toLowerCase();
      if (!out.name && /patient|nom complet/.test(label)) {
        const t = textOf(el) || el.getAttribute('value') || '';
        if (t.length >= 3 && t.length <= 80) out.name = t;
      }
      if (!out.phone && /(téléphone|telephone|portable|mobile)/.test(label)) {
        const t = textOf(el) || el.getAttribute('value') || '';
        const m = t.match(FR_PHONE_RE);
        if (m) out.phone = m[0];
      }
    });
    return out;
  }

  function tryRegexFallback() {
    const text = document.body ? document.body.innerText.slice(0, 50_000) : '';
    const phoneMatch = text.match(FR_PHONE_RE);
    if (!phoneMatch) return {};
    const idx = phoneMatch.index;
    const window = text.slice(Math.max(0, idx - 200), idx);
    // Look for a "Firstname LASTNAME" pattern near the phone number.
    const nameMatch = window.match(/([A-ZÀ-Ý][a-zà-ÿ'’-]{1,30}(?:\s+[A-ZÀ-Ý][A-ZÀ-Ýa-zà-ÿ'’-]{1,30}){1,3})/);
    return {
      phone: phoneMatch[0],
      name: nameMatch ? nameMatch[1] : null,
    };
  }

  async function scrapePatient() {
    const { selectors_by_host } = await chrome.storage.sync.get(['selectors_by_host']);
    const host = location.hostname;
    const selectors = selectors_by_host && (selectors_by_host[host] || selectors_by_host['*']);

    const result = { name: null, phone: null, practitioner: null };
    const sources = [
      tryConfigured(selectors) || {},
      { name: tryAttribute('name'), phone: tryAttribute('phone'), practitioner: tryAttribute('practitioner') },
      tryAria(),
      tryRegexFallback(),
    ];
    for (const src of sources) {
      for (const k of ['name', 'phone', 'practitioner']) {
        if (!result[k] && src && src[k]) result[k] = src[k];
      }
    }
    return result;
  }

  // Listen to popup / background asking for current-page scrape.
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.type !== 'scrape_patient') return;
    scrapePatient().then((r) => sendResponse(r));
    return true;
  });
})();
