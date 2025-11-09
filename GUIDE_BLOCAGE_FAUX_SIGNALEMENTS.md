# Guide complet : Bloquer les faux signalements

## 🎯 Vue d'ensemble

Le système permet aux pompiers de bloquer instantanément les utilisateurs qui font de faux signalements pendant l'appel vidéo.

---

## 📱 Interface Pompier (Web Dashboard)

### Nouveau bouton ajouté

Dans l'appel vidéo, **bouton orange** avec icône triangle d'avertissement :
- **Position** : Entre le bouton "Raccrocher" (rouge) et "Terminer session" (vert)
- **Tooltip** : "⚠️ Bloquer l'utilisateur pour faux signalement"
- **Icône** : AlertTriangle (⚠️)

### Workflow pour bloquer un utilisateur

1. **Pendant l'appel vidéo**, si vous constatez un faux signalement :
   - Cliquez sur le bouton orange ⚠️

2. **Confirmation demandée** :
   - Popup : "⚠️ BLOQUER L'UTILISATEUR POUR FAUX SIGNALEMENT"
   - Vous pouvez entrer une raison optionnelle
   - Cliquez OK pour confirmer, Annuler pour abandonner

3. **Actions automatiques** :
   - ✅ L'utilisateur est bloqué en base de données
   - ✅ Notification envoyée à l'app mobile via WebSocket
   - ✅ Session d'urgence clôturée automatiquement
   - ✅ Appel vidéo terminé
   - ✅ Message de confirmation : "Utilisateur bloqué avec succès"

---

## 📱 Interface Mobile (App utilisateur)

### Que voit l'utilisateur bloqué ?

**Pendant l'appel vidéo :**
```
┌─────────────────────────┐
│   Compte bloqué         │
│                         │
│ Votre compte a été      │
│ bloqué pour faux        │
│ signalement d'urgence.  │
│                         │
│ Vous ne pouvez plus     │
│ utiliser cette          │
│ application.            │
│                         │
│ Si vous pensez qu'il    │
│ s'agit d'une erreur,    │
│ veuillez contacter les  │
│ services d'urgence.     │
│                         │
│         [ OK ]          │
└─────────────────────────┘
```

**Après avoir cliqué OK :**
- Déconnexion automatique
- Redirection vers l'écran de login
- Le compte ne peut plus se reconnecter

**S'il essaie de rescanner sa carte d'identité :**
- Même message de blocage s'affiche
- Impossible de créer un nouveau compte avec le même appareil

---

## 🔧 Modifications techniques réalisées

### ✅ Frontend Web (`VideoCallModal.tsx`)
- Import de l'icône `AlertTriangle`
- Fonction `blockUserForFakeCall()` qui :
  1. Récupère l'user_id depuis la session
  2. Appelle l'API `/users/{user_id}/block`
  3. Envoie notification WebSocket `user_blocked`
  4. Clôture la session
  5. Termine l'appel

- Nouveau bouton orange dans les contrôles d'appel

### ✅ Frontend Mobile (`VideoCallScreen.tsx`)
- Fonction `handleUserBlocked()` qui :
  - Affiche le message de blocage
  - Déconnecte l'utilisateur
  - Redirige vers le login

- Listener WebSocket pour `user_blocked`

### ✅ Frontend Mobile (`Loginscreen.tsx`)
- Détection des erreurs 403/blocked lors du scan de carte
- Message de blocage si l'utilisateur tente de rescanner sa carte

### ✅ WebSocket Service
- Type de message `user_blocked` ajouté
- Champ `reason` ajouté au type `WebSocketMessage`

---

## 🛠️ Modifications Backend nécessaires

### Routes à créer

#### 1. `POST /users/{user_id}/block`
Bloque un utilisateur de façon irréversible.

**Paramètres :**
```json
{
  "blocked_by": 1,
  "reason": "Faux signalement d'urgence",
  "session_id": 123
}
```

**Actions :**
- `users.is_active = False`
- `users.blocked_at = NOW()`
- `users.blocked_reason = "..."`
- Créer un enregistrement dans `user_blocks` (historique)
- Fermer toutes les sessions actives de l'utilisateur

#### 2. `GET /emergency-sessions/{session_id}`
Retourner les infos complètes de la session incluant `user_id`.

#### 3. Modifier `POST /auth/login`
Vérifier si `user.is_active == False` avant de permettre la connexion.

Retourner erreur 403 avec :
```json
{
  "error": "Compte bloqué",
  "detail": "Votre compte a été bloqué...",
  "blocked": true
}
```

#### 4. Modifier `POST /users`
Lors de la création/connexion avec device_id, vérifier si compte bloqué.

Retourner erreur 403 si bloqué.

#### 5. WebSocket
Gérer le message `user_blocked` pour notifier l'utilisateur mobile.

---

## 📊 Base de données

### Colonnes à ajouter à `users`
```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_reason TEXT;
```

### Table d'historique (recommandé)
```sql
CREATE TABLE user_blocks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    blocked_by INTEGER REFERENCES firefighters(id),
    reason TEXT NOT NULL,
    session_id INTEGER REFERENCES emergency_sessions(id),
    blocked_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🧪 Tests à effectuer

### Test 1 : Blocage pendant l'appel
1. Démarrer une urgence simulée depuis l'app mobile
2. Prendre en charge l'appel depuis le dashboard pompier
3. Cliquer sur le bouton orange ⚠️
4. Entrer une raison : "Test de faux signalement"
5. Confirmer

**Résultats attendus :**
- ✅ Message "Utilisateur bloqué avec succès"
- ✅ App mobile affiche "Compte bloqué"
- ✅ Utilisateur redirigé vers login
- ✅ Session clôturée en DB avec raison "Faux signalement - Utilisateur bloqué"
- ✅ `users.is_active = False` en DB

### Test 2 : Tentative de reconnexion
1. Utilisateur bloqué essaie de scanner à nouveau sa carte
2. Upload des photos

**Résultats attendus :**
- ✅ Message "Compte bloqué" s'affiche
- ✅ Pas de connexion possible
- ✅ Erreur 403 retournée par le backend

### Test 3 : Historique des blocages
1. Requête SQL : `SELECT * FROM user_blocks;`

**Résultats attendus :**
- ✅ Enregistrement du blocage avec user_id, firefighter_id, raison, session_id
- ✅ Timestamp correct

---

## 📋 Checklist d'implémentation

### Frontend (Déjà fait ✅)
- [x] Bouton de blocage dans VideoCallModal.tsx
- [x] Fonction blockUserForFakeCall()
- [x] Gestion du message user_blocked côté mobile
- [x] Message de blocage lors du scan de carte
- [x] Type WebSocket mis à jour

### Backend (À faire)
- [ ] Route POST /users/{user_id}/block
- [ ] Route GET /emergency-sessions/{session_id}
- [ ] Modification POST /auth/login (vérifier is_active)
- [ ] Modification POST /users (vérifier is_active)
- [ ] WebSocket : gérer message user_blocked
- [ ] Migration DB : ajouter colonnes à users
- [ ] Migration DB : créer table user_blocks

### Tests (À faire)
- [ ] Test blocage pendant appel
- [ ] Test reconnexion compte bloqué
- [ ] Test scan carte compte bloqué
- [ ] Test historique blocages

---

## 🔐 Sécurité

### Protections en place
1. **Irréversible** : Un compte bloqué ne peut pas être débloqué via l'app
2. **Device_id** : Même si l'utilisateur rescanne sa carte, le device_id est le même
3. **WebSocket** : Notification instantanée sans polling
4. **Historique** : Tous les blocages sont enregistrés avec raison et pompier responsable

### Recommandations
- Créer une page admin pour débloquer en cas d'erreur
- Logger tous les blocages pour audit
- Envoyer un email/notification à l'utilisateur bloqué
- Créer un process de contestation pour les utilisateurs légitimes

---

## 📞 Support

En cas de problème :
1. Vérifier les logs backend pour l'erreur exacte
2. Vérifier que les colonnes DB sont créées
3. Vérifier que le WebSocket transmet bien le message
4. Vérifier les logs console de l'app mobile

---

**Fichiers de référence :**
- Frontend web : `frontend_web/auxilium_web/components/VideoCallModal.tsx`
- Frontend mobile : `frontend_mobile/auxilium_mobile/src/screens/VideoCallScreen.tsx`
- Frontend mobile : `frontend_mobile/auxilium_mobile/src/screens/Loginscreen.tsx`
- WebSocket service : `frontend_mobile/auxilium_mobile/src/services/websocketService.ts`
- Doc backend : `BACKEND_BLOCAGE_UTILISATEURS.md`
