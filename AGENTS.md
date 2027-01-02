# AGENTS.md

## MANIFEST
Ce projet scrape une URL (site web ou Google Maps) et retourne le nom, l'adresse e-mail et le numéro de téléphone des prospects : en JSON via le CLI, ou dans une interface web Next.js + Tailwind avec un champ URL, un champ limite et un tableau de contacts.

## Contrat attendu (précisé par l'utilisateur)
- JavaScript : fonctions exportées retournant des objets sérialisables en JSON ; lancement terminal via `cli.js` et interface web Next.js (ajoutée à la demande de l'utilisateur).
- Entrée : un objet avec la propriété `url`, ex. `{ url: "https://..." }`.
- Sources à prendre en charge : sites web et Google Maps (fiche lieu et recherche/liste).
- Données à extraire : nom du prospect, adresse e-mail, numéro de téléphone.

## Implémentation
- `scraper.js` : `scrapeProspect({ url })` (CommonJS : `const { scrapeProspect } = require('./scraper')`), `async`, renvoie `{ nom, email, telephone, emails, telephones }` (`email`/`telephone` = première valeur ou `null`, `emails`/`telephones` = jusqu'à 6 valeurs trouvées, dédupliquées). Utilise `fetch`, `AbortSignal.timeout(15s)` et `TextDecoder` natifs ; en cas de 401/403/429 ou de page de challenge anti-bot, retente la page via Playwright (`browser.js`) puis réutilise le même parsing. Si le navigateur est indisponible ou encore bloqué, l'erreur HTTP explicite est conservée.
- `browser.js` : lanceur Playwright partagé (Chrome/Edge local, `CHROME_PATH`, ou navigateur distant CDP via `BROWSER_WS_ENDPOINT`/`PLAYWRIGHT_WS_ENDPOINT`), `dismissConsent`, `sleep`, `isHeadlessEnabled`. Mode headless par défaut, désactivable via `SCRAPE_HEADLESS=false` (ou `BROWSER_HEADLESS`/`HEADLESS`) ; sur Vercel, un navigateur distant est requis.
- `maps-search.js` : `scrapeMapsSearch({ url, limit = 10 })` pour les recherches `/maps/search/...`, renvoie un **tableau** de `{ nom, email, telephone, emails, telephones }` (même convention que `scraper.js`). Passe par `playwright-core` en headless avec Chrome/Edge installé (ou `CHROME_PATH`).
- `cli.js` + `package.json` : `npm start -- "<url>" [--limit <n>]` (ou `npm run scrape -- ...`, `node cli.js ...`). Sur ce poste Windows, PowerShell bloque `npm.ps1` (ExecutionPolicy) : utiliser `npm.cmd start -- "<url>"` ou `node cli.js "<url>"`. Route une URL `/maps/search/...` vers `scrapeMapsSearch` (sortie tableau, `--limit` défaut 10), le reste vers `scrapeProspect` (sortie objet). URL à mettre entre guillemets dans PowerShell à cause du `&`. Sortie JSON sur stdout, erreur sur stderr, code 1 en échec.
- Interface Next.js 16 (App Router, JavaScript, Tailwind CSS v4) : `app/layout.js`, `app/page.js`, `app/globals.css`, `components/ScraperApp.jsx` (formulaire URL + limite, validation, chargement, erreurs), `components/ResultsPanel.jsx` (tableau des contacts, stats, copie e-mail/téléphone, export CSV et Excel `.xlsx` via `write-excel-file/browser` importé dynamiquement au clic, avec en-tête figé, styles et téléphones en texte), `components/icons.jsx`. `npm run dev` lance le serveur de développement (http://localhost:3000) ; `npm run build` puis `npm run start:web` lancent la version production. `npm start` reste le CLI pour ne pas casser le contrat existant. `engines.node` est `>=20.9` (requis par Next.js 16).
- `components/DownloadModal.jsx` + `app/api/subscribe/route.js` : pop-up e-mail + consentement newsletter (coché par défaut et obligatoire) au premier téléchargement CSV/Excel ; l'e-mail est envoyé via EmailJS (`EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` optionnelle ; variables de template `{{email}}`, `{{newsletter}}`, `{{consent_at}}`, `{{source}}`). Si EmailJS n'est pas configuré, la route répond `{ ok: true, skipped: true }` (mode test) pour laisser passer l'étape. Après succès, un marqueur `contactbook-pro:download-unlocked` dans `localStorage` évite de redemander l'e-mail sur ce navigateur. Un second pop-up (`components/ThankYouModal.jsx`) remercie l'utilisateur, présente les services de développement web et mobile de Marc RAMADISON (devis gratuit) et permet d'envoyer un message facultatif via `app/api/contact/route.js` (même logique EmailJS, `EMAILJS_CONTACT_TEMPLATE_ID` optionnelle, variables `{{email}}`, `{{message}}`, `{{source}}`, `{{consent_at}}`, bypass si non configuré). `components/ModalShell.jsx` factorise le comportement des pop-ups (focus, Échap, fond, défilement). Variables documentées dans `.env.example` et le README.
- `app/api/scrape/route.js` : Route Handler Node (`runtime = 'nodejs'`, `maxDuration = 300`). `POST { url, limit? }` ; normalise l'URL (ajoute `https://` si aucun schéma), valide la limite (entier 1–100, défaut 10), route les recherches `/maps/search/...` vers `scrapeMapsSearch`, le reste vers `scrapeProspect`. Réponse `{ mode: 'search'|'prospect', url, limit?, contacts: [{ nom, email, telephone, emails, telephones }], durationMs }` ; erreurs JSON `{ error }` en 400 (validation) ou 500. `playwright-core` est externalisé dans `next.config.mjs` (`serverExternalPackages`) et la racine Turbopack est fixée au dépôt.
- Requêtes `scraper.js` : la page fournie, puis au plus une requête de secours si des champs manquent (lien contact/mentions légales du même domaine, ou site externe détecté sur une page Google Maps).
- Extraction : JSON-LD, meta OG, `mailto:`/`tel:`, emails Cloudflare `data-cfemail`, motifs de téléphone. Pour une recherche Maps, l'email est cherché sur le site externe de chaque lieu (3 téléchargements en parallèle), donc parfois `null` ; compter quelques secondes par lieu.
- Sans navigateur, les pages `/maps/search/...` sont une app shell sans résultats dans le HTML serveur ; ne pas essayer de les parser via `fetch`.
- Erreurs : `scraper.js` lève des erreurs explicites par statut HTTP (`httpStatus`, `code` pour timeout/réseau), ex. « Erreur 403 : ce site refuse l'extraction automatique (accès interdit)… », « Erreur 404 : page introuvable… », « Erreur 429 : … », « Délai dépassé… ». L'API `/api/scrape` renvoie le message dans `{ error }` avec 504 pour un timeout, 502 pour une erreur HTTP amont, 500 sinon ; l'interface et le CLI l'affichent tel quel.
- Dépendances : `next`, `react`, `react-dom`, `playwright-core`, `write-excel-file` ; dev : `tailwindcss`, `@tailwindcss/postcss`, `postcss`. `node_modules/`, `.next/` et `out/` sont ignorés.
- Pas de suite de tests dans le dépôt ; vérifier avec `node --check scraper.js maps-search.js cli.js`, `npm run build`, un serveur HTTP local pour les cas site/fiche Maps, l'API `/api/scrape` (site local + `limit: 2` Maps réel), et un parcours navigateur (formulaire, tableau, copie, CSV, mobile).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
