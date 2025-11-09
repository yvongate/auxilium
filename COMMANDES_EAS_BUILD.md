# 🚀 Commandes pour créer un lien EAS Build

## 📋 Ce que tu vas obtenir

Un lien comme : `https://expo.dev/accounts/toncompte/projects/auxilium/builds/xxx`

Avec ce lien, tu pourras :
- ✅ Télécharger l'APK depuis n'importe où
- ✅ Partager le lien à d'autres personnes
- ✅ Voir l'historique de tous tes builds
- ✅ Build automatique dans le cloud (pas besoin d'Android Studio)

---

## 🔧 Étape 1 : Installer EAS CLI

Ouvre ton terminal Windows et tape :

```bash
npm install -g eas-cli
```

---

## 🔐 Étape 2 : Se connecter à Expo

```bash
npx expo login
```

Si tu n'as pas de compte Expo :
```bash
npx expo register
```

**Important** : Note ton username Expo, tu en auras besoin !

---

## 📂 Étape 3 : Aller dans le dossier de l'app

```bash
cd C:\Users\Yvon\Desktop\auxilium\frontend_mobile\auxilium_mobile
```

---

## ⚙️ Étape 4 : Configurer EAS Build

```bash
eas build:configure
```

Cette commande va :
- Créer `eas.json` (fichier de configuration)
- Te demander de créer un projet Expo si nécessaire
- Configurer les profils de build (development, preview, production)

**Choix à faire :**
- Platform : Choisis `Android` (on fera iOS plus tard si besoin)
- Project slug : Confirme ou change le nom (par défaut : `auxilium_mobile`)

---

## 🏗️ Étape 5 : Lancer le build Development

```bash
eas build --profile development --platform android
```

**Ce qui va se passer :**
1. Expo va uploader ton code dans le cloud
2. Le build va se lancer sur les serveurs Expo (10-20 minutes)
3. Tu recevras un lien de suivi du build
4. Une fois terminé, tu auras un lien de téléchargement de l'APK

**Exemple de sortie :**
```
✔ Build is queued! Track its progress at:
https://expo.dev/accounts/tonusername/projects/auxilium/builds/abc123def456

✔ Build finished
Download: https://expo.dev/accounts/tonusername/projects/auxilium/builds/abc123def456/download
```

---

## 📱 Étape 6 : Télécharger et installer l'APK

Une fois le build terminé, tu auras 2 liens :

**Lien 1 : Page du build**
```
https://expo.dev/accounts/tonusername/projects/auxilium/builds/abc123
```
- Voir les détails du build
- Logs de compilation
- Historique des builds

**Lien 2 : Téléchargement direct**
```
https://expo.dev/accounts/tonusername/projects/auxilium/builds/abc123/download
```
- Télécharge directement l'APK
- Partage ce lien à d'autres personnes

### Installation sur Android

1. Ouvre le lien de téléchargement sur ton téléphone Android
2. Télécharge l'APK
3. Installe-le (accepte "sources inconnues" si demandé)
4. Lance l'app !

---

## 📊 Vérifier les builds existants

Pour voir tous tes builds :
```bash
eas build:list
```

---

## ⚡ Commandes rapides récapitulatives

**Tout en une fois (copie-colle dans le terminal) :**

```bash
# 1. Installer EAS CLI (si pas déjà fait)
npm install -g eas-cli

# 2. Se connecter à Expo
npx expo login

# 3. Aller dans le dossier
cd C:\Users\Yvon\Desktop\auxilium\frontend_mobile\auxilium_mobile

# 4. Configurer EAS (première fois seulement)
eas build:configure

# 5. Lancer le build
eas build --profile development --platform android
```

---

## 🔍 Résolution de problèmes

### Erreur : "No project found"

```bash
# Créer un projet Expo
eas project:init
```

### Erreur : "Not logged in"

```bash
# Se connecter
npx expo login
```

### Erreur : "eas.json not found"

```bash
# Reconfigurer
eas build:configure
```

---

## 💡 Profils de build disponibles

Le fichier `eas.json` contient 3 profils :

### 1. Development (pour tester avec AsyncStorage)
```bash
eas build --profile development --platform android
```
- Inclut tous les modules natifs (AsyncStorage, etc.)
- Permet de tester sur un vrai téléphone
- APK debug (~80-100 MB)

### 2. Preview (pour tests avant production)
```bash
eas build --profile preview --platform android
```
- Version optimisée
- APK plus léger
- Pas de dev tools

### 3. Production (pour Google Play Store)
```bash
eas build --profile production --platform android
```
- Version finale ultra-optimisée
- APK signé pour le store
- Prêt pour publication

---

## 📦 Taille des APK

- **Development** : ~80-100 MB
- **Preview** : ~50-60 MB
- **Production** : ~40-50 MB

---

## ⏱️ Temps de build

- **Première fois** : 15-25 minutes (téléchargement des dépendances)
- **Builds suivants** : 8-12 minutes (cache activé)

---

## 🎯 Avantages d'EAS Build

✅ Pas besoin d'Android Studio
✅ Pas besoin de configurer Java/Gradle localement
✅ Build dans le cloud (serveurs puissants)
✅ Lien de téléchargement partageable
✅ Historique de tous les builds
✅ Support iOS également (si tu as un Mac)
✅ CI/CD intégré (auto-build sur git push)

---

## 📱 Après installation de l'APK

L'app aura exactement les mêmes fonctionnalités :
✅ AsyncStorage → Persistence de session
✅ Sign in with Apple (sur iOS)
✅ Android ID → Protection 85-90%
✅ Scan de carte d'identité
✅ Appel vidéo WebRTC
✅ Géolocalisation

---

## 🔗 Liens utiles

- Dashboard EAS : https://expo.dev/accounts/[ton-username]/projects
- Documentation : https://docs.expo.dev/build/introduction/
- Status des builds : https://status.expo.dev/

---

## 🚀 Commande finale à taper maintenant

```bash
cd C:\Users\Yvon\Desktop\auxilium\frontend_mobile\auxilium_mobile && npx expo login && eas build --profile development --platform android
```

Cette commande unique va :
1. Aller dans le dossier de l'app
2. Te connecter à Expo
3. Lancer le build Android dans le cloud
4. Te donner un lien de téléchargement

**C'est parti ! 🎉**
