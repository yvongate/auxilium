# Auxilium Backend

Backend FastAPI pour l'application mobile d'urgence Auxilium.

## Fonctionnalités

- API REST pour la gestion des sessions d'urgence
- Analyse IA des urgences (intégration Google Colab)
- Authentification JWT pour les pompiers
- WebSocket pour les appels vidéo WebRTC
- Stockage sur Supabase (photos, audio)
- Transcription audio avec Whisper
- Gestion des utilisateurs et bannissements

## Déploiement sur Render

### 1. Créer un Web Service

1. Connectez ce repository GitHub à Render
2. Configuration :
   - **Build Command** : `pip install -r requirements.txt`
   - **Start Command** : `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - **Region** : Frankfurt (EU)

### 2. Variables d'environnement requises

| Variable | Description | Exemple |
|----------|-------------|---------|
| `DATABASE_URL` | URL PostgreSQL fournie par Render | `postgresql://user:pass@host/db` |
| `SECRET_KEY` | Clé secrète JWT (générée automatiquement) | - |
| `SUPABASE_URL` | URL de votre projet Supabase | `https://xxx.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Service key Supabase | `eyJ...` |
| `COLAB_AI_URL` | URL du serveur IA (Google Colab) | `https://xxx.ngrok.io` |
| `API_HOST` | Host de l'API | `0.0.0.0` |
| `DEBUG` | Mode debug | `False` |

### 3. Base de données

Créez une base de données PostgreSQL sur Render :
- **Database** : `auxilium`
- **Plan** : Free
- Copiez l'**Internal Database URL** dans `DATABASE_URL`

### 4. Tester le déploiement

```bash
curl https://votre-app.onrender.com/health
```

## Installation locale

### Prérequis

- Python 3.9+
- PostgreSQL (ou Supabase)

### Installation

```bash
# Installer les dépendances
pip install -r requirements.txt

# Copier le fichier d'environnement
cp .env.example config.env

# Éditer config.env avec vos credentials
nano config.env

# Démarrer le serveur
uvicorn main:app --host 0.0.0.0 --port 8002 --reload
```

## Endpoints principaux

### Authentification
- `POST /auth/login` - Connexion pompier

### Utilisateurs
- `POST /users` - Créer utilisateur
- `GET /users/{user_id}` - Récupérer utilisateur

### Sessions d'urgence
- `POST /emergency-sessions` - Créer urgence
- `GET /emergency-sessions/validated` - Urgences validées par IA
- `PUT /emergency-sessions/{id}/status` - Mettre à jour statut

### WebSocket
- `WS /ws/firefighter/{id}` - WebSocket pompiers
- `WS /ws/user/{session_id}/{user_id}` - WebSocket utilisateurs

### Santé
- `GET /health` - État du serveur
- `GET /ai/status` - État du serveur IA

## Architecture

```
backend/
├── main.py                 # Application FastAPI principale
├── models.py              # Modèles SQLAlchemy
├── schemas.py             # Schémas Pydantic
├── database.py            # Configuration base de données
├── supabase_service.py    # Service Supabase Storage
├── ia_client.py           # Client pour serveur IA
├── audio_transcription.py # Service transcription audio
├── webrtc_signaling.py    # Serveur de signalisation WebRTC
└── requirements.txt       # Dépendances Python
```

## Support

Pour toute question : [Créer une issue](https://github.com/votre-username/auxilium-backend/issues)
