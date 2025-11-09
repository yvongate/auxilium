export type EmergencyType = 'fire' | 'medical' | 'rescue' | 'accident'
export type SeverityLevel = 'high' | 'medium' | 'low'
export type EmergencyStatus = 'en_attente' | 'a_affecter' | 'en_cours' | 'cloture'

export interface EmergencyReport {
  id: number
  longitude: number
  latitude: number
  type: EmergencyType
  severity: SeverityLevel
  description: string
  timestamp: string
  status: EmergencyStatus
  address?: string
  casualties?: number
  assignedFirefighter?: string
  createdBy?: string
  updatedAt?: string
  priority?: number
  estimatedDuration?: number
  resources?: string[]
  notes?: string
}

export interface Firefighter {
  id: number
  name: string
  email: string
  rank: string
  station: string
  badgeNumber: string
  isActive: boolean
  currentLocation?: {
    longitude: number
    latitude: number
  }
  assignedReports?: number[]
}

export interface EmergencyAction {
  reportId: number
  action: 'take' | 'details' | 'navigate' | 'complete' | 'cancel'
  firefighterId: number
  timestamp: string
  notes?: string
}

