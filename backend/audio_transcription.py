"""
Service de transcription audio avec Whisper (optionnel)
"""
import tempfile
import os
from typing import Optional

# Essayer d'importer Whisper (optionnel)
try:
    import whisper
    WHISPER_AVAILABLE = True
except ImportError:
    WHISPER_AVAILABLE = False
    print("⚠️ Whisper non disponible - transcription désactivée")

class AudioTranscriptionService:
    def __init__(self):
        # Charger le modèle Whisper seulement s'il est disponible
        if WHISPER_AVAILABLE:
            print("Chargement du modele Whisper...")
            try:
                self.model = whisper.load_model("small")
                print("Modele Whisper charge!")
            except Exception as e:
                print(f"Erreur chargement Whisper: {e}")
                self.model = None
        else:
            self.model = None
            print("Mode sans transcription - utilisation de placeholder")
    
    async def transcribe_audio(self, audio_content: bytes, filename: str = "audio.m4a") -> str:
        """
        Transcrit un fichier audio en texte

        Args:
            audio_content: Contenu binaire du fichier audio
            filename: Nom du fichier (pour l'extension)

        Returns:
            str: Texte transcrit
        """
        # Si Whisper n'est pas disponible, retourner un placeholder
        if not self.model:
            print("⚠️ Transcription non disponible - Whisper non installé")
            return "[Transcription audio non disponible - utiliser une API externe]"

        try:
            # Créer un fichier temporaire
            with tempfile.NamedTemporaryFile(delete=False, suffix=f".{filename.split('.')[-1]}") as temp_file:
                temp_file.write(audio_content)
                temp_path = temp_file.name

            try:
                # Transcrire avec Whisper
                print(f"Transcription de l'audio: {filename}")
                result = self.model.transcribe(temp_path, language="fr")
                transcription = result["text"].strip()

                print(f"Transcription reussie: {transcription[:100]}...")
                return transcription

            finally:
                # Nettoyer le fichier temporaire
                if os.path.exists(temp_path):
                    os.unlink(temp_path)

        except Exception as e:
            print(f"Erreur transcription: {e}")
            # Retourner une transcription par défaut en cas d'erreur
            return "[Erreur de transcription audio - contenu non disponible]"

# Instance globale
audio_transcription_service = AudioTranscriptionService()
