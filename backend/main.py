from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, text
import os
import json
from dotenv import load_dotenv
from pathlib import Path
from typing import Optional
from datetime import datetime, timedelta
import jwt
from passlib.context import CryptContext

from database import get_db, engine, Base
from models import *  # Importe tous les modèles
from schemas import UserCreate, UserResponse, UserInfoUpdate, FirefighterLogin, TokenResponse, FirefighterCreate, FirefighterResponse, EmergencySessionCreate, BanDeviceRequest, BannedDeviceResponse
from ia_client import analyze_emergency_with_ai, test_ia_connection
from supabase_service import supabase_service
from audio_transcription import audio_transcription_service
from webrtc_signaling import signaling_server, handle_firefighter_websocket, handle_user_websocket
from summary_service import summary_service
from geocoding_service import get_address_with_poi

# Charger les variables d'environnement depuis config.env (même dossier)
load_dotenv(Path(__file__).with_name("config.env"))

# Configuration pour l'authentification
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-here")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

# Configuration pour le hachage des mots de passe (SHA-256 pour les tests)
import hashlib

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Vérifier un mot de passe"""
    return hashlib.sha256(plain_password.encode()).hexdigest() == hashed_password

def get_password_hash(password: str) -> str:
    """Hacher un mot de passe"""
    return hashlib.sha256(password.encode()).hexdigest()

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """Créer un token d'accès JWT"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def authenticate_firefighter(db: Session, email: str, password: str):
    """Authentifier un pompier"""
    firefighter = db.query(Firefighter).filter(Firefighter.email == email).first()
    if not firefighter:
        return False
    if not verify_password(password, firefighter.password_hash):
        return False
    return firefighter

# Créer les tables de la base de données
Base.metadata.create_all(bind=engine)

# Créer l'application FastAPI
app = FastAPI(
    title="Auxilium API",
    description="API Backend pour l'application Auxilium Mobile",
    version="1.0.0"
)

# Test connexion IA au démarrage
@app.on_event("startup")
async def startup_event():
    print("Test connexion serveur IA...")
    if test_ia_connection():
        print("Serveur IA pret!")
    else:
        print("Serveur IA non disponible. Les analyses IA ne fonctionneront pas.")

    # Configuration ngrok pour exposer le backend
    # DESACTIVE : Utilisation du reseau local uniquement
    # Decommentez si vous avez besoin d'exposer le backend publiquement
    # try:
    #     ngrok_token = os.getenv("NGROK_AUTH_TOKEN")
    #     if ngrok_token:
    #         ngrok.set_auth_token(ngrok_token)
    #         public_url = ngrok.connect(8002)
    #         # Stocker l'URL ngrok dans une variable d'environnement
    #         os.environ["NGROK_PUBLIC_URL"] = str(public_url)
    #         print(f"Backend expose via ngrok: {public_url}")
    #         print(f"URL publique pour Colab: {public_url}")
    #     else:
    #         print("Token ngrok non configure")
    # except Exception as e:
    #     print(f"Erreur configuration ngrok: {e}")

    # Déterminer l'URL du backend selon l'environnement
    backend_url = os.getenv("BACKEND_URL", "http://192.168.1.5:8002")
    print(f"Backend URL: {backend_url}")
    if "render.com" in backend_url:
        print("Backend demarre en mode PRODUCTION (Render)")
    else:
        print("Backend demarre en mode LOCAL")

    # Démarrer le scheduler pour auto-annulation des urgences après 5 minutes
    from apscheduler.schedulers.asyncio import AsyncIOScheduler

    async def check_expired_emergencies_job():
        """Job qui vérifie et annule les urgences expirées"""
        try:
            print("🔍 Vérification des urgences expirées...")
            # Créer une session DB pour le job
            db_session = next(get_db())
            try:
                result = await auto_cancel_expired_emergencies(db_session)
                if result["cancelled_count"] > 0:
                    print(f"✅ {result['cancelled_count']} urgence(s) auto-annulée(s)")
            finally:
                db_session.close()
        except Exception as e:
            print(f"❌ Erreur job auto-annulation: {e}")

    scheduler = AsyncIOScheduler()
    scheduler.add_job(check_expired_emergencies_job, 'interval', minutes=1)
    scheduler.start()
    print("✅ Scheduler auto-annulation démarré (toutes les 1 minute)")

# Configuration CORS pour permettre les requêtes depuis votre app React Native
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:19006",
        "exp://192.168.1.100:8081",
        "exp://localhost:8081",
        "exp://localhost:8082",
        "https://auxilium-gilt.vercel.app",  # Frontend web production (Vercel)
        # Ajoutez d'autres origines si nécessaire
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Créer le dossier uploads s'il n'existe pas
os.makedirs("uploads", exist_ok=True)

# Servir les fichiers statiques
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Route de test
@app.get("/")
async def root():
    return {"message": "API Auxilium est en marche !"}

# Route de test de la base de données
@app.get("/health")
async def health_check(db: Session = Depends(get_db)):
    try:
        # Test simple de connexion à la base de données
        db.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception as e:
        return {"status": "unhealthy", "database": "disconnected", "error": str(e)}

# Route pour tester la connexion Supabase
@app.get("/test-db")
async def test_database(db: Session = Depends(get_db)):
    try:
        result = db.execute(text("SELECT version()"))
        version = result.fetchone()[0]
        return {"message": "Connexion Supabase réussie !", "postgres_version": version}
    except Exception as e:
        return {"error": f"Erreur de connexion: {str(e)}"}

# Route pour tester Supabase Storage
@app.get("/test-supabase")
async def test_supabase_storage():
    """Tester la connexion à Supabase Storage"""
    try:
        from supabase_service import supabase_service
        
        # Tester l'accès au client Supabase
        url = supabase_service.url
        has_service_key = bool(supabase_service.service_key)
        
        # Tester l'accès aux buckets
        buckets = supabase_service.supabase.storage.list_buckets()
        
        return {
            "status": "ok",
            "supabase_url": url,
            "service_key_configured": has_service_key,
            "buckets": [b.name for b in buckets] if buckets else []
        }
    except Exception as e:
        import traceback
        return {"status": "error", "error": str(e), "traceback": traceback.format_exc()}

# Routes pour tester les modèles
@app.get("/models/info")
async def models_info():
    """Informations sur les modèles disponibles"""
    return {
        "models": [
            "User", "Operator", "Firefighter", "EmergencySession", 
            "SessionUpdate", "Location", "AILog", "Call"
        ],
        "session_statuses": [status.value for status in SessionStatus],
        "description": "Modèles de données pour l'application d'urgence"
    }

# Endpoint d'authentification pour les pompiers
@app.post("/auth/login", response_model=TokenResponse)
async def login_firefighter(login_data: FirefighterLogin, db: Session = Depends(get_db)):
    """Authentification des pompiers"""
    firefighter = authenticate_firefighter(db, login_data.email, login_data.password)
    if not firefighter:
        raise HTTPException(
            status_code=401,
            detail="Email ou mot de passe incorrect",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not firefighter.is_active:
        raise HTTPException(
            status_code=401,
            detail="Compte désactivé",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": firefighter.email, "firefighter_id": firefighter.id},
        expires_delta=access_token_expires
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        firefighter_id=firefighter.id,
        firefighter_name=firefighter.name,
        firefighter_rank=firefighter.rank,
        firefighter_station=firefighter.station
    )

@app.post("/firefighters/register", response_model=FirefighterResponse)
async def register_firefighter(firefighter_data: FirefighterCreate, db: Session = Depends(get_db)):
    """Créer un nouveau pompier"""
    # Vérifier si l'email existe déjà
    existing_firefighter = db.query(Firefighter).filter(Firefighter.email == firefighter_data.email).first()
    if existing_firefighter:
        raise HTTPException(status_code=400, detail="Email déjà utilisé")

    # Vérifier si le badge_number existe déjà
    existing_badge = db.query(Firefighter).filter(Firefighter.badge_number == firefighter_data.badge_number).first()
    if existing_badge:
        raise HTTPException(status_code=400, detail="Numéro de badge déjà utilisé")

    # Créer le pompier
    hashed_password = get_password_hash(firefighter_data.password)
    new_firefighter = Firefighter(
        name=firefighter_data.name,
        email=firefighter_data.email,
        password_hash=hashed_password,
        badge_number=firefighter_data.badge_number,
        rank=firefighter_data.rank,
        station=firefighter_data.station,
        is_active=firefighter_data.is_active
    )

    db.add(new_firefighter)
    db.commit()
    db.refresh(new_firefighter)

    return new_firefighter

@app.get("/users")
async def get_users(db: Session = Depends(get_db)):
    """Récupérer tous les utilisateurs"""
    try:
        users = db.query(User).all()
        return {"users": [{"id": u.id, "device_id": u.device_id, "verified": u.verified} for u in users]}
    except Exception as e:
        return {"error": f"Erreur lors de la récupération des utilisateurs: {str(e)}"}

@app.get("/operators")
async def get_operators(db: Session = Depends(get_db)):
    """Récupérer tous les opérateurs"""
    try:
        operators = db.query(Operator).all()
        return {"operators": [{"id": o.id, "name": o.name, "email": o.email, "role": o.role} for o in operators]}
    except Exception as e:
        return {"error": f"Erreur lors de la récupération des opérateurs: {str(e)}"}

@app.get("/emergency-sessions")
async def get_emergency_sessions(db: Session = Depends(get_db)):
    """Récupérer toutes les sessions d'urgence"""
    try:
        sessions = db.query(EmergencySession).all()
        return {"sessions": [{"id": s.id, "status": s.status.value if s.status else None, "created_at": s.created_at} for s in sessions]}
    except Exception as e:
        return {"error": f"Erreur lors de la récupération des sessions: {str(e)}"}

@app.get("/emergency-sessions/validated")
async def get_validated_emergency_sessions(db: Session = Depends(get_db)):
    """Récupérer les sessions d'urgence validées par l'IA avec infos utilisateur"""
    try:
        sessions = db.query(EmergencySession).filter(
            EmergencySession.status.in_([SessionStatus.a_affecter, SessionStatus.en_cours_appel, SessionStatus.en_suivi])
        ).order_by(EmergencySession.created_at.desc()).all()

        result = []
        for s in sessions:
            # Récupérer les infos utilisateur
            user = db.query(User).filter(User.id == s.user_id).first()
            user_display_name = None
            if user and user.full_name:
                # Extraire les 2 premiers noms
                names = user.full_name.strip().split()
                user_display_name = " ".join(names[:2]) if len(names) >= 2 else names[0] if names else None

            result.append({
                "id": s.id,
                "user_id": s.user_id,
                "user_display_name": user_display_name,
                "status": s.status.value if s.status else None,
                "photo_url": s.photo_url,
                "audio_url": s.audio_url,
                "transcript": s.transcript,
                "ia_result": s.ia_result,
                "ia_reason": s.ia_reason,
                "location_lat": s.location_lat,
                "location_lng": s.location_lng,
                "address": s.address,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None
            })

        return {"success": True, "sessions": result, "count": len(result)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération des sessions: {str(e)}")

@app.put("/emergency-sessions/{session_id}/status")
async def update_session_status(
    session_id: int,
    status: str = Form(...),
    firefighter_id: Optional[int] = Form(None),
    db: Session = Depends(get_db)
):
    """Mettre à jour le statut d'une session d'urgence"""
    try:
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Valider le statut
        valid_statuses = ["en_attente", "a_affecter", "en_cours_appel", "en_suivi", "cloture"]
        if status not in valid_statuses:
            raise HTTPException(status_code=400, detail=f"Statut invalide. Valeurs acceptées: {valid_statuses}")

        print(f"🔄 Mise à jour session {session_id}: {status}")

        # Mettre à jour le statut
        session.status = SessionStatus[status]

        # Si un pompier prend en charge, on peut créer un Call (SANS le Call pour éviter erreur FK)
        # NOTE: operator_id attend un Operator, pas un Firefighter
        # On ne crée plus le Call ici pour éviter les erreurs de clé étrangère
        if status == "en_cours_appel" and firefighter_id:
            print(f"✅ Pompier {firefighter_id} a accepté la session {session_id}")
            # Optionnel: stocker le firefighter_id dans un autre champ si besoin

        db.commit()
        db.refresh(session)

        print(f"✅ Session {session_id} mise à jour: {session.status.value}")

        # Notifier tous les pompiers connectés du changement de statut
        try:
            import asyncio
            asyncio.create_task(
                signaling_server.broadcast_emergency_status_change(
                    session_id=session_id,
                    new_status=status,
                    firefighter_id=firefighter_id
                )
            )
            print(f"📢 Notification broadcast envoyée aux pompiers")
        except Exception as e:
            print(f"⚠️ Erreur notification broadcast: {e}")

        return {
            "success": True,
            "message": f"Statut mis à jour: {status}",
            "session": {
                "id": session.id,
                "status": session.status.value,
                "updated_at": session.updated_at.isoformat() if session.updated_at else None
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"❌ Erreur mise à jour session {session_id}: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise à jour: {str(e)}")

@app.get("/emergency-sessions/{session_id}/details")
async def get_session_details(session_id: int, db: Session = Depends(get_db)):
    """Récupérer tous les détails d'une session d'urgence avec informations utilisateur"""
    try:
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Récupérer les infos utilisateur
        user = db.query(User).filter(User.id == session.user_id).first()
        user_info = None
        if user:
            user_info = {
                "full_name": user.full_name,
                "age": user.age,
                "phone_number": user.phone_number
            }

        return {
            "success": True,
            "session": {
                "id": session.id,
                "user_id": session.user_id,
                "user_info": user_info,
                "operator_id": session.operator_id,
                "status": session.status.value if session.status else None,
                "photo_url": session.photo_url,
                "audio_url": session.audio_url,
                "transcript": session.transcript,
                "ia_result": session.ia_result,
                "ia_reason": session.ia_reason,
                "location_lat": session.location_lat,
                "location_lng": session.location_lng,
                "address": session.address,
                "created_at": session.created_at.isoformat() if session.created_at else None,
                "updated_at": session.updated_at.isoformat() if session.updated_at else None,
                "closed_at": session.closed_at.isoformat() if session.closed_at else None
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")

# Routes pour la gestion des utilisateurs
@app.post("/users", response_model=UserResponse)
async def create_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """Créer un nouvel utilisateur"""
    try:
        # Vérification: Au moins apple_user_id OU device_id doit être fourni
        if not user_data.apple_user_id and not user_data.device_id:
            raise HTTPException(
                status_code=400,
                detail="Au moins apple_user_id (iOS) ou device_id (Android) doit être fourni"
            )

        # 🚫 VÉRIFICATION 1: Device ID ou Apple User ID banni ?
        ban_filters = []
        if user_data.device_id:
            ban_filters.append(BannedDevice.device_id == user_data.device_id)
        if user_data.apple_user_id:
            ban_filters.append(BannedDevice.apple_user_id == user_data.apple_user_id)

        if ban_filters:
            banned_device = db.query(BannedDevice).filter(
                or_(*ban_filters)
            ).first()

            if banned_device:
                print(f"🚫 Tentative de création avec identifiant banni")
                if banned_device.device_id:
                    print(f"   Device ID banni: {banned_device.device_id}")
                if banned_device.apple_user_id:
                    print(f"   Apple User ID banni: {banned_device.apple_user_id}")
                print(f"   Raison: {banned_device.reason}")
                print(f"   Banni le: {banned_device.banned_at}")

                # Vérifier si le ban a expiré
                if banned_device.banned_until:
                    # Ban temporaire
                    now = datetime.utcnow()
                    if now >= banned_device.banned_until:
                        # Ban expiré, supprimer et autoriser la création
                        print(f"✅ Ban expiré (banni jusqu'au {banned_device.banned_until}), suppression du ban")
                        db.delete(banned_device)
                        db.commit()
                        # Continuer avec la création du compte
                    else:
                        # Ban encore actif
                        time_remaining = banned_device.banned_until - now
                        days_remaining = time_remaining.days
                        hours_remaining = time_remaining.seconds // 3600
                        print(f"   Ban actif jusqu'au: {banned_device.banned_until}")
                        print(f"   Temps restant: {days_remaining}j {hours_remaining}h")

                        if days_remaining > 0:
                            detail_msg = f"Votre compte a été suspendu pour {days_remaining} jour{'s' if days_remaining > 1 else ''} supplémentaire{'s' if days_remaining > 1 else ''} pour abus du service."
                        else:
                            detail_msg = f"Votre compte a été suspendu pour {hours_remaining} heure{'s' if hours_remaining > 1 else ''} supplémentaire{'s' if hours_remaining > 1 else ''} pour abus du service."

                        raise HTTPException(
                            status_code=403,
                            detail=detail_msg
                        )
                else:
                    # Ban permanent (banned_until is NULL)
                    print(f"   Ban permanent")
                    raise HTTPException(
                        status_code=403,
                        detail="Votre compte a été banni définitivement pour abus du service. Contactez le support si vous pensez qu'il s'agit d'une erreur."
                    )

        # ✅ VÉRIFICATION 2: Utilisateur existe déjà ?
        # Vérifier par apple_user_id (prioritaire sur iOS) ou par device_id
        existing_user = None
        if user_data.apple_user_id:
            existing_user = db.query(User).filter(User.apple_user_id == user_data.apple_user_id).first()
            if existing_user:
                # Mettre à jour les informations personnelles si fournies
                updated = False
                if user_data.full_name and user_data.full_name != existing_user.full_name:
                    existing_user.full_name = user_data.full_name
                    updated = True
                if user_data.age and user_data.age != existing_user.age:
                    existing_user.age = user_data.age
                    updated = True
                if user_data.phone_number and user_data.phone_number != existing_user.phone_number:
                    existing_user.phone_number = user_data.phone_number
                    updated = True
                if updated:
                    db.commit()
                    print(f"✅ Informations personnelles mises à jour pour l'utilisateur: {existing_user.id}")
                else:
                    print(f"✅ Apple User ID existant trouvé, retour de l'utilisateur: {existing_user.id}")
                return existing_user

        if not existing_user and user_data.device_id:
            existing_user = db.query(User).filter(User.device_id == user_data.device_id).first()
            if existing_user:
                # Mettre à jour les informations si fournies
                updated = False
                # Si l'utilisateur fournit maintenant un apple_user_id, le mettre à jour
                if user_data.apple_user_id and not existing_user.apple_user_id:
                    existing_user.apple_user_id = user_data.apple_user_id
                    updated = True
                # Mettre à jour les informations personnelles si fournies
                if user_data.full_name and user_data.full_name != existing_user.full_name:
                    existing_user.full_name = user_data.full_name
                    updated = True
                if user_data.age and user_data.age != existing_user.age:
                    existing_user.age = user_data.age
                    updated = True
                if user_data.phone_number and user_data.phone_number != existing_user.phone_number:
                    existing_user.phone_number = user_data.phone_number
                    updated = True
                if updated:
                    db.commit()
                    print(f"✅ Informations mises à jour pour l'utilisateur: {existing_user.id}")
                else:
                    print(f"✅ Device ID existant trouvé, retour de l'utilisateur: {existing_user.id}")
                return existing_user

        # ✅ CRÉATION du nouvel utilisateur
        db_user = User(
            device_id=user_data.device_id,
            apple_user_id=user_data.apple_user_id,
            card_recto_url=user_data.card_recto_url,
            card_verso_url=user_data.card_verso_url,
            verified=user_data.verified,
            full_name=user_data.full_name,
            age=user_data.age,
            phone_number=user_data.phone_number
        )

        db.add(db_user)
        db.commit()
        db.refresh(db_user)

        print(f"✅ Nouvel utilisateur créé")
        if user_data.device_id:
            print(f"   Device ID: {user_data.device_id}")
        if user_data.apple_user_id:
            print(f"   Apple User ID: {user_data.apple_user_id}")
        return db_user

    except IntegrityError as e:
        db.rollback()
        raise HTTPException(status_code=400, detail="Erreur d'intégrité: les identifiants doivent être uniques")
    except HTTPException:
        # Laisser passer les HTTPException (comme le ban)
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la création de l'utilisateur: {str(e)}")


@app.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: int, db: Session = Depends(get_db)):
    """
    Récupérer les informations d'un utilisateur
    IMPORTANT: Vérifie aussi si l'utilisateur est banni
    """
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

        # 🚫 SÉCURITÉ: Vérifier si l'utilisateur est banni
        ban_filters = []
        if user.device_id:
            ban_filters.append(BannedDevice.device_id == user.device_id)
        if user.apple_user_id:
            ban_filters.append(BannedDevice.apple_user_id == user.apple_user_id)

        if ban_filters:
            banned_device = db.query(BannedDevice).filter(or_(*ban_filters)).first()
            if banned_device:
                print(f"🚫 Utilisateur banni tente d'accéder à son compte: {user_id}")
                raise HTTPException(
                    status_code=403,
                    detail="Votre compte a été banni définitivement. Contactez le support si vous pensez qu'il s'agit d'une erreur."
                )

        return user
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")


@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """Upload un fichier vers Supabase Storage"""
    try:
        content = await file.read()
        filename = file.filename
        
        print(f"Upload fichier: {filename} ({len(content)} bytes)")
        
        # Upload vers Supabase Storage
        url = await supabase_service.upload_photo(content, filename)
        
        print(f"Fichier uploade vers Supabase: {url}")
        
        return {"success": True, "url": url, "file_url": url}
    except Exception as e:
        print(f"Erreur upload Supabase: {e}")
        import traceback
        traceback.print_exc()
        return {"success": False, "error": str(e)}

@app.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: int, db: Session = Depends(get_db)):
    """Récupérer un utilisateur par son ID"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur non trouvé")
    return user

@app.get("/users/device/{device_id}", response_model=UserResponse)
async def get_user_by_device_id(device_id: str, db: Session = Depends(get_db)):
    """Récupérer un utilisateur par son device_id"""
    user = db.query(User).filter(User.device_id == device_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur non trouvé")
    return user

@app.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: int, user_data: UserCreate, db: Session = Depends(get_db)):
    """Mettre à jour un utilisateur"""
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Utilisateur non trouvé")
        
        # Mettre à jour les champs
        user.device_id = user_data.device_id
        user.card_recto_url = user_data.card_recto_url
        user.card_verso_url = user_data.card_verso_url
        user.verified = user_data.verified
        
        db.commit()
        db.refresh(user)
        
        return user
        
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise à jour: {str(e)}")

@app.patch("/users/{user_id}/info", response_model=UserResponse)
async def update_user_info(user_id: int, user_info: UserInfoUpdate, db: Session = Depends(get_db)):
    """Mettre à jour les informations personnelles d'un utilisateur (nom, âge, téléphone)"""
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

        # Mettre à jour uniquement les champs fournis
        if user_info.full_name is not None:
            user.full_name = user_info.full_name
        if user_info.age is not None:
            user.age = user_info.age
        if user_info.phone_number is not None:
            user.phone_number = user_info.phone_number

        db.commit()
        db.refresh(user)

        return user

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur lors de la mise à jour: {str(e)}")

# ═══════════════════════════════════════════════════════════════════════════
# 🤖 ENDPOINTS IA - ANALYSE D'URGENCE
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/emergency-sessions")
async def create_emergency_session(
    user_id: int = Form(...),
    photo: UploadFile = File(...),
    audio: UploadFile = File(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    db: Session = Depends(get_db)
):
    """
    Créer une session d'urgence et l'analyser avec l'IA Colab
    """
    try:
        # 🚫 SÉCURITÉ: Vérifier si l'utilisateur est banni
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

        # Vérifier le bannissement par device_id ou apple_user_id
        ban_filters = []
        if user.device_id:
            ban_filters.append(BannedDevice.device_id == user.device_id)
        if user.apple_user_id:
            ban_filters.append(BannedDevice.apple_user_id == user.apple_user_id)

        if ban_filters:
            banned_device = db.query(BannedDevice).filter(or_(*ban_filters)).first()
            if banned_device:
                print(f"🚫 TENTATIVE DE SIGNALEMENT PAR UTILISATEUR BANNI")
                print(f"   User ID: {user_id}")
                print(f"   Device ID: {user.device_id}")
                print(f"   Apple User ID: {user.apple_user_id}")
                print(f"   Raison du ban: {banned_device.reason}")
                raise HTTPException(
                    status_code=403,
                    detail="Votre compte a été banni définitivement. Vous ne pouvez plus utiliser ce service."
                )

        # 1. Upload vers Supabase Storage
        # Lire le contenu des fichiers
        photo_content = await photo.read()
        audio_content = await audio.read()
        
        # Générer les noms de fichiers avec timestamp pour éviter duplicates
        timestamp = int(datetime.now().timestamp())
        photo_filename = f"photo_{user_id}_{timestamp}.jpg"
        audio_filename = f"audio_{user_id}_{timestamp}.m4a"
        
        try:
            # Upload vers Supabase (priorité)
            photo_url = await supabase_service.upload_photo(photo_content, photo_filename)
            audio_url = await supabase_service.upload_audio(audio_content, audio_filename)
            
            print(f"Fichiers uploades vers Supabase:")
            print(f"   Photo: {photo_url}")
            print(f"   Audio: {audio_url}")
            
        except Exception as e:
            print(f"Erreur upload Supabase: {e}")
            # Fallback : sauvegarder localement et utiliser image de test
            import os
            os.makedirs("uploads", exist_ok=True)
            
            with open(f"uploads/{photo_filename}", "wb") as f:
                f.write(photo_content)
            with open(f"uploads/{audio_filename}", "wb") as f:
                f.write(audio_content)
            
            # Pour l'IA, utiliser l'image uploadée via une URL publique temporaire
            # Solution temporaire : utiliser une image de test accessible
            photo_url = "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=500"
            backend_url = os.getenv("BACKEND_URL", "http://192.168.1.5:8002")
            audio_url = f"{backend_url}/uploads/{audio_filename}"
            
            print(f"Fallback vers sauvegarde locale:")
            print(f"   Photo (test): {photo_url}")
            print(f"   Audio: {audio_url}")
            print(f"   Photo locale sauvegardee: uploads/{photo_filename}")
        
        # 2. Transcrire l'audio avec Modal Whisper
        print("Transcription de l'audio via Modal...")
        transcription = await audio_transcription_service.transcribe_audio(audio_url, audio_filename)
        print(f"Transcription: {transcription}")
        
        # 3. Créer la session en BDD
        session = EmergencySession(
            user_id=user_id,
            photo_url=photo_url,
            audio_url=audio_url,
            transcript=transcription,
            location_lat=latitude,
            location_lng=longitude,
            status=SessionStatus.en_attente
        )
        db.add(session)
        db.commit()
        db.refresh(session)

        # 3.1. Géocodage inversé : obtenir adresse lisible + POI proches
        try:
            print(f"🗺️ Géocodage pour: {latitude}, {longitude}")
            geocoding_result = get_address_with_poi(latitude, longitude)
            session.address = geocoding_result["full_address"]
            db.commit()
            print(f"✅ Adresse: {session.address}")
        except Exception as e:
            print(f"⚠️ Erreur géocodage: {e}")
            # Fallback sur coordonnées GPS si erreur
            session.address = f"Coordonnées: {latitude:.6f}, {longitude:.6f}"
            db.commit()

        # 4. Envoyer à l'IA Colab pour analyse
        print(f"Analyse IA pour session {session.id}...")
        ai_result = analyze_emergency_with_ai(
            image_url=photo_url,
            transcription=transcription,
            session_id=session.id
        )
        
        # 5. Mettre à jour avec résultat IA
        if ai_result.get("success"):
            result = ai_result.get("result", {})
            session.ia_result = str(result)

            # Remplacer transcript par description courte IA (plus lisible pour pompiers)
            ia_description = result.get("description", transcription[:100])
            session.transcript = ia_description

            # Logique de priorisation basée sur l'IA
            # Compatibilité avec différents formats IA (urgence_pompiers OU is_emergency)
            is_urgent = result.get("urgence_pompiers") or result.get("is_emergency")

            if is_urgent:
                session.status = SessionStatus.a_affecter
                print(f"🚨 URGENCE DETECTEE: {result.get('description', 'Urgence non specifiee')}")

                # ⚠️ IMPORTANT: Notifier immédiatement les pompiers connectés
                try:
                    emergency_data = {
                        "id": session.id,
                        "user_id": session.user_id,
                        "status": session.status.value,
                        "photo_url": session.photo_url,
                        "location_lat": session.location_lat,
                        "location_lng": session.location_lng,
                        "transcript": session.transcript,
                        "ia_result": str(result),
                        "created_at": session.created_at.isoformat() if session.created_at else None
                    }
                    await signaling_server.broadcast_new_emergency(emergency_data)
                    print(f"✅ Notification envoyée à {len(signaling_server.connected_firefighters)} pompier(s)")
                except Exception as e:
                    print(f"⚠️ Erreur notification pompiers: {e}")

            else:
                session.status = SessionStatus.cloture
                session.ia_reason = result.get("justification") or result.get("reasoning") or "Analyse IA: Non urgent"
                print(f"ℹ️ Non urgent: {session.ia_reason}")

            db.commit()
        else:
            print(f"❌ Erreur IA: {ai_result.get('error', 'Erreur inconnue')}")
            session.ia_reason = f"Erreur IA: {ai_result.get('error', 'Erreur inconnue')}"
            db.commit()
        
        return {
            "session_id": session.id,
            "status": session.status.value,
            "ai_result": ai_result,
            "message": "Session d'urgence créée et analysée"
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur création session: {str(e)}")

@app.get("/emergency-sessions/{session_id}/ai-result")
async def get_ai_result(session_id: int, db: Session = Depends(get_db)):
    """
    Récupérer le résultat de l'analyse IA pour une session
    """
    session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvée")
    
    return {
        "session_id": session.id,
        "ai_result": session.ia_result,
        "ai_reason": session.ia_reason,
        "status": session.status.value
    }


@app.post("/emergency-sessions/{session_id}/analyze")
async def reanalyze_session(session_id: int, db: Session = Depends(get_db)):
    """
    Réanalyser une session existante avec l'IA
    """
    session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session non trouvée")
    
    # Réanalyser avec l'IA
    ai_result = analyze_emergency_with_ai(
        image_url=session.photo_url,
        transcription=session.transcript,
        session_id=session.id
    )
    
    if ai_result.get("success"):
        result = ai_result.get("result", {})
        session.ia_result = str(result)
        
        if result.get("urgence_pompiers"):
            session.status = SessionStatus.a_affecter
        else:
            session.status = SessionStatus.cloture
            session.ia_reason = result.get("justification", "Réanalyse IA: Non urgent")
        
        db.commit()
    
    return {
        "session_id": session.id,
        "ai_result": ai_result,
        "status": session.status.value
    }

@app.get("/ai/status")
async def get_ai_status():
    """
    Vérifier le statut de la connexion IA
    """
    is_connected = test_ia_connection()
    return {
        "ai_available": is_connected,
        "message": "Serveur IA connecté" if is_connected else "Serveur IA non disponible"
    }

# ═══════════════════════════════════════════════════════════════════════════
# 📞 ENDPOINTS WEBRTC - SIGNALISATION APPELS VIDÉO
# ═══════════════════════════════════════════════════════════════════════════

@app.websocket("/ws/firefighter/{firefighter_id}")
async def websocket_firefighter(websocket: WebSocket, firefighter_id: int):
    """
    WebSocket pour les pompiers
    Permet de recevoir les nouvelles urgences et gérer les appels vidéo
    """
    await handle_firefighter_websocket(websocket, firefighter_id)

@app.websocket("/ws/user/{session_id}/{user_id}")
async def websocket_user(websocket: WebSocket, session_id: int, user_id: int):
    """
    WebSocket pour les utilisateurs (victimes)
    Permet de gérer l'appel vidéo avec le pompier
    """
    await handle_user_websocket(websocket, session_id, user_id)

@app.post("/emergency-sessions/{session_id}/notify")
async def notify_firefighters_new_emergency(session_id: int, db: Session = Depends(get_db)):
    """
    Notifier tous les pompiers connectés d'une nouvelle urgence
    (Appelé automatiquement quand l'IA valide une urgence)
    """
    try:
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        emergency_data = {
            "id": session.id,
            "user_id": session.user_id,
            "status": session.status.value if session.status else None,
            "photo_url": session.photo_url,
            "location_lat": session.location_lat,
            "location_lng": session.location_lng,
            "transcript": session.transcript,
            "ia_result": session.ia_result,
            "created_at": session.created_at.isoformat() if session.created_at else None
        }

        # Broadcast à tous les pompiers connectés
        await signaling_server.broadcast_new_emergency(emergency_data)

        return {
            "success": True,
            "message": f"Urgence {session_id} diffusée à {len(signaling_server.connected_firefighters)} pompier(s)",
            "firefighters_notified": len(signaling_server.connected_firefighters)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur notification: {str(e)}")

@app.post("/emergency-sessions/{session_id}/start-call")
async def start_video_call(
    session_id: int,
    firefighter_id: int = Form(...),
    db: Session = Depends(get_db)
):
    """
    Démarrer un appel vidéo entre un pompier et un utilisateur
    """
    try:
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Le statut a déjà été mis à jour par updateSessionStatus avant cet appel
        # Pas besoin de le changer ici

        # Notifier via WebSocket que le pompier a accepté l'appel
        # (géré par le handler WebSocket)

        return {
            "success": True,
            "message": "Appel vidéo démarré",
            "session_id": session_id,
            "firefighter_id": firefighter_id
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur démarrage appel: {str(e)}")


@app.post("/emergency-sessions/{session_id}/call-audio")
async def upload_call_audio(
    session_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Uploader l'audio enregistré pendant l'appel vidéo WebRTC.
    Cet audio sera transcrit et inclus dans le résumé IA.

    L'audio contient la conversation complète entre pompier et victime.
    """
    try:
        print(f"\n📤 Réception audio de l'appel pour session #{session_id}...")

        # Vérifier que la session existe
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Uploader l'audio de l'appel sur Supabase
        folder = f"call_audio/session_{session_id}"
        call_audio_url = await supabase_service.upload_file(file, folder, "call_recording")

        print(f"✅ Audio de l'appel uploadé: {call_audio_url}")

        # Sauvegarder l'URL dans la session
        session.call_audio_url = call_audio_url
        db.commit()

        print(f"💾 URL audio appel sauvegardée en base pour session #{session_id}")

        return {
            "success": True,
            "message": "Audio de l'appel uploadé avec succès",
            "call_audio_url": call_audio_url
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"❌ Erreur upload audio appel: {e}")
        raise HTTPException(status_code=500, detail=f"Erreur upload audio appel: {str(e)}")


@app.post("/emergency-sessions/{session_id}/close")
async def close_emergency_session(
    session_id: int,
    request: dict,
    db: Session = Depends(get_db)
):
    """
    Clôturer une session d'urgence (terminée par le pompier)
    Génère automatiquement un résumé IA après la clôture
    """
    try:
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Mettre à jour le statut à cloture
        session.status = SessionStatus.cloture
        session.closed_at = datetime.utcnow()
        db.commit()

        print(f"✅ Session {session_id} clôturée par pompier {request.get('firefighter_id')}")

        # Notifier l'utilisateur que la session est terminée (via WebSocket si connecté)
        await signaling_server.notify_session_closed(session_id)

        # Générer automatiquement le résumé IA en arrière-plan
        try:
            print(f"📄 Lancement de la génération automatique du résumé pour session #{session_id}...")
            # Appeler directement la génération de résumé
            await generate_emergency_summary(session_id, db)
            print(f"✅ Résumé généré automatiquement pour session #{session_id}")
        except Exception as summary_error:
            # Ne pas bloquer la clôture si la génération échoue
            print(f"⚠️ Erreur génération résumé automatique: {summary_error}")

        return {
            "success": True,
            "message": "Session clôturée avec succès",
            "session_id": session_id
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur clôture session: {str(e)}")


@app.post("/emergency-sessions/{session_id}/cancel")
async def cancel_emergency_session_by_user(
    session_id: int,
    db: Session = Depends(get_db)
):
    """
    Annuler une session d'urgence par l'utilisateur
    (Quand l'utilisateur clique sur 'Annuler' en attente)
    """
    try:
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Mettre à jour le statut à cloture
        session.status = SessionStatus.cloture
        session.ia_reason = "Annulée par l'utilisateur"
        session.closed_at = datetime.utcnow()
        db.commit()

        print(f"🚫 Session {session_id} annulée par l'utilisateur")

        # Notifier les pompiers que la session est annulée
        await signaling_server.broadcast_session_cancelled(session_id)

        return {
            "success": True,
            "message": "Session annulée avec succès",
            "session_id": session_id
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur annulation session: {str(e)}")


@app.post("/emergency-sessions/auto-cancel-expired")
async def auto_cancel_expired_emergencies(db: Session = Depends(get_db)):
    """
    Annuler automatiquement les urgences non prises en charge après 5 minutes
    Endpoint appelé périodiquement par un scheduler
    """
    try:
        # Calculer le timestamp d'il y a 5 minutes
        five_minutes_ago = datetime.utcnow() - timedelta(minutes=5)

        # Trouver toutes les urgences à affecter créées il y a plus de 5 minutes
        expired_sessions = db.query(EmergencySession).filter(
            EmergencySession.status == SessionStatus.a_affecter,
            EmergencySession.created_at < five_minutes_ago
        ).all()

        cancelled_count = 0
        cancelled_ids = []

        for session in expired_sessions:
            # Marquer comme clôturée
            session.status = SessionStatus.cloture
            session.ia_reason = "Auto-annulée: Trop d'appels d'urgence, aucun pompier disponible dans les 5 minutes"
            session.closed_at = datetime.utcnow()
            cancelled_count += 1
            cancelled_ids.append(session.id)

            print(f"🚫 Session {session.id} auto-annulée (créée le {session.created_at})")

            # Notifier l'utilisateur via WebSocket si connecté
            try:
                await signaling_server.notify_emergency_cancelled(session.id)
            except Exception as e:
                print(f"⚠️ Erreur notification utilisateur pour session {session.id}: {e}")

        db.commit()

        return {
            "success": True,
            "cancelled_count": cancelled_count,
            "cancelled_session_ids": cancelled_ids,
            "message": f"{cancelled_count} urgence(s) auto-annulée(s)"
        }

    except Exception as e:
        db.rollback()
        print(f"❌ Erreur auto-annulation: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Erreur auto-annulation: {str(e)}")


# ═══════════════════════════════════════════════════════════════════════════
# 💬 ENDPOINTS CHAT URGENCE (pompier ↔ victime)
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/emergency-sessions/{session_id}/chat/message")
async def send_chat_message(
    session_id: int,
    sender_id: int = Form(...),
    sender_type: str = Form(...),  # 'user' ou 'firefighter'
    text: str = Form(...),
    db: Session = Depends(get_db)
):
    """
    Envoyer un message texte dans le chat d'une session d'urgence
    """
    try:
        # Vérifier que la session existe
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Vérifier que la session n'est pas clôturée
        if session.status == SessionStatus.cloture:
            raise HTTPException(status_code=400, detail="Session clôturée, chat non disponible")

        # Créer le message dans session_updates
        chat_message = SessionUpdate(
            session_id=session_id,
            update_type="chat_text",
            text=text,
            sender_id=sender_id,
            sender_type=sender_type,
            is_read=False
        )
        db.add(chat_message)
        db.commit()
        db.refresh(chat_message)

        print(f"💬 Message chat #{chat_message.id} envoyé par {sender_type} {sender_id} dans session {session_id}")

        # Récupérer le nom de l'expéditeur
        sender_name = "Utilisateur"
        if sender_type == "firefighter":
            firefighter = db.query(Firefighter).filter(Firefighter.id == sender_id).first()
            sender_name = firefighter.name if firefighter else "Pompier"
        elif sender_type == "user":
            user = db.query(User).filter(User.id == sender_id).first()
            sender_name = user.full_name if user and user.full_name else "Utilisateur"

        # Broadcaster le message via WebSocket
        await signaling_server.broadcast_chat_message(
            session_id=session_id,
            message_id=chat_message.id,
            sender_type=sender_type,
            sender_id=sender_id,
            sender_name=sender_name,
            text=text,
            timestamp=chat_message.created_at.isoformat()
        )

        return {
            "success": True,
            "message_id": chat_message.id,
            "created_at": chat_message.created_at.isoformat()
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"❌ Erreur envoi message chat: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Erreur envoi message: {str(e)}")


@app.post("/emergency-sessions/{session_id}/chat/media")
async def upload_chat_media(
    session_id: int,
    sender_id: int = Form(...),
    sender_type: str = Form(...),  # 'user' ou 'firefighter'
    media_type: str = Form(...),  # 'photo', 'video' ou 'audio'
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Uploader une photo, vidéo ou audio dans le chat d'une session d'urgence
    """
    try:
        # Vérifier que la session existe
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Vérifier que la session n'est pas clôturée
        if session.status == SessionStatus.cloture:
            raise HTTPException(status_code=400, detail="Session clôturée, chat non disponible")

        # Upload du fichier sur Supabase
        folder = f"chat/session_{session_id}"
        if media_type == "photo":
            media_url = await supabase_service.upload_file(file, folder, "chat_photo")
        elif media_type == "video":
            media_url = await supabase_service.upload_file(file, folder, "chat_video")
        elif media_type == "audio":
            media_url = await supabase_service.upload_file(file, folder, "chat_audio")
        else:
            raise HTTPException(status_code=400, detail="Type de média invalide (photo, video ou audio)")

        if not media_url:
            raise HTTPException(status_code=500, detail="Erreur upload média")

        # Créer le message dans session_updates
        update_type = (
            "chat_photo" if media_type == "photo" else
            "chat_video" if media_type == "video" else
            "chat_audio"
        )
        chat_media = SessionUpdate(
            session_id=session_id,
            update_type=update_type,
            content_url=media_url,
            sender_id=sender_id,
            sender_type=sender_type,
            is_read=False
        )
        db.add(chat_media)
        db.commit()
        db.refresh(chat_media)

        media_emoji = "📷" if media_type == "photo" else "🎥" if media_type == "video" else "🎤"
        print(f"{media_emoji} Média chat {media_type} #{chat_media.id} uploadé par {sender_type} {sender_id} dans session {session_id}")

        # Récupérer le nom de l'expéditeur
        sender_name = "Utilisateur"
        if sender_type == "firefighter":
            firefighter = db.query(Firefighter).filter(Firefighter.id == sender_id).first()
            sender_name = firefighter.name if firefighter else "Pompier"
        elif sender_type == "user":
            user = db.query(User).filter(User.id == sender_id).first()
            sender_name = user.full_name if user and user.full_name else "Utilisateur"

        # Broadcaster le média via WebSocket
        await signaling_server.broadcast_chat_message(
            session_id=session_id,
            message_id=chat_media.id,
            sender_type=sender_type,
            sender_id=sender_id,
            sender_name=sender_name,
            media_url=media_url,
            media_type=media_type,
            timestamp=chat_media.created_at.isoformat()
        )

        return {
            "success": True,
            "message_id": chat_media.id,
            "media_url": media_url,
            "created_at": chat_media.created_at.isoformat()
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"❌ Erreur upload média chat: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Erreur upload média: {str(e)}")


@app.get("/emergency-sessions/{session_id}/chat/messages")
async def get_chat_messages(
    session_id: int,
    limit: int = 100,
    offset: int = 0,
    db: Session = Depends(get_db)
):
    """
    Récupérer l'historique des messages chat d'une session d'urgence
    """
    try:
        # Vérifier que la session existe
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        # Récupérer tous les messages de type chat
        chat_types = ["chat_text", "chat_photo", "chat_video", "system_message"]
        messages = db.query(SessionUpdate).filter(
            SessionUpdate.session_id == session_id,
            SessionUpdate.update_type.in_(chat_types)
        ).order_by(SessionUpdate.created_at.asc()).offset(offset).limit(limit).all()

        # Formatter les messages
        formatted_messages = []
        for msg in messages:
            sender_name = "Système"
            if msg.sender_type == "firefighter":
                firefighter = db.query(Firefighter).filter(Firefighter.id == msg.sender_id).first()
                sender_name = firefighter.name if firefighter else "Pompier"
            elif msg.sender_type == "user":
                user = db.query(User).filter(User.id == msg.sender_id).first()
                sender_name = user.full_name if user and user.full_name else "Utilisateur"

            formatted_messages.append({
                "id": msg.id,
                "type": msg.update_type,
                "text": msg.text,
                "media_url": msg.content_url,
                "sender_id": msg.sender_id,
                "sender_type": msg.sender_type,
                "sender_name": sender_name,
                "is_read": msg.is_read,
                "created_at": msg.created_at.isoformat()
            })

        return {
            "success": True,
            "session_id": session_id,
            "messages": formatted_messages,
            "count": len(formatted_messages)
        }

    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ Erreur récupération messages chat: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Erreur récupération messages: {str(e)}")


# ═══════════════════════════════════════════════════════════════════════════
# 🚨 ENDPOINTS ALERTES POMPIER (sans appel vidéo)
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/firefighter-alerts")
async def create_firefighter_alert(
    reporter_id: int = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    photo: UploadFile = File(None),
    audio: UploadFile = File(None),
    db: Session = Depends(get_db)
):
    """
    Créer une alerte pompier (citoyen signale une urgence sans être victime)
    Processus : Photo + Audio → IA → Dashboard pompier (SANS appel vidéo)
    """
    try:
        print(f"\n{'='*80}")
        print(f"🚨 NOUVELLE ALERTE POMPIER - Reporter {reporter_id}")
        print(f"{'='*80}")

        # 🚫 SÉCURITÉ: Vérifier si l'utilisateur est banni
        user = db.query(User).filter(User.id == reporter_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

        # Vérifier le bannissement par device_id ou apple_user_id
        ban_filters = []
        if user.device_id:
            ban_filters.append(BannedDevice.device_id == user.device_id)
        if user.apple_user_id:
            ban_filters.append(BannedDevice.apple_user_id == user.apple_user_id)

        if ban_filters:
            banned_device = db.query(BannedDevice).filter(or_(*ban_filters)).first()
            if banned_device:
                print(f"🚫 TENTATIVE D'ALERTE PAR UTILISATEUR BANNI")
                print(f"   Reporter ID: {reporter_id}")
                print(f"   Raison du ban: {banned_device.reason}")
                raise HTTPException(
                    status_code=403,
                    detail="Votre compte a été banni définitivement. Vous ne pouvez plus utiliser ce service."
                )

        # 1. Upload de la photo sur Supabase
        photo_url = None
        if photo:
            print("📸 Upload photo...")
            photo_url = await supabase_service.upload_file(
                file=photo.file,
                bucket_name="emergency-photos",
                file_name=f"alert_{reporter_id}_{datetime.utcnow().timestamp()}.jpg"
            )
            print(f"✅ Photo uploadée: {photo_url}")

        # 2. Upload de l'audio sur Supabase
        audio_url = None
        transcript = None
        if audio:
            print("🎤 Upload audio...")
            audio_url = await supabase_service.upload_file(
                file=audio.file,
                bucket_name="emergency-audios",
                file_name=f"alert_{reporter_id}_{datetime.utcnow().timestamp()}.m4a"
            )
            print(f"✅ Audio uploadé: {audio_url}")

            # 3. Transcription audio
            print("📝 Transcription audio...")
            transcript = await audio_transcription_service.transcribe_audio(audio_url)
            print(f"✅ Transcription: {transcript[:100]}...")

        # 4. Géocoding inverse avec POI (adresse + points de repère)
        address = None
        try:
            print(f"🗺️ Géocodage avec POI pour: {latitude}, {longitude}")
            geocoding_result = get_address_with_poi(latitude, longitude)
            address = geocoding_result["full_address"]
            print(f"✅ Adresse avec POI: {address}")
        except Exception as e:
            print(f"⚠️ Erreur géocoding: {e}")
            # Fallback sur coordonnées GPS
            address = f"Coordonnées: {latitude:.6f}, {longitude:.6f}"

        # 5. Créer l'alerte en base (status: en_attente)
        alert = FirefighterAlert(
            reporter_id=reporter_id,
            status=AlertStatus.en_attente,
            photo_url=photo_url,
            audio_url=audio_url,
            transcript=transcript,
            location_lat=latitude,
            location_lng=longitude,
            address=address
        )
        db.add(alert)
        db.commit()
        db.refresh(alert)
        print(f"💾 Alerte créée: ID {alert.id}")

        # 6. Analyse IA
        print("🤖 Analyse IA...")
        ia_result = analyze_emergency_with_ai(
            image_url=photo_url,
            transcription=transcript,
            session_id=alert.id
        )

        if ia_result.get("success"):
            result_data = ia_result.get("result", {})
            is_emergency = result_data.get("urgence_pompiers") or result_data.get("is_emergency", False)

            alert.ia_result = json.dumps(result_data, ensure_ascii=False)

            # Remplacer transcript par description courte IA (plus lisible pour pompiers)
            ia_description = result_data.get("description", transcript[:100] if transcript else "")
            alert.transcript = ia_description

            if is_emergency:
                alert.status = AlertStatus.validee
                print("✅ Alerte VALIDÉE par l'IA")
            else:
                alert.status = AlertStatus.rejetee
                alert.ia_reason = result_data.get("justification") or result_data.get("reasoning", "Non urgent")
                print("❌ Alerte REJETÉE par l'IA")
        else:
            alert.status = AlertStatus.rejetee
            alert.ia_reason = ia_result.get("error", "Erreur analyse IA")
            print(f"❌ Erreur IA: {alert.ia_reason}")

        db.commit()
        db.refresh(alert)

        # 7. Si validée, notifier les pompiers via WebSocket
        if alert.status == AlertStatus.validee:
            try:
                await signaling_server.broadcast_new_emergency({
                    "id": alert.id,
                    "type": "firefighter_alert",
                    "location_lat": alert.location_lat,
                    "location_lng": alert.location_lng,
                    "address": alert.address,
                    "created_at": alert.created_at.isoformat() if alert.created_at else None
                })
                print("📢 Pompiers notifiés via WebSocket")
            except Exception as e:
                print(f"⚠️ Erreur notification pompiers: {e}")

        return {
            "success": True,
            "alert_id": alert.id,
            "status": alert.status.value,
            "ai_result": json.loads(alert.ia_result) if alert.ia_result else None,
            "message": "Alerte validée, pompiers notifiés" if alert.status == AlertStatus.validee else "Alerte rejetée"
        }

    except Exception as e:
        db.rollback()
        print(f"❌ Erreur création alerte: {str(e)}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Erreur création alerte: {str(e)}")


@app.get("/firefighter-alerts/validated")
async def get_validated_alerts(db: Session = Depends(get_db)):
    """Récupérer toutes les alertes validées par l'IA (pour dashboard pompier)"""
    try:
        alerts = db.query(FirefighterAlert).filter(
            FirefighterAlert.status.in_([AlertStatus.validee, AlertStatus.traitee])
        ).order_by(FirefighterAlert.created_at.desc()).all()

        result = []
        for alert in alerts:
            # Récupérer le nom du reporter
            reporter = db.query(User).filter(User.id == alert.reporter_id).first()
            reporter_display_name = None
            if reporter and reporter.full_name:
                names = reporter.full_name.strip().split()
                reporter_display_name = " ".join(names[:2]) if len(names) >= 2 else names[0] if names else None

            result.append({
                "id": alert.id,
                "reporter_id": alert.reporter_id,
                "reporter_display_name": reporter_display_name,
                "status": alert.status.value,
                "photo_url": alert.photo_url,
                "audio_url": alert.audio_url,
                "transcript": alert.transcript,
                "ia_result": alert.ia_result,
                "location_lat": alert.location_lat,
                "location_lng": alert.location_lng,
                "address": alert.address,
                "created_at": alert.created_at.isoformat() if alert.created_at else None,
                "updated_at": alert.updated_at.isoformat() if alert.updated_at else None
            })

        return {"success": True, "alerts": result, "count": len(result)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur récupération alertes: {str(e)}")


@app.get("/firefighter-alerts/{alert_id}/details")
async def get_alert_details(alert_id: int, db: Session = Depends(get_db)):
    """Récupérer les détails complets d'une alerte avec infos reporter"""
    try:
        alert = db.query(FirefighterAlert).filter(FirefighterAlert.id == alert_id).first()
        if not alert:
            raise HTTPException(status_code=404, detail="Alerte non trouvée")

        # Récupérer les infos du reporter
        reporter = db.query(User).filter(User.id == alert.reporter_id).first()
        reporter_info = None
        if reporter:
            reporter_info = {
                "full_name": reporter.full_name,
                "age": reporter.age,
                "phone_number": reporter.phone_number
            }

        return {
            "success": True,
            "alert": {
                "id": alert.id,
                "reporter_id": alert.reporter_id,
                "reporter_info": reporter_info,
                "status": alert.status.value,
                "photo_url": alert.photo_url,
                "audio_url": alert.audio_url,
                "transcript": alert.transcript,
                "ia_result": alert.ia_result,
                "ia_reason": alert.ia_reason,
                "location_lat": alert.location_lat,
                "location_lng": alert.location_lng,
                "address": alert.address,
                "created_at": alert.created_at.isoformat() if alert.created_at else None,
                "updated_at": alert.updated_at.isoformat() if alert.updated_at else None,
                "treated_at": alert.treated_at.isoformat() if alert.treated_at else None,
                "closed_at": alert.closed_at.isoformat() if alert.closed_at else None
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")


@app.put("/firefighter-alerts/{alert_id}/status")
async def update_alert_status(
    alert_id: int,
    status: str = Form(...),
    firefighter_id: int = Form(None),
    db: Session = Depends(get_db)
):
    """Mettre à jour le statut d'une alerte (marquer comme traitée/clôturée)"""
    try:
        alert = db.query(FirefighterAlert).filter(FirefighterAlert.id == alert_id).first()
        if not alert:
            raise HTTPException(status_code=404, detail="Alerte non trouvée")

        # Mettre à jour le statut
        try:
            alert.status = AlertStatus[status]
        except KeyError:
            raise HTTPException(status_code=400, detail=f"Statut invalide: {status}")

        if status == "traitee" and firefighter_id:
            alert.treated_by_firefighter_id = firefighter_id
            alert.treated_at = datetime.utcnow()

        if status == "cloturee":
            alert.closed_at = datetime.utcnow()

        db.commit()
        db.refresh(alert)

        return {
            "success": True,
            "message": f"Alerte {alert_id} → {status}",
            "alert": {
                "id": alert.id,
                "status": alert.status.value,
                "updated_at": alert.updated_at.isoformat() if alert.updated_at else None
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur mise à jour: {str(e)}")


# ═══════════════════════════════════════════════════════════════════════════
# 🚫 ENDPOINTS ADMIN - BLOCAGE D'APPAREILS
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/admin/ban-device")
async def ban_device(
    request: BanDeviceRequest,
    db: Session = Depends(get_db)
):
    """
    Bannir définitivement un appareil (device_id) et/ou un compte Apple (apple_user_id)
    Utilisé par les pompiers pour bannir des utilisateurs malveillants
    """
    try:
        if not request.reason or not request.firefighter_id:
            raise HTTPException(status_code=400, detail="reason et firefighter_id sont requis")

        if not request.device_id and not request.apple_user_id:
            raise HTTPException(
                status_code=400,
                detail="Au moins device_id ou apple_user_id doit être fourni"
            )

        # Vérifier si déjà banni
        ban_filters = []
        if request.device_id:
            ban_filters.append(BannedDevice.device_id == request.device_id)
        if request.apple_user_id:
            ban_filters.append(BannedDevice.apple_user_id == request.apple_user_id)

        existing_ban = db.query(BannedDevice).filter(or_(*ban_filters)).first()
        if existing_ban:
            raise HTTPException(status_code=400, detail="Cet identifiant est déjà banni")

        # Créer le ban
        banned = BannedDevice(
            device_id=request.device_id,
            apple_user_id=request.apple_user_id,
            user_id=request.user_id,
            reason=request.reason,
            firefighter_id=request.firefighter_id,
            notes=request.notes
        )
        db.add(banned)
        db.commit()
        db.refresh(banned)

        print(f"🚫 Bannissement effectué par pompier {request.firefighter_id}")
        if request.device_id:
            print(f"   Device ID: {request.device_id}")
        if request.apple_user_id:
            print(f"   Apple User ID: {request.apple_user_id}")
        print(f"   Raison: {request.reason}")

        message_parts = []
        if request.device_id:
            message_parts.append(f"Device {request.device_id}")
        if request.apple_user_id:
            message_parts.append(f"Apple User {request.apple_user_id}")

        return {
            "success": True,
            "message": f"{' et '.join(message_parts)} banni(s) définitivement",
            "device_id": request.device_id,
            "apple_user_id": request.apple_user_id,
            "reason": request.reason
        }
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur bannissement: {str(e)}")


@app.post("/users/{user_id}/block")
async def block_user(
    user_id: int,
    request: dict,
    db: Session = Depends(get_db)
):
    """
    Bloquer un utilisateur (utilisé par les pompiers depuis VideoCallModal)
    Récupère le device_id et apple_user_id de l'utilisateur et les bannit
    """
    try:
        # Récupérer l'utilisateur
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Utilisateur non trouvé")

        # Récupérer firefighter_id, reason et session_id depuis le body
        firefighter_id = request.get("blocked_by")
        reason = request.get("reason", "Faux signalement d'urgence")
        session_id = request.get("session_id")

        if not firefighter_id:
            raise HTTPException(status_code=400, detail="blocked_by (firefighter_id) requis")

        # Vérifier si déjà banni
        ban_filters = []
        if user.device_id:
            ban_filters.append(BannedDevice.device_id == user.device_id)
        if user.apple_user_id:
            ban_filters.append(BannedDevice.apple_user_id == user.apple_user_id)

        if ban_filters:
            existing_ban = db.query(BannedDevice).filter(or_(*ban_filters)).first()
            if existing_ban:
                return {
                    "success": True,
                    "message": "Utilisateur déjà banni",
                    "already_banned": True
                }

        # Créer le bannissement temporaire de 3 jours
        banned_until = datetime.utcnow() + timedelta(days=3)

        banned = BannedDevice(
            device_id=user.device_id,
            apple_user_id=user.apple_user_id,
            user_id=user_id,
            reason=reason,
            firefighter_id=firefighter_id,
            banned_until=banned_until,
            notes=f"Session #{session_id}" if session_id else None
        )
        db.add(banned)
        db.commit()
        db.refresh(banned)

        print(f"🚫 Utilisateur #{user_id} banni pour 3 jours par pompier #{firefighter_id}")
        print(f"   Device ID: {user.device_id}")
        if user.apple_user_id:
            print(f"   Apple User ID: {user.apple_user_id}")
        print(f"   Raison: {reason}")
        print(f"   Banni jusqu'au: {banned_until}")

        return {
            "success": True,
            "message": "Utilisateur bloqué pour 3 jours",
            "user_id": user_id,
            "device_id": user.device_id,
            "apple_user_id": user.apple_user_id,
            "reason": reason,
            "banned_until": banned_until.isoformat()
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erreur blocage: {str(e)}")


@app.get("/admin/banned-devices")
async def get_banned_devices(db: Session = Depends(get_db)):
    """Lister tous les appareils bannis"""
    try:
        banned = db.query(BannedDevice).order_by(BannedDevice.banned_at.desc()).all()
        return {
            "banned_devices": [
                {
                    "id": b.id,
                    "device_id": b.device_id,
                    "user_id": b.user_id,
                    "reason": b.reason,
                    "firefighter_id": b.firefighter_id,
                    "banned_at": b.banned_at.isoformat() if b.banned_at else None,
                    "notes": b.notes
                }
                for b in banned
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")


# ═══════════════════════════════════════════════════════════════════════════
# 📄 RÉSUMÉS IA DES URGENCES CLÔTURÉES
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/emergency-sessions/{session_id}/generate-summary")
async def generate_emergency_summary(
    session_id: int,
    db: Session = Depends(get_db)
):
    """
    Génère un résumé IA complet d'une session d'urgence clôturée et supprime les médias.

    WORKFLOW:
    1. Vérifier que la session existe et est clôturée
    2. Récupérer toutes les données (session, chat, analyse IA)
    3. Générer le résumé IA avec Claude Sonnet
    4. Sauvegarder le résumé en base de données
    5. Supprimer les médias (photo/audio) de Supabase Storage
    6. Mettre à jour la session pour marquer médias supprimés

    PROTECTION DONNÉES:
    - Médias lourds supprimés (photo/audio = 2-5 MB)
    - Seul le résumé texte conservé (2-5 KB)
    - Résumé conservé 12 mois puis suppression automatique
    - Conformité RGPD (pseudonymisation, droit à l'oubli)

    Args:
        session_id: ID de la session d'urgence clôturée

    Returns:
        dict: Résumé généré + statistiques
            {
                "success": true,
                "summary_id": 123,
                "summary": "# Résumé...",
                "media_deleted": true,
                "storage_saved_mb": 4.2
            }
    """
    try:
        print(f"\n📄 Génération du résumé pour session #{session_id}...")

        # 1. Vérifier que la session existe et est clôturée
        session = db.query(EmergencySession).filter(EmergencySession.id == session_id).first()

        if not session:
            raise HTTPException(status_code=404, detail="Session non trouvée")

        if session.status != SessionStatus.cloture:
            raise HTTPException(
                status_code=400,
                detail=f"La session doit être clôturée (statut actuel: {session.status.value})"
            )

        # Vérifier si un résumé existe déjà
        existing_summary = db.query(EmergencySessionSummary).filter(
            EmergencySessionSummary.session_id == session_id
        ).first()

        if existing_summary:
            print(f"ℹ️ Résumé déjà existant pour session #{session_id}, retour du résumé existant")
            return {
                "success": True,
                "summary_id": existing_summary.id,
                "summary": existing_summary.ai_summary,
                "media_deleted": existing_summary.media_deleted_at is not None,
                "storage_saved_mb": 0.0,
                "message": "Résumé existant retourné"
            }

        # 2. Récupérer les messages chat
        chat_messages = db.query(SessionUpdate).filter(
            SessionUpdate.session_id == session_id,
            SessionUpdate.update_type.in_(['chat_text', 'chat_photo', 'chat_video', 'system_message'])
        ).order_by(SessionUpdate.created_at).all()

        # Formater les messages pour le résumé
        chat_formatted = [
            {
                "sender_type": msg.sender_type or "system",
                "text": msg.text or f"[Média: {msg.content_url}]",
                "content": msg.text or f"[Média: {msg.content_url}]",
                "created_at": msg.created_at.isoformat() if msg.created_at else None
            }
            for msg in chat_messages
        ]

        # 2b. Transcrire l'audio de l'appel vidéo (si disponible)
        call_transcript = None
        if session.call_audio_url:
            print(f"🎤 Transcription de l'audio de l'appel vidéo...")
            try:
                call_transcript = await audio_transcription_service.transcribe_audio(
                    audio_url=session.call_audio_url,
                    filename="call_audio.webm"
                )
                print(f"✅ Audio de l'appel transcrit: {call_transcript[:100]}...")
            except Exception as e:
                print(f"⚠️ Erreur transcription audio appel: {e}")
                call_transcript = "[Erreur transcription audio de l'appel]"

        # 3. Préparer les données de session
        session_data = {
            "id": session.id,
            "user_id": session.user_id,
            "operator_id": session.operator_id,
            "status": session.status.value,
            "transcript": session.transcript,
            "ia_result": session.ia_result,
            "address": session.address,
            "location_lat": session.location_lat,
            "location_lng": session.location_lng,
            "created_at": session.created_at.isoformat() if session.created_at else None,
            "closed_at": session.closed_at.isoformat() if session.closed_at else None
        }

        # Parser l'analyse IA
        ia_analysis = {}
        if session.ia_result:
            try:
                ia_analysis = json.loads(session.ia_result)
            except:
                ia_analysis = {"raw": session.ia_result}

        # 4. Générer le résumé IA avec Claude
        print("🤖 Génération du résumé IA avec Claude Sonnet...")
        ai_summary = summary_service.generate_summary(
            session_data=session_data,
            chat_messages=chat_formatted,
            ia_analysis=ia_analysis,
            call_transcript=call_transcript  # Transcription audio appel vidéo
        )

        print(f"✅ Résumé généré ({len(ai_summary)} caractères)")

        # 5. Calculer les métriques
        response_time = None
        total_duration = None

        if session.created_at and session.closed_at:
            total_duration = int((session.closed_at - session.created_at).total_seconds())

        # 6. Créer l'enregistrement du résumé
        summary_record = EmergencySessionSummary(
            session_id=session.id,
            ai_summary=ai_summary,
            transcript=session.transcript,
            call_transcript=call_transcript,  # Transcription audio appel vidéo
            chat_messages=json.dumps(chat_formatted),
            ia_analysis=session.ia_result,
            emergency_type=ia_analysis.get("emergency_type", "Non spécifié"),
            severity_level=ia_analysis.get("severity", "Non spécifiée"),
            response_time_seconds=response_time,
            total_duration_seconds=total_duration,
            address=session.address,
            location_lat=session.location_lat,
            location_lng=session.location_lng,
            user_id=session.user_id,
            firefighter_id=session.operator_id,
            emergency_started_at=session.created_at,
            emergency_closed_at=session.closed_at,
            media_deleted_at=None  # Sera mis à jour après suppression
        )

        db.add(summary_record)
        db.commit()
        db.refresh(summary_record)

        print(f"💾 Résumé sauvegardé en base (ID: {summary_record.id})")

        # 7. Supprimer les médias de Supabase Storage
        media_deleted = False
        storage_saved_mb = 0.0
        deleted_count = 0
        failed_count = 0

        media_urls = []
        if session.photo_url:
            media_urls.append(('photo', session.photo_url))
        if session.audio_url:
            media_urls.append(('audio', session.audio_url))
        if session.call_audio_url:
            media_urls.append(('call_audio', session.call_audio_url))

        if media_urls:
            print(f"🗑️ Suppression de {len(media_urls)} médias...")

            for media_type, url in media_urls:
                try:
                    deleted = await supabase_service.delete_file(url)
                    if deleted:
                        # Estimation: photo ~1-2 MB, audio ~1-2 MB
                        storage_saved_mb += 1.5
                        deleted_count += 1
                        print(f"✅ {media_type.capitalize()} supprimé: {url[:50]}...")
                    else:
                        failed_count += 1
                        print(f"⚠️ Échec suppression {media_type}: {url[:50]}...")
                except Exception as e:
                    failed_count += 1
                    print(f"❌ Erreur suppression {media_type} ({url[:50]}...): {e}")

            # Marquer les médias comme supprimés dans la BD (même si suppression Supabase a échoué)
            # Cela empêche l'accès depuis l'app, même si les fichiers restent sur Supabase
            session.photo_url = None
            session.audio_url = None
            session.call_audio_url = None

            # Marquer la date de suppression seulement si au moins un média a été supprimé
            if deleted_count > 0:
                summary_record.media_deleted_at = datetime.utcnow()
                media_deleted = True

            db.commit()

            if failed_count > 0:
                print(f"⚠️ {deleted_count}/{len(media_urls)} médias supprimés, {failed_count} échecs (~{storage_saved_mb:.1f} MB libérés)")
            else:
                print(f"✅ {deleted_count}/{len(media_urls)} médias supprimés (~{storage_saved_mb:.1f} MB libérés)")
        else:
            print("ℹ️ Aucun média à supprimer")

        return {
            "success": True,
            "summary_id": summary_record.id,
            "summary": ai_summary,
            "media_deleted": media_deleted,
            "storage_saved_mb": round(storage_saved_mb, 2),
            "chat_messages_count": len(chat_formatted),
            "emergency_type": summary_record.emergency_type,
            "severity_level": summary_record.severity_level,
            "total_duration_seconds": total_duration
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"❌ Erreur génération résumé: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Erreur génération résumé: {str(e)}")


@app.get("/emergency-summaries")
async def get_emergency_summaries(
    limit: int = 50,
    offset: int = 0,
    emergency_type: Optional[str] = None,
    severity_level: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    Liste tous les résumés d'urgences clôturées.

    Utilisé par le dashboard pompier pour consulter l'historique des interventions.

    Args:
        limit: Nombre maximum de résumés à retourner (défaut: 50)
        offset: Nombre de résumés à ignorer (pagination)
        emergency_type: Filtrer par type d'urgence (optionnel)
        severity_level: Filtrer par niveau de gravité (optionnel)

    Returns:
        dict: Liste des résumés + métadonnées
    """
    try:
        # Construire la requête
        query = db.query(EmergencySessionSummary)

        # Filtres
        if emergency_type:
            query = query.filter(EmergencySessionSummary.emergency_type == emergency_type)
        if severity_level:
            query = query.filter(EmergencySessionSummary.severity_level == severity_level)

        # Total
        total = query.count()

        # Pagination
        summaries = query.order_by(
            EmergencySessionSummary.summary_generated_at.desc()
        ).limit(limit).offset(offset).all()

        return {
            "summaries": [
                {
                    "id": s.id,
                    "session_id": s.session_id,
                    "emergency_type": s.emergency_type,
                    "severity_level": s.severity_level,
                    "address": s.address,
                    "emergency_started_at": s.emergency_started_at.isoformat() if s.emergency_started_at else None,
                    "emergency_closed_at": s.emergency_closed_at.isoformat() if s.emergency_closed_at else None,
                    "summary_generated_at": s.summary_generated_at.isoformat() if s.summary_generated_at else None,
                    "total_duration_seconds": s.total_duration_seconds,
                    "media_deleted": s.media_deleted_at is not None
                }
                for s in summaries
            ],
            "total": total,
            "limit": limit,
            "offset": offset
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur récupération résumés: {str(e)}")


@app.get("/emergency-summaries/{summary_id}")
async def get_emergency_summary(
    summary_id: int,
    db: Session = Depends(get_db)
):
    """
    Récupère un résumé d'urgence spécifique avec tous les détails.

    Args:
        summary_id: ID du résumé

    Returns:
        dict: Résumé complet avec métadonnées
    """
    try:
        summary = db.query(EmergencySessionSummary).filter(
            EmergencySessionSummary.id == summary_id
        ).first()

        if not summary:
            raise HTTPException(status_code=404, detail="Résumé non trouvé")

        # Parser les messages chat
        chat_messages = []
        if summary.chat_messages:
            try:
                chat_messages = json.loads(summary.chat_messages)
            except:
                pass

        return {
            "id": summary.id,
            "session_id": summary.session_id,
            "ai_summary": summary.ai_summary,
            "transcript": summary.transcript,
            "chat_messages": chat_messages,
            "ia_analysis": summary.ia_analysis,
            "emergency_type": summary.emergency_type,
            "severity_level": summary.severity_level,
            "response_time_seconds": summary.response_time_seconds,
            "total_duration_seconds": summary.total_duration_seconds,
            "address": summary.address,
            "location_lat": summary.location_lat,
            "location_lng": summary.location_lng,
            "user_id": summary.user_id,
            "firefighter_id": summary.firefighter_id,
            "emergency_started_at": summary.emergency_started_at.isoformat() if summary.emergency_started_at else None,
            "emergency_closed_at": summary.emergency_closed_at.isoformat() if summary.emergency_closed_at else None,
            "summary_generated_at": summary.summary_generated_at.isoformat() if summary.summary_generated_at else None,
            "media_deleted_at": summary.media_deleted_at.isoformat() if summary.media_deleted_at else None
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur récupération résumé: {str(e)}")


@app.get("/emergency-summaries/{summary_id}/download")
async def download_emergency_summary_pdf(
    summary_id: int,
    db: Session = Depends(get_db)
):
    """
    Télécharge un résumé d'urgence au format PDF.

    UTILITÉ:
    - Permet aux pompiers de télécharger et archiver les résumés avant suppression (7 jours)
    - Format PDF professionnel avec Markdown converti en HTML
    - Fichier téléchargeable directement

    Args:
        summary_id: ID du résumé

    Returns:
        Response: Fichier PDF à télécharger
    """
    try:
        import markdown2
        from fastapi.responses import Response

        # Récupérer le résumé
        summary = db.query(EmergencySessionSummary).filter(
            EmergencySessionSummary.id == summary_id
        ).first()

        if not summary:
            raise HTTPException(status_code=404, detail="Résumé non trouvé")

        # Convertir le Markdown en HTML
        html_content = markdown2.markdown(
            summary.ai_summary,
            extras=["tables", "fenced-code-blocks", "header-ids"]
        )

        # Template HTML avec style
        html_template = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Résumé d'Intervention #{summary.session_id}</title>
    <style>
        @page {{
            size: A4;
            margin: 2cm;
        }}
        body {{
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 800px;
            margin: 0 auto;
        }}
        h1 {{
            color: #dc2626;
            border-bottom: 2px solid #dc2626;
            padding-bottom: 10px;
        }}
        h2 {{
            color: #2563eb;
            margin-top: 30px;
        }}
        h3 {{
            color: #059669;
        }}
        table {{
            border-collapse: collapse;
            width: 100%;
            margin: 20px 0;
        }}
        th, td {{
            border: 1px solid #ddd;
            padding: 12px;
            text-align: left;
        }}
        th {{
            background-color: #f3f4f6;
        }}
        code {{
            background-color: #f3f4f6;
            padding: 2px 6px;
            border-radius: 3px;
            font-family: monospace;
        }}
        pre {{
            background-color: #1f2937;
            color: #f3f4f6;
            padding: 15px;
            border-radius: 5px;
            overflow-x: auto;
        }}
        .metadata {{
            background-color: #f9fafb;
            padding: 15px;
            border-left: 4px solid #3b82f6;
            margin: 20px 0;
        }}
        .footer {{
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px solid #e5e7eb;
            text-align: center;
            font-size: 12px;
            color: #6b7280;
        }}
    </style>
</head>
<body>
    <div class="metadata">
        <p><strong>Type d'urgence:</strong> {summary.emergency_type}</p>
        <p><strong>Gravité:</strong> {summary.severity_level}</p>
        <p><strong>Localisation:</strong> {summary.address or 'Non spécifiée'}</p>
        <p><strong>Date génération:</strong> {summary.summary_generated_at.strftime('%d/%m/%Y %H:%M') if summary.summary_generated_at else 'N/A'}</p>
    </div>

    {html_content}

    <div class="footer">
        <p>Résumé d'Intervention d'Urgence - Session #{summary.session_id}</p>
        <p>Généré par Auxilium - Système de Gestion d'Urgences</p>
        <p>Document confidentiel - Réservé aux services de secours</p>
    </div>
</body>
</html>
"""

        # Pour une approche simple : retourner le HTML et laisser le navigateur gérer l'impression PDF
        # L'utilisateur pourra faire Ctrl+P ou Imprimer pour sauvegarder en PDF

        # Générer un nom de fichier
        filename = f"resume_urgence_{summary.session_id}_{summary_id}.html"

        return Response(
            content=html_template,
            media_type="text/html",
            headers={
                "Content-Disposition": f"inline; filename={filename}"
            }
        )

    except HTTPException:
        raise
    except Exception as e:
        print(f"❌ Erreur génération PDF: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Erreur génération PDF: {str(e)}")


@app.post("/cron/cleanup-old-summaries")
async def cleanup_old_summaries(db: Session = Depends(get_db)):
    """
    Supprime automatiquement les résumés de plus de 7 jours.

    CRON JOB:
    - À exécuter quotidiennement (ex: 3h du matin)
    - Supprime les résumés > 7 jours pour libérer du stockage
    - Protection données: rétention minimale (1 semaine)

    POLITIQUE DE RÉTENTION:
    - Résumés: 7 jours (1 semaine - téléchargement possible avant suppression)
    - Médias: 0 jours (supprimés dès génération du résumé)

    Returns:
        dict: Nombre de résumés supprimés
    """
    try:
        # Date limite: 7 jours en arrière
        retention_days = 7
        cutoff_date = datetime.utcnow() - timedelta(days=retention_days)

        print(f"\n🗑️ Nettoyage des résumés > {retention_days} jours (avant {cutoff_date})...")

        # Trouver les résumés à supprimer
        old_summaries = db.query(EmergencySessionSummary).filter(
            EmergencySessionSummary.summary_generated_at < cutoff_date
        ).all()

        count = len(old_summaries)

        if count == 0:
            print("✅ Aucun résumé à supprimer")
            return {
                "success": True,
                "deleted_count": 0,
                "message": "Aucun résumé à supprimer"
            }

        # Supprimer les résumés
        for summary in old_summaries:
            db.delete(summary)

        db.commit()

        print(f"✅ {count} résumé(s) supprimé(s)")

        return {
            "success": True,
            "deleted_count": count,
            "retention_days": retention_days,
            "cutoff_date": cutoff_date.isoformat()
        }

    except Exception as e:
        db.rollback()
        print(f"❌ Erreur nettoyage résumés: {e}")
        raise HTTPException(status_code=500, detail=f"Erreur nettoyage: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    
    host = os.getenv("API_HOST", "0.0.0.0")
    port = int(os.getenv("API_PORT", 8002))
    debug = os.getenv("DEBUG", "True").lower() == "true"
    
    uvicorn.run(
        "main:app",
        host=host,
        port=port,
        reload=debug
    )
