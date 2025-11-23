"""
Serveur de signalisation WebRTC pour les appels vidéo
Gère la connexion WebSocket entre les utilisateurs mobiles et les pompiers
"""

import asyncio
import json
import logging
from typing import Dict, Set
from fastapi import WebSocket, WebSocketDisconnect
from datetime import datetime

logger = logging.getLogger(__name__)

class WebRTCSignalingServer:
    def __init__(self):
        # Dictionnaire des connexions actives
        # Format: {session_id: {"firefighter": WebSocket, "user": WebSocket}}
        self.active_connections: Dict[int, Dict[str, WebSocket]] = {}

        # Liste de tous les pompiers connectés (pour broadcast des nouvelles urgences)
        self.connected_firefighters: Set[WebSocket] = set()

        logger.info("Serveur de signalisation WebRTC initialisé")

    async def connect_firefighter(self, websocket: WebSocket, firefighter_id: int):
        """Connecter un pompier au serveur"""
        await websocket.accept()
        self.connected_firefighters.add(websocket)
        logger.info(f"Pompier {firefighter_id} connecté - Total: {len(self.connected_firefighters)}")

        # Envoyer un message de confirmation
        await websocket.send_json({
            "type": "connected",
            "role": "firefighter",
            "firefighter_id": firefighter_id,
            "timestamp": datetime.utcnow().isoformat()
        })

    async def connect_user(self, websocket: WebSocket, session_id: int, user_id: int):
        """Connecter un utilisateur (victime) pour une session d'urgence"""
        await websocket.accept()

        if session_id not in self.active_connections:
            self.active_connections[session_id] = {}

        self.active_connections[session_id]["user"] = websocket
        logger.info(f"✅ Utilisateur {user_id} connecté pour session {session_id}")
        logger.info(f"🔍 DEBUG - Sessions actives après connexion user: {list(self.active_connections.keys())}")

        # Envoyer un message de confirmation
        await websocket.send_json({
            "type": "connected",
            "role": "user",
            "session_id": session_id,
            "user_id": user_id,
            "timestamp": datetime.utcnow().isoformat()
        })

    async def join_call(self, websocket: WebSocket, session_id: int, firefighter_id: int):
        """Un pompier rejoint l'appel d'une session"""
        if session_id not in self.active_connections:
            self.active_connections[session_id] = {}

        # ⚠️ Vérifier si un autre pompier est déjà en appel
        if "firefighter" in self.active_connections[session_id]:
            logger.warning(f"⚠️ BLOQUÉ: Un pompier est déjà en appel pour session {session_id}")
            # Envoyer une erreur au pompier qui essaie de rejoindre
            try:
                await websocket.send_json({
                    "type": "call_already_active",
                    "session_id": session_id,
                    "message": "Un autre pompier est déjà en appel avec cette urgence",
                    "timestamp": datetime.utcnow().isoformat()
                })
            except:
                pass
            return False

        self.active_connections[session_id]["firefighter"] = websocket
        logger.info(f"✅ Pompier {firefighter_id} a rejoint la session {session_id}")

        # DEBUG: Afficher l'état des connexions
        logger.info(f"🔍 DEBUG - Active connections pour session {session_id}: {list(self.active_connections.get(session_id, {}).keys())}")
        logger.info(f"🔍 DEBUG - Toutes les sessions actives: {list(self.active_connections.keys())}")

        # Notifier l'utilisateur que le pompier a rejoint
        if "user" in self.active_connections[session_id]:
            user_ws = self.active_connections[session_id]["user"]
            logger.info(f"✅ Utilisateur trouvé pour session {session_id}, envoi notification...")
            try:
                await user_ws.send_json({
                    "type": "firefighter_joined",
                    "session_id": session_id,
                    "firefighter_id": firefighter_id,
                    "message": "Un pompier a pris votre appel en charge",
                    "timestamp": datetime.utcnow().isoformat()
                })
                logger.info(f"✅ Notification firefighter_joined envoyée à l'utilisateur")
            except Exception as e:
                logger.error(f"Erreur notification utilisateur: {e}")
        else:
            logger.warning(f"❌ Utilisateur NON trouvé pour session {session_id}")

        return True

    async def disconnect(self, websocket: WebSocket, role: str = None, session_id: int = None):
        """Déconnecter un client"""
        try:
            logger.info(f"🔌 DISCONNECT appelé - role: {role}, session_id: {session_id}")

            # Retirer des pompiers connectés
            if websocket in self.connected_firefighters:
                self.connected_firefighters.remove(websocket)
                logger.info(f"Pompier déconnecté - Restants: {len(self.connected_firefighters)}")

            # Retirer de la session active
            if session_id and session_id in self.active_connections:
                conn = self.active_connections[session_id]

                # Notifier l'autre partie de la déconnexion
                if role == "user" and "firefighter" in conn:
                    try:
                        await conn["firefighter"].send_json({
                            "type": "user_disconnected",
                            "session_id": session_id,
                            "timestamp": datetime.utcnow().isoformat()
                        })
                    except:
                        pass

                elif role == "firefighter" and "user" in conn:
                    try:
                        await conn["user"].send_json({
                            "type": "firefighter_disconnected",
                            "session_id": session_id,
                            "timestamp": datetime.utcnow().isoformat()
                        })
                    except:
                        pass

                # Retirer de la connexion
                if role in conn:
                    del conn[role]

                # Supprimer la session si vide
                if not conn:
                    del self.active_connections[session_id]
                    logger.info(f"Session {session_id} terminée et supprimée")

        except Exception as e:
            logger.error(f"Erreur lors de la déconnexion: {e}")

    async def broadcast_new_emergency(self, emergency_data: dict):
        """Diffuser une nouvelle urgence à tous les pompiers connectés"""
        if not self.connected_firefighters:
            logger.warning("Aucun pompier connecté pour recevoir l'urgence")
            return

        message = {
            "type": "new_emergency",
            "data": emergency_data,
            "timestamp": datetime.utcnow().isoformat()
        }

        disconnected = []
        for ws in self.connected_firefighters:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.error(f"Erreur broadcast pompier: {e}")
                disconnected.append(ws)

        # Nettoyer les connexions mortes
        for ws in disconnected:
            self.connected_firefighters.discard(ws)

    async def broadcast_emergency_status_change(self, session_id: int, new_status: str, firefighter_id: int = None):
        """Notifier tous les pompiers qu'une urgence a changé de statut"""
        if not self.connected_firefighters:
            logger.warning("Aucun pompier connecté pour notifier le changement de statut")
            return

        message = {
            "type": "emergency_status_changed",
            "data": {
                "session_id": session_id,
                "new_status": new_status,
                "firefighter_id": firefighter_id
            },
            "timestamp": datetime.utcnow().isoformat()
        }

        logger.info(f"📢 Broadcast: Session {session_id} → {new_status} (pompier {firefighter_id})")

        disconnected = []
        for ws in self.connected_firefighters:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.error(f"Erreur broadcast changement statut: {e}")
                disconnected.append(ws)

        # Nettoyer les connexions mortes
        for ws in disconnected:
            self.connected_firefighters.discard(ws)

    async def notify_session_closed(self, session_id: int):
        """Notifier l'utilisateur que la session a été clôturée par le pompier"""
        if session_id in self.active_connections:
            conn = self.active_connections[session_id]
            if "user" in conn:
                try:
                    await conn["user"].send_json({
                        "type": "session_closed",
                        "session_id": session_id,
                        "message": "La session a été terminée par les secours",
                        "timestamp": datetime.utcnow().isoformat()
                    })
                    logger.info(f"✅ Notification session_closed envoyée à l'utilisateur de session {session_id}")
                except Exception as e:
                    logger.error(f"Erreur notification session_closed: {e}")

        # Notifier tous les pompiers pour qu'ils retirent la session du dashboard
        await self.broadcast_emergency_status_change(session_id, "cloture")

    async def notify_emergency_cancelled(self, session_id: int):
        """Notifier l'utilisateur que son urgence a été auto-annulée (timeout 5 min)"""
        if session_id in self.active_connections:
            conn = self.active_connections[session_id]
            if "user" in conn:
                try:
                    await conn["user"].send_json({
                        "type": "emergency_cancelled",
                        "session_id": session_id,
                        "message": "Trop d'appels d'urgence. Veuillez réessayer ou appeler directement le 180.",
                        "timestamp": datetime.utcnow().isoformat()
                    })
                    logger.info(f"✅ Notification emergency_cancelled envoyée à l'utilisateur de session {session_id}")
                except Exception as e:
                    logger.error(f"Erreur notification emergency_cancelled: {e}")

        # Notifier tous les pompiers pour qu'ils retirent la session du dashboard
        await self.broadcast_emergency_status_change(session_id, "cloture")

    async def broadcast_chat_message(
        self,
        session_id: int,
        message_id: int,
        sender_type: str,
        sender_id: int,
        sender_name: str,
        text: str = None,
        media_url: str = None,
        media_type: str = None,
        timestamp: str = None
    ):
        """
        Broadcaster un message chat à tous les participants d'une session (pompier + utilisateur)
        """
        message_data = {
            "type": "chat_message",
            "data": {
                "session_id": session_id,
                "message_id": message_id,
                "sender_type": sender_type,
                "sender_id": sender_id,
                "sender_name": sender_name,
                "timestamp": timestamp or datetime.utcnow().isoformat()
            }
        }

        # Ajouter le texte ou le média selon le type de message
        if text:
            message_data["data"]["text"] = text
        if media_url:
            message_data["data"]["media_url"] = media_url
            message_data["data"]["media_type"] = media_type

        logger.info(f"💬 Broadcast chat message #{message_id} pour session {session_id}")

        # Envoyer au pompier et à l'utilisateur de cette session
        if session_id in self.active_connections:
            conn = self.active_connections[session_id]

            # Envoyer à l'utilisateur
            if "user" in conn:
                try:
                    await conn["user"].send_json(message_data)
                    logger.info(f"✅ Message chat envoyé à l'utilisateur de session {session_id}")
                except Exception as e:
                    logger.error(f"❌ Erreur envoi chat à user: {e}")

            # Envoyer au pompier
            if "firefighter" in conn:
                try:
                    await conn["firefighter"].send_json(message_data)
                    logger.info(f"✅ Message chat envoyé au pompier de session {session_id}")
                except Exception as e:
                    logger.error(f"❌ Erreur envoi chat à firefighter: {e}")
        else:
            logger.warning(f"⚠️ Session {session_id} n'a pas de connexions actives pour le chat")

    async def broadcast_session_cancelled(self, session_id: int):
        """Notifier tous les pompiers qu'une session a été annulée par l'utilisateur"""
        await self.broadcast_emergency_status_change(session_id, "cloture")

    async def relay_webrtc_signal(self, session_id: int, from_role: str, signal_data: dict):
        """
        Relayer les signaux WebRTC (offer, answer, ice-candidate) entre pompier et utilisateur
        """
        if session_id not in self.active_connections:
            logger.warning(f"Session {session_id} non trouvée pour relay")
            return

        conn = self.active_connections[session_id]
        target_role = "user" if from_role == "firefighter" else "firefighter"

        if target_role not in conn:
            logger.warning(f"{target_role} non connecté pour session {session_id}")
            return

        try:
            target_ws = conn[target_role]
            await target_ws.send_json({
                "type": "webrtc_signal",
                "signal_type": signal_data.get("type"),
                "data": signal_data,
                "from": from_role,
                "session_id": session_id,
                "timestamp": datetime.utcnow().isoformat()
            })
            logger.info(f"Signal WebRTC relayé: {signal_data.get('type')} de {from_role} vers {target_role}")
        except Exception as e:
            logger.error(f"Erreur relay signal: {e}")

    async def handle_message(self, websocket: WebSocket, message: dict, role: str, session_id: int = None, firefighter_id: int = None):
        """Gérer les messages reçus des clients"""
        msg_type = message.get("type")

        try:
            if msg_type == "join_call":
                # Un pompier rejoint l'appel - notifier l'utilisateur mobile
                if role == "firefighter" and session_id and firefighter_id:
                    logger.info(f"🚒 Pompier {firefighter_id} rejoint session {session_id}")
                    await self.join_call(websocket, session_id, firefighter_id)
                else:
                    logger.warning(f"Message join_call invalide: role={role}, session_id={session_id}")

            elif msg_type == "offer":
                # Relayer l'offer WebRTC
                await self.relay_webrtc_signal(session_id, role, message)

            elif msg_type == "answer":
                # Relayer l'answer WebRTC
                await self.relay_webrtc_signal(session_id, role, message)

            elif msg_type == "ice-candidate":
                # Relayer le candidat ICE
                await self.relay_webrtc_signal(session_id, role, message)

            elif msg_type == "user_declined_video":
                # L'utilisateur a refusé la vidéo et choisi le chat
                logger.info(f"📱 Utilisateur a refusé la vidéo pour session {session_id}")

                # Notifier le pompier
                if session_id in self.active_connections:
                    if "firefighter" in self.active_connections[session_id]:
                        firefighter_ws = self.active_connections[session_id]["firefighter"]

                        try:
                            await firefighter_ws.send_json({
                                "type": "user_declined_video",
                                "session_id": session_id,
                                "message": message.get("message", "L'utilisateur a choisi le chat uniquement"),
                                "timestamp": datetime.utcnow().isoformat()
                            })
                            logger.info(f"✅ Pompier notifié: utilisateur en chat uniquement")
                        except Exception as e:
                            logger.error(f"❌ Erreur notification pompier: {e}")

            elif msg_type == "ping":
                # Répondre au ping pour garder la connexion active
                await websocket.send_json({
                    "type": "pong",
                    "timestamp": datetime.utcnow().isoformat()
                })

            else:
                logger.warning(f"Type de message inconnu: {msg_type}")

        except Exception as e:
            logger.error(f"Erreur traitement message {msg_type}: {e}")


# Instance globale du serveur de signalisation
signaling_server = WebRTCSignalingServer()


async def handle_firefighter_websocket(websocket: WebSocket, firefighter_id: int):
    """Handler WebSocket pour les pompiers"""
    await signaling_server.connect_firefighter(websocket, firefighter_id)

    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)

            # Extraire le session_id du message
            session_id = message.get("session_id")

            # Gérer le message
            await signaling_server.handle_message(
                websocket,
                message,
                role="firefighter",
                session_id=session_id,
                firefighter_id=firefighter_id  # Passer l'ID du pompier
            )

    except WebSocketDisconnect:
        logger.info(f"Pompier {firefighter_id} déconnecté")
    except Exception as e:
        logger.error(f"Erreur WebSocket pompier {firefighter_id}: {e}")
    finally:
        await signaling_server.disconnect(websocket, role="firefighter")


async def handle_user_websocket(websocket: WebSocket, session_id: int, user_id: int):
    """Handler WebSocket pour les utilisateurs (victimes)"""
    logger.info(f"📱 NOUVEAU WEBSOCKET USER - session: {session_id}, user: {user_id}")
    await signaling_server.connect_user(websocket, session_id, user_id)

    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            logger.info(f"📩 USER {user_id} → Message reçu: {message.get('type')}")

            # Gérer le message
            await signaling_server.handle_message(
                websocket,
                message,
                role="user",
                session_id=session_id
            )

    except WebSocketDisconnect:
        logger.info(f"❌ Utilisateur {user_id} déconnecté (session {session_id}) - WebSocketDisconnect")
    except Exception as e:
        logger.error(f"❌ Erreur WebSocket utilisateur {user_id}: {e}")
    finally:
        logger.info(f"🧹 FINALLY - Disconnect user {user_id} session {session_id}")
        await signaling_server.disconnect(websocket, role="user", session_id=session_id)
