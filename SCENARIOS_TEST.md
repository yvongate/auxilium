# 📋 SCÉNARIOS DE TEST COMPLETS - AUXILIUM

**Date**: 2025-11-17
**Objectif**: Tester tous les flux de A à Z et identifier/corriger tous les problèmes

---

## 📱 PARTIE 1: APPLICATION MOBILE (UTILISATEUR)

### **Scénario 1: Premier utilisateur iOS - Flux complet**

#### **Étapes**:
1. Utilisateur télécharge l'app
2. Ouvre l'app → Écran Onboarding
3. Swipe à travers les 3 slides d'onboarding
4. Appuie sur "Continuer avec Apple"
5. S'authentifie avec Apple Sign In
6. → Navigation vers UserInfoScreen
7. Remplit nom complet (validation ≥3 caractères)
8. Remplit âge (validation 18-120)
9. Remplit téléphone (validation 10 chiffres)
10. Appuie sur "Continuer"
11. → Navigation vers EmergencyScreen
12. Appuie sur bouton SOS
13. Confirme l'urgence
14. Prend une photo avec la caméra
15. Valide la photo
16. Enregistre audio (30s max)
17. Arrête l'audio et envoie
18. IA analyse (urgence_pompiers = true)
19. → État "En attente du pompier"
20. Pompier rejoint via dashboard web
21. → Navigation automatique vers VideoCallScreen
22. Appel vidéo établi (WebRTC)
23. Chat disponible pendant l'appel
24. Pompier clôture l'intervention
25. → Retour à EmergencyScreen (état réinitialisé)

#### **✅ Points à vérifier**:
- [ ] Permission caméra demandée et gérée
- [ ] Permission micro demandée et gérée
- [ ] Permission localisation demandée et gérée
- [ ] Loading state pendant l'authentification Apple
- [ ] Validation en temps réel sur UserInfoScreen
- [ ] Progress bar fonctionne (X/3 champs)
- [ ] Bouton désactivé si formulaire invalide
- [ ] Photo preview s'affiche correctement
- [ ] Timer audio fonctionne (compte à rebours)
- [ ] Arrêt automatique à 30s
- [ ] Loading pendant analyse IA
- [ ] Connexion Internet vérifiée avant envoi
- [ ] WebSocket se connecte correctement
- [ ] Navigation automatique quand pompier rejoint
- [ ] Streams vidéo s'affichent (local + remote)
- [ ] Contrôles audio/vidéo fonctionnent
- [ ] Chat se synchronise en temps réel
- [ ] Notification quand pompier ferme l'appel
- [ ] Nettoyage complet après clôture

#### **❌ Problèmes identifiés**:
1. **CRITIQUE**: `setIsEmergencyActive` appelé ligne 195 d'EmergencyScreen.tsx mais fonction non définie (flowStep devrait être utilisé)
2. **UX**: Pas de message si permissions caméra/micro/localisation refusées
3. **UX**: Pas de retry automatique si WebSocket échoue
4. **UX**: Pas d'indication de qualité réseau pendant l'appel

---

### **Scénario 2: Premier utilisateur Android - Flux complet**

#### **Étapes**:
1-11. Identique à iOS sauf: Bouton "Commencer" au lieu d'"Apple Sign In"
12-25. Identique à iOS

#### **✅ Points à vérifier**:
- [ ] Device ID récupéré correctement
- [ ] Compte créé automatiquement avec device_id
- [ ] Tout le reste identique à iOS

#### **❌ Problèmes identifiés**:
- Aucun problème spécifique Android identifié

---

### **Scénario 3: Utilisateur existant - Réouverture app**

#### **Étapes**:
1. Utilisateur a déjà un compte (données dans AsyncStorage)
2. Ferme complètement l'app
3. Rouvre l'app
4. AuthContext.loadUser() vérifie le statut via API
5. Si non banni: charge utilisateur et → EmergencyScreen
6. Si session d'urgence en attente: reconnexion automatique

#### **✅ Points à vérifier**:
- [ ] Utilisateur chargé depuis AsyncStorage
- [ ] API vérifie statut (non banni)
- [ ] Pas de flash d'onboarding
- [ ] Navigation directe vers EmergencyScreen
- [ ] Session persistante détectée et reconnectée

#### **❌ Problèmes identifiés**:
1. **MOYEN**: Pendant le chargement, écran blanc sans loading indicator
2. **BAS**: Pas de timeout si l'API ne répond pas

---

### **Scénario 4: Utilisateur banni - Tentative reconnexion**

#### **Étapes**:
1. Utilisateur banni désinstalle l'app
2. Réinstalle l'app
3. Tente de se connecter (iOS: Apple Sign In, Android: auto)
4. → API retourne 403
5. → Alert "Compte banni" affiché
6. → Bloqué sur onboarding

#### **✅ Points à vérifier**:
- [x] Ban détecté via apple_user_id (iOS)
- [x] Ban détecté via device_id (Android)
- [x] Message clair affiché
- [x] Impossible de créer urgence même si contournement

---

### **Scénario 5: Mode hors-ligne - Pas d'Internet**

#### **Étapes**:
1. Utilisateur ouvre l'app en mode avion
2. AuthContext tente de charger utilisateur
3. → Erreur réseau, fallback sur AsyncStorage
4. Utilisateur voit EmergencyScreen
5. Banner rouge "⚠️ Pas de connexion"
6. Utilisateur tente de créer urgence
7. → Bloqué avant l'analyse IA avec message clair

#### **✅ Points à vérifier**:
- [x] Banner offline affiché
- [x] Mode offline charge depuis AsyncStorage
- [x] Vérification connexion avant envoi urgence
- [x] Message explicite si pas de connexion

#### **❌ Problèmes identifiés**:
1. **CRITIQUE**: Si utilisateur prend photo/audio hors-ligne, perd ses données quand il découvre qu'il faut Internet
2. **UX**: Devrait vérifier connexion AVANT de prendre photo

---

### **Scénario 6: Perte de connexion pendant urgence**

#### **Étapes**:
1. Utilisateur crée urgence (photo + audio)
2. Pendant l'envoi, perd la connexion
3. → Fetch timeout
4. → Message d'erreur affiché
5. Utilisateur réactive la connexion
6. → Devrait pouvoir réessayer

#### **✅ Points à vérifier**:
- [ ] Timeout géré (actuellement non défini)
- [ ] Message clair affiché
- [ ] Possibilité de retry

#### **❌ Problèmes identifiés**:
1. **CRITIQUE**: Photo et audio perdus après erreur, doit tout refaire
2. **MOYEN**: Pas de timeout sur le fetch
3. **UX**: Devrait sauvegarder photo/audio et permettre retry

---

### **Scénario 7: Timeout pompier (5 minutes)**

#### **Étapes**:
1. Utilisateur crée urgence validée
2. Aucun pompier disponible pendant 5 minutes
3. → Backend auto-annule après 5 min
4. → WebSocket envoie 'emergency_cancelled'
5. → Alert affiché "Aucun pompier disponible"
6. → Utilisateur peut réessayer

#### **✅ Points à vérifier**:
- [x] Événement 'emergency_cancelled' écouté
- [x] Alert avec boutons "RÉESSAYER" et "Appeler 180"
- [x] WebSocket déconnecté proprement
- [x] Session nettoyée

---

### **Scénario 8: Utilisateur annule pendant attente**

#### **Étapes**:
1. Utilisateur crée urgence
2. En attente du pompier
3. Appuie sur bouton "Annuler"
4. → API /cancel appelée
5. → Session annulée côté backend
6. → WebSocket déconnecté
7. → Retour à l'état initial

#### **✅ Points à vérifier**:
- [x] Bouton "Annuler" visible
- [x] API cancel appelée
- [x] Nettoyage complet (session, WebSocket, états)
- [x] Message confirmation

---

### **Scénario 9: App tuée pendant attente pompier**

#### **Étapes**:
1. Utilisateur crée urgence
2. En attente du pompier
3. Session sauvegardée dans AsyncStorage
4. Utilisateur tue l'app (swipe)
5. Rouvre l'app
6. → useFocusEffect détecte session en attente
7. → Reconnexion WebSocket automatique
8. → État "En attente" restauré

#### **✅ Points à vérifier**:
- [x] Session sauvegardée dans AsyncStorage
- [x] Détection au retour (useFocusEffect)
- [x] Reconnexion WebSocket
- [x] Vérification statut session (pas clôturée)
- [x] Flag isReconnecting affiché

#### **❌ Problèmes identifiés**:
1. **BAS**: Pas de distinction visuelle entre "nouvelle attente" et "reconnexion"

---

### **Scénario 10: App tuée pendant appel vidéo**

#### **Étapes**:
1. Utilisateur en appel vidéo avec pompier
2. Utilisateur tue l'app
3. Rouvre l'app
4. → Session toujours en AsyncStorage
5. → Tentative reconnexion
6. → Appel vidéo déjà terminé côté pompier
7. → Devrait nettoyer et informer

#### **✅ Points à vérifier**:
- [ ] Détection que l'appel n'existe plus
- [ ] Nettoyage automatique
- [ ] Message à l'utilisateur

#### **❌ Problèmes identifiés**:
1. **CRITIQUE**: Pas de gestion si l'appel vidéo est terminé pendant que l'app est tuée
2. **MOYEN**: Devrait vérifier le statut de la session avant reconnexion

---

## 🚒 PARTIE 2: DASHBOARD POMPIER (WEB)

### **Scénario 11: Premier pompier - Connexion**

#### **Étapes**:
1. Pompier ouvre navigateur → /login
2. Entre identifiant + mot de passe
3. → API authentifie
4. → Token + infos pompier sauvegardés dans localStorage
5. → Redirection /dashboard
6. Dashboard charge liste urgences
7. WebSocket pompier connecté
8. Écoute nouvelles urgences

#### **✅ Points à vérifier**:
- [ ] Formulaire login fonctionne
- [ ] Token sauvegardé
- [ ] Redirection après login
- [ ] Liste urgences affichée
- [ ] WebSocket connecté
- [ ] Filtre par statut fonctionne

---

### **Scénario 12: Pompier reçoit nouvelle urgence**

#### **Étapes**:
1. Pompier sur dashboard
2. Utilisateur mobile crée urgence
3. → Backend broadcast 'new_emergency' via WebSocket
4. → Notification navigateur
5. → Son d'alerte
6. → Nouvelle carte apparaît dans la liste
7. Pompier clique "Voir détails"
8. → Modal avec photo, audio, localisation
9. Pompier clique "Prendre en charge"
10. → Statut → 'en_suivi'
11. → Appel vidéo s'ouvre

#### **✅ Points à vérifier**:
- [ ] WebSocket reçoit message
- [ ] Notification navigateur demandée et affichée
- [ ] Liste rafraîchie
- [ ] Modal détails s'ouvre
- [ ] Photo s'affiche
- [ ] Audio jouable
- [ ] Carte affichée
- [ ] Changement statut fonctionne
- [ ] Vidéo call s'établit

---

### **Scénario 13: Deux pompiers tentent de prendre même urgence**

#### **Étapes**:
1. Urgence en attente
2. Pompier A clique "Prendre en charge"
3. → Statut → 'en_suivi' (pompier A)
4. → WebSocket broadcast 'emergency_status_changed'
5. Pompier B voit le changement
6. → Bouton désactivé ou message affiché
7. Si Pompier B essaie quand même
8. → API retourne erreur
9. → Alert "Déjà pris en charge"

#### **✅ Points à vérifier**:
- [ ] Broadcast temps réel
- [ ] UI mise à jour pour pompier B
- [ ] Erreur gérée côté API
- [ ] Message clair

#### **❌ Problèmes identifiés**:
1. **À VÉRIFIER**: Le backend empêche-t-il vraiment la double prise en charge ?

---

### **Scénario 14: Pompier en appel avec victime**

#### **Étapes**:
1. Pompier a pris en charge urgence
2. Appel vidéo établi (WebRTC)
3. Pompier voit stream victime
4. Victime voit stream pompier
5. Pompier peut toggler audio/vidéo
6. Chat accessible pendant l'appel
7. Pompier envoie messages texte
8. Victime répond
9. → Sync temps réel

#### **✅ Points à vérifier**:
- [ ] WebRTC OFFER/ANSWER échangés
- [ ] ICE candidates échangés
- [ ] Streams affichés des deux côtés
- [ ] Contrôles fonctionnent
- [ ] Chat fonctionne en parallèle
- [ ] Messages synchronisés

---

### **Scénario 15: Pompier clôture intervention**

#### **Étapes**:
1. Pompier en communication avec victime
2. Situation résolue
3. Pompier clique "Clôturer l'intervention"
4. → Modal confirmation
5. → API POST /close
6. → Statut → 'cloture'
7. → WebSocket broadcast 'session_closed'
8. → Victime reçoit notification
9. → Appel vidéo se ferme
10. → Dashboard retire la carte

#### **✅ Points à vérifier**:
- [x] Bouton clôture visible
- [x] Confirmation demandée
- [x] API appelée
- [x] WebSocket envoie event
- [x] Victime notifiée
- [x] Nettoyage des deux côtés

---

## 🔄 PARTIE 3: CONNEXION TEMPS RÉEL MOBILE ↔ POMPIER

### **Scénario 16: Établissement appel vidéo complet**

#### **Étapes**:
1. **Victime**: En attente pompier, WebSocket connecté
2. **Pompier**: Clique "Prendre en charge"
3. **Backend**: Change statut → 'en_suivi'
4. **Backend**: Envoie 'firefighter_joined' à victime
5. **Victime**: Reçoit event, navigation VideoCallScreen
6. **Victime**: Initialise localStream (caméra+micro)
7. **Victime**: Crée PeerConnection
8. **Victime**: Crée OFFER
9. **Victime**: Envoie OFFER via WebSocket
10. **Pompier**: Reçoit OFFER
11. **Pompier**: Crée PeerConnection
12. **Pompier**: SetRemoteDescription(OFFER)
13. **Pompier**: Crée ANSWER
14. **Pompier**: Envoie ANSWER via WebSocket
15. **Victime**: Reçoit ANSWER
16. **Victime**: SetRemoteDescription(ANSWER)
17. **Les deux**: Échangent ICE candidates
18. **Les deux**: SetRemoteDescription(candidate)
19. **WebRTC**: Connexion P2P établie
20. **Les deux**: Streams affichés

#### **✅ Points à vérifier**:
- [ ] Chaque étape loggée dans console
- [ ] Pas de race conditions
- [ ] Timeouts gérés
- [ ] Erreurs WebRTC catchées
- [ ] Fallback si échec ICE

#### **❌ Problèmes identifiés**:
1. **À VÉRIFIER**: Timeout si pompier ne répond pas à l'OFFER
2. **À VÉRIFIER**: Que se passe-t-il si ICE échoue ?

---

### **Scénario 16b: Demande de permission vidéo (Nouveau - 2025-11-23)**

#### **Contexte**:
Pour éviter de faire peur aux victimes, la caméra ne s'ouvre plus automatiquement. Une boîte de dialogue demande à la victime de choisir entre vidéo ou chat uniquement.

#### **Étapes - CAS 1: Victime choisit VIDÉO**:
1. **Victime**: En attente pompier, WebSocket connecté
2. **Pompier**: Clique "Prendre en charge" dans le dashboard
3. **Backend**: Envoie 'firefighter_joined' à la victime
4. **Victime**: Reçoit event, **ALERT s'affiche** avec 2 options :
   - "💬 Messages uniquement"
   - "📹 Accepter l'appel vidéo"
5. **Victime**: Appuie sur "📹 Accepter l'appel vidéo"
6. → Navigation vers VideoCallScreen
7. → Demande permissions caméra/micro
8. → Établissement connexion WebRTC normale (voir Scénario 16)
9. **Pompier**: VideoCallModal reste ouverte, reçoit l'OFFER
10. → Appel vidéo établi normalement

#### **Étapes - CAS 2: Victime choisit CHAT UNIQUEMENT**:
1. **Victime**: En attente pompier, WebSocket connecté
2. **Pompier**: Clique "Prendre en charge" dans le dashboard
3. **Backend**: Envoie 'firefighter_joined' à la victime
4. **Victime**: Reçoit event, **ALERT s'affiche** avec 2 options
5. **Victime**: Appuie sur "💬 Messages uniquement"
6. **Victime**:
   - Envoie signal WebSocket `{type: 'user_declined_video', session_id, user_id}`
   - Session en attente nettoyée (emergencyService.clearPendingSession())
   - Navigation vers EmergencyChatScreen
7. **Backend**: Reçoit 'user_declined_video', le relaie au pompier
8. **Pompier**:
   - VideoCallModal reçoit 'user_declined_video'
   - Alert s'affiche : "L'utilisateur a préféré communiquer par chat"
   - VideoCallModal se ferme (cleanup + onClose)
   - Caméra/micro ne sont jamais activés
9. **Pompier**: Peut maintenant ouvrir le chat via le bouton "Ouvrir chat" dans le dashboard
10. **Les deux**: Communication par chat uniquement

#### **✅ Points à vérifier - CAS VIDÉO**:
- [ ] Alert s'affiche avec les 2 options claires
- [ ] Titre : "👨‍🚒 Un pompier veut vous aider"
- [ ] Message explique pourquoi la vidéo est demandée
- [ ] Bouton vidéo lance le flow normal (pas de régression)
- [ ] Permissions caméra/micro demandées APRÈS le choix
- [ ] Navigation vers VideoCallScreen fonctionne
- [ ] WebRTC s'établit normalement

#### **✅ Points à vérifier - CAS CHAT**:
- [ ] Bouton "Messages uniquement" accessible (style 'cancel')
- [ ] Signal WebSocket 'user_declined_video' envoyé avec bon format
- [ ] Message contient : session_id, user_id, type, message
- [ ] Session en attente nettoyée (clearPendingSession)
- [ ] Navigation vers EmergencyChatScreen (pas VideoCall)
- [ ] Caméra ne s'ouvre jamais (pas de permission demandée)
- [ ] Backend relaie le signal au pompier
- [ ] Pompier reçoit notification dans VideoCallModal
- [ ] Alert pompier : message clair et informatif
- [ ] VideoCallModal se ferme automatiquement (cleanup appelé)
- [ ] PeerConnection fermée proprement côté pompier
- [ ] LocalStream arrêté côté pompier
- [ ] WebSocket fermé proprement
- [ ] Pompier peut ouvrir chat via dashboard
- [ ] Chat fonctionne normalement des deux côtés
- [ ] Statut session reste 'en_suivi' (pas 'cloture')

#### **✅ Points à vérifier - GÉNÉRAL**:
- [ ] Pas de régression sur le flow vidéo existant
- [ ] Pas de régression sur le flow chat post-vidéo
- [ ] Alert non cancelable (pas de tap outside pour fermer)
- [ ] Logs console clairs des deux côtés
- [ ] Pas d'erreurs JavaScript
- [ ] hasNavigated flag fonctionne (pas de double navigation)

#### **🔍 Logs à surveiller - MOBILE (Victime)**:
```
👨‍🚒 Pompier souhaite démarrer un appel vidéo
✅ Utilisateur a choisi le chat uniquement (ou accepté l'appel vidéo)
📤 Message envoyé: {type: 'user_declined_video', ...}
🔌 Navigation vers EmergencyChat (ou VideoCall)
```

#### **🔍 Logs à surveiller - WEB (Pompier)**:
```
📩 Message WebSocket reçu (POMPIER): user_declined_video
💬 Utilisateur a choisi le chat uniquement
🧹 Nettoyage de l'appel (POMPIER)
```

#### **❌ Problèmes potentiels à tester**:
1. **Race condition**: Que se passe-t-il si victime choisit chat PENDANT que l'OFFER est envoyée ?
2. **Double tap**: Que se passe-t-il si victime tape plusieurs fois sur un bouton ?
3. **Réseau lent**: Message 'user_declined_video' arrive en retard au pompier
4. **App tuée**: Victime tue l'app pendant l'alert
5. **Pompier ferme modal**: Pompier ferme VideoCallModal avant de recevoir le signal

#### **🎯 Objectif de cette feature**:
- ✅ Éviter de faire peur aux victimes avec caméra automatique
- ✅ Donner le choix entre vidéo et chat
- ✅ Synchroniser pompier et victime (pas de désynchronisation)
- ✅ Maintenir l'option vidéo pour ceux qui sont à l'aise

---

### **Scénario 17: Chat temps réel pendant appel**

#### **Étapes**:
1. Appel vidéo établi
2. **Pompier**: Ouvre chat, envoie "Quelle est votre situation ?"
3. → WebSocket 'chat_message'
4. **Victime**: Reçoit message, affiche notification
5. **Victime**: Ouvre chat, répond "Je suis blessé à la jambe"
6. → WebSocket 'chat_message'
7. **Pompier**: Reçoit message, affiche dans chat
8. **Les deux**: Conversation en temps réel

#### **✅ Points à vérifier**:
- [x] Messages envoyés via WebSocket
- [x] Messages reçus et affichés
- [x] Identification expéditeur (pompier vs victime)
- [x] Scroll automatique
- [x] Historique sauvegardé

---

## 🐛 PARTIE 4: BUGS ET PROBLÈMES IDENTIFIÉS

### **CRITIQUES** (Bloquants)

1. **EmergencyScreen.tsx:195** - `setIsEmergencyActive is not a function`
   - **Ligne**: 195
   - **Cause**: Variable `isEmergencyActive` est dérivée de `flowStep`, pas un state
   - **Fix**: Utiliser `setFlowStep('idle')` au lieu de `setIsEmergencyActive(false)`

2. **EmergencyScreen** - Perte de données si erreur réseau
   - **Cause**: Photo et audio non sauvegardés localement
   - **Impact**: Utilisateur doit tout refaire en cas d'échec
   - **Fix**: Sauvegarder temporairement et permettre retry

3. **VideoCallScreen** - Pas de gestion si session déjà terminée
   - **Cause**: Reconnexion sans vérifier statut session
   - **Impact**: Utilisateur bloqué si urgence déjà clôturée
   - **Fix**: Vérifier statut avant reconnexion vidéo

### **MOYENS** (Impactent UX)

4. **AuthContext.tsx:loadUser** - Pas de loading indicator
   - **Cause**: isLoading existe mais pas affiché
   - **Impact**: Écran blanc au démarrage
   - **Fix**: Ajouter splash screen ou loader

5. **EmergencyScreen** - Vérification connexion trop tard
   - **Cause**: Vérification après photo/audio
   - **Impact**: Frustration utilisateur
   - **Fix**: Vérifier connexion AVANT de commencer

6. **Fetch timeout non défini**
   - **Cause**: Pas de timeout sur les appels API
   - **Impact**: Utilisateur attend indéfiniment
   - **Fix**: Ajouter timeout 30s sur tous les fetch

### **BAS** (Améliorations)

7. **Reconnexion WebSocket** - Pas de distinction visuelle
   - **Cause**: Flag `isReconnecting` existe mais pas utilisé visuellement
   - **Impact**: Confusion utilisateur
   - **Fix**: Afficher "Reconnexion en cours..."

8. **Qualité réseau** - Pas d'indicateur pendant appel
   - **Cause**: Pas de monitoring ICE stats
   - **Impact**: Utilisateur ne sait pas si mauvaise qualité
   - **Fix**: Ajouter indicateur qualité réseau

---

## 📊 RÉSUMÉ DES TESTS

### **Scénarios à tester manuellement**:
- [ ] 1. iOS - Premier utilisateur (flux complet)
- [ ] 2. Android - Premier utilisateur (flux complet)
- [ ] 3. Réouverture app utilisateur existant
- [ ] 4. Utilisateur banni
- [ ] 5. Mode hors-ligne
- [ ] 6. Perte connexion pendant urgence
- [ ] 7. Timeout pompier 5 minutes
- [ ] 8. Annulation utilisateur
- [ ] 9. App tuée pendant attente
- [ ] 10. App tuée pendant appel vidéo
- [ ] 11. Connexion pompier
- [ ] 12. Réception nouvelle urgence
- [ ] 13. Double prise en charge
- [ ] 14. Appel vidéo pompier
- [ ] 15. Clôture intervention
- [ ] 16. Établissement WebRTC complet
- [ ] **16b. Permission vidéo - Choix vidéo/chat (NOUVEAU)**
- [ ] 17. Chat temps réel

### **Bugs à corriger**:
- [ ] CRITIQUE 1: setIsEmergencyActive not a function
- [ ] CRITIQUE 2: Perte données si erreur réseau
- [ ] CRITIQUE 3: Reconnexion vidéo sans vérifier statut
- [ ] MOYEN 4: Pas de loading indicator
- [ ] MOYEN 5: Vérification connexion trop tard
- [ ] MOYEN 6: Pas de timeout fetch
- [ ] BAS 7: Pas de distinction reconnexion
- [ ] BAS 8: Pas d'indicateur qualité réseau

---

**Prochain step**: Corriger les bugs critiques et moyens
