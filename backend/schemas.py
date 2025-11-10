from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime
from models import SessionStatus


# Schémas pour User
class UserBase(BaseModel):
    device_id: Optional[str] = None  # Android ID (Android) - Optionnel
    apple_user_id: Optional[str] = None  # Sign in with Apple ID (iOS uniquement) - Optionnel
    card_recto_url: Optional[str] = None  # Plus utilisé dans le nouveau flux
    card_verso_url: Optional[str] = None  # Plus utilisé dans le nouveau flux
    verified: bool = True  # Par défaut True (pas de vérification de carte)

    # Informations personnelles pour une meilleure prise en charge
    full_name: Optional[str] = None  # Nom complet de l'utilisateur
    age: Optional[int] = None  # Âge de l'utilisateur
    phone_number: Optional[str] = None  # Numéro de téléphone


class UserCreate(UserBase):
    """
    Au moins apple_user_id OU device_id doit être fourni.
    - iOS: apple_user_id (Sign in with Apple)
    - Android: device_id (Android ID)
    """
    pass


class UserResponse(UserBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class UserInfoUpdate(BaseModel):
    """Schéma pour mettre à jour les informations personnelles de l'utilisateur"""
    full_name: Optional[str] = None
    age: Optional[int] = None
    phone_number: Optional[str] = None


# Schémas pour Operator
class OperatorBase(BaseModel):
    name: str
    email: EmailStr
    role: str
    is_active: bool = True


class OperatorCreate(OperatorBase):
    password: str


class OperatorResponse(OperatorBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# Schémas pour Firefighter
class FirefighterBase(BaseModel):
    name: str
    email: EmailStr
    badge_number: str
    rank: str
    station: str
    is_active: bool = True


class FirefighterCreate(FirefighterBase):
    password: str


class FirefighterResponse(FirefighterBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# Schémas pour l'authentification
class FirefighterLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    firefighter_id: int
    firefighter_name: str
    firefighter_rank: str
    firefighter_station: str


# Schémas pour EmergencySession
class EmergencySessionBase(BaseModel):
    user_id: Optional[int] = None
    operator_id: Optional[int] = None
    status: SessionStatus = SessionStatus.en_attente
    photo_url: Optional[str] = None
    audio_url: Optional[str] = None
    transcript: Optional[str] = None
    ia_result: Optional[str] = None
    ia_reason: Optional[str] = None
    location_lat: Optional[float] = None
    location_lng: Optional[float] = None
    address: Optional[str] = None


class EmergencySessionCreate(EmergencySessionBase):
    pass


class EmergencySessionResponse(EmergencySessionBase):
    id: int
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Schémas pour SessionUpdate
class SessionUpdateBase(BaseModel):
    session_id: int
    update_type: str
    content_url: Optional[str] = None
    text: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class SessionUpdateCreate(SessionUpdateBase):
    pass


class SessionUpdateResponse(SessionUpdateBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# Schémas pour Location
class LocationBase(BaseModel):
    session_id: int
    latitude: float
    longitude: float
    accuracy: Optional[float] = None


class LocationCreate(LocationBase):
    pass


class LocationResponse(LocationBase):
    id: int
    recorded_at: datetime

    class Config:
        from_attributes = True


# Schémas pour AILog
class AILogBase(BaseModel):
    session_id: int
    ai_version: Optional[str] = None
    input_summary: Optional[str] = None
    output_summary: Optional[str] = None


class AILogCreate(AILogBase):
    pass


class AILogResponse(AILogBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# Schémas pour Call
class CallBase(BaseModel):
    session_id: int
    operator_id: Optional[int] = None
    call_type: str
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration: Optional[int] = None


class CallCreate(CallBase):
    pass


class CallResponse(CallBase):
    id: int

    class Config:
        from_attributes = True


# Schémas pour BannedDevice
class BanDeviceRequest(BaseModel):
    device_id: Optional[str] = None
    apple_user_id: Optional[str] = None
    user_id: Optional[int] = None
    reason: str
    firefighter_id: int
    notes: Optional[str] = None


class BannedDeviceResponse(BaseModel):
    id: int
    device_id: Optional[str] = None
    apple_user_id: Optional[str] = None
    user_id: Optional[int] = None
    reason: str
    firefighter_id: Optional[int] = None
    banned_at: datetime
    notes: Optional[str] = None

    class Config:
        from_attributes = True
