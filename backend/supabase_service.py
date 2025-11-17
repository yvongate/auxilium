"""
Service Supabase pour l'upload de fichiers
"""
import os
from supabase import create_client, Client  
from dotenv import load_dotenv
from pathlib import Path

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))

class SupabaseService:
    def __init__(self):
        self.url = os.getenv("SUPABASE_URL")
        self.service_key = os.getenv("SUPABASE_SERVICE_KEY")
        
        if not self.url or not self.service_key:
            raise ValueError("Configuration Supabase manquante")
        
        self.supabase: Client = create_client(self.url, self.service_key)
    
    async def upload_photo(self, file_content: bytes, filename: str) -> str:
        """Upload une photo vers Supabase Storage"""
        try:
            bucket_name = "emergencies"
            
            print(f"Upload photo vers Supabase: {filename} ({len(file_content)} bytes)")
            
            # Upload du fichier
            result = self.supabase.storage.from_(bucket_name).upload(
                filename, 
                file_content,
                file_options={"content-type": "image/jpeg"}
            )
            
            print(f"Resultat upload: {result}")
            
            # Vérifier le résultat (API Supabase v2)
            if hasattr(result, 'error') and result.error:
                print(f"Erreur dans result: {result.error}")
                raise Exception(f"Erreur upload photo: {result.error}")
            
            # Retourner l'URL publique
            url = f"{self.url}/storage/v1/object/public/{bucket_name}/{filename}"
            print(f"URL publique: {url}")
            
            return url
            
        except Exception as e:
            print(f"Erreur upload photo: {e}")
            import traceback
            traceback.print_exc()
            raise e
    
    async def upload_audio(self, file_content: bytes, filename: str) -> str:
        """Upload un audio vers Supabase Storage"""
        try:
            # Créer le bucket s'il n'existe pas
            try:
                self.supabase.storage.create_bucket("emergencies")
            except Exception:
                pass  # Le bucket existe déjà

            # Upload du fichier
            result = self.supabase.storage.from_("emergencies").upload(
                filename,
                file_content,
                file_options={"content-type": "audio/m4a"}
            )

            # Vérifier le résultat (API Supabase v2)
            if hasattr(result, 'error') and result.error:
                raise Exception(f"Erreur upload audio: {result.error}")

            # Retourner l'URL publique
            return f"{self.url}/storage/v1/object/public/emergencies/{filename}"

        except Exception as e:
            print(f"Erreur upload audio: {e}")
            raise e

    async def delete_file(self, file_url: str) -> bool:
        """
        Supprime un fichier de Supabase Storage à partir de son URL publique.

        Utilisé pour supprimer les médias (photo/audio) après génération du résumé IA.
        Protection données : ne garder que le résumé texte, pas les médias lourds.

        Args:
            file_url: URL publique du fichier (ex: https://...supabase.co/storage/v1/object/public/emergencies/photo_123.jpg)

        Returns:
            bool: True si suppression réussie, False sinon

        Example:
            >>> await supabase_service.delete_file("https://.../emergencies/photo_123.jpg")
            True
        """
        try:
            # Extraire le chemin du fichier depuis l'URL
            # Format: https://{url}/storage/v1/object/public/{bucket}/{filename}
            if "/storage/v1/object/public/" not in file_url:
                print(f"URL invalide (pas une URL Supabase Storage): {file_url}")
                return False

            # Extraire bucket et filename
            parts = file_url.split("/storage/v1/object/public/")[1]
            bucket_and_path = parts.split("/", 1)

            if len(bucket_and_path) != 2:
                print(f"Impossible d'extraire bucket et filename depuis: {file_url}")
                return False

            bucket_name = bucket_and_path[0]
            filename = bucket_and_path[1]

            print(f"Suppression fichier Supabase: bucket={bucket_name}, file={filename}")

            # Supprimer le fichier
            result = self.supabase.storage.from_(bucket_name).remove([filename])

            # Vérifier le résultat
            if hasattr(result, 'error') and result.error:
                print(f"Erreur suppression fichier: {result.error}")
                return False

            print(f"✅ Fichier supprimé avec succès: {filename}")
            return True

        except Exception as e:
            print(f"❌ Erreur suppression fichier {file_url}: {e}")
            import traceback
            traceback.print_exc()
            return False

# Instance globale
supabase_service = SupabaseService()
