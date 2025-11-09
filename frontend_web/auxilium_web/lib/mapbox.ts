export const MAPBOX_CONFIG = {
  accessToken: "pk.eyJ1IjoieXZvbmxlYmciLCJhIjoiY21oODY5bHBoMHg4NzJpczU3aGY2NTJqbyJ9.JXBf0x1rFHSCC7_MWAqFXw",
  style: "mapbox://styles/mapbox/light-v11", // Style plus proche de Google Maps
  center: {
    longitude: -5.5471, // Côte d'Ivoire
    latitude: 7.5400
  },
  zoom: 7
}

export const IVORY_COAST_BOUNDS = {
  north: 10.7,
  south: 4.3,
  east: -2.5,
  west: -8.6
}

export const EMERGENCY_TYPES = {
  fire: {
    color: '#FF4444',
    icon: '🔥',
    label: 'Incendie'
  },
  medical: {
    color: '#44AA44',
    icon: '🏥',
    label: 'Médical'
  },
  rescue: {
    color: '#4444FF',
    icon: '🚑',
    label: 'Secours'
  },
  accident: {
    color: '#FFAA00',
    icon: '🚗',
    label: 'Accident'
  }
}

export const SEVERITY_LEVELS = {
  high: {
    icon: '🔴',
    label: 'Élevé',
    color: '#DC2626'
  },
  medium: {
    icon: '🟡',
    label: 'Moyen',
    color: '#D97706'
  },
  low: {
    icon: '🟢',
    label: 'Faible',
    color: '#059669'
  }
}

