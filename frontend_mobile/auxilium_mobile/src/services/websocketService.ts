/**
 * Service WebSocket pour la communication temps réel avec le backend
 * Gère la signalisation WebRTC et les notifications
 */

export type WebSocketMessage = {
  type: 'connected' | 'firefighter_joined' | 'webrtc_signal' | 'user_disconnected' | 'firefighter_disconnected' | 'new_emergency' | 'user_blocked' | 'user_declined_video';
  role?: 'user' | 'firefighter';
  session_id?: number;
  user_id?: number;
  firefighter_id?: number;
  message?: string;
  timestamp?: string;
  data?: any;
  signal_type?: string;
  from?: string;
  reason?: string;
};

export type WebSocketEventListener = (message: WebSocketMessage) => void;

class WebSocketService {
  private ws: WebSocket | null = null;
  private baseUrl = 'wss://auxilium-backend.onrender.com'; // WebSocket URL sécurisé (Render)
  private listeners: Map<string, Set<WebSocketEventListener>> = new Map();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 2000;
  private isConnecting = false;
  private shouldReconnect = true; // Flag pour contrôler la reconnexion automatique

  /**
   * Connecter un utilisateur (victime) pour une session d'urgence
   */
  connectUser(sessionId: number, userId: number): Promise<boolean> {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        console.log('✅ WebSocket déjà connecté');
        resolve(true);
        return;
      }

      if (this.isConnecting) {
        console.log('⏳ Connexion WebSocket déjà en cours...');
        reject(new Error('Connexion déjà en cours'));
        return;
      }

      this.isConnecting = true;
      this.shouldReconnect = true; // Activer la reconnexion automatique
      const wsUrl = `${this.baseUrl}/ws/user/${sessionId}/${userId}`;

      console.log(`🔌 Connexion WebSocket utilisateur: ${wsUrl}`);

      try {
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log('✅ WebSocket connecté');
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          resolve(true);
        };

        this.ws.onmessage = (event) => {
          try {
            const message: WebSocketMessage = JSON.parse(event.data);
            console.log('📩 Message WebSocket reçu:', message);
            this.notifyListeners(message.type, message);
          } catch (error) {
            console.error('❌ Erreur parsing message WebSocket:', error);
          }
        };

        this.ws.onerror = (error) => {
          console.error('❌ Erreur WebSocket:', error);
          this.isConnecting = false;
          reject(error);
        };

        this.ws.onclose = (event) => {
          console.log('🔌 WebSocket fermé:', event.code, event.reason);
          this.isConnecting = false;
          this.ws = null;

          // Tentative de reconnexion uniquement si autorisé
          if (this.shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            // Exponential backoff: 2s, 4s, 8s, 16s, 32s
            const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
            console.log(`🔄 Reconnexion tentative ${this.reconnectAttempts}/${this.maxReconnectAttempts} dans ${delay}ms...`);
            setTimeout(() => {
              this.connectUser(sessionId, userId);
            }, delay);
          } else if (!this.shouldReconnect) {
            console.log('✅ Déconnexion volontaire, pas de reconnexion');
          } else {
            console.error('❌ Nombre maximum de tentatives de reconnexion atteint');
          }
        };
      } catch (error) {
        console.error('❌ Erreur création WebSocket:', error);
        this.isConnecting = false;
        reject(error);
      }
    });
  }

  /**
   * Envoyer un message au serveur
   */
  send(message: any): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.error('❌ WebSocket non connecté');
      return false;
    }

    try {
      this.ws.send(JSON.stringify(message));
      console.log('📤 Message envoyé:', message);
      return true;
    } catch (error) {
      console.error('❌ Erreur envoi message:', error);
      return false;
    }
  }

  /**
   * Envoyer une offre WebRTC
   */
  sendOffer(sessionId: number, offer: RTCSessionDescriptionInit) {
    return this.send({
      type: 'offer',
      offer: offer,
      session_id: sessionId,
    });
  }

  /**
   * Envoyer une réponse WebRTC
   */
  sendAnswer(sessionId: number, answer: RTCSessionDescriptionInit) {
    return this.send({
      type: 'answer',
      answer: answer,
      session_id: sessionId,
    });
  }

  /**
   * Envoyer un candidat ICE
   */
  sendIceCandidate(sessionId: number, candidate: RTCIceCandidateInit) {
    return this.send({
      type: 'ice-candidate',
      candidate: candidate,
      session_id: sessionId,
    });
  }

  /**
   * Écouter un type de message spécifique
   */
  on(eventType: string, listener: WebSocketEventListener) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(listener);

    // Retourner une fonction pour se désinscrire
    return () => this.off(eventType, listener);
  }

  /**
   * Se désinscrire d'un événement
   */
  off(eventType: string, listener: WebSocketEventListener) {
    const listeners = this.listeners.get(eventType);
    if (listeners) {
      listeners.delete(listener);
    }
  }

  /**
   * Notifier tous les listeners d'un événement
   */
  private notifyListeners(eventType: string, message: WebSocketMessage) {
    const listeners = this.listeners.get(eventType);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(message);
        } catch (error) {
          console.error(`❌ Erreur dans listener ${eventType}:`, error);
        }
      });
    }
  }

  /**
   * Déconnecter le WebSocket
   */
  disconnect() {
    console.log('🔌 Déconnexion WebSocket...');
    this.shouldReconnect = false; // Désactiver la reconnexion automatique
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.listeners.clear();
    this.reconnectAttempts = 0;
  }

  /**
   * Vérifier si connecté
   */
  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * Envoyer un ping pour garder la connexion active
   */
  ping() {
    return this.send({ type: 'ping' });
  }
}

// Export singleton
export const websocketService = new WebSocketService();

/**
 * Créer une connexion WebSocket simple pour le chat utilisateur
 * (utilisé dans EmergencyChatScreen pour recevoir les messages)
 */
export function createUserWebSocket(sessionId: number, userId: number): WebSocket {
  const WS_BASE_URL = 'wss://auxilium-backend.onrender.com';
  const ws = new WebSocket(`${WS_BASE_URL}/ws/user/${sessionId}/${userId}`);
  return ws;
}
