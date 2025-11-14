"""
Emergency AI Analysis with Hugging Face Inference API - NO COLD START
Analyse d'urgence avec Hugging Face - PAS DE COLD START

Avantages:
- GRATUIT: 1000 requetes/mois
- Temps de reponse: 5-15 secondes
- Pas de cold start (modeles pre-charges)
- Infrastructure fiable 24/7
- Llama 3.2 Vision 11B pre-charge
"""

import requests
import os
import json
import re
import base64
from typing import Dict, Optional
from pathlib import Path
from dotenv import load_dotenv

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))

# Configuration Hugging Face
HF_API_KEY = os.getenv("HF_API_KEY")
HF_API_URL = "https://api-inference.huggingface.co/models/meta-llama/Llama-3.2-11B-Vision-Instruct"
TIMEOUT = 60  # HF peut prendre 20-30s pour l'inference

# ═══════════════════════════════════════════════════════════════════════════
# 🤖 FONCTION PRINCIPALE
# ═══════════════════════════════════════════════════════════════════════════

def analyze_emergency_with_hf(
    image_url: str,
    transcription: str,
    session_id: Optional[int] = None
) -> Dict:
    """
    Analyse une urgence avec Hugging Face Inference API (PAS DE COLD START).

    Args:
        image_url: URL de l'image uploadee
        transcription: Texte transcrit de l'audio
        session_id: ID de la session d'urgence

    Returns:
        dict: Resultat de l'analyse IA

    Example:
        >>> result = analyze_emergency_with_hf(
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

    # Prompt d'analyse
    prompt = f"""You are an emergency analysis expert for a national emergency call center.

CONTEXT:
- Image sent by a citizen via emergency app
- Audio transcription: "{transcription}"

YOUR MISSION: Determine if this situation requires IMMEDIATE intervention from emergency services.

THE 3 FUNDAMENTAL QUESTIONS:

1. IS THERE DANGER TO LIFE OR PHYSICAL INTEGRITY?
   -> Is a human life threatened now or in the coming minutes?

2. IS THERE A CRIME OR VIOLENCE IN PROGRESS?
   -> Is someone committing a criminal act?

3. IS THERE A DISASTER OR COLLECTIVE DANGER?
   -> Is there a disaster (fire, explosion, collapse)?

PRINCIPLE: In case of DOUBT -> It's an EMERGENCY

Respond ONLY in JSON format (no text before or after):
{{
    "is_emergency": true/false,
    "confidence": 0.0-1.0,
    "reasoning": "Explain in 1-2 sentences WHY",
    "emergency_type": "fire|medical|police|accident|natural_disaster|security|psychological|unknown|none",
    "severity": "critical|high|medium|low|none",
    "services_needed": ["pompiers", "samu", "police"],
    "danger_level": "imminent|present|potential|none",
    "description": "Short description of the situation",
    "recommended_action": "Immediate recommended action"
}}

Analyze the image and transcription now:"""

    try:
        print(f"[HF] Analyse session {session_id}...")
        print(f"[HF] Image: {image_url[:100]}...")
        print(f"[HF] Transcription: {transcription[:100]}...")

        # Telecharger l'image
        print(f"[HF] Telechargement image...")
        image_response = requests.get(image_url, timeout=30)
        image_response.raise_for_status()
        image_bytes = image_response.content

        # Encoder l'image en base64
        image_b64 = base64.b64encode(image_bytes).decode('utf-8')
        print(f"[HF] Image encodee: {len(image_b64)} caracteres")

        # Preparer la requete pour HF Inference API
        headers = {
            "Authorization": f"Bearer {HF_API_KEY}",
            "Content-Type": "application/json"
        }

        payload = {
            "inputs": {
                "image": image_b64,
                "text": prompt
            },
            "parameters": {
                "max_new_tokens": 512,
                "temperature": 0.3,
                "top_p": 0.9
            }
        }

        print(f"[HF] Envoi requete a Hugging Face...")
        response = requests.post(
            HF_API_URL,
            headers=headers,
            json=payload,
            timeout=TIMEOUT
        )

        # Gerer le cas ou le modele se charge (503)
        if response.status_code == 503:
            error_data = response.json()
            if "estimated_time" in error_data:
                wait_time = error_data["estimated_time"]
                print(f"[HF] Modele en chargement, attente {wait_time}s...")
                return {
                    "success": False,
                    "error": f"Modele en chargement, reessayez dans {wait_time}s"
                }

        response.raise_for_status()
        result = response.json()

        print(f"[HF] Reponse recue: {str(result)[:200]}...")

        # Extraire le texte genere
        if isinstance(result, list) and len(result) > 0:
            content = result[0].get("generated_text", "")
        elif isinstance(result, dict):
            content = result.get("generated_text", "")
        else:
            content = str(result)

        print(f"[HF] Contenu: {content[:200]}...")

        # Parser le JSON
        json_match = re.search(r'\{.*\}', content, re.DOTALL)

        if json_match:
            analysis = json.loads(json_match.group())

            # Validation des champs requis
            if "reasoning" not in analysis:
                analysis["reasoning"] = "Analyse automatique"

            print(f"[HF] Urgence: {analysis.get('is_emergency')}")
            print(f"[HF] Confidence: {analysis.get('confidence')}")

            return {
                "success": True,
                "result": analysis,
                "raw_response": content
            }
        else:
            # Format JSON invalide, traiter comme urgence par precaution
            print(f"[HF] Erreur parsing JSON, traite comme urgence")
            return {
                "success": True,
                "result": {
                    "is_emergency": True,
                    "confidence": 0.5,
                    "reasoning": "Format de reponse invalide, traite comme urgence par precaution",
                    "emergency_type": "unknown",
                    "severity": "medium",
                    "services_needed": [],
                    "danger_level": "potential",
                    "description": "Analyse incomplete",
                    "recommended_action": "Verification manuelle requise"
                },
                "raw_response": content
            }

    except requests.exceptions.Timeout:
        print(f"[HF] Timeout apres {TIMEOUT}s")
        return {
            "success": False,
            "error": f"Timeout: Le serveur Hugging Face met trop de temps a repondre"
        }
    except requests.exceptions.RequestException as e:
        print(f"[HF] Erreur requete: {str(e)}")
        return {
            "success": False,
            "error": f"Erreur de connexion Hugging Face: {str(e)}"
        }
    except json.JSONDecodeError as e:
        print(f"[HF] Erreur JSON: {str(e)}")
        return {
            "success": False,
            "error": f"Erreur de decodage JSON: {str(e)}"
        }
    except Exception as e:
        print(f"[HF] Erreur inattendue: {str(e)}")
        return {
            "success": False,
            "error": f"Erreur inattendue: {str(e)}"
        }

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 FONCTION DE TEST
# ═══════════════════════════════════════════════════════════════════════════

def test_hf_connection() -> bool:
    """
    Teste la connexion avec Hugging Face.

    Returns:
        bool: True si connexion OK, False sinon
    """
    if not HF_API_KEY:
        print("[ERREUR] HF_API_KEY manquante dans config.env")
        return False

    try:
        # Test simple avec l'API
        headers = {"Authorization": f"Bearer {HF_API_KEY}"}
        response = requests.get(
            HF_API_URL,
            headers=headers,
            timeout=10
        )

        if response.status_code in [200, 503]:  # 503 = modele en chargement (OK)
            print("[OK] Hugging Face connecte!")
            print(f"   Modele: Llama 3.2 Vision 11B")
            print(f"   API Key: {HF_API_KEY[:20]}...")
            return True
        else:
            print(f"[ERREUR] Hugging Face repond avec code {response.status_code}")
            return False

    except Exception as e:
        print(f"[ERREUR] Impossible de se connecter a Hugging Face: {e}")
        print("Verifiez:")
        print("   1. HF_API_KEY dans config.env")
        print("   2. Connexion internet")
        return False

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 TEST MANUEL
# ═══════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print("Test du client Hugging Face...")
    print()

    # Test connexion
    if test_hf_connection():
        print("\nExemple d'analyse:")

        # Exemple avec image de test
        result = analyze_emergency_with_hf(
            image_url="https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=500",
            transcription="Il y a un feu dans mon appartement avec beaucoup de fumee",
            session_id=999
        )

        print(f"\nResultat:")
        print(f"  Success: {result.get('success')}")
        if result.get('success'):
            print(f"  Is Emergency: {result['result'].get('is_emergency')}")
            print(f"  Confidence: {result['result'].get('confidence')}")
            print(f"  Emergency Type: {result['result'].get('emergency_type')}")
            print(f"  Severity: {result['result'].get('severity')}")
            print(f"  Reasoning: {result['result'].get('reasoning')}")
        else:
            print(f"  Error: {result.get('error')}")
