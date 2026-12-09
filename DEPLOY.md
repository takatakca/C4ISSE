# DEPLOY — C4ISSE by TAKATAK (`VDV7XAH5TPB78`)

État : brouillon au portail développeur, scaffold de code déposé dans ce dépôt le 2026-10-28. Voici exactement ce qui reste, pour la vague portail (aucun secret ici — noms de variables seulement).

## 1. Developer Dashboard (portail développeur Clover, compte 9KJ25ATT15TTW)

- [ ] Ouvrir l'app `VDV7XAH5TPB78` → vérifier nom, pays (Canada), type d'app.
- [ ] **Permissions** à demander : Orders R/W · Inventory R · Payments W (flux) · Customers R/W · Employees R · Merchant R (justifications dans `docs/listing/` quand un package existe).
- [ ] **OAuth** : régler l'URL de redirection à `{APP_BASE_URL}/api/clover/connect/callback`.
- [ ] **Webhooks** : régler l'URL à `{APP_BASE_URL}/api/clover/webhooks`, abonner les événements : O, P, I, A ; coller le `verificationCode` reçu au premier POST ; noter le code d'auth du webhook → variable `CLOVER_WEBHOOK_AUTH` (coffre/serveur, jamais ici).
- [ ] **Facturation App Market** : créer les 3 plans d'abonnement — **Base 50 $/mois · Premium 100 $/mois · VIP 150 $/mois** (CAD) et y associer les fonctionnalités du README. Les 3 plans couvrent aussi le module caisse-photo (Premium/VIP) — aucun plan séparé « Picture Register ».
- [ ] **Fiche marketplace** : téléverser description FR/EN + légaux depuis `docs/listing/` ; icône, couverture et captures (voir la liste de contrôle du package ; couvertures premium dans `~/workspace/clover-apps/assets-premium/` quand elles existent) ; vidéo de démo à tourner depuis le prototype.
- [ ] **Picture Register (`J0H36VTJBSBBP`) : NE PAS soumettre comme app distincte** — c'est le module caisse-photo de C4ISSE (correction de Matt, 2026-10-28 18:30 ; voir `docs/modules/picture-register.md`). Le brouillon portail reste en place, aucune suppression ; aucune permission, aucun plan de facturation, aucune fiche séparés pour lui. Ses fonctions se règlent ici, dans l'app C4ISSE.

## 2. Variables d'environnement (serveur de l'app — noms seulement)

`CLOVER_APP_ID` (= `VDV7XAH5TPB78`) · `CLOVER_CLIENT_ID` · `CLOVER_CLIENT_SECRET` · `CLOVER_WEBHOOK_AUTH` · `CLOVER_API_BASE` · `APP_BASE_URL` · `DATABASE_URL`

## 3. Test

- [ ] Installer l'app sur le marchand de test et compléter le flux OAuth (connect/start → callback).
- [ ] Déclencher un événement de chaque type abonné et vérifier la réception au webhook (200, en-tête X-Clover-Auth validé).
- [ ] Suivre les instructions de test du package (`docs/listing/PACKAGE.md`) pour la revue Clover.

## 4. Soumission

- [ ] Soumettre pour révision seulement quand la fiche, les plans et les tests ci-dessus sont verts.

## 5. Mise en ligne de l’app (Coolify) — ajouté 2026-10-28

Le code est maintenant une vraie application Next.js 16 (OAuth Clover, webhooks, base de données, tableau de bord).
Adresse proposée : `https://c4isse.on2go.ca` (à créer dans le DNS ; toute autre adresse https fonctionne).

### 5.1 Coolify (propriétaire)

1. Coolify → **New resource → Public/Private repository** → `takatakca/C4ISSE` → branche `main`
   (après fusion de la PR) → **Build pack : Dockerfile** → port **3000** → domaine `https://c4isse.on2go.ca`.
2. Base de données : Coolify → **New resource → PostgreSQL 16** (une par app, ou une base partagée avec un utilisateur
   par app) → copier l'URL interne dans `DATABASE_URL`. Les tables se créent seules au premier appel.
3. Variables d'environnement (Runtime) — **noms seulement ici, valeurs dans Coolify** :

| Variable | Valeur |
|---|---|
| `CLOVER_APP_ID` | `VDV7XAH5TPB78` |
| `CLOVER_CLIENT_SECRET` | App Secret (Developer Dashboard → app `VDV7XAH5TPB78` → App Settings) |
| `CLOVER_WEBHOOK_AUTH` | code d'auth du webhook (après la vérification, étape 5.2) |
| `CLOVER_API_BASE` | `https://api.clover.com` (sandbox : `https://apisandbox.dev.clover.com`) |
| `APP_BASE_URL` | `https://c4isse.on2go.ca` |
| `DATABASE_URL` | URL PostgreSQL de Coolify |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -hex 32` (scelle les jetons Clover des marchands — ne jamais la changer après) |
| `SESSION_SECRET` | `openssl rand -hex 32` |
| `ADMIN_TOKEN` | `openssl rand -hex 24` |
| `OWN_MERCHANTS` | `YJ4W50YPJQSQ1` (On2GO.CA) et nos autres marchands : forfait VIP, jamais facturés |
| `NEVER_WRITE_MERCHANTS` | `RNVTBYMCKXEJ1` (On2GO.ca dormant — lecture seule) |
| `FOODHUB_URL` / `FOODHUB_SUITE_SECRET` | facultatif — lien Suite TAKATAK (voir 5.3) |

4. Deploy. Vérifier `https://c4isse.on2go.ca/api/health` → `"ok": true`, `"storageMode": "postgres"`, `"missing": []`.
5. Tâche planifiée Coolify (toutes les 5 min) : `curl -fsS -H "Authorization: Bearer $ADMIN_TOKEN" https://c4isse.on2go.ca/api/cron`.

### 5.2 Developer Dashboard Clover (app `VDV7XAH5TPB78`)

- **App Settings → Site URL** : `https://c4isse.on2go.ca` · **Alternate Launch Path** : `/api/clover/connect/callback`
- **REST Configuration → Default OAuth Response** : `Code`
- **Webhooks → URL** : `https://c4isse.on2go.ca/api/clover/webhooks` → Clover envoie un `verificationCode` : il apparaît dans les
  journaux Coolify (`[c4isse] Clover webhook verification code: …`) et ici :
  `curl -H "Authorization: Bearer $ADMIN_TOKEN" https://c4isse.on2go.ca/api/clover/webhooks` → le coller dans le Dashboard →
  copier le code d'auth affiché dans `CLOVER_WEBHOOK_AUTH` → redeploy.
- Événements : O, P, I, A.
- Plans de facturation : les noms doivent contenir **Base**, **Premium** ou **VIP** (l'app lit le palier depuis le nom du plan).
- Légaux : `https://c4isse.on2go.ca/legal/privacy`, `/legal/terms`, `/legal/confidentialite`, `/legal/conditions` (si présents dans `docs/legal/`).

### 5.3 Suite TAKATAK (facultatif, avec Food Hub)

Food Hub (Coolify) : `FOODHUB_SUITE_C4ISSE_URL=https://c4isse.on2go.ca/api/suite/events` et
`FOODHUB_SUITE_C4ISSE_SECRET=<openssl rand -hex 32>` ; ici : `FOODHUB_URL=https://foodhub.on2go.ca` et
`FOODHUB_SUITE_SECRET=<la même valeur>`. Contrat : `takatakca/foodhubca` → `docs/TAKATAK_SUITE.md`.

### 5.4 Test sur le marchand de test

Installer l'app sur le marchand de test → l'ouvrir depuis le tableau de bord Clover → on arrive sur
`https://c4isse.on2go.ca/app` connecté. Déclencher une commande / un paiement → vérifier dans les journaux que le webhook passe (200).

### 5.5 Ce qui reste (code)

Voir `README.md` › « État du code ».

## 6. Tableau de bord premium, rôles et suite — ajouté 2026-10-29

1. **Clover Developer Dashboard → l'app → Permissions : cocher « Employees : Read »** (si ce n'est pas déjà fait). Sans
   elle, Clover ne dit pas le rôle de la personne qui ouvre l'app : tout le monde est traité comme propriétaire (bannière
   dans Compte → Actions autorisées). Après le changement, rouvrir l'app depuis Clover.
2. Rien d'autre à régler pour le menu, le compte, les actions autorisées et le journal : tout est dans l'app.
3. Optionnel : `SUPPORT_URL` (adresse https de la page de soutien TAKATAK) ajoute le bouton « Écrire au soutien » dans
   Aide.
4. Suite TAKATAK : avec `FOODHUB_URL` + `FOODHUB_SUITE_SECRET` réglés, l'app annonce à Food Hub chaque restaurant qui
   l'installe ou la retire, et lit l'annuaire pour son sélecteur d'apps. Il faut la version de Food Hub qui a
   `/api/suite/v1/directory` (PR Food Hub #102). La tâche planifiée `/api/cron` renvoie les annonces manquées et vide le
   journal d'activité de plus de 180 jours.
5. Vérifier après déploiement : ouvrir l'app depuis Clover → le menu de gauche, Compte → Profil (votre nom et votre rôle
   « confirmé »), Compte → Actions autorisées, TAKATAK Suite (les apps installées s'affichent « Installée »).

## 7. Finalisation du 2026-12-09 — Loi 25, site public, caisse Premium/VIP (Taktak)

État vérifié le 2026-12-09 (preuves : `docs/notes/2026-12-09-finalisation-loi25.md`).

**Bloquants — gestes du propriétaire (aucun agent n'y a accès) :**

1. **DNS** : `c4isse.on2go.ca` ne résout pas (NXDOMAIN, relevé dns.google). Créer l'enregistrement vers le serveur
   Coolify (zone `on2go.ca`, serveurs ns1.mysecurecloudhost.com).
2. **Coolify** : créer l'application C4ISSE (dépôt `takatakca/c4isse`, branche `main`, Dockerfile) avec PostgreSQL
   (jamais MongoDB). Variables (noms seulement) : `DATABASE_URL`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`,
   `ADMIN_TOKEN` (24+ caractères), `APP_BASE_URL=https://c4isse.on2go.ca`, `CLOVER_APP_ID`, `CLOVER_CLIENT_ID`,
   `CLOVER_CLIENT_SECRET`, `CLOVER_WEBHOOK_AUTH`, `CLOVER_API_BASE` ; facultatif `FOODHUB_URL`,
   `FOODHUB_SUITE_SECRET`, `SUPPORT_URL`. Tâche planifiée : `curl -H "Authorization: Bearer $ADMIN_TOKEN"
   https://c4isse.on2go.ca/api/cron` toutes les 15 minutes (elle applique aussi la conservation Loi 25).
3. **Clover** : la fiche C4ISSE a été soumise le 2026-11-10 (courriels Clover, journal Drive du 2026-12-08) ; aucun
   avis de Clover depuis. Le portail n'a pas été revérifié (2FA). Quand Clover rend sa décision : URL du site,
   webhook `https://c4isse.on2go.ca/api/clover/webhook`, liens légaux `https://c4isse.on2go.ca/legal/confidentialite`
   et `/legal/privacy` (les pages existent maintenant), permission Customers R/W (déjà demandée) pour la recherche
   client Premium.
4. **Frais de service** (Premium) : le commerçant règle son frais de service dans Clover (Configuration → Frais de
   service) ; sans réglage, la vente passe et la réponse le signale (`warnings`).

**À valider par Matt / Pierre Lévesque (aucune valeur inventée) :**

- Offre nouveau client : `config/site.json` → `newCustomerOffer`. Les notes donnent l'essai gratuit de 30 jours
  (portail Clover, 2026-10-30) et **aucun montant de rabais** ; le pop-up affiche donc l'essai. Pour un rabais :
  remplir `discountCad` ou `discountPercent`, rien d'autre à changer.
- Adresse dédiée du responsable (Pierre Lévesque) : en attendant, le courriel de soutien avec l'objet « Vie privée ».
- Durées de conservation des inscriptions et des demandes (24 mois, `config/site.json` → `retention`).
- Lieu d'hébergement du serveur Coolify, à ajouter à la politique s'il est hors Québec.
- Courriels : aucun envoi automatique n'est branché. Si un avis au responsable est voulu, ce sera **SMTP seulement**
  (jamais Resend), avec les variables SMTP posées par Matt.

**Sécurité (à décider) :** `npm audit` signale `next@16.4.2` (sévérité modérée, 7 avis GHSA) ; le correctif est
`next@16.5.1`, hors de la plage actuelle. Les dépendances sont les mêmes dans les 9 apps de la suite : la mise à jour
se fait dans les 9 dépôts à la fois, sur le oui de Matt.

**Bureau Loi 25 du responsable** (après mise en ligne) :
`curl -H "Authorization: Bearer $ADMIN_TOKEN" https://c4isse.on2go.ca/api/site/privacy` (demandes ouvertes et nombre
d'inscriptions) · fermer une demande : `PATCH` `{ "reference": "L25-…", "note": "…" }` · effacer toutes les données
d'un commerçant après une demande vérifiée : `PATCH` `{ "purgeMerchant": "<identifiant Clover>" }`.
