"""
Service de génération de résumés IA pour les sessions d'urgence clôturées.

OBJECTIF:
- Générer un résumé complet et structuré de chaque intervention
- Permettre la suppression des médias lourds (photo/audio)
- Conserver uniquement le résumé texte (2-5 KB vs 2-5 MB)

PROTECTION DONNÉES:
- Médias supprimés après génération du résumé
- Résumés conservés 12 mois puis suppression automatique
- Conformité RGPD (pseudonymisation, droit à l'oubli)

UTILISE:
- DeepInfra (Qwen3-VL-8B-Thinking) - ULTRA RAPIDE, PAS DE COLD START
- Même IA que pour l'analyse d'urgence (cohérence)
- Format Markdown structuré et lisible
- Coût: ~$0.0002 par résumé (~$0.20 pour 1000 résumés)
"""

import os
import json
import requests
from typing import Dict, Optional
from dotenv import load_dotenv
from pathlib import Path

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))


class SummaryService:
    """Service de génération de résumés IA pour les urgences clôturées"""

    def __init__(self):
        """Initialiser le service avec DeepInfra"""
        self.api_key = os.getenv("DEEPINFRA_API_KEY")

        if not self.api_key:
            raise ValueError("DEEPINFRA_API_KEY manquante dans config.env")

        self.model = "Qwen/Qwen3-VL-8B-Thinking"
        self.api_url = "https://api.deepinfra.com/v1/openai/chat/completions"
        self.timeout = 60

    def generate_summary(
        self,
        session_data: Dict,
        chat_messages: list,
        ia_analysis: Dict,
        call_transcript: Optional[str] = None
    ) -> str:
        """
        Génère un résumé IA complet d'une session d'urgence clôturée.

        Le résumé contient TOUT ce qu'il faut savoir sur l'intervention :
        - Contexte et nature de l'urgence
        - Décision IA (urgence validée ou rejetée)
        - Timeline de l'intervention
        - Messages chat entre victime et pompier
        - Résultat et clôture

        Args:
            session_data: Données de la session (EmergencySession)
                {
                    "id": 123,
                    "user_id": 456,
                    "operator_id": 789,
                    "status": "cloture",
                    "transcript": "Il y a un feu...",
                    "ia_result": {...},
                    "address": "123 rue...",
                    "created_at": "2025-01-15T10:30:00",
                    "closed_at": "2025-01-15T10:45:00"
                }
            chat_messages: Liste des messages chat [{sender_type, text, created_at}]
            ia_analysis: Résultat de l'analyse IA
                {
                    "is_emergency": true,
                    "emergency_type": "Incendie",
                    "severity": "Élevée",
                    "confidence": 0.95
                }

        Returns:
            str: Résumé IA complet en Markdown

        Example:
            >>> summary = service.generate_summary(session_data, chat_messages, ia_analysis)
            >>> print(summary)
            # Résumé d'Intervention d'Urgence

            ## 📋 Informations Générales
            ...
        """
        try:
            # Construire le prompt pour DeepInfra
            prompt = self._build_summary_prompt(session_data, chat_messages, ia_analysis, call_transcript)

            # Préparer la requête DeepInfra (format OpenAI)
            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json"
            }

            payload = {
                "model": self.model,
                "messages": [
                    {
                        "role": "user",
                        "content": prompt
                    }
                ],
                "max_tokens": 4096,
                "temperature": 0.3,  # Résumé factuel et structuré
                "top_p": 0.9
            }

            print(f"🤖 Génération du résumé avec DeepInfra ({self.model})...")

            # Appeler DeepInfra
            response = requests.post(
                self.api_url,
                headers=headers,
                json=payload,
                timeout=self.timeout
            )

            response.raise_for_status()
            result = response.json()

            # Extraire le contenu (format OpenAI)
            if "choices" in result and len(result["choices"]) > 0:
                summary = result["choices"][0]["message"]["content"]
            else:
                raise Exception("Format de réponse invalide de DeepInfra")

            print(f"✅ Résumé IA généré avec succès ({len(summary)} caractères)")
            return summary

        except requests.exceptions.Timeout:
            print(f"❌ Timeout après {self.timeout}s")
            raise Exception(f"Timeout: DeepInfra met trop de temps à répondre")
        except requests.exceptions.RequestException as e:
            print(f"❌ Erreur requête DeepInfra: {e}")
            raise Exception(f"Erreur de connexion DeepInfra: {str(e)}")
        except Exception as e:
            print(f"❌ Erreur génération résumé IA: {e}")
            import traceback
            traceback.print_exc()
            raise e

    def _build_summary_prompt(
        self,
        session_data: Dict,
        chat_messages: list,
        ia_analysis: Dict,
        call_transcript: Optional[str] = None
    ) -> str:
        """
        Construit le prompt pour Claude pour générer le résumé.

        Format attendu: Markdown structuré avec sections claires
        """
        # Formater les messages chat
        chat_formatted = ""
        if chat_messages:
            chat_formatted = "\n".join([
                f"- **{msg.get('sender_type', 'unknown').upper()}** ({msg.get('created_at', 'N/A')}): {msg.get('text', msg.get('content', ''))}"
                for msg in chat_messages
            ])
        else:
            chat_formatted = "Aucun message chat échangé"

        # Extraire les infos clés de l'analyse IA
        is_emergency = ia_analysis.get("is_emergency", False)
        emergency_type = ia_analysis.get("emergency_type", "Non spécifié")
        severity = ia_analysis.get("severity", "Non spécifiée")
        confidence = ia_analysis.get("confidence", 0)

        # Calculer les durées
        created_at = session_data.get("created_at", "N/A")
        closed_at = session_data.get("closed_at", "N/A")

        prompt = f"""Tu es un assistant IA spécialisé dans la rédaction de rapports d'intervention d'urgence pour les services de secours.

Ton rôle est de générer un **résumé complet et structuré** d'une intervention d'urgence qui a été clôturée.

Ce résumé sera archivé et utilisé pour :
- Formation des pompiers
- Analyse statistique et amélioration du service
- Audit légal et conformité RGPD
- Machine Learning pour améliorer la détection IA

**IMPORTANT**: Les médias (photo/audio) seront SUPPRIMÉS après génération de ce résumé. Ton résumé doit donc contenir TOUTES les informations essentielles pour comprendre l'intervention sans avoir accès aux médias.

---

## DONNÉES DE L'INTERVENTION

**Transcription audio de la victime:**
{session_data.get('transcript', 'Aucune transcription disponible')}

**Analyse IA:**
- Urgence validée: {"✅ OUI" if is_emergency else "❌ NON"}
- Type d'urgence: {emergency_type}
- Gravité: {severity}
- Confiance IA: {confidence * 100:.0f}%

**Localisation:**
- Adresse: {session_data.get('address', 'Non spécifiée')}
- GPS: {session_data.get('location_lat', 'N/A')}, {session_data.get('location_lng', 'N/A')}

**Timeline:**
- Création de l'urgence: {created_at}
- Clôture de l'intervention: {closed_at}
- Statut final: {session_data.get('status', 'N/A')}

**Messages chat entre victime et pompier:**
{chat_formatted}

**Transcription de l'appel vidéo (conversation complète pompier-victime):**
{call_transcript if call_transcript else "Aucune transcription d'appel disponible (appel vidéo sans enregistrement audio ou erreur de transcription)"}

**IDs (pseudonymisés):**
- Session ID: {session_data.get('id')}
- User ID: {session_data.get('user_id')}
- Firefighter/Operator ID: {session_data.get('operator_id', 'N/A')}

---

## FORMAT ATTENDU DU RÉSUMÉ

Génère un résumé en **Markdown** avec la structure suivante:

```markdown
# Résumé d'Intervention d'Urgence #{session_data.get('id')}

## 📋 Informations Générales

- **Date/Heure**: [Extraire de created_at]
- **Type d'urgence**: [Type détecté par IA]
- **Gravité**: [Niveau de gravité]
- **Localisation**: [Adresse complète]
- **Statut final**: [Statut de clôture]

## 🚨 Contexte de l'Urgence

[Paragraphe narratif décrivant la situation d'urgence basée sur la transcription audio.
Inclure les détails importants : nature du problème, localisation précise, nombre de personnes impliquées, dangers immédiats, etc.]

## 🤖 Analyse IA

- **Décision**: [Urgence validée ou rejetée]
- **Type détecté**: [Incendie, Accident, Malaise, etc.]
- **Niveau de gravité**: [Faible/Moyenne/Élevée/Critique]
- **Confiance**: [X%]
- **Justification**: [Pourquoi l'IA a pris cette décision]

## ⏱️ Timeline de l'Intervention

1. **[HH:MM]** - Création de l'urgence par la victime
2. **[HH:MM]** - Analyse IA complétée ([résultat])
3. **[HH:MM]** - [Événements principaux basés sur les messages chat]
4. **[HH:MM]** - Clôture de l'intervention

## 💬 Échanges Clés

[Résumé des messages chat les plus importants. Ne pas tout lister, seulement les échanges significatifs qui montrent la progression de l'intervention]

## ✅ Résultat de l'Intervention

[Paragraphe narratif décrivant comment l'intervention s'est terminée.
La victime a-t-elle été secourue ? L'urgence était-elle fondée ? Quelles actions ont été prises ?]

## 📊 Métriques

- **Temps de réponse**: [Durée entre création et prise en charge]
- **Durée totale**: [Durée totale de l'intervention]
- **Nombre de messages échangés**: [X messages]

## 📝 Notes Additionnelles

[Toute information additionnelle pertinente pour l'archivage, la formation, ou l'analyse statistique]
```

---

**CONSIGNES IMPORTANTES:**

1. **Sois factuel et précis**: Base-toi uniquement sur les données fournies
2. **Sois narratif**: Écris un résumé lisible et engageant, pas juste une liste de faits
3. **Sois complet**: Ce résumé remplace les médias, il doit contenir TOUTES les infos essentielles
4. **Respecte la vie privée**: N'invente pas de noms, utilise "la victime", "le pompier"
5. **Format Markdown**: Utilise les titres, listes, gras pour une lecture claire
6. **Longueur**: 500-1500 mots (assez détaillé sans être verbeux)

Génère maintenant le résumé:"""

        return prompt


# Instance globale
summary_service = SummaryService()
