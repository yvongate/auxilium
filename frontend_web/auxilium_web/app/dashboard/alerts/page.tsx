"use client"

import { useState, useEffect } from 'react'
import { Shield, MapPin, AlertCircle, User, Clock } from 'lucide-react'
import { api } from '@/lib/api'
import AlertDetailsModal from '@/components/AlertDetailsModal'

interface FirefighterAlert {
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

export default function AlertsPage() {
  const [firefighterInfo, setFirefighterInfo] = useState<any>(null)
  const [alerts, setAlerts] = useState<FirefighterAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedAlert, setSelectedAlert] = useState<FirefighterAlert | null>(null)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false)

  // Charger les infos pompier
  useEffect(() => {
    const token = localStorage.getItem('firefighter_token')
    const firefighterId = localStorage.getItem('firefighter_id')
    const firefighterName = localStorage.getItem('firefighter_name')
    const firefighterRank = localStorage.getItem('firefighter_rank')

    if (!token || !firefighterId) {
      window.location.href = '/login'
      return
    }

    setFirefighterInfo({
      id: parseInt(firefighterId),
      name: firefighterName || 'Pompier',
      rank: firefighterRank || 'Sapeur',
    })
  }, [])

  // Charger les alertes
  useEffect(() => {
    if (!firefighterInfo) return

    loadAlerts()

    // Refresh toutes les 10 secondes
    const interval = setInterval(loadAlerts, 10000)

    return () => clearInterval(interval)
  }, [firefighterInfo])

  const loadAlerts = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await api.getValidatedAlerts()
      setAlerts(response.alerts)
    } catch (error) {
      console.error('Erreur chargement alertes:', error)
      setError('Impossible de charger les alertes')
    } finally {
      setLoading(false)
    }
  }

  const handleShowDetails = async (alert: FirefighterAlert) => {
    try {
      // Charger les détails complets avec les infos reporter
      const details = await api.getAlertDetails(alert.id)
      setSelectedAlert(details.alert)
      setIsDetailsModalOpen(true)
    } catch (error) {
      console.error('Erreur chargement détails:', error)
      // Fallback: afficher quand même avec les données de base
      setSelectedAlert(alert)
      setIsDetailsModalOpen(true)
    }
  }

  const handleMarkAsTreated = async (alertId: number) => {
    if (!firefighterInfo) return

    try {
      await api.updateAlertStatus(alertId, 'traitee', firefighterInfo.id)
      await loadAlerts()
      setIsDetailsModalOpen(false)
    } catch (error) {
      console.error('Erreur marquage alerte:', error)
      alert('Erreur lors du marquage de l\'alerte')
    }
  }

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header */}
      <div className="bg-orange-600 text-white p-6 shadow-lg">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">Alertes Citoyennes</h1>
            <p className="text-orange-100 text-sm">
              Signalements d'urgences par des témoins
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm text-orange-100">Alertes actives</div>
            <div className="text-2xl font-bold">{alerts.length}</div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="max-w-7xl mx-auto">
          {/* Message de chargement */}
          {loading && (
            <div className="flex justify-center items-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600" />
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

          {/* Liste vide */}
          {!loading && !error && alerts.length === 0 && (
            <div className="text-center py-12">
              <Shield className="h-16 w-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-700 mb-2">Aucune alerte active</h3>
              <p className="text-gray-500">Toutes les alertes ont été traitées</p>
            </div>
          )}

          {/* Liste des alertes */}
          {!loading && !error && alerts.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="bg-white rounded-xl shadow-lg border-2 border-orange-200 hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1"
                >
                  {/* En-tête */}
                  <div className="p-6 border-b border-gray-100">
                    <div className="flex items-center justify-between mb-4">
                      <div className="bg-orange-100 p-3 rounded-xl">
                        <AlertCircle className="h-8 w-8 text-orange-600" />
                      </div>

                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-300">
                        Alerte Citoyen
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-gray-900 mb-2">
                      {alert.reporter_display_name ? alert.reporter_display_name : `Alerte #${alert.id}`}
                    </h3>

                    {alert.transcript && (
                      <p className="text-gray-700 text-sm leading-relaxed line-clamp-2 italic">
                        "{alert.transcript}"
                      </p>
                    )}
                  </div>

                  {/* Corps */}
                  <div className="p-6">
                    <div className="space-y-3 mb-6">
                      {alert.address && (
                        <div className="space-y-1">
                          {alert.address.split('\n').map((line, idx) => {
                            // Afficher uniquement les 2 premières lignes (adresse + POI principal)
                            if (idx === 0) {
                              return (
                                <div key={idx} className="flex items-start space-x-2 text-sm text-gray-900">
                                  <MapPin className="h-4 w-4 text-orange-500 flex-shrink-0 mt-0.5" />
                                  <span className="font-bold line-clamp-1">{line}</span>
                                </div>
                              )
                            }
                            if (idx === 1 && line.includes('Près de')) {
                              return (
                                <div key={idx} className="flex items-start space-x-2 text-xs text-orange-700 ml-6">
                                  <span className="font-semibold line-clamp-1">{line}</span>
                                </div>
                              )
                            }
                            return null
                          })}
                        </div>
                      )}

                      {/* Coordonnées GPS (optionnel, masqué si on a une adresse) */}
                      {!alert.address && alert.location_lat && alert.location_lng && (
                        <div className="flex items-center space-x-2 text-xs text-gray-500">
                          <span>📍</span>
                          <span className="font-mono">
                            {alert.location_lat.toFixed(4)}, {alert.location_lng.toFixed(4)}
                          </span>
                        </div>
                      )}

                      {alert.created_at && (
                        <div className="flex items-center space-x-2 text-sm text-gray-600">
                          <Clock className="h-4 w-4" />
                          <span className="font-medium">
                            {new Date(alert.created_at).toLocaleString('fr-FR', {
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
                      {alert.status === 'validee' && (
                        <button
                          onClick={() => handleMarkAsTreated(alert.id)}
                          className="w-full px-4 py-3 bg-orange-600 text-white font-bold rounded-lg hover:bg-orange-700 transition-colors shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                        >
                          <User className="h-5 w-5" />
                          Marquer comme traitée
                        </button>
                      )}

                      <button
                        onClick={() => handleShowDetails(alert)}
                        className="w-full px-3 py-2 bg-gray-600 text-white text-sm font-medium rounded-lg hover:bg-gray-700 transition-colors"
                      >
                        Voir les détails
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal détails */}
      {selectedAlert && (
        <AlertDetailsModal
          alert={selectedAlert}
          isOpen={isDetailsModalOpen}
          onClose={() => setIsDetailsModalOpen(false)}
          onMarkTreated={handleMarkAsTreated}
        />
      )}
    </div>
  )
}
