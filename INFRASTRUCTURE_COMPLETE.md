# Infrastructure Auxilium - État Complet

Date : 2025-11-10
Statut : **PRÊT POUR PRODUCTION** ✅

---

## 📊 Architecture Déployée

### 1. Backend API ✅ PRODUCTION
- **Hébergement** : Render
- **URL** : https://auxilium-backend.onrender.com
- **Stack** : FastAPI + Python 3.9
- **Base de données** : Supabase PostgreSQL
- **Stockage fichiers** : Supabase Storage
- **Déploiement** : Automatique depuis GitHub (`main` branch)

**Endpoints principaux :**
- `/auth/login` - Authentification pompiers
- `/firefighters/register` - Inscription pompiers
- `/emergency-sessions` - Sessions d'urgence
- `/ws/signaling/*` - WebRTC signaling

### 2. Base de Données ✅ PRODUCTION
- **Provider** : Supabase
- **Type** : PostgreSQL
- **Storage** : Photos + Audio (Supabase Storage)
- **Connexion** : Via variable `DATABASE_URL` (Render)

**Tables principales :**
- `users` - Utilisateurs app mobile
- `firefighters` - Pompiers (dashboard web)
- `emergency_sessions` - Sessions d'urgence
- `banned_devices` - Dispositifs bannis

### 3. Intelligence Artificielle ✅ PRODUCTION
- **Hébergement** : Modal
- **URL** : https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run
- **Services** :
  - **Whisper** (small) - Transcription audio français
  - **Qwen2-VL-2B** - Analyse d'urgence vision+texte
- **GPU** : NVIDIA T4
- **Déploiement** : Via GitHub Codespaces

**Endpoints :**
- `GET /` - Health check
- `POST /transcribe` - Transcription audio
- `POST /analyze` - Analyse d'urgence

**Coût estimé :** ~6-18$/mois (selon usage)

### 4. Frontend Web (Dashboard Pompiers) ✅ PRODUCTION
- **Hébergement** : Vercel
- **URL** : https://auxilium-gilt.vercel.app
- **Stack** : Next.js 16 + React 19 + TypeScript
- **Carte** : Mapbox GL JS
- **Déploiement** : Automatique depuis GitHub (`main` branch)

**Pages :**
- `/login` - Connexion pompiers
- `/dashboard` - Carte d'urgences en temps réel
- `/test-video/[sessionId]` - Visioconférence WebRTC

**Credentials de test :**
- Email : `pompier@casern.fr`
- Password : `password123`

### 5. Frontend Mobile (App Citoyens) ⚠️ EN DÉVELOPPEMENT
- **Framework** : React Native + Expo
- **Configuration** : ✅ Pointe vers production Render
- **EAS Project ID** : `137a1724-0b86-4447-b8b4-d5716ab7a1dd`
- **Status** : Développement local (Expo Go)

**Prochaine étape : Build & Distribution**

---

## 🔄 Flux d'Urgence Complet (Production)

```
1. Citoyen appuie sur SOS (App Mobile)
   └─> Photo + Audio enregistrés

2. Upload vers Supabase Storage
   └─> URLs stockées

3. Transcription Audio (Modal Whisper)
   └─> Audio URL → Texte français (2-5s)

4. Analyse IA (Modal Qwen2-VL)
   └─> Photo + Transcription → Classification urgence (3-5s)

5. Stockage en DB (Supabase)
   └─> Session d'urgence créée

6. Notification Temps Réel
   └─> Dashboard pompiers (Vercel) mis à jour

7. Visioconférence WebRTC
   └─> Citoyen ↔ Pompier (peer-to-peer)
```

**Temps total traitement IA : 5-10 secondes**

---

## 🔐 Variables d'Environnement

### Backend (Render)
```env
DATABASE_URL=postgresql://...supabase.co...
SUPABASE_URL=https://...supabase.co
SUPABASE_KEY=eyJ...
AI_SERVER_URL=https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run
SECRET_KEY=your-secret-key-here
```

### Frontend Web (Vercel)
```env
NEXT_PUBLIC_API_URL=https://auxilium-backend.onrender.com
NEXT_PUBLIC_WS_URL=wss://auxilium-backend.onrender.com
```

### Frontend Mobile (Expo)
Aucune variable nécessaire - URLs hardcodées en production :
- `https://auxilium-backend.onrender.com` (HTTP)
- `wss://auxilium-backend.onrender.com` (WebSocket)

---

## 📦 Ce qui est déployé

✅ **Backend API** - Render (auto-deploy depuis GitHub)
✅ **Base de données** - Supabase (hébergé)
✅ **Stockage fichiers** - Supabase Storage
✅ **IA Whisper + Vision** - Modal (déployé via Codespaces)
✅ **Dashboard pompiers** - Vercel (auto-deploy depuis GitHub)

---

## ⏳ Ce qui reste à faire

### Option 1 : Distribution Interne (Recommandé pour tests)

**Build APK Android (EAS Build) :**

```bash
cd frontend_mobile/auxilium_mobile

# Build APK pour Android
eas build --platform android --profile preview

# Une fois le build terminé, télécharge l'APK
# Installe-le directement sur ton téléphone Android
```

**Avantages :**
- Rapide (30-40 minutes)
- Gratuit
- Pas besoin de comptes développeur
- Idéal pour tests internes

**Distribution :**
- Envoie l'APK par email/Drive
- Installe directement sur Android (autoriser sources inconnues)

---

### Option 2 : Publication Stores (Pour production publique)

**Google Play Store (Android) :**
1. Créer un compte Google Play Developer ($25 one-time)
2. Build production : `eas build --platform android --profile production`
3. Submit : `eas submit --platform android`
4. Review Google : 1-3 jours

**Apple App Store (iOS) :**
1. Compte Apple Developer ($99/an)
2. Build production : `eas build --platform ios --profile production`
3. Submit : `eas submit --platform ios`
4. Review Apple : 1-7 jours

---

## 💰 Coûts Mensuels Totaux

| Service | Plan | Coût |
|---------|------|------|
| **Render** (Backend) | Free | $0 |
| **Supabase** (DB + Storage) | Free | $0 |
| **Modal** (IA) | Pay-as-you-go | $6-18/mois |
| **Vercel** (Frontend Web) | Hobby | $0 |
| **Total** | | **$6-18/mois** |

**Note :** Les plans gratuits ont des limites :
- Render : 750h/mois (suffisant si 1 instance)
- Supabase : 500 MB storage, 2 GB transfert/mois
- Vercel : 100 GB bandwidth/mois

Pour 100 urgences/mois : Largement suffisant ✅

---

## 🧪 Tests de Production

### Test Backend
```bash
curl https://auxilium-backend.onrender.com/
```
Résultat attendu : `{"message":"Auxilium API"}`

### Test IA Modal
```bash
curl https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run/
```
Résultat attendu :
```json
{
  "status": "online",
  "services": {
    "vision_ai": "Qwen2-VL-2B-Instruct",
    "transcription": "Whisper (small)"
  }
}
```

### Test Frontend Web
Ouvrir : https://auxilium-gilt.vercel.app/login
Login : `pompier@casern.fr` / `password123`

### Test App Mobile
```bash
cd frontend_mobile/auxilium_mobile
npx expo start
```
Scanner QR code avec Expo Go

---

## 🚀 Déploiement Continu

**Workflow actuel :**

1. Modification du code en local
2. `git add .` + `git commit -m "message"`
3. `git push origin main`
4. **Auto-deploy :**
   - Backend → Render (2-3 min)
   - Frontend Web → Vercel (1-2 min)
   - IA → Manual redeploy sur Modal si changement

---

## 🔧 Maintenance

**Logs Backend (Render) :**
- Dashboard : https://dashboard.render.com
- Logs en temps réel disponibles

**Logs IA (Modal) :**
- Dashboard : https://modal.com/apps
- Logs de chaque invocation

**Logs Frontend (Vercel) :**
- Dashboard : https://vercel.com/dashboard
- Analytics + Error tracking

**Database (Supabase) :**
- Dashboard : https://supabase.com/dashboard
- SQL Editor + Table Editor

---

## 📞 Support

**Documentation déploiements :**
- Backend Render : `DEPLOIEMENT_RENDER.md`
- IA Modal : `DEPLOIEMENT_MODAL_WHISPER.md`
- Frontend Vercel : `DEPLOIEMENT_VERCEL_WEB.md`

**Repos GitHub :**
- Main : https://github.com/yvongate/auxilium (privé)

---

## ✅ Checklist Finale

- [x] Backend API déployé et fonctionnel
- [x] Base de données Supabase configurée
- [x] Stockage fichiers Supabase actif
- [x] IA Whisper + Vision déployée sur Modal
- [x] Dashboard pompiers déployé sur Vercel
- [x] CORS configuré pour Vercel
- [x] Pompier de test créé
- [x] Login dashboard fonctionnel
- [x] App mobile pointe vers production
- [ ] App mobile buildée pour Android/iOS
- [ ] Distribution app mobile (interne ou stores)

---

**Statut Général : PRÊT POUR TESTS DE PRODUCTION** ✅

Tous les services backend sont opérationnels.
L'app mobile fonctionne en dev et pointe vers production.
Il ne reste qu'à builder l'app mobile pour distribution.
