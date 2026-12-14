# C4ISSE — Finalisation : Loi 25, site public, caisse Premium/VIP — 2026-12-09

Signé : **Taktak** (Claude Opus 5.5 @ claude.ai). Branche `claude/c4isse-finalisation-loi25`. Miroir Drive : dossier `c4isse`.

## AVANT — sources relues

- GitHub : `AGENTS.md`, `WORKLOG.md`, `README.md`, `DEPLOY.md`, PR ouverte #5 (brouillon ChatGPT, audit de relève, docs
  seulement — non touchée), `main` = `e6be8ef` (PR #4). Aucune autre branche ni PR depuis le 2026-12-06.
- Drive : « 2026-10-30 02-48 — Clover C4ISSE — fiche brouillon complétée » (forfaits 50/100/150 $, **essai gratuit
  30 jours**, support canonique) ; NOTEPAD et fiche technique Clover (2026-11-05) ; « Intégrations — mise à jour au
  2026-12-05 » ; journal du 2026-12-07 (directive Loi 25 et directives des sites de Matt, 2026-12-06) ; journaux des
  2026-12-08 et 2026-12-09 (soumissions App Market du 2026-11-10, dont C4ISSE ; 0 avis Clover depuis).
- Règles : aucun achat ; aucun envoi externe sans le oui de Matt par item ; LIVE seulement ; aucun WordPress ;
  MongoDB interdit (PostgreSQL sur Coolify seulement) ; courriel SMTP seulement ; travailler par-dessus l'existant.

## FAIT ET VÉRIFIÉ

| Point | Preuve |
| --- | --- |
| Caisse Premium : client par téléphone (tous formats), ajout de client (marketing désactivé) | `lib/domain/checkout.ts`, `app/api/register/customers` ; tests `tests/checkout.test.ts` |
| Caisse Premium : rabais $ ou %, frais de service Clover, client attaché à la commande | `createRegisterOrder` ; une vente sans extra garde l'ancien chemin (`createCloverOrder`) |
| Caisse VIP : NIP gérant (haché scrypt, limite de rabais, 5 essais → 15 min, journalisé) | `app/api/register/manager`, écran Caisse › NIP gérant ; test : le NIP n'apparaît jamais au journal |
| Choix FR · EN · ES toujours visible, langue du navigateur, choix mémorisé | `components/SiteChrome.tsx`, `app/api/site/lang` ; captures desktop + mobile |
| Espagnol pour l'essentiel | `/es` (présentation, forfaits, installation), `/es/privacidad`, `/vie-privee` en ES |
| Pop-up d'inscription, offre **des notes seulement** | `config/site.json` : essai 30 jours, `discountCad`/`discountPercent` = vides ; jamais réaffiché après inscription ; jamais à un commerçant connecté |
| Bulle d'aide discrète, bas à droite, jamais sur un bouton | test de chevauchement automatisé : 0 bouton ou lien recouvert (desktop 1280×800, mobile 390×844, page ES) |
| Loi 25 : politique FR/EN/ES, responsable Pierre Lévesque, conditions FR/EN | `docs/legal/*` ; pages servies 200 en local |
| Loi 25 : témoins essentiels seulement, rien ne se charge sans consentement | aucun outil de suivi dans le code ; avis de témoins avec choix modifiable (bulle › « Mes choix de témoins ») |
| Loi 25 : consentement explicite, finalité déclarée | case jamais cochée d'avance ; texte du consentement et date gardés |
| Loi 25 : droits fonctionnels | `/vie-privee` → `POST /api/site/privacy` : retrait = inscription supprimée tout de suite ; accès / rectification / suppression = référence + échéance 30 jours ; bureau du responsable (`ADMIN_TOKEN`) ; effacement complet d'un commerçant sur demande vérifiée |
| Conservation | `/api/cron` → `hooks.tick` → `purgeSiteData` (24 mois) |
| PostgreSQL seulement | même magasin du kit (PostgreSQL en production, mémoire en test) ; aucune autre base |
| Vérifications | `npm run typecheck` OK · `npm test` **88/88** (19 nouveaux) · `npm run build` OK · serveur construit lancé en local : `/`, `/es`, `/es/privacidad`, `/vie-privee`, `/legal/confidentialite`, `/legal/privacy`, `/legal/conditions`, `/legal/terms` = 200 ; inscription sans consentement refusée, avec consentement acceptée, retrait immédiat |

## RESTE — avec la raison

1. **LIVE impossible par un agent** : `c4isse.on2go.ca` = NXDOMAIN (dns.google, 2026-12-05, revérifié le
   2026-12-09) ; Coolify demande la connexion du propriétaire ; portail Clover derrière le 2FA. Étapes exactes :
   `DEPLOY.md` § 7.
2. **Décision Clover** sur la fiche soumise le 2026-11-10 (aucun avis reçu).
3. **Offre nouveau client** : aucun montant de rabais dans les notes → seul l'essai de 30 jours est affiché. Matt fixe
   un montant s'il en veut un (`config/site.json`).
4. **À confirmer** : adresse dédiée de Pierre Lévesque, lieu d'hébergement, durées de conservation (24 mois).
5. **Sécurité** : `next@16.4.2` signalé par `npm audit` (modéré) ; correctif `16.5.1` à faire dans les 9 dépôts de la
   suite, sur le oui de Matt.
6. **Kit commun** : le choix FR/EN/ES, l'avis de témoins, le pop-up et la bulle sont propres à C4ISSE
   (`app/template.tsx`, `components/SiteChrome.tsx`, fichiers hors kit). Pour les 8 autres apps de la suite, les
   porter tels quels ou les verser au kit commun dans les 9 dépôts à la fois.
7. **Application Android de comptoir** (SDK Clover) : hors de ce conteneur (Android Studio).

## Aucun geste externe

Aucun achat, aucun déploiement, aucun DNS, aucun envoi à un client ou fournisseur, aucune modification du portail
Clover. Les seuls envois : la PR GitHub, cette note (GitHub + Drive) et le courriel « TERMINÉ — C4ISSE » demandé par
Taktak à takatak@muse.ai.
