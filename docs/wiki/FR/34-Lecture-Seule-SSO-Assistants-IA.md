# Lecture seule, connexion externe et assistants IA

## Membre en lecture seule
Dans **Administration → Membres**, le bouton œil passe un membre en lecture seule ; le bouton crayon lui rend ses droits. Votre mot de passe est redemandé.

Un lecteur voit la cave mais ne peut rien ajouter, modifier ni supprimer, et aucun prix ni valeur ne lui est envoyé. Il garde la main sur son compte (mot de passe, 2FA, langue). Ses liens de partage sont révoqués. Un administrateur ne peut pas être mis en lecture seule.

## Se connecter avec un compte externe (OpenID Connect)
Éteint par défaut. Déclarez un client chez votre fournisseur avec l'adresse de retour `<APP_URL>/api/auth/oidc/callback`, puis remplissez dans `.env` :

```
OIDC_ISSUER_URL=https://auth.example.org/application/o/glou/
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_PROVIDER_NAME=Authentik
```

L'adresse du fournisseur doit être en `https` en production. Redémarrez le conteneur `api`.

* Aucun compte n'est créé : invitez d'abord la personne, avec la même adresse e-mail que chez le fournisseur.
* La première fois, le compte est relié par l'adresse e-mail, que le fournisseur doit indiquer comme vérifiée. Ensuite, c'est l'identifiant du fournisseur qui sert.
* Un compte avec 2FA saisit son code, même sur un appareil de confiance.
* La connexion par mot de passe reste possible.

## Assistants IA
Éteint par défaut. Un administrateur l'active dans **Administration → Configuration système → Accès**. Chaque membre crée ensuite un jeton dans **Profil → Connecter votre assistant IA** (mot de passe, et code 2FA s'il est activé). Le jeton n'est montré qu'une fois. Il y en a un par membre ; changer ou réinitialiser le mot de passe, ou désactiver le compte, le révoque.

* MCP (HTTP « streamable ») : `<APP_URL>/api/mcp`, en-tête `Authorization: Bearer <jeton>`.
* HTTP simple : `POST <APP_URL>/api/assistant/v1/tools/<nom>`, décrit par `<APP_URL>/api/assistant/v1/openapi.json`.

L'assistant peut chercher bouteilles et caves, lire les statistiques, proposer quoi ouvrir, noter une bouteille bue, ajouter une bouteille, une note de dégustation ou un souhait. Il ne peut rien supprimer. Celui d'un lecteur ne fait que lire, sans les prix. Chaque appel est inscrit au journal d'audit.

> [!WARNING]
> Ce que l'assistant lit est transmis à l'exploitant de cet assistant. Ne donnez un jeton qu'à un service à qui vous confiez votre cave.
