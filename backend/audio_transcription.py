"""
Service de transcription audio avec Modal Whisper
Utilise le serveur Modal pour la transcription (pas de Whisper local)
"""
import os
import requests
from typing import Optional
from dotenv import load_dotenv
from pathlib import Path

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))

# URL du serveur Modal (même que pour l'IA)
AI_SERVER_URL = os.getenv("AI_SERVER_URL", "https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run")
TIMEOUT = 120  # Timeout pour la transcription (Modal cold start peut prendre 30-60s)

class AudioTranscriptionService:
    """Service de transcription utilisant Modal Whisper"""

    def __init__(self):
        print(f"Service de transcription Modal Whisper initialise")
        print(f"URL: {AI_SERVER_URL}/transcribe")

    async def transcribe_audio(self, audio_url: str, filename: str = "audio.m4a") -> str:
        """
        Transcrit un fichier audio en texte via Modal Whisper

        Args:
            audio_url: URL du fichier audio (Supabase Storage)
            filename: Nom du fichier (non utilise, garde pour compatibilite)

        Returns:
            str: Texte transcrit
        """
        try:
            print(f"Transcription audio via Modal: {audio_url[:100]}...")

            # Appeler Modal /transcribe
            response = requests.post(
                f"{AI_SERVER_URL}/transcribe",
                json={"audio_url": audio_url},
                timeout=TIMEOUT
            )

            response.raise_for_status()
            result = response.json()

            if result.get("success"):
                transcription = result.get("transcription", "")
                print(f"Transcription reussie: {transcription[:100]}...")
                return transcription
            else:
                error = result.get("error", "Unknown error")
                print(f"Erreur transcription Modal: {error}")
                return f"[Erreur transcription: {error}]"

        except requests.exceptions.Timeout:
            print("Timeout transcription Modal (>120s)")
            return "[Transcription timeout - audio trop long]"

        except requests.exceptions.ConnectionError:
            print("Erreur connexion Modal Whisper")
            return "[Erreur connexion serveur transcription]"

        except Exception as e:
            print(f"Erreur transcription: {str(e)}")
            return f"[Erreur transcription: {str(e)}]"

    async def transcribe_audio_from_bytes(self, audio_content: bytes, filename: str = "audio.m4a") -> str:
        """
        Methode de compatibilite - necessite l'URL, pas les bytes

        Cette methode est gardee pour compatibilite avec l'ancien code,
        mais elle retourne un placeholder car Modal Whisper necessite une URL.

        Le backend doit d'abord uploader l'audio sur Supabase,
        puis appeler transcribe_audio() avec l'URL.
        """
        print("Avertissement: transcribe_audio_from_bytes() est deprecated")
        print("Utilisez transcribe_audio() avec l'URL Supabase a la place")
        return "[Audio recu - uploade d'abord sur Supabase puis utilise transcribe_audio(url)]"

# Instance globale
audio_transcription_service = AudioTranscriptionService()
