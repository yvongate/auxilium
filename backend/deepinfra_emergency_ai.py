"""
Emergency AI Analysis with DeepInfra - ULTRA FAST, NO COLD START
Analyse d'urgence avec DeepInfra - ULTRA RAPIDE, PAS DE COLD START

Avantages DeepInfra:
- RAPIDE: 2-5 secondes (vs 90-110s Modal, vs 5-15s HuggingFace)
- PAS DE COLD START: Modele toujours chaud 24/7
- FIABLE: 99.9% uptime, infrastructure pro
- PUISSANT: Qwen3-VL-8B-Thinking (2025, avec raisonnement avance)
- ECONOMIQUE: $0.0002 par analyse (~$1-10/mois)
- SIMPLE: API compatible OpenAI
"""

import requests
import os
import json
import base64
from typing import Dict, Optional
from pathlib import Path
from dotenv import load_dotenv

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))

# Configuration DeepInfra
DEEPINFRA_API_KEY = os.getenv("DEEPINFRA_API_KEY")
DEEPINFRA_MODEL = "Qwen/Qwen3-VL-8B-Thinking"  # Qwen3 2025, mode "Thinking" pour meilleure analyse
DEEPINFRA_API_URL = "https://api.deepinfra.com/v1/openai/chat/completions"
TIMEOUT = 60  # DeepInfra repond en 2-5s normalement

# ═══════════════════════════════════════════════════════════════════════════
# 🤖 FONCTION PRINCIPALE
# ═══════════════════════════════════════════════════════════════════════════

def analyze_emergency_with_deepinfra(
    image_url: str,
    transcription: str,
    session_id: Optional[int] = None
) -> Dict:
    """
    Analyse une urgence avec DeepInfra (ULTRA RAPIDE, PAS DE COLD START).

    Args:
        image_url: URL de l'image uploadee
        transcription: Texte transcrit de l'audio
        session_id: ID de la session d'urgence

    Returns:
        dict: Resultat de l'analyse IA

    Example:
        >>> result = analyze_emergency_with_deepinfra(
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

    # Prompt d'analyse (raisonnement intelligent, pas de règles strictes)
    prompt = f"""Tu es un expert en analyse d'urgences pour le centre d'appels d'urgence français (18 Pompiers). Tu as de l'expérience et du bon sens.

CONTEXTE:
- Photo envoyée par un citoyen via application d'urgence
- Transcription audio: "{transcription}"
- IMPORTANT: Bien que ce soit un centre pompiers, tu DOIS accepter TOUTES les vraies urgences (médicales, sécurité, accidents, etc.)

TA MISSION:
Analyse cette situation avec ton intelligence et ton expérience. Pose-toi ces questions:

1. QUE VOIS-TU dans la photo?
   - Y a-t-il un danger visible? (feu, blessure, accident, catastrophe, menace)
   - La situation semble-t-elle normale ou anormale?
   - Qu'est-ce qui attire ton attention?

2. QUE DIT l'audio?
   - La personne décrit-elle une situation dangereuse ou préoccupante?
   - Ses mots correspondent-ils à ce que montre la photo?
   - Le ton est-il cohérent avec la situation visuelle?

3. RAISONNEMENT:
   - Est-ce une VRAIE URGENCE nécessitant une intervention d'un service d'urgence?
   - Y a-t-il un danger pour des vies humaines ou la sécurité publique?
   - La photo ET l'audio ensemble racontent-ils une histoire d'urgence réelle?
   - Ou est-ce une fausse alerte, un canular, une confusion?

4. QUEL SERVICE EST LE PLUS APPROPRIÉ?
   - Pompiers: incendie, accident, extraction, dangers matériels
   - SAMU (15): urgence médicale, malaise, blessure, crise psychologique/suicidaire
   - Police (17): agression, violence, menace, trouble à l'ordre public
   - Plusieurs services peuvent être nécessaires simultanément!

RÈGLES IMPORTANTES:
- ACCEPTE toutes les vraies urgences, même si ce n'est pas directement pompiers
- Exemple: crise suicidaire → valide l'urgence, recommande SAMU (les pompiers aideront en attendant)
- Exemple: malaise cardiaque → valide l'urgence, recommande SAMU + pompiers
- Exemple: agression en cours → valide l'urgence, recommande police + pompiers si nécessaire
- Une vraie urgence a généralement des preuves visuelles ET cohérence audio
- Méfie-toi des demandes vagues sans preuve visible
- Fais confiance à ce que tu VOIS plus qu'à ce que tu ENTENDS
- Mais reste ouvert: certaines urgences peuvent être subtiles

PAS DE RÈGLES RIGIDES - RAISONNE ET DÉCIDE.

Réponds en JSON (en français):
{{
    "urgence_valide": true/false,  // true = vraie urgence nécessitant intervention (peu importe le service)
    "confiance": 0.0-1.0,
    "raisonnement": "Explique ton raisonnement complet: ce que tu vois, ce que tu entends, pourquoi tu décides oui/non, et pourquoi tu recommandes ces services",
    "type_urgence": "incendie|medical|accident|catastrophe_naturelle|securite|psychologique|aucune",
    "gravite": "critique|elevee|moyenne|faible|aucune",
    "services_requis": ["pompiers", "samu", "police"],  // Liste TOUS les services pertinents
    "service_principal": "pompiers|samu|police",  // Le service LE PLUS approprié
    "niveau_danger": "imminent|present|potentiel|aucun",
    "description": "ULTRA COURT - 5-10 mots max (ex: 'Incendie appartement fumée', 'Personne blessée au sol', 'Crise suicidaire balcon')",
    "action_recommandee": "Ce que tu recommandes (incluant notification aux autres services si nécessaire)"
}}

EXEMPLES:
- Incendie → urgence_valide: true, services_requis: ["pompiers"], service_principal: "pompiers"
- Crise suicidaire → urgence_valide: true, services_requis: ["samu", "police", "pompiers"], service_principal: "samu"
- Malaise cardiaque → urgence_valide: true, services_requis: ["samu", "pompiers"], service_principal: "samu"
- Agression violente → urgence_valide: true, services_requis: ["police", "samu"], service_principal: "police"
- Bâtiment fissuré (pas immédiat) → urgence_valide: true, services_requis: ["pompiers"], service_principal: "pompiers"

Prends ton temps, observe bien la photo, écoute l'audio, et RAISONNE:"""

    try:
        print(f"[DeepInfra] Analyse session {session_id}...")
        print(f"[DeepInfra] Image: {image_url[:100]}...")
        print(f"[DeepInfra] Transcription: {transcription[:100]}...")

        # Telecharger l'image
        print(f"[DeepInfra] Telechargement image...")
        image_response = requests.get(image_url, timeout=30)
        image_response.raise_for_status()
        image_bytes = image_response.content

        # Encoder l'image en base64
        image_b64 = base64.b64encode(image_bytes).decode('utf-8')
        image_data_url = f"data:image/jpeg;base64,{image_b64}"
        print(f"[DeepInfra] Image encodee: {len(image_b64)} caracteres")

        # Preparer la requete pour DeepInfra (format OpenAI)
        headers = {
            "Authorization": f"Bearer {DEEPINFRA_API_KEY}",
            "Content-Type": "application/json"
        }

        payload = {
            "model": DEEPINFRA_MODEL,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": image_data_url
                            }
                        },
                        {
                            "type": "text",
                            "text": prompt
                        }
                    ]
                }
            ],
            "max_tokens": 512,
            "temperature": 0.3,
            "top_p": 0.9
        }

        print(f"[DeepInfra] Envoi requete a DeepInfra ({DEEPINFRA_MODEL})...")
        response = requests.post(
            DEEPINFRA_API_URL,
            headers=headers,
            json=payload,
            timeout=TIMEOUT
        )

        response.raise_for_status()
        result = response.json()

        print(f"[DeepInfra] Reponse recue: {str(result)[:200]}...")

        # Extraire le contenu (format OpenAI)
        if "choices" in result and len(result["choices"]) > 0:
            content = result["choices"][0]["message"]["content"]
        else:
            return {
                "success": False,
                "error": "Format de reponse invalide de DeepInfra"
            }

        print(f"[DeepInfra] Contenu: {content[:200]}...")

        # Parser le JSON
        # Essayer de trouver le JSON dans la reponse
        content_stripped = content.strip()

        # Si la reponse commence par ```json, extraire le JSON
        if content_stripped.startswith("```json"):
            content_stripped = content_stripped[7:]
            if content_stripped.endswith("```"):
                content_stripped = content_stripped[:-3]
            content_stripped = content_stripped.strip()
        elif content_stripped.startswith("```"):
            content_stripped = content_stripped[3:]
            if content_stripped.endswith("```"):
                content_stripped = content_stripped[:-3]
            content_stripped = content_stripped.strip()

        try:
            analysis = json.loads(content_stripped)

            # Normaliser le format (support ancien et nouveau format)
            if "urgence_valide" in analysis:
                # Nouveau format 2025 (accepte toutes urgences)
                analysis["is_emergency"] = analysis.get("urgence_valide")
                analysis["reasoning"] = analysis.get("raisonnement", "Analyse automatique")
                analysis["confidence"] = analysis.get("confiance", 0.5)
                analysis["emergency_type"] = analysis.get("type_urgence", "unknown")
                analysis["severity"] = analysis.get("gravite", "medium")
                analysis["danger_level"] = analysis.get("niveau_danger", "potential")
                analysis["services_needed"] = analysis.get("services_requis", [])
                analysis["primary_service"] = analysis.get("service_principal", "pompiers")
                analysis["recommended_action"] = analysis.get("action_recommandee", "")
            elif "urgence_pompiers" in analysis:
                # Ancien format français (pompiers uniquement)
                analysis["is_emergency"] = analysis.get("urgence_pompiers")
                analysis["reasoning"] = analysis.get("raisonnement") or analysis.get("analyse", "Analyse automatique")
                analysis["confidence"] = analysis.get("confiance", 0.5)
                analysis["emergency_type"] = analysis.get("type_urgence", "unknown")
                analysis["severity"] = analysis.get("gravite", "medium")
                analysis["danger_level"] = analysis.get("niveau_danger", "potential")
                analysis["services_needed"] = analysis.get("services_requis", [])
                analysis["primary_service"] = "pompiers"
                analysis["recommended_action"] = analysis.get("action_recommandee", "")
            elif "reasoning" not in analysis:
                # Validation ancien format
                analysis["reasoning"] = "Analyse automatique"

            print(f"[DeepInfra] Urgence: {analysis.get('is_emergency')}")
            print(f"[DeepInfra] Services: {analysis.get('services_needed')}")
            print(f"[DeepInfra] Service principal: {analysis.get('primary_service')}")
            print(f"[DeepInfra] Confidence: {analysis.get('confidence')}")

            return {
                "success": True,
                "result": analysis,
                "raw_response": content
            }
        except json.JSONDecodeError:
            # Format JSON invalide, traiter comme urgence par precaution
            print(f"[DeepInfra] Erreur parsing JSON, traite comme urgence")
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
        print(f"[DeepInfra] Timeout apres {TIMEOUT}s")
        return {
            "success": False,
            "error": f"Timeout: DeepInfra met trop de temps a repondre"
        }
    except requests.exceptions.RequestException as e:
        print(f"[DeepInfra] Erreur requete: {str(e)}")
        return {
            "success": False,
            "error": f"Erreur de connexion DeepInfra: {str(e)}"
        }
    except Exception as e:
        print(f"[DeepInfra] Erreur inattendue: {str(e)}")
        return {
            "success": False,
            "error": f"Erreur inattendue: {str(e)}"
        }

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 FONCTION DE TEST
# ═══════════════════════════════════════════════════════════════════════════

def test_deepinfra_connection() -> bool:
    """
    Teste la connexion avec DeepInfra.

    Returns:
        bool: True si connexion OK, False sinon
    """
    if not DEEPINFRA_API_KEY:
        print("[ERREUR] DEEPINFRA_API_KEY manquante dans config.env")
        return False

    try:
        # Test simple avec l'API
        headers = {
            "Authorization": f"Bearer {DEEPINFRA_API_KEY}",
            "Content-Type": "application/json"
        }

        # Test simple avec un message texte
        payload = {
            "model": DEEPINFRA_MODEL,
            "messages": [{"role": "user", "content": "Hello"}],
            "max_tokens": 10
        }

        response = requests.post(
            DEEPINFRA_API_URL,
            headers=headers,
            json=payload,
            timeout=10
        )

        if response.status_code == 200:
            print("[OK] DeepInfra connecte!")
            print(f"   Modele: {DEEPINFRA_MODEL}")
            print(f"   API Key: {DEEPINFRA_API_KEY[:20]}...")
            print(f"   Avantages: Pas de cold start, 2-5s, 99.9% uptime")
            return True
        else:
            print(f"[ERREUR] DeepInfra repond avec code {response.status_code}")
            print(f"   Response: {response.text[:200]}")
            return False

    except Exception as e:
        print(f"[ERREUR] Impossible de se connecter a DeepInfra: {e}")
        print("Verifiez:")
        print("   1. DEEPINFRA_API_KEY dans config.env")
        print("   2. Connexion internet")
        print("   3. Credit disponible sur DeepInfra")
        return False

# ═══════════════════════════════════════════════════════════════════════════
# 🧪 TEST MANUEL
# ═══════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print("Test du client DeepInfra...")
    print()

    # Test connexion
    if test_deepinfra_connection():
        print("\nExemple d'analyse:")

        # Exemple avec image de test
        result = analyze_emergency_with_deepinfra(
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
