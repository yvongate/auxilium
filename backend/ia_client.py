"""
Client pour communiquer avec le serveur IA
Utilise DeepInfra - ULTRA RAPIDE, PAS DE COLD START

Avantages DeepInfra:
- RAPIDE: 2-5 secondes (vs 90-110s Modal, vs 5-15s HuggingFace)
- PAS DE COLD START: Modele toujours chaud 24/7
- FIABLE: 99.9% uptime, infrastructure pro
- PUISSANT: Qwen3-VL-8B-Thinking (2025, avec raisonnement avance)
- ECONOMIQUE: $0.0002 par analyse (~$1-10/mois)
"""

import requests
import os
from typing import Dict, Optional
from dotenv import load_dotenv
from pathlib import Path

# Importer le module DeepInfra
from deepinfra_emergency_ai import analyze_emergency_with_deepinfra

# Charger les variables d'environnement depuis config.env (même dossier que ce fichier)
load_dotenv(Path(__file__).with_name("config.env"))

# ═══════════════════════════════════════════════════════════════════════════
# 🔧 CONFIGURATION
# ═══════════════════════════════════════════════════════════════════════════

# DeepInfra (ULTRA RAPIDE, PAS DE COLD START)
DEEPINFRA_API_KEY = os.getenv("DEEPINFRA_API_KEY")
TIMEOUT = 60  # Timeout en secondes (DeepInfra inference = ~2-5s)

# ═══════════════════════════════════════════════════════════════════════════
# 🤖 FONCTION PRINCIPALE
# ═══════════════════════════════════════════════════════════════════════════

def analyze_emergency_with_ai(
    image_url: str,
    transcription: str,
    session_id: Optional[int] = None
) -> Dict:
    """
    Analyse une urgence avec DeepInfra.

    AVANTAGES:
    - ULTRA RAPIDE: 2-5 secondes (vs 90-110s Modal, vs 5-15s HF)
    - PAS DE COLD START: modele toujours chaud 24/7
    - FIABLE: 99.9% uptime, infrastructure pro
    - PUISSANT: Qwen3-VL-8B-Thinking (2025, avec raisonnement avance)
    - ECONOMIQUE: $0.0002 par analyse (~$1-10/mois)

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
    if not DEEPINFRA_API_KEY:
        return {
            "success": False,
            "error": "DEEPINFRA_API_KEY manquante dans config.env"
        }

    # Utiliser DeepInfra directement
    return analyze_emergency_with_deepinfra(image_url, transcription, session_id)

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 FONCTION DE TEST
# ═══════════════════════════════════════════════════════════════════════════

def test_ia_connection() -> bool:
    """
    Teste la connexion avec DeepInfra.

    Returns:
        bool: True si connexion OK, False sinon
    """
    from deepinfra_emergency_ai import test_deepinfra_connection
    return test_deepinfra_connection()

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 TEST MANUEL (si exécuté directement)
# ═══════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print("Test du client IA DeepInfra...")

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
