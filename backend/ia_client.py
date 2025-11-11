"""
Client pour communiquer avec le serveur IA sur Modal
À utiliser dans ton backend FastAPI
"""

import requests
import os
from typing import Dict, Optional
from dotenv import load_dotenv
from pathlib import Path

# Charger les variables d'environnement depuis config.env (même dossier que ce fichier)
load_dotenv(Path(__file__).with_name("config.env"))

# ═══════════════════════════════════════════════════════════════════════════
# 🔧 CONFIGURATION
# ═══════════════════════════════════════════════════════════════════════════

# URL Modal AI (permanent, pas besoin de changer)
AI_SERVER_URL = os.getenv("AI_SERVER_URL", "https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run")
TIMEOUT = 120  # Timeout en secondes (Modal cold start + chargement modèle + inférence = ~90-110s)

# ═══════════════════════════════════════════════════════════════════════════
# 🤖 FONCTION PRINCIPALE
# ═══════════════════════════════════════════════════════════════════════════

def analyze_emergency_with_ai(
    image_url: str,
    transcription: str,
    session_id: Optional[int] = None
) -> Dict:
    """
    Envoie une requête au serveur IA Modal pour analyser une urgence.

    Args:
        image_url: URL de l'image uploadée
        transcription: Texte transcrit de l'audio
        session_id: ID de la session d'urgence

    Returns:
        dict: Résultat de l'analyse IA

    Example:
        >>> result = analyze_emergency_with_ai(
        ...     "https://storage.../photo.jpg",
        ...     "Il y a un feu dans mon appartement",
        ...     session_id=123
        ... )
        >>> print(result["result"]["is_emergency"])
        True
    """
    try:
        # Vérifier que le serveur IA est accessible (timeout 90s pour permettre cold start Modal)
        health_check = requests.get(f"{AI_SERVER_URL}/", timeout=90)
        if health_check.status_code != 200:
            return {
                "success": False,
                "error": "Serveur IA inaccessible"
            }

        # Envoyer la requête d'analyse
        response = requests.post(
            f"{AI_SERVER_URL}/analyze",
            json={
                "image_url": image_url,
                "transcription": transcription,
                "session_id": session_id
            },
            timeout=TIMEOUT
        )

        response.raise_for_status()
        return response.json()

    except requests.exceptions.Timeout:
        return {
            "success": False,
            "error": "Timeout: Le serveur IA met trop de temps à répondre (cold start possible)"
        }
    except requests.exceptions.ConnectionError:
        return {
            "success": False,
            "error": "Erreur de connexion: Vérifiez que le serveur Modal est accessible"
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Erreur inattendue: {str(e)}"
        }

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 FONCTION DE TEST
# ═══════════════════════════════════════════════════════════════════════════

def test_ia_connection() -> bool:
    """
    Teste la connexion avec le serveur IA Modal.

    Returns:
        bool: True si connexion OK, False sinon
    """
    try:
        response = requests.get(f"{AI_SERVER_URL}/", timeout=10)
        if response.status_code == 200:
            data = response.json()
            print(f"[OK] Serveur IA Modal connecte!")
            print(f"   Modele: {data.get('model')}")
            print(f"   Platform: {data.get('platform')}")
            print(f"   URL: {AI_SERVER_URL}")
            return True
        else:
            print(f"[ERREUR] Serveur IA repond avec code {response.status_code}")
            return False
    except Exception as e:
        print(f"[ERREUR] Impossible de se connecter au serveur IA: {e}")
        print(f"Verifiez:")
        print(f"   1. Le serveur Modal est deploye")
        print(f"   2. URL dans config.env: {AI_SERVER_URL}")
        return False

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 TEST MANUEL (si exécuté directement)
# ═══════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print("Test du client IA Modal...")

    # Test connexion
    if test_ia_connection():
        print("\nExemple d'analyse:")

        # Exemple avec image de test
        result = analyze_emergency_with_ai(
            image_url="https://example.com/fire.jpg",
            transcription="Il y a un feu dans mon appartement avec beaucoup de fumée",
            session_id=999
        )

        print(f"\nRésultat:")
        print(f"  Success: {result.get('success')}")
        if result.get('success'):
            print(f"  Is Emergency: {result['result'].get('is_emergency')}")
            print(f"  Confidence: {result['result'].get('confidence')}")
            print(f"  Emergency Type: {result['result'].get('emergency_type')}")
            print(f"  Severity: {result['result'].get('severity')}")
