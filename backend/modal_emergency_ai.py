"""
Emergency AI Analysis Server - Deployed on Modal
Universal emergency detection (no restrictive list)
"""

import modal
import os

# ===========================================================================
# CONFIGURATION MODAL
# ===========================================================================

# Créer l'app Modal
app = modal.App("auxilium-emergency-ai")

# Définir l'image avec toutes les dépendances
image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "fastapi==0.104.1",
        "uvicorn[standard]==0.24.0",
        "transformers==4.36.0",
        "accelerate==0.25.0",
        "torch==2.1.0",
        "pillow==10.1.0",
        "qwen-vl-utils==0.0.2",
        "requests==2.31.0",
    )
)

# ===========================================================================
# CLASSE DU MODELE (charge une seule fois)
# ===========================================================================

@app.cls(
    gpu="T4",  # GPU T4 (le moins cher)
    image=image,
    timeout=600,  # 10 minutes max par requête
    scaledown_window=300,  # Garde le conteneur 5 min après utilisation
)
class EmergencyAI:
    """Modèle d'analyse d'urgences avec Qwen2-VL"""

    MODEL_NAME = "Qwen/Qwen2-VL-2B-Instruct"

    @modal.enter()
    def load_model(self):
        """Charger le modèle en mémoire au démarrage du conteneur"""
        import torch
        from transformers import AutoModelForVision2Seq, AutoProcessor

        print(f"Chargement du modele {self.MODEL_NAME}...")

        self.processor = AutoProcessor.from_pretrained(
            self.MODEL_NAME,
            trust_remote_code=True
        )

        self.model = AutoModelForVision2Seq.from_pretrained(
            self.MODEL_NAME,
            torch_dtype="auto",
            device_map="auto",
            trust_remote_code=True
        )

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"Modele charge sur {self.device}")

    @modal.method()
    def analyze(self, image_url: str, transcription: str) -> dict:
        """
        Analyser une urgence à partir d'une image et d'une transcription

        Args:
            image_url: URL de l'image ou base64
            transcription: Texte transcrit de l'audio

        Returns:
            dict avec l'analyse complète
        """
        import torch
        import requests
        import base64
        import io
        import json
        import re
        from PIL import Image
        from qwen_vl_utils import process_vision_info

        try:
            print(f"Analyse d'urgence: {image_url[:100]}...")

            # Télécharger l'image
            if image_url.startswith("http"):
                response = requests.get(image_url, timeout=10)
                image = Image.open(io.BytesIO(response.content))
            elif image_url.startswith("data:image"):
                base64_data = image_url.split(",")[1]
                image_data = base64.b64decode(base64_data)
                image = Image.open(io.BytesIO(image_data))
            else:
                return {"success": False, "error": "Format d'image non supporté"}

            # Redimensionner si nécessaire
            if max(image.size) > 1280:
                image.thumbnail((1280, 1280))

            # Créer le prompt
            prompt = f"""Tu es un expert d'analyse d'urgences pour un centre d'appel d'urgence national.

CONTEXTE:
- Image envoyée par un citoyen via une application d'urgence
- Transcription audio: "{transcription}"

TA MISSION: Déterminer si cette situation nécessite l'intervention IMMÉDIATE des services de secours.

LES 3 QUESTIONS FONDAMENTALES:

1️⃣ Y A-T-IL UN DANGER POUR LA VIE OU L'INTÉGRITÉ PHYSIQUE ?
   → Une vie humaine est-elle menacée maintenant ou dans les minutes à venir ?

2️⃣ Y A-T-IL UN CRIME OU UNE VIOLENCE EN COURS ?
   → Une personne est-elle en train de commettre un acte criminel ?

3️⃣ Y A-T-IL UNE CATASTROPHE OU UN DANGER COLLECTIF ?
   → Y a-t-il un sinistre (feu, explosion, effondrement) ?

PRINCIPE: En cas de DOUTE → C'est une URGENCE

Fournis ton analyse au format JSON :
{{
    "is_emergency": true/false,
    "confidence": 0.0-1.0,
    "reasoning": "Explique en 1-2 phrases POURQUOI",
    "emergency_type": "fire|medical|police|accident|natural_disaster|security|psychological|unknown|none",
    "severity": "critical|high|medium|low|none",
    "services_needed": ["pompiers", "samu", "police"],
    "danger_level": "imminent|present|potential|none",
    "description": "Description courte",
    "recommended_action": "Action recommandée"
}}"""

            # Préparer les messages
            messages = [{
                "role": "user",
                "content": [
                    {"type": "image", "image": image},
                    {"type": "text", "text": prompt}
                ]
            }]

            # Préparer inputs
            text = self.processor.apply_chat_template(
                messages,
                tokenize=False,
                add_generation_prompt=True
            )
            image_inputs, video_inputs = process_vision_info(messages)
            inputs = self.processor(
                text=[text],
                images=image_inputs,
                videos=video_inputs,
                padding=True,
                return_tensors="pt"
            ).to(self.device)

            # Générer
            with torch.inference_mode():
                generated_ids = self.model.generate(
                    **inputs,
                    max_new_tokens=512,
                    temperature=0.3,
                    top_p=0.9
                )

            # Décoder
            generated_ids_trimmed = [
                out_ids[len(in_ids):]
                for in_ids, out_ids in zip(inputs.input_ids, generated_ids)
            ]
            response = self.processor.batch_decode(
                generated_ids_trimmed,
                skip_special_tokens=True
            )[0]

            # Parser JSON
            try:
                json_match = re.search(r'\{.*\}', response, re.DOTALL)
                if json_match:
                    result = json.loads(json_match.group())
                    if "reasoning" not in result:
                        result["reasoning"] = "Analyse automatique"
                else:
                    # Fallback - traiter comme urgence par précaution
                    result = {
                        "is_emergency": True,
                        "confidence": 0.5,
                        "reasoning": "Format invalide, traité comme urgence",
                        "emergency_type": "unknown",
                        "severity": "medium",
                        "services_needed": [],
                        "danger_level": "potential",
                        "description": "Analyse incomplète",
                        "recommended_action": "Vérification manuelle requise"
                    }
            except json.JSONDecodeError:
                result = {
                    "is_emergency": True,
                    "confidence": 0.4,
                    "reasoning": "Erreur décodage, traité comme urgence",
                    "emergency_type": "unknown",
                    "severity": "medium",
                    "services_needed": [],
                    "danger_level": "potential",
                    "description": "Erreur d'analyse",
                    "recommended_action": "Vérification manuelle nécessaire"
                }

            print(f"Analyse terminee: urgence={result.get('is_emergency')}")

            return {
                "success": True,
                "result": result,
                "raw_response": response
            }

        except Exception as e:
            print(f"Erreur: {str(e)}")
            return {
                "success": False,
                "error": str(e)
            }

# ===========================================================================
# API FASTAPI
# ===========================================================================

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional

web_app = FastAPI(
    title="Auxilium Emergency AI",
    version="3.0 - Modal Deployment",
    description="Détection d'urgences basée sur des principes universels"
)

web_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    image_url: str
    transcription: str
    session_id: Optional[int] = None

@web_app.get("/")
def health_check():
    """Endpoint de santé"""
    return {
        "status": "online",
        "model": "Qwen2-VL-2B-Instruct",
        "platform": "Modal",
        "version": "3.0 - Universal Emergency Detection",
        "approach": "Principle-based reasoning"
    }

@web_app.post("/analyze")
def analyze_endpoint(request: AnalyzeRequest):
    """Analyser une urgence"""
    print(f"Requete d'analyse pour session {request.session_id}")

    # Appeler le modèle Modal
    model = EmergencyAI()
    result = model.analyze.remote(request.image_url, request.transcription)

    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error"))

    print(f"Analyse terminee pour session {request.session_id}")
    return result

# ===========================================================================
# DEPLOIEMENT
# ===========================================================================

@app.function(image=image)
@modal.asgi_app()
def fastapi_app():
    """Exposer l'API FastAPI via Modal"""
    return web_app
