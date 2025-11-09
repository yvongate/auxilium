"use client"

import { useState } from 'react'
import Map, { Marker, Popup } from 'react-map-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { MAPBOX_CONFIG, EMERGENCY_TYPES, SEVERITY_LEVELS } from '@/lib/mapbox'
import { EmergencyReport, EmergencyAction } from '@/types/emergency'

interface EmergencyMapProps {
  reports: EmergencyReport[]
  onReportSelect?: (report: EmergencyReport) => void
  onReportAction?: (reportId: number, action: string) => void
}

export default function EmergencyMap({ 
  reports, 
  onReportSelect, 
  onReportAction 
}: EmergencyMapProps) {
  const [selectedReport, setSelectedReport] = useState<EmergencyReport | null>(null)

  const handleMarkerClick = (report: EmergencyReport) => {
    setSelectedReport(report)
    onReportSelect?.(report)
  }

  const handleClosePopup = () => {
    setSelectedReport(null)
  }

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
      <Map
        {...MAPBOX_CONFIG}
        style={{ width: '100%', height: '100%' }}
        attributionControl={false}
      >
        {/* Marqueurs des signalements */}
        {reports.map((report) => {
          const typeConfig = EMERGENCY_TYPES[report.type]
          const severityConfig = SEVERITY_LEVELS[report.severity]
          
          return (
            <Marker
              key={report.id}
              longitude={report.longitude}
              latitude={report.latitude}
              onClick={() => handleMarkerClick(report)}
            >
              <div 
                className="w-8 h-8 rounded-full border-2 border-white shadow-lg cursor-pointer flex items-center justify-center text-white font-bold text-sm hover:scale-110 transition-transform"
                style={{ backgroundColor: typeConfig.color }}
                title={`${typeConfig.label} - ${severityConfig.label}`}
              >
                {severityConfig.icon}
              </div>
            </Marker>
          )
        })}

        {/* Popup pour les détails */}
        {selectedReport && (
          <Popup
            longitude={selectedReport.longitude}
            latitude={selectedReport.latitude}
            onClose={handleClosePopup}
            closeButton={true}
            closeOnClick={false}
            className="custom-popup"
            maxWidth="300px"
          >
            <div className="p-3">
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
              
              {selectedReport.casualties && (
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
            </div>
          </Popup>
        )}
      </Map>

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
