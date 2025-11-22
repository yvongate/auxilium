# 🗺️ Configuration Google Places API

## Pourquoi Google Places API ?

Le système de géolocalisation utilise un **système HYBRIDE** :
1. **OpenStreetMap (OSM)** - GRATUIT (essayé en premier)
2. **Google Places API** - PAYANT (fallback si OSM ne trouve rien)

En Côte d'Ivoire, OSM a une couverture limitée en POI (Points d'Intérêt) en dehors du centre-ville. Google Places comble cette lacune.

---

## 📊 Coûts Google Places API

| Usage mensuel | Coût |
|--------------|------|
| 0-200 requêtes | **GRATUIT** ✅ |
| 201-1000 requêtes | 0.032$/requête (~25$) |
| 1001-100k requêtes | 0.032$/requête |

**Exemple** :
- 100 urgences/mois = **100% GRATUIT** (uniquement les urgences en périphérie utilisent Google)
- 500 urgences/mois ≈ 300 appels Google = **~9.60$**
- 1000 urgences/mois ≈ 600 appels Google = **~19.20$**

---

## 🚀 Étapes pour obtenir la clé API

### 1️⃣ Créer un projet Google Cloud

1. Aller sur https://console.cloud.google.com
2. Se connecter avec compte Google
3. Cliquer sur **"Sélectionner un projet"** → **"Nouveau projet"**
4. Nom du projet : `Auxilium` (ou autre)
5. Cliquer **"Créer"**

---

### 2️⃣ Activer l'API Places

1. Dans la console, aller dans **"API et services"** → **"Bibliothèque"**
2. Rechercher **"Places API (New)"** (PAS "Places API" legacy)
3. Cliquer sur **"Places API (New)"**
4. Cliquer **"Activer"**

> ⚠️ **IMPORTANT** : Utilisez "Places API (New)" et non l'ancienne version

---

### 3️⃣ Créer la clé API

1. Aller dans **"API et services"** → **"Identifiants"**
2. Cliquer **"Créer des identifiants"** → **"Clé API"**
3. Une clé sera générée : `AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX`
4. **Copier cette clé** (vous en aurez besoin)

---

### 4️⃣ Sécuriser la clé API (IMPORTANT !)

1. Cliquer sur la clé nouvellement créée pour la modifier
2. Dans **"Restrictions de l'API"** :
   - Sélectionner **"Limiter la clé"**
   - Cocher uniquement **"Places API (New)"**
3. Dans **"Restrictions d'application"** (optionnel mais recommandé) :
   - Sélectionner **"Adresses IP"**
   - Ajouter l'IP de votre serveur backend Render
4. Cliquer **"Enregistrer"**

> 🔒 **Sécurité** : Limitez toujours les clés API pour éviter les abus

---

### 5️⃣ Configurer le compte de facturation

1. Aller dans **"Facturation"** dans la console Google Cloud
2. Créer un compte de facturation
3. Ajouter une carte bancaire (obligatoire même pour l'usage gratuit)
4. **Configurer des alertes budgétaires** :
   - Budget mensuel : 50$ (ou selon vos besoins)
   - Alerte à 50%, 90%, 100%

> 💳 **Note** : Une carte est requise mais vous ne serez facturé que si vous dépassez 200 requêtes/mois

---

### 6️⃣ Ajouter la clé dans Auxilium

#### Option A : Backend local

1. Copier `backend/.env.example` → `backend/config.env`
2. Modifier `config.env` :
   ```bash
   GOOGLE_PLACES_API_KEY=AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
   ```

#### Option B : Backend Render (production)

1. Aller sur votre dashboard Render
2. Sélectionner votre service backend
3. Aller dans **"Environment"**
4. Ajouter variable :
   - **Clé** : `GOOGLE_PLACES_API_KEY`
   - **Valeur** : `AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX`
5. Cliquer **"Save Changes"**
6. Render redémarrera automatiquement

---

## ✅ Vérifier que ça fonctionne

Une fois la clé configurée, tester avec :

```bash
cd backend
python geocoding_service.py
```

Si la clé fonctionne, vous verrez :
```
✅ Google Places API retourné X POI
```

Si la clé est invalide :
```
❌ Erreur Google Places API: REQUEST_DENIED
```

---

## 🔍 Monitoring de l'usage

Pour suivre votre consommation :

1. Aller sur https://console.cloud.google.com
2. **"API et services"** → **"Tableau de bord"**
3. Sélectionner **"Places API (New)"**
4. Voir le graphique d'utilisation quotidienne

---

## 💡 Optimisation des coûts

Le système est déjà optimisé :
- ✅ OSM essayé EN PREMIER (gratuit)
- ✅ Google utilisé UNIQUEMENT si OSM échoue
- ✅ Rayon de recherche limité à 500m
- ✅ Résultats limités à 10 POI max

**Résultat** : ~60-70% des urgences utilisent OSM (gratuit), seulement 30-40% utilisent Google.

---

## ❓ FAQ

### Est-ce obligatoire d'avoir une clé Google Places ?

**Non**. Le système fonctionne sans :
- OSM sera toujours utilisé
- En cas d'échec, l'adresse de base sera affichée (ville, quartier)
- Pas de POI si OSM n'en trouve pas

### Puis-je utiliser une autre API ?

Oui, mais Google Places a la meilleure couverture pour la Côte d'Ivoire. Alternatives :
- Mapbox Geocoding (100k req/mois gratuits, mais moins de POI en Afrique)
- Here Maps (1000 req/jour gratuits)

### Comment désactiver Google Places ?

Simplement ne pas définir `GOOGLE_PLACES_API_KEY` dans les variables d'environnement. Le système utilisera uniquement OSM.

---

## 📞 Support

Questions ? Ouvrir une issue sur GitHub ou contacter l'équipe technique.
