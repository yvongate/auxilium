"use client"

import { X, MapPin, Clock, Phone, User, AudioLines, Brain, Camera, Navigation } from 'lucide-react'
import { EmergencySession } from '@/lib/api'
import { useEffect, useState } from 'react'

interface EmergencyDetailsModalProps {
  session: EmergencySession
  isOpen: boolean
  onClose: () => void
  onStartCall?: (sessionId: number) => void
  onAccept?: (sessionId: number) => void
}

// Traduction des termes techniques en français
const translateEmergencyType = (type: string): string => {
  const translations: Record<string, string> = {
    'fire': 'Incendie',
    'medical': 'Médical',
    'police': 'Police',
    'accident': 'Accident',
    'natural_disaster': 'Catastrophe naturelle',
    'security': 'Sécurité',
    'psychological': 'Psychologique',
    'unknown': 'Indéterminé',
    'none': 'Aucune',
    'incendie': 'Incendie',
    'catastrophe_naturelle': 'Catastrophe naturelle',
    'aucune': 'Aucune'
  }
  return translations[type] || type
}

const translateSeverity = (severity: string): string => {
  const translations: Record<string, string> = {
    'critical': 'Critique',
    'high': 'Élevée',
    'medium': 'Moyenne',
    'low': 'Faible',
    'none': 'Aucune',
    'critique': 'Critique',
    'elevee': 'Élevée',
    'moyenne': 'Moyenne',
    'faible': 'Faible',
    'aucune': 'Aucune'
  }
  return translations[severity] || severity
}

export default function EmergencyDetailsModal({
  session,
  isOpen,
  onClose,
  onStartCall,
  onAccept
}: EmergencyDetailsModalProps) {
  const [iaAnalysis, setIaAnalysis] = useState<any>(null)

  useEffect(() => {
    // Parser le résultat IA s'il existe
    if (session.ia_result) {
      try {
        // Essayer de parser comme JSON
        const parsed = JSON.parse(session.ia_result)
        setIaAnalysis(parsed)
      } catch (e) {
        // Si ce n'est pas du JSON, utiliser comme texte brut
        setIaAnalysis({ text: session.ia_result })
      }
    }
  }, [session.ia_result])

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
      case 'a_affecter': return 'bg-yellow-100 text-yellow-800'
      case 'en_cours_appel': return 'bg-blue-100 text-blue-800'
      case 'en_suivi': return 'bg-purple-100 text-purple-800'
      case 'cloture': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'en_attente': return 'En attente'
      case 'a_affecter': return 'À affecter'
      case 'en_cours_appel': return 'En cours d\'appel'
      case 'en_suivi': return 'En suivi'
      case 'cloture': return 'Clôturée'
      default: return status
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-red-600 to-red-700 text-white p-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">Détails de l'urgence #{session.id}</h2>
            <p className="text-red-100 text-sm mt-1">
              Signalée le {formatDate(session.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-4 py-2 rounded-full text-sm font-bold ${getStatusColor(session.status)}`}>
              {getStatusLabel(session.status)}
            </span>
            <button
              onClick={onClose}
              className="p-2 hover:bg-red-800 rounded-full transition-colors"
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
              {session.photo_url && (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Camera className="h-5 w-5 text-red-600" />
                    <h3 className="font-bold text-gray-900">Photo de l'urgence</h3>
                  </div>
                  <div className="relative w-full h-64 bg-gray-200 rounded-lg overflow-hidden">
                    <img
                      src={session.photo_url}
                      alt="Photo de l'urgence"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = '/placeholder-image.png'
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Localisation */}
              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                <div className="flex items-center gap-2 mb-3">
                  <MapPin className="h-5 w-5 text-red-600" />
                  <h3 className="font-bold text-gray-900">Localisation</h3>
                </div>
                <div className="space-y-2">
                  {session.address && (
                    <p className="text-gray-700 font-medium">{session.address}</p>
                  )}
                  {session.location_lat && session.location_lng && (
                    <div className="space-y-1">
                      <p className="text-sm text-gray-600">
                        Latitude: <span className="font-mono">{session.location_lat.toFixed(6)}</span>
                      </p>
                      <p className="text-sm text-gray-600">
                        Longitude: <span className="font-mono">{session.location_lng.toFixed(6)}</span>
                      </p>
                    </div>
                  )}
                  {session.location_lat && session.location_lng && (
                    <div className="relative w-full h-48 bg-gray-200 rounded-lg overflow-hidden mt-3">
                      <iframe
                        width="100%"
                        height="100%"
                        frameBorder="0"
                        style={{ border: 0 }}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${session.location_lng - 0.01},${session.location_lat - 0.01},${session.location_lng + 0.01},${session.location_lat + 0.01}&layer=mapnik&marker=${session.location_lat},${session.location_lng}`}
                        allowFullScreen
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Audio */}
              {session.audio_url && (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-2 mb-3">
                    <AudioLines className="h-5 w-5 text-red-600" />
                    <h3 className="font-bold text-gray-900">Enregistrement audio</h3>
                  </div>
                  <audio controls className="w-full">
                    <source src={session.audio_url} type="audio/m4a" />
                    <source src={session.audio_url} type="audio/mpeg" />
                    Votre navigateur ne supporte pas l'élément audio.
                  </audio>
                </div>
              )}
            </div>

            {/* Colonne droite */}
            <div className="space-y-6">
              {/* Transcription */}
              {session.transcript && (
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                  <div className="flex items-center gap-2 mb-3">
                    <AudioLines className="h-5 w-5 text-blue-600" />
                    <h3 className="font-bold text-gray-900">Transcription vocale</h3>
                  </div>
                  <div className="bg-white rounded-lg p-4 border border-blue-100">
                    <p className="text-gray-700 leading-relaxed italic">
                      "{session.transcript}"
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
                    {/* Statut d'urgence - Support de plusieurs formats */}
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
                    {(iaAnalysis.emergency_type || iaAnalysis.type_urgence || iaAnalysis.result?.emergency_type) && (
                      <div>
                        <h4 className="font-semibold text-gray-900 mb-1">Type d'urgence:</h4>
                        <span className="inline-block px-3 py-1 bg-red-100 text-red-800 rounded-full text-xs font-bold uppercase">
                          {translateEmergencyType(iaAnalysis.type_urgence || iaAnalysis.emergency_type || iaAnalysis.result?.emergency_type)}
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

              {/* Raison IA (si urgence rejetée) */}
              {session.ia_reason && (
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Brain className="h-5 w-5 text-gray-600" />
                    <h3 className="font-bold text-gray-900">Raison</h3>
                  </div>
                  <p className="text-gray-700 text-sm">{session.ia_reason}</p>
                </div>
              )}

              {/* Informations utilisateur */}
              {session.user_info && (session.user_info.full_name || session.user_info.age || session.user_info.phone_number) && (
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                  <div className="flex items-center gap-2 mb-3">
                    <User className="h-5 w-5 text-blue-600" />
                    <h3 className="font-bold text-gray-900">Informations de la victime</h3>
                  </div>
                  <div className="space-y-2 text-sm">
                    {session.user_info.full_name && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Nom complet:</span>
                        <span className="font-bold text-gray-900">{session.user_info.full_name}</span>
                      </div>
                    )}
                    {session.user_info.age && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Âge:</span>
                        <span className="font-bold text-gray-900">{session.user_info.age} ans</span>
                      </div>
                    )}
                    {session.user_info.phone_number && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Téléphone:</span>
                        <span className="font-mono font-bold text-gray-900">{session.user_info.phone_number}</span>
                      </div>
                    )}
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
                    <span className="text-gray-600">ID Session:</span>
                    <span className="font-mono font-bold text-gray-900">#{session.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">ID Utilisateur:</span>
                    <span className="font-mono font-bold text-gray-900">#{session.user_id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Créée le:</span>
                    <span className="font-medium text-gray-900">{formatDate(session.created_at)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Dernière MAJ:</span>
                    <span className="font-medium text-gray-900">{formatDate(session.updated_at)}</span>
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

            {session.location_lat && session.location_lng && (
              <button
                onClick={() => {
                  window.open(
                    `https://www.google.com/maps/dir/?api=1&destination=${session.location_lat},${session.location_lng}`,
                    '_blank'
                  )
                }}
                className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <Navigation className="h-5 w-5" />
                Itinéraire
              </button>
            )}

            {session.status === 'a_affecter' && onAccept && (
              <button
                onClick={() => onAccept(session.id)}
                className="px-6 py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2 shadow-lg"
              >
                <Phone className="h-5 w-5" />
                Prendre en charge
              </button>
            )}

            {session.status === 'en_cours_appel' && onStartCall && (
              <button
                onClick={() => onStartCall(session.id)}
                className="px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 shadow-lg animate-pulse"
              >
                <Phone className="h-5 w-5" />
                Rejoindre l'appel
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
