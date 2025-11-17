"use client"

import { useState, useEffect } from 'react'
import { Shield, BellRing, MapPin, Users, Flame, Phone, AlertCircle, MessageCircle } from 'lucide-react'
import { api, EmergencySession } from '@/lib/api'
import EmergencyDetailsModal from '@/components/EmergencyDetailsModal'
import VideoCallModal from '@/components/VideoCallModal'
import ChatModal from '@/components/ChatModal'

export default function DashboardPage() {
  const [firefighterInfo, setFirefighterInfo] = useState<any>(null)
  const [emergencies, setEmergencies] = useState<EmergencySession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedEmergency, setSelectedEmergency] = useState<EmergencySession | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)
  const [isVideoCallOpen, setIsVideoCallOpen] = useState(false)
  const [isChatModalOpen, setIsChatModalOpen] = useState(false)
  const [selectedChatSession, setSelectedChatSession] = useState<EmergencySession | null>(null)
  const [activeCallSessionId, setActiveCallSessionId] = useState<number | null>(null)
  const [ws, setWs] = useState<WebSocket | null>(null)
  const [statusFilter, setStatusFilter] = useState<string | null>(null)

  // Charger les infos pompier depuis le localStorage
  useEffect(() => {
    const token = localStorage.getItem('firefighter_token')
    const firefighterId = localStorage.getItem('firefighter_id')
    const firefighterName = localStorage.getItem('firefighter_name')
    const firefighterRank = localStorage.getItem('firefighter_rank')
    const firefighterStation = localStorage.getItem('firefighter_station')

    if (!token || !firefighterId) {
      window.location.href = '/login'
      return
    }

    setFirefighterInfo({
      id: parseInt(firefighterId),
      name: firefighterName || 'Pompier',
      rank: firefighterRank || 'Sapeur',
      station: firefighterStation || 'Caserne'
    })
  }, [])

  // Charger les urgences
  useEffect(() => {
    if (!firefighterInfo) return

    loadEmergencies()

    // Refresh toutes les 10 secondes
    const interval = setInterval(loadEmergencies, 10000)

    return () => clearInterval(interval)
  }, [firefighterInfo])

  // Connexion WebSocket pour les nouvelles urgences
  useEffect(() => {
    if (!firefighterInfo) return

    const websocket = api.createFirefighterWebSocket(firefighterInfo.id)

    websocket.onopen = () => {
      console.log('✓ WebSocket pompier connecté')
    }

    websocket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data)
        console.log('📩 Message WebSocket:', message)

        if (message.type === 'new_emergency') {
          // Nouvelle urgence reçue
          console.log('🚨 Nouvelle urgence:', message.data)
          loadEmergencies() // Recharger la liste

          // Notification sonore/visuelle
          if (Notification.permission === 'granted') {
            new Notification('Nouvelle urgence', {
              body: 'Une nouvelle urgence a été signalée',
              icon: '/favicon.ico'
            })
          }
        } else if (message.type === 'emergency_status_changed') {
          // Une urgence a changé de statut
          const { session_id, new_status, firefighter_id } = message.data
          console.log(`🔄 Urgence ${session_id} → ${new_status} (pompier ${firefighter_id})`)

          // Si la session est clôturée, la retirer de la liste
          if (new_status === 'cloture') {
            setEmergencies(prev => prev.filter(e => e.id !== session_id))
            console.log(`✅ Session ${session_id} clôturée et retirée du dashboard`)
          } else {
            // Pour les autres changements de statut, recharger la liste pour avoir les données à jour
            loadEmergencies()

            // Notification si un autre pompier a pris en charge
            if (new_status === 'en_suivi' && firefighter_id !== firefighterInfo?.id) {
              console.log(`ℹ️ L'urgence ${session_id} a été prise en charge par le pompier ${firefighter_id}`)
            }
          }
        } else if (message.type === 'call_already_active') {
          // Un autre pompier est déjà en appel
          alert(`⚠️ Impossible de rejoindre l'appel\n\nUn autre pompier est déjà en communication avec cette urgence.`)
          loadEmergencies() // Recharger pour voir le statut à jour
        }
      } catch (error) {
        console.error('Erreur traitement message WebSocket:', error)
      }
    }

    websocket.onerror = (error) => {
      console.error('Erreur WebSocket:', error)
    }

    setWs(websocket)

    return () => {
      if (websocket.readyState === WebSocket.OPEN) {
        websocket.close()
      }
    }
  }, [firefighterInfo])

  // Demander permission notifications
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission()
      }
    }
  }, [])

  const loadEmergencies = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await api.getValidatedEmergencies()
      setEmergencies(response.sessions)
    } catch (error) {
      console.error('Erreur chargement urgences:', error)
      setError('Impossible de charger les urgences')
    } finally {
      setLoading(false)
    }
  }

  const handleShowDetails = async (emergency: EmergencySession) => {
    try {
      // Charger les détails complets avec les infos utilisateur
      const details = await api.getSessionDetails(emergency.id)
      setSelectedEmergency(details.session)
      setIsDetailsModalOpen(true)
    } catch (error) {
      console.error('Erreur chargement détails:', error)
      // Fallback: afficher quand même avec les données de base
      setSelectedEmergency(emergency)
      setIsDetailsModalOpen(true)
    }
  }

  const handleAcceptEmergency = async (sessionId: number) => {
    if (!firefighterInfo) return

    try {
      // Mettre à jour le statut à "en_suivi" (prise en charge)
      await api.updateSessionStatus(sessionId, 'en_suivi', firefighterInfo.id)

      // Démarrer l'appel vidéo
      await api.startVideoCall(sessionId, firefighterInfo.id)

      // Recharger les urgences
      await loadEmergencies()

      // Ouvrir l'appel vidéo
      setActiveCallSessionId(sessionId)
      setIsDetailsModalOpen(false)
      setIsVideoCallOpen(true)
    } catch (error) {
      console.error('Erreur acceptation urgence:', error)
      alert('Erreur lors de la prise en charge de l\'urgence')
    }
  }

  const handleStartCall = (sessionId: number) => {
    setActiveCallSessionId(sessionId)
    setIsDetailsModalOpen(false)
    setIsVideoCallOpen(true)
  }

  const handleCloseVideoCall = () => {
    setIsVideoCallOpen(false)
    setActiveCallSessionId(null)
    loadEmergencies()
  }

  const handleOpenChat = async (emergency: EmergencySession) => {
    try {
      // Charger les détails complets avec les infos utilisateur
      const details = await api.getSessionDetails(emergency.id)
      setSelectedChatSession(details.session)
      setIsChatModalOpen(true)
    } catch (error) {
      console.error('Erreur chargement session pour chat:', error)
      // Fallback: ouvrir quand même avec les données de base
      setSelectedChatSession(emergency)
      setIsChatModalOpen(true)
    }
  }

  return (
    <div className="h-full flex flex-col bg-gray-50">
      {/* Header */}
      <header className="bg-red-600 text-white p-6 shadow-lg">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">Urgences Actives</h1>
            <p className="text-red-100 text-sm">
              {firefighterInfo ? `${firefighterInfo.rank} ${firefighterInfo.name} - ${firefighterInfo.station}` : 'Chargement...'}
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm text-red-100">Signalements actifs</div>
            <div className="text-2xl font-bold">{emergencies.length}</div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          {/* Statistiques rapides */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div
              className={`bg-gradient-to-br from-red-50 to-red-100 rounded-xl shadow-lg p-6 border ${
                statusFilter === 'en_attente' ? 'border-red-500 border-2 ring-2 ring-red-300' : 'border-red-200'
              } hover:shadow-xl transition-all duration-300 cursor-pointer`}
              onClick={() => setStatusFilter(statusFilter === 'en_attente' ? null : 'en_attente')}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-red-700 uppercase tracking-wide">
                    En appel {statusFilter === 'en_attente' && '✓'}
                  </p>
                  <p className="text-xs text-red-600 mt-1">Urgences en attente de prise en charge</p>
                  <p className="text-3xl font-bold text-red-900 mt-2">
                    {emergencies.filter(e => e.status === 'en_attente' || e.status === 'a_affecter').length}
                  </p>
                </div>
                <div className="p-4 bg-red-200 rounded-xl">
                  <BellRing className="h-8 w-8 text-red-600" />
                </div>
              </div>
            </div>

            <div
              className={`bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl shadow-lg p-6 border ${
                statusFilter === 'en_suivi' ? 'border-purple-500 border-2 ring-2 ring-purple-300' : 'border-purple-200'
              } hover:shadow-xl transition-all duration-300 cursor-pointer`}
              onClick={() => setStatusFilter(statusFilter === 'en_suivi' ? null : 'en_suivi')}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-purple-700 uppercase tracking-wide">
                    En suivi {statusFilter === 'en_suivi' && '✓'}
                  </p>
                  <p className="text-xs text-purple-600 mt-1">Urgences prises en charge</p>
                  <p className="text-3xl font-bold text-purple-900 mt-2">
                    {emergencies.filter(e => e.status === 'en_cours_appel' || e.status === 'en_suivi').length}
                  </p>
                </div>
                <div className="p-4 bg-purple-200 rounded-xl">
                  <Shield className="h-8 w-8 text-purple-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Message de chargement */}
          {loading && (
            <div className="flex justify-center items-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600" />
            </div>
          )}

          {/* Message d'erreur */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-center gap-3">
              <AlertCircle className="h-6 w-6 text-red-600" />
              <div>
                <h3 className="font-bold text-red-900">Erreur</h3>
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            </div>
          )}

          {/* Liste des urgences */}
          {!loading && !error && emergencies.length === 0 && (
            <div className="text-center py-12">
              <Shield className="h-16 w-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-700 mb-2">Aucune urgence active</h3>
              <p className="text-gray-500">Toutes les urgences ont été traitées</p>
            </div>
          )}

          {!loading && !error && emergencies.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
              {emergencies
                .filter(e => {
                  if (!statusFilter) return true
                  if (statusFilter === 'en_attente') return e.status === 'en_attente' || e.status === 'a_affecter'
                  if (statusFilter === 'en_suivi') return e.status === 'en_cours_appel' || e.status === 'en_suivi'
                  return true
                })
                .map((emergency) => {
                const getStatusColor = (status: string) => {
                  switch (status) {
                    case 'a_affecter': return 'bg-yellow-100 text-yellow-800 border-yellow-300'
                    case 'en_cours_appel': return 'bg-blue-100 text-blue-800 border-blue-300'
                    case 'en_suivi': return 'bg-purple-100 text-purple-800 border-purple-300'
                    default: return 'bg-gray-100 text-gray-800 border-gray-300'
                  }
                }

                const getStatusLabel = (status: string) => {
                  switch (status) {
                    case 'a_affecter': return 'À affecter'
                    case 'en_cours_appel': return 'En appel'
                    case 'en_suivi': return 'En suivi'
                    default: return status
                  }
                }

                return (
                  <div
                    key={emergency.id}
                    className={`bg-white rounded-xl shadow-lg border-2 hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1 ${
                      emergency.status === 'a_affecter' ? 'border-yellow-300 ring-2 ring-yellow-400 ring-opacity-50' :
                      emergency.status === 'en_cours_appel' ? 'border-blue-300' :
                      'border-gray-200'
                    }`}
                  >
                    {/* En-tête */}
                    <div className="p-6 border-b border-gray-100">
                      <div className="flex items-center justify-between mb-4">
                        <div className="bg-red-100 p-3 rounded-xl">
                          <Flame className="h-8 w-8 text-red-600" />
                        </div>

                        <span className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(emergency.status)}`}>
                          {getStatusLabel(emergency.status)}
                        </span>
                      </div>

                      <h3 className="text-xl font-bold text-gray-900 mb-2">
                        {emergency.user_display_name ? emergency.user_display_name : `Urgence #${emergency.id}`}
                      </h3>

                      {emergency.transcript && (
                        <p className="text-gray-700 text-sm leading-relaxed line-clamp-2 italic">
                          "{emergency.transcript}"
                        </p>
                      )}
                    </div>

                    {/* Corps */}
                    <div className="p-6">
                      <div className="space-y-3 mb-6">
                        {emergency.address && (
                          <div className="flex items-center space-x-2 text-sm text-gray-600">
                            <MapPin className="h-4 w-4 text-red-500 flex-shrink-0" />
                            <span className="font-medium line-clamp-1">{emergency.address}</span>
                          </div>
                        )}

                        {emergency.location_lat && emergency.location_lng && (
                          <div className="flex items-center space-x-2 text-xs text-gray-500">
                            <span>📍</span>
                            <span className="font-mono">
                              {emergency.location_lat.toFixed(4)}, {emergency.location_lng.toFixed(4)}
                            </span>
                          </div>
                        )}

                        {emergency.created_at && (
                          <div className="flex items-center space-x-2 text-sm text-gray-600">
                            <span>🕐</span>
                            <span className="font-medium">
                              {new Date(emergency.created_at).toLocaleString('fr-FR', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-col space-y-2">
                        {emergency.status === 'a_affecter' && (
                          <button
                            onClick={() => handleAcceptEmergency(emergency.id)}
                            className="w-full px-4 py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors shadow-md hover:shadow-lg flex items-center justify-center gap-2 animate-pulse"
                          >
                            <Phone className="h-5 w-5" />
                            Prendre en charge
                          </button>
                        )}

                        {(emergency.status === 'en_cours_appel' || emergency.status === 'en_suivi') && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleStartCall(emergency.id)}
                              className="flex-1 px-4 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition-colors shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                            >
                              <Phone className="h-5 w-5" />
                              Rappeler
                            </button>

                            {emergency.status === 'en_suivi' && (
                              <button
                                onClick={() => handleOpenChat(emergency)}
                                className="flex-1 px-4 py-3 bg-orange-500 text-white font-bold rounded-lg hover:bg-orange-600 transition-colors shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                              >
                                <MessageCircle className="h-5 w-5" />
                                Ouvrir chat
                              </button>
                            )}
                          </div>
                        )}

                        <button
                          onClick={() => handleShowDetails(emergency)}
                          className="w-full px-3 py-2 bg-gray-600 text-white text-sm font-medium rounded-lg hover:bg-gray-700 transition-colors"
                        >
                          Voir les détails
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {selectedEmergency && (
        <EmergencyDetailsModal
          session={selectedEmergency}
          isOpen={isDetailsModalOpen}
          onClose={() => setIsDetailsModalOpen(false)}
          onStartCall={handleStartCall}
          onAccept={handleAcceptEmergency}
        />
      )}

      {activeCallSessionId && firefighterInfo && (
        <VideoCallModal
          sessionId={activeCallSessionId}
          firefighterId={firefighterInfo.id}
          isOpen={isVideoCallOpen}
          onClose={handleCloseVideoCall}
        />
      )}

      {selectedChatSession && (
        <ChatModal
          session={selectedChatSession}
          isOpen={isChatModalOpen}
          onClose={() => setIsChatModalOpen(false)}
          onStartCall={handleStartCall}
          ws={ws}
        />
      )}
    </div>
  )
}
