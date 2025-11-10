# Déploiement Frontend Web sur Vercel

## Vue d'ensemble

Le **dashboard pompiers Auxilium** est une application Next.js 16 qui sera hébergée sur Vercel.

**URL GitHub** : https://github.com/yvongate/auxilium

---

## Architecture finale

```
GitHub Repo: "auxilium" (monorepo)
├── backend/                  → Déployé sur Render
├── frontend_mobile/          → Build Android/iOS (EAS)
└── frontend_web/auxilium_web → Déployé sur Vercel ⬅️ CETTE PARTIE
```

---

## Fonctionnalités du dashboard

- 🗺️ **Carte Mapbox** : Carte interactive de Côte d'Ivoire avec signalements
- 🔥 **Urgences en temps réel** : Markers colorés par type (feu, médical, accident)
- 🎥 **Visioconférence WebRTC** : Appel vidéo avec citoyens
- 🔐 **Authentification** : Login pompiers (email: `pompier@casern.fr`, password: `password123`)
- 📊 **Suivi d'interventions** : Statuts, affectation, historique

---

## Prérequis

1. **Compte Vercel** : https://vercel.com/signup (gratuit)
2. **GitHub connecté** : Autoriser Vercel à accéder à ton repo `auxilium`

---

## Étapes de déploiement

### 1. Connexion à Vercel

1. Va sur : **https://vercel.com/new**
2. Clique sur **"Continue with GitHub"**
3. Autorise Vercel à accéder à ton compte GitHub

### 2. Importer le repository

1. Cherche **"auxilium"** dans la liste des repos
2. Clique sur **"Import"** à côté de `yvongate/auxilium`

### 3. Configurer le projet (IMPORTANT!)

Vercel va te demander la configuration :

#### a) **Root Directory** (très important!)

Par défaut, Vercel pointe vers la racine `/`. Tu dois changer ça :

- Clique sur **"Edit"** à côté de "Root Directory"
- Entre : `frontend_web/auxilium_web`
- Clique **"Continue"**

#### b) **Framework Preset**

Vercel devrait détecter automatiquement **"Next.js"**.

Si ce n'est pas le cas, sélectionne manuellement **"Next.js"**.

#### c) **Build Settings**

Vercel va automatiquement détecter :
- **Build Command** : `next build`
- **Output Directory** : `.next`
- **Install Command** : `npm install`

Ne change rien ici.

#### d) **Environment Variables** (variables d'environnement)

Tu dois ajouter **2 variables** :

1. Clique sur **"Environment Variables"**

2. Ajoute la première variable :
   - **Key** : `NEXT_PUBLIC_API_URL`
   - **Value** : `https://auxilium-backend.onrender.com`
   - Environnement : **Production, Preview, Development** (coche les 3)

3. Ajoute la deuxième variable :
   - **Key** : `NEXT_PUBLIC_WS_URL`
   - **Value** : `wss://auxilium-backend.onrender.com`
   - Environnement : **Production, Preview, Development** (coche les 3)

### 4. Déployer!

1. Clique sur **"Deploy"**
2. Attends 2-3 minutes pendant le build
3. Tu verras des logs de compilation :
   ```
   Building...
   Compiling...
   Collecting page data...
   Generating static pages...
   ```

### 5. Vérifier le déploiement

Une fois terminé, Vercel affichera :

✅ **Deployment Complete!**

Tu verras ton URL de production, par exemple :
```
https://auxilium-yvongate.vercel.app
```

---

## Tester l'application déployée

### Test 1 : Page d'accueil
```
https://auxilium-yvongate.vercel.app
```

Tu devrais voir une page d'accueil ou une redirection vers `/login`.

### Test 2 : Page de login
```
https://auxilium-yvongate.vercel.app/login
```

Connexion avec :
- **Email** : `pompier@casern.fr`
- **Mot de passe** : `password123`

### Test 3 : Dashboard
```
https://auxilium-yvongate.vercel.app/dashboard
```

Tu devrais voir :
- ✅ Carte Mapbox de Côte d'Ivoire
- ✅ Marqueurs d'urgence (exemples pour l'instant)
- ✅ Sidebar avec liste des signalements

### Test 4 : Connexion au backend

Ouvre la console du navigateur (F12) et vérifie :
- ❌ Pas d'erreur "Failed to fetch"
- ✅ Connexion à `https://auxilium-backend.onrender.com`

---

## Configuration automatique après déploiement

Vercel configure automatiquement :

1. **HTTPS** : Certificat SSL gratuit
2. **CDN Global** : Distribution mondiale ultra-rapide
3. **Auto-deploy** : Chaque `git push` sur `main` redéploie automatiquement
4. **Preview Deployments** : Chaque branche/PR a son URL de test

---

## Domaine personnalisé (optionnel)

Si tu veux un domaine personnalisé (ex: `dashboard.auxilium.ci`), dans Vercel :

1. Va dans **Settings** > **Domains**
2. Clique **"Add Domain"**
3. Entre ton domaine
4. Configure les DNS selon les instructions Vercel

---

## Troubleshooting

### Erreur : "Build Failed"

**Cause possible** : Root Directory mal configuré

**Solution** :
1. Va dans **Settings** > **General**
2. Vérifie que **Root Directory** = `frontend_web/auxilium_web`
3. Redéploie

### Erreur : "Page Not Found"

**Cause** : Routes Next.js mal configurées

**Solution** : Vérifie que le fichier `app/page.tsx` existe bien dans le repo.

### Erreur : "Failed to fetch backend"

**Cause 1** : Backend Render en veille (cold start)

**Solution** : Attends 30 secondes, recharge la page.

**Cause 2** : Variables d'environnement mal configurées

**Solution** :
1. Va dans **Settings** > **Environment Variables**
2. Vérifie que `NEXT_PUBLIC_API_URL` = `https://auxilium-backend.onrender.com`
3. Redéploie

### Carte Mapbox ne s'affiche pas

**Cause** : Token Mapbox invalide ou expiré

**Solution** :
1. Va sur https://account.mapbox.com/access-tokens/
2. Créé un nouveau token public
3. Mets-le à jour dans `frontend_web/auxilium_web/lib/mapbox.ts`
4. Commit + push

---

## Coûts Vercel

**Plan Hobby (gratuit)** :
- ✅ Déploiements illimités
- ✅ Bandwidth : 100 GB/mois
- ✅ Build time : 100h/mois
- ✅ Domaines personnalisés

Pour Auxilium avec 100 utilisateurs/jour : **GRATUIT** ✅

---

## Prochaines étapes

Après le déploiement Vercel :

1. **Intégration backend réel** : Remplacer les données mockées par l'API Render
2. **WebSocket en temps réel** : Notifications instantanées pour nouveaux signalements
3. **Test complet du flux** : Mobile app → Backend Render → Dashboard Vercel
4. **Performance optimization** : Caching, lazy loading
5. **Analytics** : Ajouter Google Analytics ou Vercel Analytics

---

## Support

Si tu rencontres des problèmes :

1. **Logs Vercel** : Vérifie les logs de build/runtime dans Vercel Dashboard
2. **Logs Backend** : Vérifie Render Dashboard pour les erreurs API
3. **Console navigateur** : F12 pour voir les erreurs frontend

---

**Date** : 2025-11-10
**Version** : 1.0
**URL Backend** : https://auxilium-backend.onrender.com
**URL Modal AI** : https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run
