# Dental Feedback — Extension Chrome

Extension Chrome (Manifest V3) qui capture le nom et le numéro de téléphone du
patient depuis votre logiciel de gestion (DPMS) et déclenche l'envoi du SMS
de sondage via le serveur Dental Feedback.

## Installation (mode développeur)

1. Ouvrez `chrome://extensions/`
2. Activez le mode développeur
3. Cliquez sur « Charger l'extension non empaquetée » et sélectionnez ce dossier
4. Ouvrez la page d'options et renseignez :
   - **URL du serveur** (ex. `https://feedback.mon-cabinet.fr`)
   - **Clé API** (`EXTENSION_API_KEY` côté serveur)
   - Optionnel : sélecteurs CSS pour votre DPMS (voir ci-dessous)

## Usage

À la fin d'un rendez-vous, ouvrez le popup en cliquant sur l'icône de
l'extension — les champs sont auto-remplis depuis la page. Vérifiez et
cliquez sur **Envoyer**. Le serveur enverra alors un SMS au patient avec
le lien du sondage.

## Sélecteurs personnalisés

L'extension détecte automatiquement les patients via :
- attributs `data-patient-name` / `data-patient-phone`
- libellés `aria-label` contenant "patient", "téléphone", etc.
- regex sur le texte de la page (numéros français)

Si votre DPMS utilise une structure spécifique, configurez des sélecteurs
CSS dans la page d'options. Format JSON :

```json
{
  "*": { "name": "#patient-fullname", "phone": "#patient-phone" },
  "doctolib.fr": { "name": ".patient-card .full-name", "phone": ".patient-card .tel" }
}
```

La clé `*` est utilisée par défaut, sinon la clé correspondant au hostname
exact de l'onglet actif.
