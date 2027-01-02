# ContactBook Pro

**ContactBook Pro** est développé par **Marc RAMADISON**. Il scrape le nom, tous les e-mails et téléphones de prospects depuis un site web ou Google Maps, avec :

- un **CLI** qui sort un JSON ;
- une **interface web Next.js + Tailwind** : champ URL, champ limite et contacts dans un tableau (copie e-mail/téléphone, export CSV et téléchargement Excel `.xlsx`).

## Prérequis

- Node.js **20.9 ou plus**
- Google Chrome ou Microsoft Edge installé (pour les recherches Google Maps), ou la variable `CHROME_PATH`

```bash
npm install
```

## Interface web

```bash
npm run dev
# http://localhost:3000
```

En production :

```bash
npm run build
npm run start:web
# ou pour changer de port : npm run start:web -- -p 8080
```

### Déploiement Vercel

`npm run build` lance `next build --webpack` : avec Turbopack (Next 16), les paquets externes comme `playwright-core` sont référencés via des alias hachés (`.next/node_modules/playwright-core-<hash>`) qui peuvent être introuvables dans les fonctions Vercel et faire échouer `/api/scrape` en 500.

Sur Vercel, l'extraction des sites web et des fiches Google Maps fonctionne sans navigateur. Les recherches `/maps/search/...` ont besoin d'un Chrome/Chromium : définissez la variable `BROWSER_WS_ENDPOINT` (navigateur distant compatible CDP, type Browserless ou Browserbase) ou déployez sur un serveur équipé de Chrome/Chromium (`CHROME_PATH`).

Dans l'interface :

1. Collez l'URL d'un site, d'une fiche Google Maps ou d'une recherche `/maps/search/...`.
2. Pour une recherche Maps, réglez la **limite** (1 à 100 lieux, 10 par défaut).
3. Lancez l'extraction : les contacts s'affichent dans un tableau avec les valeurs manquantes signalées « Non trouvé ».
4. Téléchargez la liste avec **Télécharger en Excel** (fichier `.xlsx` mis en forme, en-tête figé, téléphones conservés en texte) ou **Exporter en CSV**.
5. Au premier téléchargement, un pop-up demande l'adresse e-mail et la confirmation de recevoir les newsletters (case cochée par défaut et obligatoire). Une fois validé, le téléchargement se lance, un second pop-up de remerciement présente les services de développement web et mobile de Marc RAMADISON (devis gratuit) avec un champ facultatif pour envoyer un message, puis les téléchargements suivants démarrent directement sur ce navigateur.

L'email d'un lieu Maps est cherché sur son site externe : comptez quelques secondes par lieu.

### Pop-up e-mail et EmailJS

Les adresses collectées avant téléchargement sont envoyées par e-mail via [EmailJS](https://www.emailjs.com/). Créez un compte, un service e-mail et un template, puis renseignez les variables d'environnement (dans `.env.local` en local, ou dans les réglages Vercel) :

```bash
EMAILJS_SERVICE_ID=service_xxx
EMAILJS_TEMPLATE_ID=template_xxx
EMAILJS_PUBLIC_KEY=xxx
EMAILJS_PRIVATE_KEY=xxx           # optionnelle, envoyée comme accessToken
EMAILJS_CONTACT_TEMPLATE_ID=xxx   # optionnelle : template dédié au message de remerciement (sinon EMAILJS_TEMPLATE_ID)
```

Le template d'inscription reçoit les variables `{{email}}`, `{{newsletter}}` (toujours `oui`), `{{consent_at}}` (date ISO 8601) et `{{source}}` (`download-csv` ou `download-excel`). Le template de message reçoit `{{email}}`, `{{message}}`, `{{source}}` (`thank-you`) et `{{consent_at}}`. Le destinataire est celui configuré dans le template.

Tant que les variables EmailJS sont absentes, les routes `/api/subscribe` et `/api/contact` répondent `200 { "ok": true, "skipped": true }` et les pop-ups s'enchaînent quand même (mode test, aucun e-mail n'est envoyé). Une fois les variables renseignées, l'envoi réel est tenté et une erreur bloque l'étape en cours.

Une fois l'adresse validée, le navigateur conserve uniquement un marqueur `contactbook-pro:download-unlocked` dans `localStorage` (avec la date de consentement) : le pop-up ne réapparaît plus sur ce navigateur, sauf si les données du site sont effacées. EmailJS n'est pas un outil de newsletter : il notifie chaque inscription, mais l'envoi des newsletters et la désinscription restent à gérer séparément.

## CLI

```bash
node cli.js "https://exemple.fr"
node cli.js "https://www.google.com/maps/search/boulangerie+Paris" --limit 5
# ou
npm start -- "https://exemple.fr"
npm run scrape -- "https://www.google.com/maps/search/boulangerie+Paris" --limit 5
```

Sous PowerShell, si `npm.ps1` est bloqué, utilisez `npm.cmd start -- "<url>"` (et mettez l'URL entre guillemets à cause du `&`).

## API

`POST /api/scrape`

```json
{ "url": "https://www.google.com/maps/search/boulangerie+Paris", "limit": 5 }
```

Réponse :

```json
{
  "mode": "search",
  "url": "https://www.google.com/maps/search/boulangerie+Paris",
  "limit": 5,
  "contacts": [
    {
      "nom": "Le Grenier à Pain",
      "email": null,
      "telephone": "+33146064181",
      "emails": [],
      "telephones": ["+33146064181"]
    }
  ],
  "durationMs": 25803
}
```

Pour un site ou une fiche lieu, `mode` vaut `"prospect"` et `contacts` contient un seul élément.

Chaque contact expose `email`/`telephone` (première valeur trouvée ou `null`, pour compatibilité) ainsi que `emails`/`telephones` contenant jusqu'à 6 valeurs trouvées et dédupliquées. Dans l'interface, toutes les valeurs sont affichées dans le tableau et reprises dans les exports CSV/Excel (séparées par `; `).

`POST /api/subscribe`

```json
{ "email": "vous@exemple.fr", "newsletter": true, "source": "download-csv" }
```

Valide l'adresse et le consentement newsletter, puis relaie la demande à EmailJS. Réponse `200 { "ok": true }` (ou `200 { "ok": true, "skipped": true }` si EmailJS n'est pas configuré), `400` (validation), `502` / `504` (échec ou timeout EmailJS).

`POST /api/contact`

```json
{ "email": "vous@exemple.fr", "message": "Bonjour, j'ai un projet de site vitrine." }
```

Envoie le message facultatif saisi dans le pop-up de remerciement. Même convention de réponse que `/api/subscribe` (message vide ou trop long → `400`).

## Fichiers principaux

- `app/api/scrape/route.js` — route API (validation, routage site / recherche Maps)
- `app/api/subscribe/route.js` — relais EmailJS pour le pop-up de téléchargement
- `app/api/contact/route.js` — relais EmailJS pour le message du pop-up de remerciement
- `components/ScraperApp.jsx` — formulaire URL + limite, chargement, erreurs
- `components/ResultsPanel.jsx` — statistiques, tableau des contacts, copie, export CSV et Excel
- `components/ModalShell.jsx` — enveloppe commune des pop-ups (focus, Échap, fond, défilement)
- `components/DownloadModal.jsx` — pop-up e-mail + consentement newsletter avant téléchargement
- `components/ThankYouModal.jsx` — pop-up de remerciement, services de développement web et mobile (devis gratuit) et message facultatif
- `scraper.js` — extraction sur un site ou une fiche Google Maps (sans navigateur)
- `maps-search.js` — recherche Google Maps via `playwright-core`
- `cli.js` — lancement en ligne de commande
