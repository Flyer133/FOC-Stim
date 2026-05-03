# Dental Feedback

Système de feedback patients pour centre dentaire. Inspiré de "notez-nous".

## Composants

- **server/** — API Node.js + Express + SQLite. Reçoit les patients depuis l'extension Chrome, envoie les SMS via Twilio, sert le sondage et le dashboard.
- **chrome-extension/** — Extension Chrome (Manifest V3). Capture le nom et le numéro de téléphone du patient en fin de rendez-vous depuis le logiciel de gestion du cabinet.
- **web/survey/** — Page publique de sondage. Si patient satisfait → redirection vers Google Reviews. Sinon → recueil de feedback détaillé.
- **web/dashboard/** — Dashboard d'analyse (NPS, taux de réponse, tendances, motifs d'insatisfaction).

## Démarrage rapide

```bash
cd server
cp .env.example .env   # éditer avec credentials Twilio + SECRETS
npm install
npm run start
```

Puis charger l'extension non-empaquetée depuis `chrome-extension/` dans `chrome://extensions`.

## Flux

1. Praticien termine le rendez-vous → extension capture nom + tél
2. Extension POST `/api/patients` au serveur (auth par clé API)
3. Serveur stocke le patient, génère un token unique, envoie SMS via Twilio avec lien
4. Patient ouvre le lien → page de sondage
5. Score ≥ 9/10 (promoter) → redirection Google Business
6. Score < 9 → questions détaillées + feedback libre
7. Dashboard agrège les réponses (NPS, motifs, tendances)
