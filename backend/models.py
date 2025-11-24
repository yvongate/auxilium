from sqlalchemy import (
    Column, Integer, String, Boolean, Text, TIMESTAMP, 
    Float, ForeignKey, CheckConstraint, Index, Enum
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base
import enum


# Enum pour le statut des sessions
class SessionStatus(enum.Enum):
    en_attente = "en_attente"
    a_affecter = "a_affecter"
    en_cours_appel = "en_cours_appel"
    en_suivi = "en_suivi"
    cloture = "cloture"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    device_id = Column(Text, nullable=True, index=True)  # Android ID (Android) ou IDFV (iOS si pas Apple Sign In) - Optionnel
    apple_user_id = Column(Text, nullable=True, unique=True, index=True)  # Sign in with Apple ID (iOS uniquement) - Optionnel
    card_recto_url = Column(Text, nullable=True)  # Optionnel - Plus utilisé dans le nouveau flux
    card_verso_url = Column(Text, nullable=True)  # Optionnel - Plus utilisé dans le nouveau flux
    verified = Column(Boolean, default=True)  # Par défaut True maintenant (pas de vérification de carte)

    # Informations personnelles pour une meilleure prise en charge
    full_name = Column(Text, nullable=True)  # Nom complet de l'utilisateur
    age = Column(Integer, nullable=True)  # Âge de l'utilisateur
    phone_number = Column(Text, nullable=True)  # Numéro de téléphone

    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())

    # Relations
    emergency_sessions = relationship("EmergencySession", back_populates="user")

    # Contrainte: Au moins apple_user_id OU device_id doit être présent
    __table_args__ = (
        CheckConstraint(
            '(apple_user_id IS NOT NULL) OR (device_id IS NOT NULL)',
            name='check_user_identifier'
        ),
    )


class Operator(Base):
    __tablename__ = "operators"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(Text, nullable=False)
    email = Column(Text, nullable=False, unique=True)
    password_hash = Column(Text, nullable=False)
    role = Column(Text, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())

    __table_args__ = (
        CheckConstraint("role IN ('operator', 'supervisor')", name="check_operator_role"),
    )

    # Relations
    emergency_sessions = relationship("EmergencySession", back_populates="operator")
    calls = relationship("Call", back_populates="operator")


class Firefighter(Base):
    __tablename__ = "firefighters"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(Text, nullable=False)
    email = Column(Text, nullable=False, unique=True)
    password_hash = Column(Text, nullable=False)
    badge_number = Column(Text, nullable=False, unique=True)
    rank = Column(Text, nullable=False)  # Sapeur, Caporal, Sergent, etc.
    station = Column(Text, nullable=False)  # Caserne
    is_active = Column(Boolean, default=True)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())

    __table_args__ = (
        CheckConstraint("rank IN ('Sapeur', 'Caporal', 'Sergent', 'Adjudant', 'Lieutenant', 'Capitaine', 'Commandant')", name="check_firefighter_rank"),
    )

    # Relations
    banned_devices = relationship("BannedDevice", back_populates="banned_by_firefighter")


class BannedDevice(Base):
    """
    Table pour bannir temporairement ou définitivement des appareils (téléphones) et comptes Apple
    Utilisé pour empêcher les utilisateurs malveillants de créer de nouveaux comptes

    Ban temporaire : banned_until est défini (ex: now + 3 jours)
    Ban permanent : banned_until est NULL
    """
    __tablename__ = "banned_devices"

    id = Column(Integer, primary_key=True, autoincrement=True)
    device_id = Column(Text, index=True)  # android_xxx ou ios_xxx (nullable car on peut bannir juste par Apple ID)
    apple_user_id = Column(Text, index=True)  # Apple User ID (iOS - permanent, quasi-impossible à contourner)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))  # Utilisateur banni
    reason = Column(Text, nullable=False)  # Raison du ban : "Canular répété", "Abus du système", etc.
    firefighter_id = Column(Integer, ForeignKey("firefighters.id", ondelete="SET NULL"))  # Pompier qui a banni
    banned_at = Column(TIMESTAMP(timezone=True), server_default=func.now())
    banned_until = Column(TIMESTAMP(timezone=True), nullable=True)  # NULL = ban permanent, datetime = ban temporaire
    notes = Column(Text)  # Notes additionnelles

    # Relations
    user = relationship("User", foreign_keys=[user_id])
    banned_by_firefighter = relationship("Firefighter", back_populates="banned_devices")

    __table_args__ = (
        Index("idx_banned_device_id", "device_id"),
        Index("idx_banned_apple_user_id", "apple_user_id"),
    )


class EmergencySession(Base):
    __tablename__ = "emergency_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    operator_id = Column(Integer, ForeignKey("operators.id", ondelete="SET NULL"))
    status = Column(Enum(SessionStatus), default=SessionStatus.en_attente)
    photo_url = Column(Text)
    audio_url = Column(Text)
    call_audio_url = Column(Text)  # Audio enregistré pendant l'appel WebRTC
    transcript = Column(Text)
    ia_result = Column(Text)
    ia_reason = Column(Text)
    location_lat = Column(Float)
    location_lng = Column(Float)
    address = Column(Text)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())
    updated_at = Column(TIMESTAMP(timezone=True), server_default=func.now(), onupdate=func.now())
    closed_at = Column(TIMESTAMP(timezone=True))

    # Relations
    user = relationship("User", back_populates="emergency_sessions")
    operator = relationship("Operator", back_populates="emergency_sessions")
    session_updates = relationship("SessionUpdate", back_populates="session", cascade="all, delete-orphan")
    locations = relationship("Location", back_populates="session", cascade="all, delete-orphan")
    ai_logs = relationship("AILog", back_populates="session", cascade="all, delete-orphan")
    calls = relationship("Call", back_populates="session", cascade="all, delete-orphan")

    __table_args__ = (
        Index("idx_session_status", "status"),
        Index("idx_session_user", "user_id"),
    )


class SessionUpdate(Base):
    __tablename__ = "session_updates"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("emergency_sessions.id", ondelete="CASCADE"), nullable=False)
    update_type = Column(Text, nullable=False)  # photo, audio, position, message, call_started, call_ended, chat_text, chat_photo, chat_video, system_message
    content_url = Column(Text)
    text = Column(Text)
    latitude = Column(Float)
    longitude = Column(Float)

    # Nouveaux champs pour le chat
    sender_id = Column(Integer)  # ID de l'utilisateur ou du pompier
    sender_type = Column(Text)  # 'user' ou 'firefighter'
    is_read = Column(Boolean, default=False)  # Pour les checkmarks ✓✓

    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())

    # Relations
    session = relationship("EmergencySession", back_populates="session_updates")

    __table_args__ = (
        Index("idx_updates_session", "session_id"),
        Index("idx_updates_type", "update_type"),
    )


class Location(Base):
    __tablename__ = "locations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("emergency_sessions.id", ondelete="CASCADE"), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy = Column(Float)
    recorded_at = Column(TIMESTAMP(timezone=True), server_default=func.now())

    # Relations
    session = relationship("EmergencySession", back_populates="locations")


class AILog(Base):
    __tablename__ = "ai_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("emergency_sessions.id", ondelete="CASCADE"))
    ai_version = Column(Text)
    input_summary = Column(Text)
    output_summary = Column(Text)
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())

    # Relations
    session = relationship("EmergencySession", back_populates="ai_logs")


class Call(Base):
    __tablename__ = "calls"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("emergency_sessions.id", ondelete="CASCADE"))
    operator_id = Column(Integer, ForeignKey("operators.id", ondelete="SET NULL"))
    call_type = Column(Text)
    started_at = Column(TIMESTAMP(timezone=True))
    ended_at = Column(TIMESTAMP(timezone=True))
    duration = Column(Integer)

    __table_args__ = (
        CheckConstraint("call_type IN ('visio', 'audio')", name="check_call_type"),
    )

    # Relations
    session = relationship("EmergencySession", back_populates="calls")
    operator = relationship("Operator", back_populates="calls")


# Enum pour le statut des alertes pompier
class AlertStatus(enum.Enum):
    en_attente = "en_attente"  # En attente de validation IA
    validee = "validee"  # Validée par l'IA
    rejetee = "rejetee"  # Rejetée par l'IA
    traitee = "traitee"  # Vue et traitée par un pompier
    cloturee = "cloturee"  # Clôturée


class FirefighterAlert(Base):
    """
    Alerte pompier : Permet à n'importe qui de signaler une urgence (sans être victime)
    Différence avec EmergencySession : PAS d'appel vidéo, juste signalement
    """
    __tablename__ = "firefighter_alerts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    reporter_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))  # Citoyen qui signale
    status = Column(Enum(AlertStatus), default=AlertStatus.en_attente)

    # Média
    photo_url = Column(Text)
    audio_url = Column(Text)
    transcript = Column(Text)

    # Analyse IA
    ia_result = Column(Text)  # JSON du résultat IA
    ia_reason = Column(Text)  # Raison si rejetée

    # Localisation
    location_lat = Column(Float)
    location_lng = Column(Float)
    address = Column(Text)

    # Timestamps
    created_at = Column(TIMESTAMP(timezone=True), server_default=func.now())
    updated_at = Column(TIMESTAMP(timezone=True), server_default=func.now(), onupdate=func.now())
    treated_at = Column(TIMESTAMP(timezone=True))  # Quand un pompier l'a vue
    closed_at = Column(TIMESTAMP(timezone=True))

    # Pompier qui a traité
    treated_by_firefighter_id = Column(Integer, ForeignKey("firefighters.id", ondelete="SET NULL"))

    # Relations
    reporter = relationship("User", foreign_keys=[reporter_id])
    treated_by = relationship("Firefighter", foreign_keys=[treated_by_firefighter_id])

    __table_args__ = (
        Index("idx_alert_status", "status"),
        Index("idx_alert_reporter", "reporter_id"),
        Index("idx_alert_created", "created_at"),
    )


class EmergencySessionSummary(Base):
    """
    Résumé IA complet d'une session d'urgence clôturée.

    Contient TOUT ce qu'il faut savoir sur l'urgence sans les médias lourds :
    - Résumé narratif complet de l'intervention
    - Transcription audio préservée
    - Messages chat entre victime et pompier
    - Analyse IA et décision
    - Localisation et contexte
    - Timeline de l'intervention

    PROTECTION DONNÉES:
    - Les médias (photo/audio) sont SUPPRIMÉS après génération du résumé
    - Seul le résumé texte est conservé (2-5 KB vs 2-5 MB)
    - Rétention: 12 mois puis suppression automatique

    RGPD:
    - Données pseudonymisées (user_id au lieu de nom complet)
    - Adresse conservée pour analytics géographiques
    - Droit à l'oubli : suppression du résumé sur demande
    """
    __tablename__ = "emergency_session_summaries"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("emergency_sessions.id", ondelete="CASCADE"), unique=True, nullable=False)

    # Résumé IA complet (narratif, structuré, markdown)
    ai_summary = Column(Text, nullable=False)  # Résumé complet généré par Claude

    # Données préservées (anonymisées/pseudonymisées)
    transcript = Column(Text)  # Transcription audio originale (enregistrement initial)
    call_transcript = Column(Text)  # Transcription audio de l'appel vidéo (conversation pompier-victime)
    chat_messages = Column(Text)  # JSON des messages chat [{sender, content, timestamp}]
    ia_analysis = Column(Text)  # JSON de l'analyse IA (is_emergency, type, severity, etc.)

    # Métadonnées de l'intervention
    emergency_type = Column(Text)  # Type d'urgence (Incendie, Accident, Malaise, etc.)
    severity_level = Column(Text)  # Gravité (Faible, Moyenne, Élevée, Critique)
    response_time_seconds = Column(Integer)  # Temps de réponse (creation -> prise en charge)
    total_duration_seconds = Column(Integer)  # Durée totale (creation -> clôture)

    # Localisation (conservée pour analytics)
    address = Column(Text)  # Adresse complète
    location_lat = Column(Float)  # GPS (précision réduite pour anonymisation)
    location_lng = Column(Float)

    # IDs pseudonymisés
    user_id = Column(Integer)  # ID utilisateur (anonyme)
    firefighter_id = Column(Integer)  # ID pompier ayant traité

    # Timestamps
    emergency_started_at = Column(TIMESTAMP(timezone=True))  # Début urgence
    emergency_closed_at = Column(TIMESTAMP(timezone=True))  # Fin urgence
    summary_generated_at = Column(TIMESTAMP(timezone=True), server_default=func.now())  # Génération résumé
    media_deleted_at = Column(TIMESTAMP(timezone=True))  # Quand médias supprimés

    # Relations
    session = relationship("EmergencySession", foreign_keys=[session_id])

    __table_args__ = (
        Index("idx_summary_session", "session_id"),
        Index("idx_summary_type", "emergency_type"),
        Index("idx_summary_severity", "severity_level"),
        Index("idx_summary_generated", "summary_generated_at"),
    )
