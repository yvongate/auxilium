"use client"

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Shield, Bell, FileText } from 'lucide-react'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()

  // Vérification d'authentification
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('firefighter_token')

      // Si pas de token, rediriger vers login
      if (!token) {
        router.push('/login')
      }
    }
  }, [pathname, router])

  const isAlertsPage = pathname === '/dashboard/alerts'
  const isSummariesPage = pathname?.startsWith('/dashboard/summaries')

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 shadow-lg flex flex-col">
        {/* Logo / Header */}
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-red-600">Auxilium</h1>
          <p className="text-sm text-gray-600 mt-1">Dashboard Pompier</p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {/* Urgences Tab */}
          <button
            onClick={() => router.push('/dashboard')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${
              !isAlertsPage && !isSummariesPage
                ? 'bg-red-600 text-white shadow-lg'
                : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Shield className="h-5 w-5" />
            <span>Urgences</span>
          </button>

          {/* Alertes Tab */}
          <button
            onClick={() => router.push('/dashboard/alerts')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${
              isAlertsPage
                ? 'bg-orange-600 text-white shadow-lg'
                : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Bell className="h-5 w-5" />
            <span>Alertes Citoyennes</span>
          </button>

          {/* Résumés Tab */}
          <button
            onClick={() => router.push('/dashboard/summaries')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${
              isSummariesPage
                ? 'bg-blue-600 text-white shadow-lg'
                : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            <FileText className="h-5 w-5" />
            <span>Résumés</span>
          </button>
        </nav>

        {/* User Info / Logout */}
        <div className="p-4 border-t border-gray-200">
          <div className="text-sm text-gray-600">
            <p className="font-medium">
              {typeof window !== 'undefined' ? localStorage.getItem('firefighter_name') || 'Pompier' : 'Pompier'}
            </p>
            <p className="text-xs">
              {typeof window !== 'undefined' ? localStorage.getItem('firefighter_rank') || 'Sapeur' : 'Sapeur'}
            </p>
          </div>
          <button
            onClick={() => {
              if (typeof window !== 'undefined') {
                // Supprimer toutes les données d'authentification
                localStorage.removeItem('firefighter_token')
                localStorage.removeItem('firefighter_id')
                localStorage.removeItem('firefighter_name')
                localStorage.removeItem('firefighter_rank')

                // Rediriger vers login (replace = empêche retour arrière)
                router.replace('/login')

                // Recharger la page pour nettoyer l'état
                window.location.href = '/login'
              }
            }}
            className="w-full mt-3 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
          >
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden">
        {children}
      </main>
    </div>
  )
}
