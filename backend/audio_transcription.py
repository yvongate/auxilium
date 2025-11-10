"""
Service de transcription audio avec Groq Whisper
Ultra-rapide (5-15s pour 30s audio) - Gratuit 14,400 requetes/jour
"""
import os
import requests
import tempfile
from typing import Optional
from dotenv import load_dotenv
from pathlib import Path
from groq import Groq

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))

# Groq API
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
TIMEOUT = 60  # Groq est ultra-rapide (5-15s pour 30s audio)

class AudioTranscriptionService:
    """Service de transcription utilisant Groq Whisper Large V3"""

    def __init__(self):
        if not GROQ_API_KEY:
            raise ValueError("GROQ_API_KEY manquant dans config.env")

        self.client = Groq(api_key=GROQ_API_KEY)
        print(f"Service de transcription Groq Whisper initialise")
        print(f"Model: whisper-large-v3-turbo (ultra-rapide)")

    async def transcribe_audio(self, audio_url: str, filename: str = "audio.m4a") -> str:
        """
        Transcrit un fichier audio en texte via Groq Whisper

        Args:
            audio_url: URL du fichier audio (Supabase Storage)
            filename: Nom du fichier (pour extension)

        Returns:
            str: Texte transcrit en francais
        """
        temp_file = None
        try:
            print(f"Transcription audio via Groq: {audio_url[:100]}...")

            # Telecharger l'audio depuis Supabase
            print("Telechargement audio...")
            audio_response = requests.get(audio_url, timeout=30)
            audio_response.raise_for_status()
            audio_data = audio_response.content
            print(f"Audio telecharge: {len(audio_data)} bytes")

            # Determiner l'extension
            extension = Path(filename).suffix or ".m4a"

            # Sauvegarder temporairement
            temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=extension)
            temp_file.write(audio_data)
            temp_file.close()

            # Transcrire avec Groq
            print("Transcription Groq en cours...")
            with open(temp_file.name, "rb") as audio_file:
                transcription = self.client.audio.transcriptions.create(
                    file=(filename, audio_file.read()),
                    model="whisper-large-v3-turbo",
                    language="fr",  # Francais
                    response_format="text",
                    temperature=0.0
                )

            # Nettoyage
            if temp_file and os.path.exists(temp_file.name):
                os.unlink(temp_file.name)

            result_text = transcription.strip() if isinstance(transcription, str) else str(transcription).strip()
            print(f"Transcription reussie: {result_text[:100]}...")
            return result_text

        except requests.exceptions.Timeout:
            print("Timeout telechargement audio")
            if temp_file and os.path.exists(temp_file.name):
                os.unlink(temp_file.name)
            return "[Erreur: timeout telechargement audio]"

        except requests.exceptions.RequestException as e:
            print(f"Erreur telechargement audio: {e}")
            if temp_file and os.path.exists(temp_file.name):
                os.unlink(temp_file.name)
            return "[Erreur: impossible de telecharger l'audio]"

        except Exception as e:
            print(f"Erreur transcription Groq: {str(e)}")
            if temp_file and os.path.exists(temp_file.name):
                os.unlink(temp_file.name)
            return f"[Erreur transcription: {str(e)}]"

    async def transcribe_audio_from_bytes(self, audio_content: bytes, filename: str = "audio.m4a") -> str:
        """
        Methode de compatibilite - necessite l'URL, pas les bytes

        Cette methode est gardee pour compatibilite avec l'ancien code,
        mais elle retourne un placeholder car le backend utilise des URLs.

        Le backend doit d'abord uploader l'audio sur Supabase,
        puis appeler transcribe_audio() avec l'URL.
        """
        print("Avertissement: transcribe_audio_from_bytes() est deprecated")
        print("Utilisez transcribe_audio() avec l'URL Supabase a la place")
        return "[Audio recu - uploade d'abord sur Supabase puis utilise transcribe_audio(url)]"

# Instance globale
audio_transcription_service = AudioTranscriptionService()
