"use client"

import { X, MapPin, Clock, User, AudioLines, Brain, Camera, Navigation, AlertCircle } from 'lucide-react'
import { FirefighterAlert } from '@/lib/api'
import { useEffect, useState } from 'react'

interface AlertDetailsModalProps {
  alert: FirefighterAlert
  isOpen: boolean
  onClose: () => void
  onMarkTreated?: (alertId: number) => void
}

export default function AlertDetailsModal({
  alert,
  isOpen,
  onClose,
  onMarkTreated
}: AlertDetailsModalProps) {
  const [iaAnalysis, setIaAnalysis] = useState<any>(null)

  useEffect(() => {
    // Parser le résultat IA s'il existe
    if (alert.ia_result) {
      try {
        // Essayer de parser comme JSON
        const parsed = JSON.parse(alert.ia_result)
        setIaAnalysis(parsed)
      } catch (e) {
        // Si ce n'est pas du JSON, utiliser comme texte brut
        setIaAnalysis({ text: alert.ia_result })
      }
    }
  }, [alert.ia_result])

  if (!isOpen) return null

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'en_attente': return 'bg-gray-100 text-gray-800'
      case 'validee': return 'bg-green-100 text-green-800'
      case 'rejetee': return 'bg-red-100 text-red-800'
      case 'traitee': return 'bg-blue-100 text-blue-800'
      case 'cloturee': return 'bg-purple-100 text-purple-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'en_attente': return 'En attente'
      case 'validee': return 'Validée'
      case 'rejetee': return 'Rejetée'
      case 'traitee': return 'Traitée'
      case 'cloturee': return 'Clôturée'
      default: return status
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-orange-600 to-orange-700 text-white p-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">Alerte Citoyenne #{alert.id}</h2>
            <p className="text-orange-100 text-sm mt-1">
              Signalée le {formatDate(alert.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-4 py-2 rounded-full text-sm font-bold ${getStatusColor(alert.status)}`}>
              {getStatusLabel(alert.status)}
            </span>
            <button
              onClick={onClose}
              className="p-2 hover:bg-orange-800 rounded-full transition-colors"
            >
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Colonne gauche */}
            <div className="space-y-6">
              {/* Photo */}
              {alert.photo_url && (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Camera className="h-5 w-5 text-orange-600" />
                    <h3 className="font-bold text-gray-900">Photo de la situation</h3>
                  </div>
                  <div className="relative w-full h-64 bg-gray-200 rounded-lg overflow-hidden">
                    <img
                      src={alert.photo_url}
                      alt="Photo de la situation"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = '/placeholder-image.png'
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Localisation */}
              <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl p-5 border-2 border-orange-300 shadow-lg">
                <div className="flex items-center gap-2 mb-4">
                  <MapPin className="h-6 w-6 text-orange-600" />
                  <h3 className="font-bold text-gray-900 text-lg">📍 Localisation</h3>
                </div>
                <div className="space-y-4">
                  {/* Adresse principale avec POI */}
                  {alert.address && (
                    <div className="bg-white rounded-lg p-4 border-l-4 border-orange-500 shadow-md">
                      <div className="space-y-2">
                        {alert.address.split('\n').map((line, index) => {
                          // Première ligne = adresse de base (en gras)
                          if (index === 0) {
                            return (
                              <p key={index} className="text-gray-900 font-bold text-base leading-relaxed">
                                📌 {line}
                              </p>
                            )
                          }
                          // Lignes suivantes = POI (avec icônes)
                          if (line.includes('Près de')) {
                            return (
                              <p key={index} className="text-orange-700 font-semibold text-sm leading-relaxed flex items-start gap-2">
                                <span className="text-lg">🏛️</span>
                                <span>{line}</span>
                              </p>
                            )
                          }
                          if (line.includes('Aussi proche')) {
                            return (
                              <p key={index} className="text-orange-600 font-medium text-sm leading-relaxed flex items-start gap-2">
                                <span className="text-lg">📍</span>
                                <span>{line}</span>
                              </p>
                            )
                          }
                          // Autres lignes
                          return (
                            <p key={index} className="text-gray-700 text-sm leading-relaxed">
                              {line}
                            </p>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Coordonnées GPS (repliables) */}
                  {alert.location_lat && alert.location_lng && (
                    <details className="bg-white rounded-lg p-3 border border-gray-200">
                      <summary className="cursor-pointer text-sm font-medium text-gray-600 hover:text-orange-600 transition-colors">
                        🧭 Voir coordonnées GPS précises
                      </summary>
                      <div className="mt-2 space-y-1 pl-4">
                        <p className="text-xs text-gray-600">
                          Latitude: <span className="font-mono font-semibold">{alert.location_lat.toFixed(6)}</span>
                        </p>
                        <p className="text-xs text-gray-600">
                          Longitude: <span className="font-mono font-semibold">{alert.location_lng.toFixed(6)}</span>
                        </p>
                      </div>
                    </details>
                  )}

                  {/* Carte interactive */}
                  {alert.location_lat && alert.location_lng && (
                    <div className="relative w-full h-56 bg-gray-200 rounded-lg overflow-hidden shadow-md border-2 border-orange-200">
                      <iframe
                        width="100%"
                        height="100%"
                        frameBorder="0"
                        style={{ border: 0 }}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${alert.location_lng - 0.01},${alert.location_lat - 0.01},${alert.location_lng + 0.01},${alert.location_lat + 0.01}&layer=mapnik&marker=${alert.location_lat},${alert.location_lng}`}
                        allowFullScreen
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Audio */}
              {alert.audio_url && (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-2 mb-3">
                    <AudioLines className="h-5 w-5 text-orange-600" />
                    <h3 className="font-bold text-gray-900">Enregistrement audio</h3>
                  </div>
                  <audio controls className="w-full">
                    <source src={alert.audio_url} type="audio/m4a" />
                    <source src={alert.audio_url} type="audio/mpeg" />
                    Votre navigateur ne supporte pas l'élément audio.
                  </audio>
                </div>
              )}
            </div>

            {/* Colonne droite */}
            <div className="space-y-6">
              {/* Transcription */}
              {alert.transcript && (
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                  <div className="flex items-center gap-2 mb-3">
                    <AudioLines className="h-5 w-5 text-blue-600" />
                    <h3 className="font-bold text-gray-900">Transcription vocale</h3>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-gray-700 leading-relaxed italic">
                      "{alert.transcript}"
                    </p>
                  </div>
                </div>
              )}

              {/* Analyse IA */}
              {iaAnalysis && (
                <div className="bg-purple-50 rounded-xl p-4 border border-purple-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Brain className="h-5 w-5 text-purple-600" />
                    <h3 className="font-bold text-gray-900">Analyse de l'IA</h3>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-purple-100 space-y-3">
                    {/* Statut d'urgence */}
                    {(iaAnalysis.urgence_pompiers !== undefined || iaAnalysis.result?.urgence_pompiers !== undefined || iaAnalysis.result?.is_emergency !== undefined || iaAnalysis.is_emergency !== undefined) && (
                      <div className="flex items-start gap-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          (iaAnalysis.urgence_pompiers || iaAnalysis.result?.urgence_pompiers || iaAnalysis.result?.is_emergency || iaAnalysis.is_emergency)
                            ? 'bg-red-100 text-red-800'
                            : 'bg-green-100 text-green-800'
                        }`}>
                          {(iaAnalysis.urgence_pompiers || iaAnalysis.result?.urgence_pompiers || iaAnalysis.result?.is_emergency || iaAnalysis.is_emergency)
                            ? '🚨 URGENCE CONFIRMÉE'
                            : '✓ Non urgent'}
                        </span>
                      </div>
                    )}

                    {/* Type d'urgence */}
                    {(iaAnalysis.emergency_type || iaAnalysis.result?.emergency_type) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">Type d'urgence:</h4>
                        <span className="inline-block px-3 py-1 bg-red-100 text-red-800 rounded-full text-xs font-bold uppercase">
                          {iaAnalysis.emergency_type || iaAnalysis.result?.emergency_type}
                        </span>
                      </div>
                    )}

                    {/* Description */}
                    {(iaAnalysis.description || iaAnalysis.result?.description) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">📋 Description de la situation:</h4>
                        <p className="text-gray-700 text-sm leading-relaxed bg-gray-50 p-3 rounded-lg">
                          {iaAnalysis.description || iaAnalysis.result?.description}
                        </p>
                      </div>
                    )}

                    {/* Raisonnement / Justification / Reasoning */}
                    {(iaAnalysis.raisonnement || iaAnalysis.justification || iaAnalysis.reasoning || iaAnalysis.result?.reasoning) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">💡 Raisonnement de l'IA:</h4>
                        <p className="text-gray-700 text-sm leading-relaxed bg-gray-50 p-3 rounded-lg">
                          {iaAnalysis.raisonnement || iaAnalysis.justification || iaAnalysis.reasoning || iaAnalysis.result?.reasoning}
                        </p>
                      </div>
                    )}

                    {/* Gravité / Severity / Danger Level */}
                    {(iaAnalysis.gravite || iaAnalysis.result?.severity || iaAnalysis.niveau_danger || iaAnalysis.result?.danger_level) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">⚠️ Niveau de danger:</h4>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          (iaAnalysis.gravite === 'elevee' || iaAnalysis.result?.severity === 'critical' || iaAnalysis.niveau_danger === 'imminent')
                            ? 'bg-red-100 text-red-800' :
                          (iaAnalysis.gravite === 'moyenne' || iaAnalysis.result?.severity === 'moderate')
                            ? 'bg-yellow-100 text-yellow-800' :
                          'bg-green-100 text-green-800'
                        }`}>
                          {iaAnalysis.gravite || iaAnalysis.result?.severity || iaAnalysis.niveau_danger || iaAnalysis.result?.danger_level}
                        </span>
                      </div>
                    )}

                    {/* Services requis */}
                    {(iaAnalysis.services_needed || iaAnalysis.result?.services_needed) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">🚨 Services requis:</h4>
                        <div className="flex flex-wrap gap-2">
                          {(Array.isArray(iaAnalysis.services_needed) ? iaAnalysis.services_needed : iaAnalysis.result?.services_needed)?.map((service: string, idx: number) => (
                            <span key={idx} className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold uppercase">
                              {service}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action recommandée */}
                    {(iaAnalysis.recommended_action || iaAnalysis.result?.recommended_action) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">✅ Action recommandée:</h4>
                        <p className="text-gray-700 text-sm leading-relaxed bg-blue-50 p-3 rounded-lg font-medium">
                          {iaAnalysis.recommended_action || iaAnalysis.result?.recommended_action}
                        </p>
                      </div>
                    )}

                    {/* Confiance de l'IA */}
                    {(iaAnalysis.confidence || iaAnalysis.result?.confidence) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">🎯 Confiance de l'IA:</h4>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 bg-gray-200 rounded-full h-3 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                (iaAnalysis.confidence || iaAnalysis.result?.confidence) > 0.8
                                  ? 'bg-green-500'
                                  : (iaAnalysis.confidence || iaAnalysis.result?.confidence) > 0.5
                                    ? 'bg-yellow-500'
                                    : 'bg-red-500'
                              }`}
                              style={{ width: `${((iaAnalysis.confidence || iaAnalysis.result?.confidence) * 100)}%` }}
                            />
                          </div>
                          <span className="text-sm font-bold text-gray-700">
                            {((iaAnalysis.confidence || iaAnalysis.result?.confidence) * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Texte brut (fallback) */}
                    {iaAnalysis.text && (
                      <p className="text-gray-700 text-sm bg-gray-50 p-3 rounded-lg">{iaAnalysis.text}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Informations reporter */}
              {alert.reporter_display_name && (
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                  <div className="flex items-center gap-2 mb-3">
                    <User className="h-5 w-5 text-blue-600" />
                    <h3 className="font-bold text-gray-900">Signalé par</h3>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Citoyen:</span>
                      <span className="font-bold text-gray-900">{alert.reporter_display_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">ID:</span>
                      <span className="font-mono font-bold text-gray-900">#{alert.reporter_id}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Informations supplémentaires */}
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="h-5 w-5 text-gray-600" />
                  <h3 className="font-bold text-gray-900">Informations</h3>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">ID Alerte:</span>
                    <span className="font-mono font-bold text-gray-900">#{alert.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Créée le:</span>
                    <span className="font-medium text-gray-900">{formatDate(alert.created_at)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Dernière MAJ:</span>
                    <span className="font-medium text-gray-900">{formatDate(alert.updated_at)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer avec actions */}
        <div className="bg-gray-50 border-t border-gray-200 p-6">
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-6 py-3 bg-gray-200 text-gray-800 font-medium rounded-lg hover:bg-gray-300 transition-colors"
            >
              Fermer
            </button>

            {alert.location_lat && alert.location_lng && (
              <button
                onClick={() => {
                  window.open(
                    `https://www.google.com/maps/dir/?api=1&destination=${alert.location_lat},${alert.location_lng}`,
                    '_blank'
                  )
                }}
                className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <Navigation className="h-5 w-5" />
                Itinéraire
              </button>
            )}

            {alert.status === 'validee' && onMarkTreated && (
              <button
                onClick={() => onMarkTreated(alert.id)}
                className="px-6 py-3 bg-orange-600 text-white font-bold rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-2 shadow-lg"
              >
                <AlertCircle className="h-5 w-5" />
                Marquer comme traitée
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
