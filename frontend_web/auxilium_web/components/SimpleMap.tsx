"use client"

import { useState, useEffect, useRef } from 'react'
import { MAPBOX_CONFIG, EMERGENCY_TYPES, SEVERITY_LEVELS } from '@/lib/mapbox'
import { EmergencyReport } from '@/types/emergency'

interface SimpleMapProps {
  reports: EmergencyReport[]
  onReportSelect?: (report: EmergencyReport) => void
  onReportAction?: (reportId: number, action: string) => void
}

export default function SimpleMap({ 
  reports, 
  onReportSelect, 
  onReportAction 
}: SimpleMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<any>(null)
  const [selectedReport, setSelectedReport] = useState<EmergencyReport | null>(null)

  useEffect(() => {
    if (!mapContainer.current) return

    // Charger Mapbox GL JS dynamiquement
    const loadMapbox = async () => {
      try {
        const mapboxgl = (await import('mapbox-gl')).default
        mapboxgl.accessToken = MAPBOX_CONFIG.accessToken

        // Initialiser la carte
        map.current = new mapboxgl.Map({
          container: mapContainer.current!,
          style: MAPBOX_CONFIG.style,
          center: [MAPBOX_CONFIG.center.longitude, MAPBOX_CONFIG.center.latitude],
          zoom: MAPBOX_CONFIG.zoom,
          maxBounds: [
            [-8.6, 4.3], // Sud-Ouest (longitude, latitude)
            [-2.5, 10.7]  // Nord-Est
          ],
          maxZoom: 18, // Zoom plus élevé comme Google Maps
          minZoom: 6,
          pitch: 0, // Pas de perspective 3D
          bearing: 0, // Pas de rotation
          antialias: true, // Lissage des bords
          attributionControl: true // Contrôle d'attribution
        })

        // Ajouter les marqueurs
        reports.forEach((report) => {
          const typeConfig = EMERGENCY_TYPES[report.type]
          const severityConfig = SEVERITY_LEVELS[report.severity]
          
          // Créer l'élément du marqueur (style Google Maps)
          const el = document.createElement('div')
          el.className = 'marker'
          el.style.cssText = `
            width: 40px;
            height: 40px;
            border-radius: 50% 50% 50% 0;
            background-color: ${typeConfig.color};
            border: 3px solid white;
            box-shadow: 0 3px 6px rgba(0,0,0,0.4);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 18px;
            cursor: pointer;
            transition: all 0.2s ease;
            transform: rotate(-45deg);
            position: relative;
          `
          
          // Créer l'icône à l'intérieur du marqueur
          const iconEl = document.createElement('div')
          iconEl.style.cssText = `
            transform: rotate(45deg);
            font-size: 16px;
            color: white;
            text-shadow: 0 1px 2px rgba(0,0,0,0.5);
          `
          iconEl.innerHTML = severityConfig.icon
          el.appendChild(iconEl)
          
          el.title = `${typeConfig.label} - ${severityConfig.label}`

          // Ajouter les événements de survol (style Google Maps)
          el.addEventListener('mouseenter', () => {
            el.style.transform = 'rotate(-45deg) scale(1.1)'
            el.style.zIndex = '1000'
          })
          
          el.addEventListener('mouseleave', () => {
            el.style.transform = 'rotate(-45deg) scale(1)'
            el.style.zIndex = '1'
          })

          // Ajouter l'événement de clic
          el.addEventListener('click', () => {
            setSelectedReport(report)
            onReportSelect?.(report)
          })

          // Créer le marqueur
          new mapboxgl.Marker(el)
            .setLngLat([report.longitude, report.latitude])
            .addTo(map.current)
        })

        // Ajouter les contrôles de navigation (style Google Maps)
        map.current.addControl(new mapboxgl.NavigationControl({
          showCompass: false, // Pas de boussole comme Google Maps
          showZoom: true,
          visualizePitch: false
        }))
        map.current.addControl(new mapboxgl.FullscreenControl())
        
        // Ajouter le contrôle de géolocalisation (comme Google Maps)
        map.current.addControl(new mapboxgl.GeolocateControl({
          positionOptions: {
            enableHighAccuracy: true
          },
          trackUserLocation: true,
          showUserHeading: true
        }))

      } catch (error) {
        console.error('Erreur lors du chargement de Mapbox:', error)
      }
    }

    loadMapbox()

    // Nettoyage
    return () => {
      if (map.current) {
        map.current.remove()
      }
    }
  }, [reports, onReportSelect])

  const handleAction = (action: string) => {
    if (selectedReport) {
      onReportAction?.(selectedReport.id, action)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'en_attente': return 'bg-gray-100 text-gray-800'
      case 'a_affecter': return 'bg-yellow-100 text-yellow-800'
      case 'en_cours': return 'bg-blue-100 text-blue-800'
      case 'cloture': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="relative w-full h-full">
      {/* Titre de la carte */}
      <div className="absolute top-4 left-4 z-10 bg-white/90 backdrop-blur-sm rounded-lg px-3 py-2 shadow-lg">
        <h3 className="text-sm font-semibold text-gray-800">Côte d'Ivoire - Signalements d'urgence</h3>
        <p className="text-xs text-gray-600">Zone d'intervention des sapeurs-pompiers</p>
      </div>
      
      <div ref={mapContainer} className="w-full h-full" />
      
      {/* Popup personnalisé */}
      {selectedReport && (
        <div className="absolute top-20 left-4 bg-white rounded-lg shadow-lg p-4 max-w-sm z-10">
          <div className="flex items-center space-x-2 mb-2">
            <span className="text-lg">
              {EMERGENCY_TYPES[selectedReport.type].icon}
            </span>
            <span className="font-bold text-lg">
              {EMERGENCY_TYPES[selectedReport.type].label}
            </span>
            <span className="text-lg">
              {SEVERITY_LEVELS[selectedReport.severity].icon}
            </span>
          </div>
          
          <p className="text-sm mb-2 font-medium">{selectedReport.description}</p>
          
          {selectedReport.address && (
            <p className="text-xs text-gray-600 mb-2">
              📍 {selectedReport.address}
            </p>
          )}
          
          {selectedReport.casualties && selectedReport.casualties > 0 && (
            <p className="text-xs text-red-600 mb-2">
              👥 {selectedReport.casualties} victime(s)
            </p>
          )}
          
          <div className="text-xs text-gray-500 mb-3">
            🕐 {new Date(selectedReport.timestamp).toLocaleString('fr-FR')}
          </div>
          
          <div className="flex items-center justify-between mb-3">
            <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(selectedReport.status)}`}>
              {selectedReport.status.replace('_', ' ')}
            </span>
            {selectedReport.assignedFirefighter && (
              <span className="text-xs text-blue-600">
                👨‍🚒 {selectedReport.assignedFirefighter}
              </span>
            )}
          </div>
          
          <div className="flex space-x-2">
            <button 
              onClick={() => handleAction('take')}
              className="bg-red-600 text-white px-3 py-1 rounded text-xs hover:bg-red-700 transition-colors"
            >
              Prendre en charge
            </button>
            <button 
              onClick={() => handleAction('details')}
              className="bg-gray-600 text-white px-3 py-1 rounded text-xs hover:bg-gray-700 transition-colors"
            >
              Détails
            </button>
            <button 
              onClick={() => handleAction('navigate')}
              className="bg-blue-600 text-white px-3 py-1 rounded text-xs hover:bg-blue-700 transition-colors"
            >
              Itinéraire
            </button>
          </div>
          
          <button 
            onClick={() => setSelectedReport(null)}
            className="absolute top-2 right-2 text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
      )}

      {/* Légende */}
      <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg p-3">
        <div className="text-sm font-medium mb-2">Légende</div>
        <div className="space-y-1 text-xs">
          {Object.entries(EMERGENCY_TYPES).map(([key, config]) => (
            <div key={key} className="flex items-center space-x-2">
              <div 
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: config.color }}
              ></div>
              <span>{config.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-gray-200">
          <div className="text-xs font-medium mb-1">Gravité</div>
          {Object.entries(SEVERITY_LEVELS).map(([key, config]) => (
            <div key={key} className="flex items-center space-x-1">
              <span>{config.icon}</span>
              <span className="text-xs">{config.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
