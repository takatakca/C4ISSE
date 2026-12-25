# Reprise d’une commande de caisse

Ce brouillon change le contrat de `POST /api/register/orders`. Avant livraison, vérifier que chaque client prend en charge ce contrat, y compris après un arrêt brutal. Un ancien client sans `attemptId` recevra HTTP 400. Aucun paiement ne passe par cette route.

1. Générer un UUID v4 par ticket. Conserver durablement cet identifiant et les champs de la vente avant le premier envoi. Ne jamais écrire le NIP dans le journal. Le redemander au besoin.
2. Réutiliser le même `attemptId` avec les mêmes lignes, notes, options, rabais, frais et client. Ne jamais générer un nouvel identifiant pour contourner un échec ou une réponse perdue.
3. L’autorisation est vérifiée à chaque requête. Le serveur peut restituer un reçu existant avant de relire le menu. Une nouvelle commande exige la validation du panier, du forfait et du NIP applicable.
4. Pour une réponse fraîche, vérifier HTTP 200, `ok=true`, l’identifiant du ticket attendu, `replayed=false`, `reconciliationRequired=false`, une commande identifiée, aucun avertissement et un total entier confirmé. Zéro et un total inconnu sont distincts. La création de commande ne confirme jamais le règlement.
5. En cas de rejeu, conflit, réponse incomplète ou ambiguë, avertissement ou erreur de journal, bloquer l’encaissement automatique. Vérifier séparément la commande **et** les règlements dans Clover. Une réponse 503 peut contenir un identifiant de commande déjà créé. Conserver cet identifiant pour le rapprochement. Un refus avant création, comme un NIP requis, peut être corrigé sur le même ticket.

## Limites à valider avant livraison

Le journal utilise la clé marchand et tentative dans `app_kv`. Une réservation atomique précède la création. Elle reste bloquante même après une réponse perdue. Une empreinte SHA-256 du panier et un reçu minimal remplacent la conservation des champs bruts. Les données de commande et l’empreinte restent soumises à la validation de conservation. Aucune expiration automatique ajoutée. Une purge du marchand, une restauration antérieure ou un autre identifiant peuvent supprimer la protection. Après restauration, suspendre les reprises et rapprocher les tickets concernés.

Une seule réservation peut appeler le créateur de commande. Le transport commun peut encore réémettre une requête après HTTP 401 ou 429. Les tests simulent ces réponses. Faire confirmer les garanties du fournisseur et effectuer la recette sur terminal agréé avant activation. Aucun engagement de traitement unique de bout en bout. Le paiement SDK doit avoir son propre suivi durable.

Pour reproduire les simulations, exécuter `npm test -- tests/order-attempt.test.ts tests/checkout.test.ts`. Vérifier aussi avec plusieurs processus sur une base PostgreSQL isolée, puis après redémarrage et restauration. Comparer le reçu et le nombre de créations simulées.
