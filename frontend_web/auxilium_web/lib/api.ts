/**
 * Client API pour communiquer avec le backend Auxilium
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002'
const WS_BASE_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8002'

export interface EmergencySession {
  id: number
  user_id: number
  user_display_name?: string
  user_info?: {
    full_name?: string
    age?: number
    phone_number?: string
  }
  status: 'en_attente' | 'a_affecter' | 'en_cours_appel' | 'en_suivi' | 'cloture'
  photo_url?: string
  audio_url?: string
  transcript?: string
  ia_result?: string
  ia_reason?: string
  location_lat?: number
  location_lng?: number
  address?: string
  created_at?: string
  updated_at?: string
  closed_at?: string
}

export interface ValidatedEmergenciesResponse {
  success: boolean
  sessions: EmergencySession[]
  count: number
}

export interface SessionDetailsResponse {
  success: boolean
  session: EmergencySession
}

export interface UpdateStatusResponse {
  success: boolean
  message: string
  session: {
    id: number
    status: string
    updated_at: string
  }
}

export interface FirefighterAlert {
  id: number
  reporter_id: number
  reporter_display_name?: string
  status: string
  photo_url?: string
  audio_url?: string
  transcript?: string
  ia_result?: string
  location_lat?: number
  location_lng?: number
  address?: string
  created_at?: string
  updated_at?: string
}

export interface ValidatedAlertsResponse {
  success: boolean
  alerts: FirefighterAlert[]
  count: number
}

export interface AlertDetailsResponse {
  success: boolean
  alert: FirefighterAlert
}

class AuxiliumAPI {
  private baseUrl: string
  private wsBaseUrl: string

  constructor() {
    this.baseUrl = API_BASE_URL
    this.wsBaseUrl = WS_BASE_URL
  }

  /**
   * Récupérer le token d'authentification depuis localStorage
   */
  private getAuthToken(): string | null {
    if (typeof window === 'undefined') return null
    return localStorage.getItem('firefighter_token')
  }

  /**
   * Headers par défaut avec authentification
   */
  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    }

    const token = this.getAuthToken()
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    return headers
  }

  /**
   * Récupérer toutes les urgences validées par l'IA
   */
  async getValidatedEmergencies(): Promise<ValidatedEmergenciesResponse> {
    const response = await fetch(`${this.baseUrl}/emergency-sessions/validated`, {
      method: 'GET',
      headers: this.getHeaders(),
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Récupérer les détails d'une session d'urgence
   */
  async getSessionDetails(sessionId: number): Promise<SessionDetailsResponse> {
    const response = await fetch(`${this.baseUrl}/emergency-sessions/${sessionId}/details`, {
      method: 'GET',
      headers: this.getHeaders(),
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Mettre à jour le statut d'une session
   */
  async updateSessionStatus(
    sessionId: number,
    status: string,
    firefighterId?: number
  ): Promise<UpdateStatusResponse> {
    const formData = new FormData()
    formData.append('status', status)
    if (firefighterId) {
      formData.append('firefighter_id', firefighterId.toString())
    }

    const response = await fetch(`${this.baseUrl}/emergency-sessions/${sessionId}/status`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${this.getAuthToken()}`,
      },
      body: formData,
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Démarrer un appel vidéo
   */
  async startVideoCall(sessionId: number, firefighterId: number): Promise<any> {
    const formData = new FormData()
    formData.append('firefighter_id', firefighterId.toString())

    const response = await fetch(`${this.baseUrl}/emergency-sessions/${sessionId}/start-call`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.getAuthToken()}`,
      },
      body: formData,
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Récupérer toutes les alertes citoyennes validées
   */
  async getValidatedAlerts(): Promise<ValidatedAlertsResponse> {
    const response = await fetch(`${this.baseUrl}/firefighter-alerts/validated`, {
      method: 'GET',
      headers: this.getHeaders(),
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Récupérer les détails d'une alerte citoyenne
   */
  async getAlertDetails(alertId: number): Promise<AlertDetailsResponse> {
    const response = await fetch(`${this.baseUrl}/firefighter-alerts/${alertId}/details`, {
      method: 'GET',
      headers: this.getHeaders(),
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Mettre à jour le statut d'une alerte citoyenne
   */
  async updateAlertStatus(
    alertId: number,
    status: string,
    firefighterId?: number
  ): Promise<UpdateStatusResponse> {
    const formData = new FormData()
    formData.append('status', status)
    if (firefighterId) {
      formData.append('firefighter_id', firefighterId.toString())
    }

    const response = await fetch(`${this.baseUrl}/firefighter-alerts/${alertId}/status`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${this.getAuthToken()}`,
      },
      body: formData,
    })

    if (!response.ok) {
      throw new Error(`Erreur API: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Envoyer un message texte dans le chat d'une session
   */
  async sendChatMessage(
    sessionId: number,
    senderId: number,
    senderType: string,
    text: string
  ): Promise<any> {
    const formData = new FormData()
    formData.append('sender_id', senderId.toString())
    formData.append('sender_type', senderType)
    formData.append('text', text)

    const response = await fetch(
      `${this.baseUrl}/emergency-sessions/${sessionId}/chat/message`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAuthToken()}`
        },
        body: formData
      }
    )

    if (!response.ok) {
      throw new Error(`Erreur envoi message: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Uploader une photo ou vidéo dans le chat
   */
  async uploadChatMedia(
    sessionId: number,
    senderId: number,
    senderType: string,
    mediaType: 'photo' | 'video',
    file: File
  ): Promise<any> {
    const formData = new FormData()
    formData.append('sender_id', senderId.toString())
    formData.append('sender_type', senderType)
    formData.append('media_type', mediaType)
    formData.append('file', file)

    const response = await fetch(
      `${this.baseUrl}/emergency-sessions/${sessionId}/chat/media`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.getAuthToken()}`
        },
        body: formData
      }
    )

    if (!response.ok) {
      throw new Error(`Erreur upload média: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Récupérer l'historique des messages chat d'une session
   */
  async getChatMessages(sessionId: number, limit: number = 100, offset: number = 0): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/emergency-sessions/${sessionId}/chat/messages?limit=${limit}&offset=${offset}`,
      {
        method: 'GET',
        headers: this.getHeaders()
      }
    )

    if (!response.ok) {
      throw new Error(`Erreur récupération messages: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Clôturer une session d'urgence
   */
  async closeEmergency(sessionId: number, data: { firefighter_id: number }): Promise<any> {
    const response = await fetch(
      `${this.baseUrl}/emergency-sessions/${sessionId}/close`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.getAuthToken()}`
        },
        body: JSON.stringify(data)
      }
    )

    if (!response.ok) {
      throw new Error(`Erreur clôture urgence: ${response.status}`)
    }

    return response.json()
  }

  /**
   * Créer une connexion WebSocket pour un pompier
   */
  createFirefighterWebSocket(firefighterId: number): WebSocket {
    const token = this.getAuthToken()
    const ws = new WebSocket(`${this.wsBaseUrl}/ws/firefighter/${firefighterId}`)

    return ws
  }

  /**
   * Créer une connexion WebSocket pour un utilisateur
   */
  createUserWebSocket(sessionId: number, userId: number): WebSocket {
    const ws = new WebSocket(`${this.wsBaseUrl}/ws/user/${sessionId}/${userId}`)

    return ws
  }
}

// Instance singleton
export const api = new AuxiliumAPI()
export default api
