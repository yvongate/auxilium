"""
Emergency AI Analysis Server - Deployed on Modal
- Emergency detection with Qwen2-VL vision model
- Audio transcription with Whisper
"""

import modal

app = modal.App("auxilium-emergency-ai")

# Image for vision AI (Qwen2-VL)
vision_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "numpy<2.0",  # Fix: PyTorch 2.1.0 requires numpy 1.x
        "fastapi==0.104.1",
        "uvicorn[standard]==0.24.0",
        "transformers==4.45.0",  # Updated for Qwen2-VL support
        "accelerate==0.25.0",
        "torch==2.1.0",
        "pillow==10.1.0",
        "qwen-vl-utils==0.0.8",  # Updated version
        "requests==2.31.0",
    )
)

# Image for Whisper transcription
whisper_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")  # Required for audio processing
    .pip_install(
        "numpy<2.0",  # Fix: PyTorch 2.1.0 requires numpy 1.x
        "openai-whisper==20231117",
        "torch==2.1.0",
        "fastapi==0.104.1",
    )
)

# ===========================================================================
# WHISPER TRANSCRIPTION SERVICE
# ===========================================================================

@app.cls(
    gpu="T4",
    image=whisper_image,
    timeout=300,
    scaledown_window=300,
)
class WhisperTranscription:
    """Audio transcription with Whisper"""

    @modal.enter()
    def load_whisper(self):
        """Load Whisper model at container startup"""
        import whisper
        print("Loading Whisper model (small)...")
        self.model = whisper.load_model("small")
        print("Whisper model loaded!")

    @modal.method()
    def transcribe(self, audio_url: str) -> dict:
        """
        Transcribe audio from URL

        Args:
            audio_url: URL of the audio file

        Returns:
            dict with transcription result
        """
        import tempfile
        import requests
        import os

        try:
            print(f"Transcribing audio: {audio_url[:100]}...")

            # Download audio file
            response = requests.get(audio_url, timeout=30)
            response.raise_for_status()

            # Save to temporary file
            with tempfile.NamedTemporaryFile(delete=False, suffix=".m4a") as temp_file:
                temp_file.write(response.content)
                temp_path = temp_file.name

            try:
                # Transcribe with Whisper
                result = self.model.transcribe(temp_path, language="fr")
                transcription = result["text"].strip()

                print(f"Transcription done: {transcription[:100]}...")

                return {
                    "success": True,
                    "transcription": transcription,
                    "language": result.get("language", "fr")
                }

            finally:
                # Cleanup temp file
                if os.path.exists(temp_path):
                    os.unlink(temp_path)

        except Exception as e:
            print(f"Transcription error: {str(e)}")
            return {
                "success": False,
                "error": str(e),
                "transcription": "[Audio transcription failed]"
            }

# ===========================================================================
# EMERGENCY AI VISION MODEL
# ===========================================================================

@app.cls(
    gpu="T4",
    image=vision_image,
    timeout=600,
    scaledown_window=300,
)
class EmergencyAI:
    """Emergency analysis with Qwen2-VL vision model"""

    MODEL_NAME = "Qwen/Qwen2-VL-2B-Instruct"

    @modal.enter()
    def load_model(self):
        """Load vision model at container startup"""
        import torch
        from transformers import AutoModelForVision2Seq, AutoProcessor

        print(f"Loading {self.MODEL_NAME}...")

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
        print(f"Model loaded on {self.device}")

    @modal.method()
    def analyze(self, image_url: str, transcription: str) -> dict:
        """
        Analyze emergency from image and transcription

        Args:
            image_url: URL of the image
            transcription: Transcribed audio text

        Returns:
            dict with analysis result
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
            print(f"Analyzing emergency: {image_url[:100]}...")

            # Download image
            if image_url.startswith("http"):
                response = requests.get(image_url, timeout=10)
                image = Image.open(io.BytesIO(response.content))
            elif image_url.startswith("data:image"):
                base64_data = image_url.split(",")[1]
                image_data = base64.b64decode(base64_data)
                image = Image.open(io.BytesIO(image_data))
            else:
                return {"success": False, "error": "Invalid image format"}

            # Resize if needed
            if max(image.size) > 1280:
                image.thumbnail((1280, 1280))

            # Create prompt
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

Provide your analysis in JSON format:
{{
    "is_emergency": true/false,
    "confidence": 0.0-1.0,
    "reasoning": "Explain in 1-2 sentences WHY",
    "emergency_type": "fire|medical|police|accident|natural_disaster|security|psychological|unknown|none",
    "severity": "critical|high|medium|low|none",
    "services_needed": ["pompiers", "samu", "police"],
    "danger_level": "imminent|present|potential|none",
    "description": "Short description",
    "recommended_action": "Recommended action"
}}"""

            # Prepare messages
            messages = [{
                "role": "user",
                "content": [
                    {"type": "image", "image": image},
                    {"type": "text", "text": prompt}
                ]
            }]

            # Prepare inputs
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

            # Generate
            with torch.inference_mode():
                generated_ids = self.model.generate(
                    **inputs,
                    max_new_tokens=512,
                    temperature=0.3,
                    top_p=0.9
                )

            # Decode
            generated_ids_trimmed = [
                out_ids[len(in_ids):]
                for in_ids, out_ids in zip(inputs.input_ids, generated_ids)
            ]
            response = self.processor.batch_decode(
                generated_ids_trimmed,
                skip_special_tokens=True
            )[0]

            # Parse JSON
            try:
                json_match = re.search(r'\{.*\}', response, re.DOTALL)
                if json_match:
                    result = json.loads(json_match.group())
                    if "reasoning" not in result:
                        result["reasoning"] = "Automatic analysis"
                else:
                    result = {
                        "is_emergency": True,
                        "confidence": 0.5,
                        "reasoning": "Invalid format, treated as emergency",
                        "emergency_type": "unknown",
                        "severity": "medium",
                        "services_needed": [],
                        "danger_level": "potential",
                        "description": "Incomplete analysis",
                        "recommended_action": "Manual verification required"
                    }
            except json.JSONDecodeError:
                result = {
                    "is_emergency": True,
                    "confidence": 0.4,
                    "reasoning": "Decoding error, treated as emergency",
                    "emergency_type": "unknown",
                    "severity": "medium",
                    "services_needed": [],
                    "danger_level": "potential",
                    "description": "Analysis error",
                    "recommended_action": "Manual verification required"
                }

            print(f"Analysis complete: emergency={result.get('is_emergency')}")

            return {
                "success": True,
                "result": result,
                "raw_response": response
            }

        except Exception as e:
            print(f"Error: {str(e)}")
            return {
                "success": False,
                "error": str(e)
            }

# ===========================================================================
# FASTAPI WEB APPLICATION
# ===========================================================================

from fastapi import FastAPI, HTTPException, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional

web_app = FastAPI(
    title="Auxilium Emergency AI",
    version="4.0 - Modal with Whisper",
    description="Emergency detection with vision AI + audio transcription"
)

web_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class TranscribeRequest(BaseModel):
    audio_url: str

class AnalyzeRequest(BaseModel):
    image_url: str
    transcription: str
    session_id: Optional[int] = None

@web_app.get("/")
def health_check():
    """Health check endpoint"""
    return {
        "status": "online",
        "services": {
            "vision_ai": "Qwen2-VL-2B-Instruct",
            "transcription": "Whisper (small)"
        },
        "platform": "Modal",
        "version": "4.0",
        "endpoints": ["/transcribe", "/analyze"]
    }

@web_app.post("/transcribe")
def transcribe_endpoint(request: TranscribeRequest):
    """Transcribe audio file"""
    print(f"Transcription request: {request.audio_url[:100]}...")

    whisper = WhisperTranscription()
    result = whisper.transcribe.remote(request.audio_url)

    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error"))

    print(f"Transcription complete: {result['transcription'][:100]}...")
    return result

@web_app.post("/analyze")
def analyze_endpoint(request: AnalyzeRequest):
    """Analyze emergency"""
    print(f"Analysis request for session {request.session_id}")

    model = EmergencyAI()
    result = model.analyze.remote(request.image_url, request.transcription)

    if not result.get("success"):
        raise HTTPException(status_code=500, detail=result.get("error"))

    print(f"Analysis complete for session {request.session_id}")
    return result

# ===========================================================================
# DEPLOYMENT
# ===========================================================================

@app.function(image=vision_image)
@modal.asgi_app()
def fastapi_app():
    """Expose FastAPI app via Modal"""
    return web_app
