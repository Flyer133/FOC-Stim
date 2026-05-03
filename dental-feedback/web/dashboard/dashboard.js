(function () {
  'use strict';

  const ISSUE_LABELS = {
    wait_time: 'Temps d’attente',
    reception: 'Accueil',
    cleanliness: 'Propreté',
    pain_management: 'Gestion de la douleur',
    price: 'Tarifs',
    explanation: 'Explications',
    staff_attitude: 'Attitude du personnel',
    appointment_booking: 'Prise de rendez-vous',
    parking_access: 'Accès / parking',
    other: 'Autre',
  };

  const root = document.getElementById('root');
  const state = {
    authed: false,
    view: 'overview',
    days: 30,
    summary: null,
    timeseries: null,
    issues: null,
    practitioners: null,
    responses: null,
    onlyNegative: false,
    error: null,
  };
  let charts = {};

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') el.className = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (v === true) el.setAttribute(k, '');
        else if (v === false || v == null) {} else el.setAttribute(k, v);
      }
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  async function api(path, opts) {
    const r = await fetch('/api/dashboard' + path, {
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      ...opts,
    });
    if (r.status === 401) { state.authed = false; render(); throw new Error('unauthorized'); }
    if (!r.ok) throw new Error('http_' + r.status);
    return r.json();
  }

  async function checkAuth() {
    try { await api('/me'); state.authed = true; }
    catch { state.authed = false; }
  }

  async function loadAll() {
    state.error = null;
    try {
      const [s, t, i, p] = await Promise.all([
        api('/summary?days=' + state.days),
        api('/timeseries?days=' + state.days),
        api('/issues?days=' + state.days),
        api('/practitioners?days=' + state.days),
      ]);
      state.summary = s;
      state.timeseries = t;
      state.issues = i;
      state.practitioners = p;
    } catch (err) {
      if (err.message !== 'unauthorized') state.error = err.message;
    }
  }

  async function loadResponses() {
    try {
      const r = await api('/responses?limit=100' + (state.onlyNegative ? '&negative=1' : ''));
      state.responses = r.responses;
    } catch (err) {
      state.error = err.message;
    }
  }

  function destroyCharts() {
    for (const c of Object.values(charts)) try { c.destroy(); } catch {}
    charts = {};
  }

  function fmtPct(x) { return (x == null) ? '—' : Math.round(x * 100) + '%'; }
  function fmtNps(x) { return (x == null) ? '—' : (x > 0 ? '+' : '') + x; }
  function fmtNum(x) { return (x == null) ? '—' : Math.round(x * 10) / 10; }
  function fmtDate(s) { return s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('fr-FR') : ''; }

  function npsBadge(score) {
    if (score == null) return h('span', { class: 'badge' }, '—');
    if (score >= 50) return h('span', { class: 'badge good' }, fmtNps(score));
    if (score >= 0) return h('span', { class: 'badge warn' }, fmtNps(score));
    return h('span', { class: 'badge bad' }, fmtNps(score));
  }

  function rangePicker() {
    const opts = [7, 30, 90, 365];
    return h('div', { class: 'range-picker' },
      ...opts.map((d) =>
        h('button', {
          class: state.days === d ? 'active' : '',
          onclick: async () => { state.days = d; await loadAll(); render(); },
        }, d + 'j')
      )
    );
  }

  function renderLogin() {
    clear(root);
    const errBox = h('p', { style: 'color:var(--danger);min-height:20px;margin-top:8px' });
    const onSubmit = async (e) => {
      e.preventDefault();
      errBox.textContent = '';
      const fd = new FormData(e.target);
      try {
        const r = await fetch('/api/dashboard/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: fd.get('username'),
            password: fd.get('password'),
          }),
        });
        if (!r.ok) { errBox.textContent = 'Identifiants invalides.'; return; }
        state.authed = true;
        await loadAll();
        render();
      } catch {
        errBox.textContent = 'Connexion impossible.';
      }
    };

    const form = h('form', { onsubmit: onSubmit, class: 'stack' },
      h('div', null,
        h('label', { class: 'field-label', for: 'u' }, 'Identifiant'),
        h('input', { id: 'u', name: 'username', autocomplete: 'username', required: true })
      ),
      h('div', null,
        h('label', { class: 'field-label', for: 'p' }, 'Mot de passe'),
        h('input', { id: 'p', name: 'password', type: 'password', autocomplete: 'current-password', required: true })
      ),
      h('button', { type: 'submit' }, 'Se connecter'),
      errBox,
    );
    root.appendChild(
      h('div', { class: 'login-shell' },
        h('div', { class: 'card login-card stack' },
          h('h1', { style: 'margin:0' }, 'Dashboard'),
          h('p', { class: 'muted', style: 'margin:0' }, 'Avis patients — connexion administrateur'),
          form
        )
      )
    );
  }

  async function logout() {
    await fetch('/api/dashboard/logout', { method: 'POST', credentials: 'same-origin' });
    state.authed = false;
    render();
  }

  function sidebar() {
    return h('aside', { class: 'sidebar' },
      h('h1', null, '🦷 Avis patients'),
      h('nav', null,
        h('button', { class: state.view === 'overview' ? 'active' : '', onclick: () => { state.view = 'overview'; render(); } }, 'Vue d’ensemble'),
        h('button', { class: state.view === 'trends' ? 'active' : '', onclick: () => { state.view = 'trends'; render(); } }, 'Tendances'),
        h('button', { class: state.view === 'issues' ? 'active' : '', onclick: () => { state.view = 'issues'; render(); } }, 'Motifs d’insatisfaction'),
        h('button', { class: state.view === 'practitioners' ? 'active' : '', onclick: () => { state.view = 'practitioners'; render(); } }, 'Praticiens'),
        h('button', {
          class: state.view === 'responses' ? 'active' : '',
          onclick: async () => { state.view = 'responses'; await loadResponses(); render(); },
        }, 'Réponses détaillées'),
      ),
      h('div', { class: 'footer' },
        h('button', { class: 'logout', onclick: logout }, 'Se déconnecter')
      )
    );
  }

  function kpi(label, value, sub) {
    return h('div', { class: 'kpi' },
      h('div', { class: 'label' }, label),
      h('div', { class: 'value' }, value),
      sub ? h('div', { class: 'sub' }, sub) : null
    );
  }

  function renderOverview() {
    const s = state.summary;
    if (!s) return h('p', null, 'Chargement…');
    return h('div', null,
      h('div', { class: 'kpi-grid' },
        kpi('SMS envoyés', s.sms_sent, fmtPct(s.open_rate) + ' ouverts'),
        kpi('Réponses', s.surveys_submitted, 'Taux : ' + fmtPct(s.response_rate)),
        kpi('Score NPS', fmtNps(s.nps), `${s.nps_breakdown.promoters} prom. / ${s.nps_breakdown.detractors} détr.`),
        kpi('Note moyenne (0-10)', fmtNum(s.avg_nps), 'sur ' + s.nps_breakdown.total + ' réponses'),
      ),
      h('div', { class: 'grid-2' },
        h('div', { class: 'section' },
          h('h3', null, 'Évolution du NPS'),
          h('canvas', { id: 'chart-nps', height: 220 })
        ),
        h('div', { class: 'section' },
          h('h3', null, 'Répartition NPS'),
          h('canvas', { id: 'chart-breakdown', height: 220 })
        )
      ),
      h('div', { class: 'section', style: 'margin-top:16px' },
        h('h3', null, 'Notes moyennes par dimension (sur 5)'),
        renderRatings(s.avg_ratings)
      ),
    );
  }

  function renderRatings(r) {
    if (!r) return null;
    const rows = [
      ['Accueil', r.welcome],
      ['Temps d’attente', r.wait],
      ['Qualité des soins', r.care],
      ['Propreté', r.cleanliness],
      ['Explications', r.explanation],
    ];
    return h('div', null,
      ...rows.map(([label, val]) => {
        const pct = val ? (val / 5) * 100 : 0;
        return h('div', { class: 'bar-row' },
          h('div', { class: 'name' }, label),
          h('div', { class: 'bar' }, h('div', { style: 'width:' + pct + '%' })),
          h('div', { class: 'count' }, val ? val.toFixed(2) : '—')
        );
      })
    );
  }

  function renderTrends() {
    return h('div', null,
      h('div', { class: 'section' },
        h('h3', null, 'Volume de SMS / réponses par jour'),
        h('canvas', { id: 'chart-volume', height: 240 })
      ),
      h('div', { class: 'section', style: 'margin-top:16px' },
        h('h3', null, 'Promoteurs vs détracteurs par jour'),
        h('canvas', { id: 'chart-promdet', height: 240 })
      )
    );
  }

  function renderIssues() {
    const issues = state.issues?.issues || [];
    if (issues.length === 0) {
      return h('div', { class: 'section' }, h('p', { class: 'muted' }, 'Aucun motif sélectionné par les patients sur cette période.'));
    }
    const max = issues[0].count;
    return h('div', { class: 'section' },
      h('h3', null, 'Motifs cités par les patients (toutes notes)'),
      ...issues.map((it) => {
        const pct = (it.count / max) * 100;
        const label = ISSUE_LABELS[it.key] || it.key;
        return h('div', { class: 'bar-row' },
          h('div', { class: 'name' }, label),
          h('div', { class: 'bar' }, h('div', { style: 'width:' + pct + '%' })),
          h('div', { class: 'count' }, it.count + ' (NPS ~ ' + fmtNum(it.avg_nps) + ')')
        );
      })
    );
  }

  function renderPractitioners() {
    const rows = state.practitioners?.practitioners || [];
    return h('div', { class: 'section' },
      h('h3', null, 'Performance par praticien'),
      h('table', null,
        h('thead', null, h('tr', null,
          h('th', null, 'Praticien'),
          h('th', null, 'Réponses'),
          h('th', null, 'Note moy.'),
          h('th', null, 'NPS'),
          h('th', null, 'Promoteurs'),
          h('th', null, 'Détracteurs'),
        )),
        h('tbody', null,
          ...rows.map((r) => h('tr', null,
            h('td', null, r.practitioner),
            h('td', null, String(r.responses)),
            h('td', null, fmtNum(r.avg_nps)),
            h('td', null, npsBadge(r.nps)),
            h('td', null, String(r.promoters)),
            h('td', null, String(r.detractors)),
          ))
        )
      )
    );
  }

  function renderResponses() {
    const list = state.responses || [];
    return h('div', null,
      h('div', { class: 'section', style: 'margin-bottom:16px' },
        h('div', { style: 'display:flex;align-items:center;gap:12px' },
          h('label', { class: 'row', style: 'cursor:pointer' },
            h('input', {
              type: 'checkbox',
              style: 'width:auto;margin-right:6px',
              onchange: async (e) => { state.onlyNegative = e.target.checked; await loadResponses(); render(); },
              checked: state.onlyNegative ? true : false,
            }),
            'Afficher uniquement les détracteurs (≤ 6)'
          )
        )
      ),
      h('div', { class: 'section' },
        h('h3', null, 'Dernières réponses (' + list.length + ')'),
        h('table', null,
          h('thead', null, h('tr', null,
            h('th', null, 'Date'),
            h('th', null, 'Patient'),
            h('th', null, 'Praticien'),
            h('th', null, 'NPS'),
            h('th', null, 'Motifs'),
            h('th', null, 'Commentaire'),
          )),
          h('tbody', null,
            ...list.map((r) => h('tr', null,
              h('td', null, fmtDate(r.submitted_at)),
              h('td', null, r.name || ''),
              h('td', null, r.practitioner || '—'),
              h('td', null, h('span', {
                class: 'badge ' + (r.nps >= 9 ? 'good' : r.nps <= 6 ? 'bad' : 'warn'),
              }, String(r.nps))),
              h('td', null, (r.issues || []).map((k) => ISSUE_LABELS[k] || k).join(', ')),
              h('td', { style: 'max-width:340px' }, r.comment || ''),
            ))
          )
        )
      )
    );
  }

  function drawCharts() {
    destroyCharts();
    if (!state.summary || !state.timeseries) return;
    const points = state.timeseries.points || [];
    const labels = points.map((p) => p.day);

    if (state.view === 'overview') {
      const npsCanvas = document.getElementById('chart-nps');
      if (npsCanvas) {
        charts.nps = new Chart(npsCanvas, {
          type: 'line',
          data: {
            labels,
            datasets: [{
              label: 'Note moyenne (0-10)',
              data: points.map((p) => p.avg_nps),
              borderColor: '#0d9488',
              backgroundColor: 'rgba(13,148,136,0.12)',
              tension: 0.3, fill: true, spanGaps: true,
            }],
          },
          options: {
            plugins: { legend: { display: false } },
            scales: { y: { min: 0, max: 10 } },
          },
        });
      }
      const breakCanvas = document.getElementById('chart-breakdown');
      if (breakCanvas) {
        const b = state.summary.nps_breakdown;
        charts.break = new Chart(breakCanvas, {
          type: 'doughnut',
          data: {
            labels: ['Promoteurs', 'Passifs', 'Détracteurs'],
            datasets: [{
              data: [b.promoters, b.passives, b.detractors],
              backgroundColor: ['#16a34a', '#facc15', '#dc2626'],
            }],
          },
          options: { plugins: { legend: { position: 'bottom' } } },
        });
      }
    }
    if (state.view === 'trends') {
      const volCanvas = document.getElementById('chart-volume');
      if (volCanvas) {
        charts.vol = new Chart(volCanvas, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              { label: 'SMS envoyés', data: points.map((p) => p.sent), backgroundColor: '#94a3b8' },
              { label: 'Réponses', data: points.map((p) => p.submitted), backgroundColor: '#0d9488' },
            ],
          },
          options: { scales: { x: { stacked: false }, y: { beginAtZero: true } } },
        });
      }
      const pdCanvas = document.getElementById('chart-promdet');
      if (pdCanvas) {
        charts.pd = new Chart(pdCanvas, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              { label: 'Promoteurs', data: points.map((p) => p.promoters), backgroundColor: '#16a34a' },
              { label: 'Détracteurs', data: points.map((p) => -p.detractors), backgroundColor: '#dc2626' },
            ],
          },
          options: {
            scales: { y: { beginAtZero: true } },
            plugins: { legend: { position: 'bottom' } },
          },
        });
      }
    }
  }

  function render() {
    if (!state.authed) { destroyCharts(); renderLogin(); return; }
    clear(root);

    const titleByView = {
      overview: 'Vue d’ensemble',
      trends: 'Tendances',
      issues: 'Motifs d’insatisfaction',
      practitioners: 'Praticiens',
      responses: 'Réponses détaillées',
    };

    let body;
    switch (state.view) {
      case 'overview': body = renderOverview(); break;
      case 'trends': body = renderTrends(); break;
      case 'issues': body = renderIssues(); break;
      case 'practitioners': body = renderPractitioners(); break;
      case 'responses': body = renderResponses(); break;
    }

    const showRange = state.view !== 'responses';

    const main = h('main', { class: 'main' },
      h('header', null,
        h('h2', null, titleByView[state.view]),
        showRange ? rangePicker() : null,
      ),
      state.error ? h('p', { style: 'color:var(--danger)' }, 'Erreur : ' + state.error) : null,
      body
    );

    root.appendChild(h('div', { class: 'shell' }, sidebar(), main));
    queueMicrotask(drawCharts);
  }

  async function init() {
    await checkAuth();
    if (state.authed) await loadAll();
    render();
  }
  init();
})();
