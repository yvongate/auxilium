"""
Client pour communiquer avec le serveur IA
Utilise Hugging Face Inference API - PAS DE COLD START

Avantages HF:
- GRATUIT: 1000 requetes/mois
- Pas de cold start (GPU toujours chaud)
- Reponse rapide: 5-15 secondes
- Llama 3.2 Vision 11B
"""

import requests
import os
from typing import Dict, Optional
from dotenv import load_dotenv
from pathlib import Path

# Importer le module Hugging Face
from hf_emergency_ai import analyze_emergency_with_hf

# Charger les variables d'environnement depuis config.env (même dossier que ce fichier)
load_dotenv(Path(__file__).with_name("config.env"))

# ═══════════════════════════════════════════════════════════════════════════
# 🔧 CONFIGURATION
# ═══════════════════════════════════════════════════════════════════════════

# Hugging Face (GRATUIT, PAS DE COLD START)
HF_API_KEY = os.getenv("HF_API_KEY")
TIMEOUT = 60  # Timeout en secondes (HF inference = ~5-15s)

# ═══════════════════════════════════════════════════════════════════════════
# 🤖 FONCTION PRINCIPALE
# ═══════════════════════════════════════════════════════════════════════════

def analyze_emergency_with_ai(
    image_url: str,
    transcription: str,
    session_id: Optional[int] = None
) -> Dict:
    """
    Analyse une urgence avec Hugging Face Inference API.

    AVANTAGES:
    - GRATUIT: 1000 requetes/mois
    - PAS DE COLD START: reponse immediate
    - RAPIDE: 5-15 secondes
    - FIABLE: Infrastructure Hugging Face 24/7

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
    if not HF_API_KEY:
        return {
            "success": False,
            "error": "HF_API_KEY manquante dans config.env"
        }

    # Utiliser Hugging Face directement
    return analyze_emergency_with_hf(image_url, transcription, session_id)

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 FONCTION DE TEST
# ═══════════════════════════════════════════════════════════════════════════

def test_ia_connection() -> bool:
    """
    Teste la connexion avec Hugging Face Inference API.

    Returns:
        bool: True si connexion OK, False sinon
    """
    from hf_emergency_ai import test_hf_connection
    return test_hf_connection()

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
