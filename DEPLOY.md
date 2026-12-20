# DEPLOY — C4ISSE by TAKATAK (`VDV7XAH5TPB78`)

Clover a accusé réception de C4ISSE le 10 novembre 2026. La décision et la mise en ligne restent à vérifier. Voir la [liste de mise en production](#8-liste-de-mise-en-production-du-12-décembre-2026) pour les contrôles actuels. Les sections 1 à 4 conservent la liste de contrôle historique.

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

- [x] Soumission reçue par Clover le 10 novembre 2026. Attendre la décision avant toute action au portail.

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
5. Planifier une seule tâche Coolify toutes les 15 minutes selon le § 8.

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
   `FOODHUB_SUITE_SECRET`, `SUPPORT_URL`. La tâche planifiée du § 8 applique aussi la conservation des données du site.
3. **Clover** : la fiche C4ISSE a été soumise le 2026-11-10 (courriels Clover, journal Drive du 2026-12-08) ; aucun
   avis de Clover depuis. Le portail n'a pas été revérifié (2FA). Quand Clover rend sa décision : URL du site,
   webhook `https://c4isse.on2go.ca/api/clover/webhooks`, liens légaux `https://c4isse.on2go.ca/legal/confidentialite`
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

Le bureau affiche d’abord les 500 demandes ouvertes dont l’échéance est la plus proche et les 50 dernières demandes traitées, classées par date de réception. Si `openTruncated` vaut `true`, `openCount` indique combien de demandes ouvertes ont été lues. Traiter les premières et consulter de nouveau la file. Si `requestsIncomplete` vaut `true`, refaire la lecture et vérifier le décompte en base avant de conclure que la file est vide. Le compteur `signupCount` porte sur toutes les inscriptions. La liste nominative reste sur demande explicite et se limite à 10 000 entrées. Le champ `signupsTruncated` signale une liste partielle.

## 8. Liste de mise en production du 12 décembre 2026

Le 12 décembre, Google Public DNS (A, AAAA, CNAME) et Cloudflare (A) ont répondu NXDOMAIN pour `c4isse.on2go.ca`. Les huit pages et la route de santé ont renvoyé HTTP 503 via le proxy. L’application publique reste à vérifier. Cocher chaque étape avec la date, la version et une preuve dépourvue de données personnelles et de valeurs secrètes.

### Avant le déploiement

- [ ] **Matt** vérifie la décision de Clover pour l’application `VDV7XAH5TPB78`. L’accusé de réception du 10 novembre confirme la soumission. Picture Register reste un module de C4ISSE.
- [ ] **Matt et Pierre Lévesque** confirment le contact de confidentialité, les durées de conservation proposées de 24 mois et le lieu d’hébergement. Confirmer l’essai de 30 jours et les forfaits Base, Premium et VIP à 50, 100 et 150 CAD par mois.
- [ ] **Matt** décide de la mise à jour coordonnée de Next.js. Sur 16.4.2, le premier build local a quitté avec `SecurityFatalError`. La relance a réussi. La cible proposée par l’audit du 12 décembre est 16.5.1.
- [ ] **Matt** revoit la PR nº 6 et ses contrôles, puis décide de la fusion. Relever le SHA de `main` retenu. Le brouillon nº 5 modifie uniquement le journal. Vérifier à nouveau les conflits si la base change.
- [ ] **Opérateur** prépare PostgreSQL 16 privé sur Coolify, vérifie les sauvegardes et une restauration isolée. Identifier la version précédente à rétablir en cas d’échec ou, pour la première mise en service, garder l’accès marchand fermé jusqu’à validation.

### Installation et contrôle du serveur

- [ ] **Opérateur** crée la ressource Coolify depuis `takatakca/C4ISSE`, branche `main`, Dockerfile du dépôt, port interne 3000. Vérifier une construction propre sur Node 22 Alpine, les tests et le démarrage du serveur. Consigner le SHA et l’image produits.
- [ ] **Opérateur** vérifie les variables d’exécution du § 5.1 dans le gestionnaire sécurisé. Confirmer `DATABASE_URL`, `SESSION_SECRET` (32 caractères ou plus), `TOKEN_ENCRYPTION_KEY` (32 octets, conserver la clé existante), `ADMIN_TOKEN` (24 caractères ou plus), `APP_BASE_URL=https://c4isse.on2go.ca`, `CLOVER_APP_ID`, `CLOVER_CLIENT_ID`, `CLOVER_CLIENT_SECRET`, `CLOVER_API_BASE=https://api.clover.com` et les listes de marchands, dont le marchand protégé en lecture seule. Transmettre le SHA réellement construit dans `SOURCE_COMMIT`. Vérifier `CLOVER_WEBHOOK_AUTH` après validation du webhook. Les deux paramètres de la Suite restent facultatifs.
- [ ] **Responsable DNS** fait pointer le nom vers le frontal Coolify autorisé. Confirmer la résolution publique depuis deux résolveurs, le certificat valide pour ce nom et l’accès HTTPS. Vérifier que les redirections restent sur le domaine public.
- [ ] **Opérateur** vérifie `GET /api/health` sur le domaine. Exiger HTTP 200, `ok=true`, `app=c4isse`, `storage=ok`, `storageMode=postgres`, le SHA de production dans `commit` et, après configuration Clover, `missing=[]`. Ce dernier champ couvre uniquement la configuration Clover. Vérifier séparément la session, le chiffrement et la tâche planifiée.
- [ ] **Opérateur** configure une seule tâche Coolify dans le conteneur de l’application, toutes les 15 minutes (`*/15 * * * *`, fréquence du § 7). Utiliser Node 22, déjà présent dans l’image. Vérifier deux exécutions successives avec code de sortie 0, le résultat `sitePurged` et l’absence d’erreur des sous-tâches.

```sh
node -e '
  const token = process.env.ADMIN_TOKEN
  if (!token) process.exit(1)
  fetch("http://127.0.0.1:3000/api/cron", {
    headers: { Authorization: "Bearer " + token },
    redirect: "error"
  }).then(async response => {
    if (!response.ok) process.exit(1)
    const result = await response.json()
    if (!result.ok || !result.app?.sitePurged || result.suite?.error ||
        result.directory?.error || result.auditPurged?.error) process.exit(1)
    console.log("C4ISSE cron OK", result.app.sitePurged)
  }).catch(() => process.exit(1))
'
```

### Recette publique, Clover et comptoir

- [ ] Vérifier HTTP 200 et le contenu attendu des huit chemins ci-dessous. Sur mobile et ordinateur, essayer les trois langues, le retour au site après sélection et la bulle d’aide. Vérifier l’avis de témoins, le consentement, la persistance de l’inscription, son retrait et le traitement des demandes par le responsable avec des données autorisées.

| Chemins | Contenu attendu |
| --- | --- |
| `/`, `/es` | Accueil C4ISSE et accès Clover. Utiliser un navigateur FR pour le premier chemin, puis valider EN et la redirection ES. |
| `/vie-privee` | Formulaire de droits dans la langue choisie |
| `/legal/confidentialite`, `/legal/privacy`, `/es/privacidad` | Politiques FR, EN, ES et nom du responsable |
| `/legal/conditions`, `/legal/terms` | Conditions FR et EN |

- [ ] **Matt ou opérateur Clover** confirme le site, le mode OAuth `Code` et le retour `/api/clover/connect/callback`. Vérifier les droits pour commandes, inventaire, clients, employés et marchand. Vérifier aussi la lecture effective des paiements pour le rapport de journée et le tiroir, en plus du flux de règlement.
- [ ] Configurer `https://c4isse.on2go.ca/api/clover/webhooks` pour O, P, I et A. Valider le code dans le portail et le paramètre d’authentification sécurisé. Sur une installation autorisée, confirmer le retour connecté à `/app`, l’identité, le rôle, le forfait et la réception des événements attendus. Contrôler le traitement unique des doublons.
- [ ] **Matt et équipe comptoir** identifient le terminal et les périphériques. Construire et installer l’application Android de caisse sur le matériel agréé. Vérifier le panier et les modificateurs, les photos Premium, le client, le rabais, les frais et le NIP VIP. Valider le règlement autorisé, l’impression, le tiroir, le rapprochement du rapport du jour et l’écran client. Conserver les preuves expurgées. Clore uniquement après validation en production.

## 9. Reprise de la caisse — 20 décembre 2026

**Production non certifiée.** Le 20 décembre à 09 h 38 min 23 s HNE, la lecture de [la santé publique](https://c4isse.on2go.ca/api/health) a renvoyé HTTP 503 en 4,045 s depuis le point de contrôle. Le relais a signalé une erreur de connexion en amont. Aucun SHA applicatif n’a été reçu. Cette observation ne permet pas de conclure à une panne générale.

### Base de travail

- La [PR nº 7](https://github.com/takatakca/C4ISSE/pull/7) est fermée sans fusion directe. La [nº 8](https://github.com/takatakca/C4ISSE/pull/8) est fusionnée. La [nº 12](https://github.com/takatakca/C4ISSE/pull/12) a repris le travail de la nº 7 sur la base actualisée. Le commit de référence de `main` est `8dec1ca98118d724f90e5e7269a189aa4ecba36e`. Ne pas réappliquer les anciens brouillons.
- Le manifeste de cette révision indique Next.js 16.5.1. Cela ne prouve pas la version servie.
- Aucun workflow sous `.github/workflows/` sur cette base ou sur la tête initiale de la nº 5. Aucun statut ni contrôle distant publié sur ces deux SHA. Pour reproduire les contrôles dans une copie isolée sans configuration de production, exécuter `npm ci`, `npm run typecheck`, `npm test` et `npm run build`. Conserver séparément les résultats locaux et les preuves de CI.

### Prochain contrôle opérateur

1. Refaire la lecture publique depuis un accès indépendant et consigner l’heure, le statut et le temps de réponse. Si le 503 persiste, rapprocher les observations des journaux de routage et de disponibilité de l’origine.
2. En cas de réponse 200, vérifier l’identité C4ISSE, la disponibilité PostgreSQL et le SHA exact de la révision attendue. Suspendre la certification si la révision est absente ou différente.
3. Reprendre les validations non cochées de la section 8 avec Matt. Les preuves de sauvegarde et de restauration, les autorisations Clover et les essais physiques demeurent distincts du contrôle HTTP.

### Archive du 13 décembre 2026

Les indications suivantes reflètent la situation du 13 décembre. Les décisions sur les PR et la version Next.js indiquées dans cette archive sont remplacées par la base de travail ci-dessus.

- **Source GitHub** : `main` reste à `a111fbde67a4c3895dbc6e6382dea3a5140e5b62`. La PR nº 6 est fusionnée. La PR nº 7 (`459c08cfffb2f370b3774a3f2387b62f3c271711`) est ouverte en brouillon sur `main`; la PR nº 8 (`c09dc49375ff4caa525da17aa76113da060b7ac3`) est ouverte en brouillon sur la nº 7. Examiner la nº 7 en premier; après son intégration autorisée, contrôler la base de la nº 8 et rejouer ses tests.
- **CI distant** : aucun dossier `.github/workflows` n'est présent dans le dépôt au contrôle; les requêtes Actions récentes sont vides et les deux têtes ne publient aucun check-run ni statut de commit. Les résultats locaux documentés dans le journal Drive sont 133/133 tests sur la combinaison nº 7 + nº 8, TypeScript et builds locaux réussis. Ils ne remplacent pas une CI distante ni une recette de production.
- **Contrôle public du 13 décembre** : la résolution DNS de `c4isse.on2go.ca` a échoué depuis l'environnement de vérification (curl code 6, hôte introuvable); la lecture HTTPS n'a donc pas atteint l'origine. Le relevé Drive précédent, à 00 h 07 HNE, consigne NXDOMAIN chez Google Public DNS et Cloudflare, puis HTTP 503 Envoy sur les huit pages et `/api/health`. Ne pas présenter ces anciens 503 comme un résultat HTTP actuel. L'origine, le certificat, l'image et le SHA servi demeurent inconnus.
- **Clover** : l'accusé de réception du 10 novembre est documenté; l'approbation et les permissions restent à confirmer dans le portail propriétaire. Les pages publiques TAKATAK consultées indiquent encore « Coming to Clover App Market » dans leur dernier contenu indexé. Aucune action de portail ni soumission n'a été effectuée ici.
- **Concurrence** : l'application native « Register by Clover » est l'alternative immédiate dans le même écosystème; la fiche publique la décrit comme gratuite et centrale pour commandes et paiements. C4ISSE doit se différencier par le registre illustré/Picture Register, le rapport journalier, le tiroir VIP et son rôle d'extension du registre Clover, non de remplacement.
- **Portes restantes** : décision de Matt sur les PR nº 7 et nº 8 et sur la mise à niveau coordonnée Next.js 16.5.1 des neuf applications; accès autorisé et configuration de la ressource Coolify; DNS et certificat; variables sécurisées et PostgreSQL privé avec sauvegarde/restauration; deux exécutions cron consécutives; décision Clover, OAuth, webhooks et permissions; validation de l'offre, de la confidentialité et de l'hébergement; application Android et acceptation sur les terminaux physiques.
- **Limites de cette reprise** : aucune fusion sur `main`, livraison, modification DNS, connexion Coolify, lecture ou saisie de secrets, code Clover, transaction réelle, réinitialisation, déconnexion, achat ou courriel/envoi externe. Seules les notes de suivi sont mises à jour.
