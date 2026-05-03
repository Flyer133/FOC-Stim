(function () {
  'use strict';

  const tokenMatch = location.pathname.match(/\/s\/([A-Za-z0-9_-]+)/);
  const token = tokenMatch ? tokenMatch[1] : null;
  const app = document.getElementById('app');

  const state = {
    info: null,
    step: 'loading',
    nps: null,
    ratings: { welcome: null, wait: null, care: null, cleanliness: null, explanation: null },
    issues: new Set(),
    comment: '',
    submitting: false,
    error: null,
  };

  const ISSUES = [
    ['wait_time', 'Temps d’attente'],
    ['reception', 'Accueil'],
    ['cleanliness', 'Propreté'],
    ['pain_management', 'Gestion de la douleur'],
    ['price', 'Tarifs'],
    ['explanation', 'Explications'],
    ['staff_attitude', 'Attitude du personnel'],
    ['appointment_booking', 'Prise de rendez-vous'],
    ['parking_access', 'Accès / parking'],
    ['other', 'Autre'],
  ];

  const RATING_QUESTIONS = [
    ['welcome', 'Accueil'],
    ['wait', 'Temps d’attente'],
    ['care', 'Qualité des soins'],
    ['cleanliness', 'Propreté des locaux'],
    ['explanation', 'Clarté des explications'],
  ];

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') el.className = v;
        else if (k === 'onclick') el.addEventListener('click', v);
        else if (k === 'oninput') el.addEventListener('input', v);
        else if (k === 'onchange') el.addEventListener('change', v);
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

  function clear() { while (app.firstChild) app.removeChild(app.firstChild); }
  function mount(...nodes) { clear(); for (const n of nodes) app.appendChild(n); }

  function progress(pct) {
    return h('div', { class: 'progress' }, h('div', { style: 'width:' + pct + '%' }));
  }

  async function load() {
    if (!token) { state.step = 'invalid'; render(); return; }
    try {
      const r = await fetch('/api/survey/' + encodeURIComponent(token));
      if (r.status === 404) { state.step = 'invalid'; render(); return; }
      const data = await r.json();
      state.info = data;
      state.step = data.submitted ? 'already' : 'nps';
      render();
    } catch (err) {
      state.error = 'Connexion impossible. Réessayez plus tard.';
      state.step = 'error';
      render();
    }
  }

  function renderNps() {
    const buttons = [];
    for (let i = 0; i <= 10; i++) {
      buttons.push(
        h(
          'button',
          {
            class: state.nps === i ? 'selected' : '',
            onclick: () => { state.nps = i; render(); },
            'aria-pressed': state.nps === i,
          },
          String(i)
        )
      );
    }
    mount(
      progress(33),
      h('div', { class: 'hero' },
        h('div', { class: 'emoji' }, '🦋'),
        h('h1', null, 'Bonjour ' + (state.info?.name || '') + ' 👋'),
        h('p', { class: 'muted' }, 'Merci pour votre visite au ' + (state.info?.practice || 'centre dentaire') + '.')
      ),
      h('h2', null, 'Recommanderiez-vous notre cabinet à un proche ?'),
      h('p', { class: 'muted' }, 'De 0 (pas du tout) à 10 (absolument).'),
      h('div', { class: 'nps-grid' }, ...buttons),
      h('div', { class: 'scale-labels' },
        h('span', null, 'Pas du tout'),
        h('span', null, 'Absolument')
      ),
      h('div', { class: 'actions' },
        h('button', {
          disabled: state.nps == null,
          onclick: () => {
            state.step = state.nps >= 9 ? 'promoter' : 'detail';
            render();
          },
        }, 'Continuer')
      )
    );
  }

  function renderPromoter() {
    mount(
      progress(100),
      h('div', { class: 'hero' },
        h('div', { class: 'emoji' }, '🎉'),
        h('h1', null, 'Merci infiniment !'),
        h('p', { class: 'muted' },
          'Votre satisfaction nous fait extrêmement plaisir. ' +
          'Pourriez-vous prendre quelques secondes pour partager votre expérience sur Google ? ' +
          'Cela aide énormément d’autres patients à nous trouver.'
        )
      ),
      h('div', { class: 'actions' },
        h('button', { class: 'secondary', onclick: () => submitAndMaybeRedirect(false) }, 'Plus tard'),
        h('button', { onclick: () => submitAndMaybeRedirect(true) }, 'Laisser un avis Google →')
      )
    );
  }

  function renderDetail() {
    const ratingRow = (key, label) => {
      const stars = [];
      for (let i = 1; i <= 5; i++) {
        stars.push(
          h('button', {
            class: state.ratings[key] === i ? 'selected' : '',
            onclick: () => { state.ratings[key] = i; render(); },
            'aria-label': label + ' : ' + i + ' sur 5',
          }, '★')
        );
      }
      return h('div', null,
        h('label', { class: 'field-label' }, label),
        h('div', { class: 'stars' }, ...stars),
      );
    };

    const issueChecks = ISSUES.map(([key, label]) => {
      const id = 'iss_' + key;
      const cb = h('input', {
        type: 'checkbox',
        id,
        onchange: (e) => {
          if (e.target.checked) state.issues.add(key); else state.issues.delete(key);
          render();
        },
      });
      if (state.issues.has(key)) cb.checked = true;
      return h('label', { class: state.issues.has(key) ? 'active' : '', for: id }, cb, label);
    });

    mount(
      progress(75),
      h('div', null,
        h('h2', null, 'Aidez-nous à nous améliorer'),
        h('p', { class: 'muted' }, 'Merci pour votre note. Quelques précisions nous permettront de progresser.')
      ),
      h('div', { class: 'stack' },
        ...RATING_QUESTIONS.map(([k, l]) => ratingRow(k, l)),
        h('div', null,
          h('label', { class: 'field-label' }, 'Sur quels points pouvons-nous progresser ?'),
          h('div', { class: 'checks' }, ...issueChecks)
        ),
        h('div', null,
          h('label', { class: 'field-label', for: 'comment' }, 'Un commentaire libre ? (optionnel)'),
          h('textarea', {
            id: 'comment',
            rows: 4,
            maxlength: 4000,
            placeholder: 'Dites-nous ce que vous avez ressenti…',
            oninput: (e) => { state.comment = e.target.value; },
          }, state.comment)
        )
      ),
      state.error ? h('p', { style: 'color:var(--danger)' }, state.error) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'secondary', onclick: () => { state.step = 'nps'; render(); } }, 'Retour'),
        h('button', { disabled: state.submitting, onclick: () => submitAndMaybeRedirect(false) },
          state.submitting ? 'Envoi…' : 'Envoyer mon avis')
      )
    );
  }

  function renderThanks() {
    mount(
      progress(100),
      h('div', { class: 'hero' },
        h('div', { class: 'emoji' }, '🙏'),
        h('h1', null, 'Merci pour votre retour'),
        h('p', { class: 'muted' },
          'Votre message a bien été transmis à l’équipe du cabinet. ' +
          'Nous prenons chaque commentaire au sérieux pour améliorer nos soins.')
      )
    );
  }

  function renderAlready() {
    mount(
      h('div', { class: 'hero' },
        h('div', { class: 'emoji' }, '✅'),
        h('h1', null, 'Déjà envoyé'),
        h('p', { class: 'muted' }, 'Vous avez déjà répondu à ce questionnaire. Merci !')
      )
    );
  }

  function renderInvalid() {
    mount(
      h('div', { class: 'hero' },
        h('div', { class: 'emoji' }, '🔍'),
        h('h1', null, 'Lien introuvable'),
        h('p', { class: 'muted' }, 'Ce lien de questionnaire n’est pas valide ou a expiré.')
      )
    );
  }

  function renderError() {
    mount(
      h('div', { class: 'hero' },
        h('div', { class: 'emoji' }, '⚠️'),
        h('h1', null, 'Une erreur est survenue'),
        h('p', { class: 'muted' }, state.error || 'Réessayez plus tard.')
      ),
      h('div', { class: 'actions' },
        h('button', { onclick: () => { state.step = 'loading'; render(); load(); } }, 'Réessayer')
      )
    );
  }

  function renderLoading() {
    mount(h('p', { class: 'muted center' }, 'Chargement…'));
  }

  function render() {
    switch (state.step) {
      case 'loading': return renderLoading();
      case 'invalid': return renderInvalid();
      case 'already': return renderAlready();
      case 'nps': return renderNps();
      case 'promoter': return renderPromoter();
      case 'detail': return renderDetail();
      case 'thanks': return renderThanks();
      case 'error': return renderError();
    }
  }

  async function submitAndMaybeRedirect(redirectToGoogle) {
    if (state.submitting) return;
    state.submitting = true;
    state.error = null;
    render();
    try {
      const payload = {
        nps: state.nps,
        rating_welcome: state.ratings.welcome,
        rating_wait: state.ratings.wait,
        rating_care: state.ratings.care,
        rating_cleanliness: state.ratings.cleanliness,
        rating_explanation: state.ratings.explanation,
        issues: [...state.issues],
        comment: state.comment || null,
        redirected_to_google: !!redirectToGoogle,
      };
      const r = await fetch('/api/survey/' + encodeURIComponent(token), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        if (r.status === 409) { state.step = 'already'; render(); return; }
        throw new Error('http_' + r.status);
      }
      const data = await r.json();
      if (redirectToGoogle && data.google_review_url) {
        location.href = data.google_review_url;
        return;
      }
      state.step = 'thanks';
    } catch (err) {
      state.error = 'Envoi impossible, vérifiez votre connexion.';
      state.step = state.nps >= 9 ? 'promoter' : 'detail';
    } finally {
      state.submitting = false;
      render();
    }
  }

  load();
})();
