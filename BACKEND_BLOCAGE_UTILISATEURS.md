# Backend - Système de blocage des utilisateurs pour faux signalements

## Routes à implémenter

### 1. Route pour bloquer un utilisateur
**Endpoint:** `POST /users/{user_id}/block`

**Corps de la requête:**
```json
{
  "blocked_by": 1,
  "reason": "Faux signalement d'urgence",
  "session_id": 123
}
```

**Fonctionnalité:**
- Mettre à jour la table `users` : `is_active = False`
- Ajouter un champ `blocked_at` (timestamp du blocage)
- Optionnel : Créer une table `user_blocks` pour historique :
  ```sql
  CREATE TABLE user_blocks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    blocked_by INTEGER REFERENCES firefighters(id),
    reason TEXT,
    session_id INTEGER REFERENCES emergency_sessions(id),
    blocked_at TIMESTAMP DEFAULT NOW()
  );
  ```

**Réponse:**
```json
{
  "success": true,
  "message": "Utilisateur bloqué avec succès"
}
```

---

### 2. Route pour récupérer une session d'urgence
**Endpoint:** `GET /emergency-sessions/{session_id}`

**Fonctionnalité:**
- Retourner toutes les informations de la session incluant `user_id`

**Réponse:**
```json
{
  "id": 123,
  "user_id": 456,
  "firefighter_id": 1,
  "status": "active",
  "created_at": "2025-11-09T10:30:00Z",
  ...
}
```

---

### 3. Modification de la route de login
**Endpoint:** `POST /auth/login` (existant)

**Modification nécessaire:**
Avant de permettre la connexion, vérifier si `user.is_active == False`

**Si l'utilisateur est bloqué:**
```json
{
  "error": "Compte bloqué",
  "detail": "Votre compte a été bloqué pour faux signalement. Contactez le service client.",
  "blocked": true
}
```

**Code Python exemple:**
```python
@router.post("/auth/login")
async def login(credentials: LoginCredentials, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email).first()

    if not user:
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

    # ✅ NOUVEAU : Vérifier si le compte est bloqué
    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "Compte bloqué",
                "message": "Votre compte a été bloqué pour faux signalement. Contactez le service client.",
                "blocked": True
            }
        )

    if not verify_password(credentials.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")

    return {"token": create_token(user.id), "user": user}
```

---

### 4. Modification du WebSocket
**Fichier:** `websocket.py`

**Ajout du type de message:**
```python
# Dans la gestion des messages WebSocket
if message_type == "user_blocked":
    # Envoyer à l'utilisateur mobile qu'il est bloqué
    await websocket.send_json({
        "type": "user_blocked",
        "reason": message.get("reason", "Faux signalement détecté")
    })
```

---

### 5. Modification de la route de création/connexion utilisateur
**Endpoint:** `POST /users` (existant)

**Modification nécessaire:**
Lorsqu'un utilisateur scan sa carte avec un `device_id` déjà existant, vérifier si son compte est bloqué.

**Si l'utilisateur est bloqué:**
```json
{
  "error": "Compte bloqué",
  "detail": "Votre compte a été bloqué pour faux signalement. Vous ne pouvez plus utiliser cette application.",
  "blocked": true
}
```

**Code Python exemple:**
```python
@router.post("/users")
async def create_or_login_user(user_data: dict, db: Session = Depends(get_db)):
    device_id = user_data.get("device_id")

    # Chercher si l'utilisateur existe déjà
    existing_user = db.query(User).filter(User.device_id == device_id).first()

    if existing_user:
        # ✅ NOUVEAU : Vérifier si le compte est bloqué
        if not existing_user.is_active:
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "Compte bloqué",
                    "message": "Votre compte a été bloqué pour faux signalement. Vous ne pouvez plus utiliser cette application.",
                    "blocked": True
                }
            )

        # Mettre à jour les URLs des cartes si fournies
        if user_data.get("card_recto_url"):
            existing_user.card_recto_url = user_data["card_recto_url"]
        if user_data.get("card_verso_url"):
            existing_user.card_verso_url = user_data["card_verso_url"]

        db.commit()
        return existing_user

    # Créer un nouvel utilisateur
    new_user = User(**user_data)
    db.add(new_user)
    db.commit()
    return new_user
```

---

## Migration de la base de données

### Ajouter les colonnes nécessaires à la table `users`

```sql
-- Si la colonne n'existe pas déjà
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_reason TEXT;
```

### Créer la table d'historique des blocages (optionnel mais recommandé)

```sql
CREATE TABLE IF NOT EXISTS user_blocks (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    blocked_by INTEGER REFERENCES firefighters(id),
    reason TEXT NOT NULL,
    session_id INTEGER REFERENCES emergency_sessions(id),
    blocked_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_user_blocks_user_id ON user_blocks(user_id);
CREATE INDEX idx_user_blocks_blocked_at ON user_blocks(blocked_at);
```

---

## Exemple complet de route de blocage

```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime

router = APIRouter()

@router.post("/users/{user_id}/block")
async def block_user(
    user_id: int,
    block_data: dict,
    db: Session = Depends(get_db)
):
    """
    Bloquer un utilisateur pour faux signalement
    """
    # Récupérer l'utilisateur
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

    # Bloquer l'utilisateur
    user.is_active = False
    user.blocked_at = datetime.now()
    user.blocked_reason = block_data.get("reason", "Faux signalement")

    # Enregistrer dans l'historique
    block_record = UserBlock(
        user_id=user_id,
        blocked_by=block_data.get("blocked_by"),
        reason=block_data.get("reason", "Faux signalement"),
        session_id=block_data.get("session_id")
    )
    db.add(block_record)

    # Fermer toutes les sessions actives de cet utilisateur
    active_sessions = db.query(EmergencySession).filter(
        EmergencySession.user_id == user_id,
        EmergencySession.status == "active"
    ).all()

    for session in active_sessions:
        session.status = "closed"
        session.closed_reason = "Utilisateur bloqué pour faux signalement"

    db.commit()

    return {
        "success": True,
        "message": f"Utilisateur {user_id} bloqué avec succès"
    }
```

---

## Tests à effectuer

1. **Test de blocage pendant l'appel:**
   - Démarrer un appel vidéo
   - Cliquer sur le bouton orange "Signaler faux appel"
   - Vérifier que l'utilisateur reçoit le message de blocage
   - Vérifier que la session est clôturée
   - Vérifier que `users.is_active = False` dans la DB

2. **Test de reconnexion après blocage:**
   - Essayer de se reconnecter avec un compte bloqué
   - Vérifier que le login retourne une erreur 403
   - Vérifier le message "Compte bloqué" dans l'app mobile

3. **Test d'historique:**
   - Vérifier que le blocage est enregistré dans `user_blocks`
   - Vérifier que la raison et le firefighter_id sont corrects

---

## Interface d'administration (optionnel)

Vous pouvez créer une page dans le dashboard pompier pour :
- Voir la liste des utilisateurs bloqués
- Débloquer un utilisateur si erreur
- Voir l'historique des blocages avec raisons

Route pour débloquer:
```python
@router.post("/users/{user_id}/unblock")
async def unblock_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

    user.is_active = True
    user.blocked_at = None
    user.blocked_reason = None
    db.commit()

    return {"success": True, "message": "Utilisateur débloqué"}
```
