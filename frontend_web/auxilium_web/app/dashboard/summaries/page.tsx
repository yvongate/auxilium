"use client";

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Page de liste des résumés d'urgences clôturées.
 *
 * OBJECTIF:
 * - Visualiser l'historique complet des interventions sans les médias
 * - Filtrer par type d'urgence et gravité
 * - Pagination pour de meilleures performances
 * - Accès aux résumés IA détaillés
 *
 * PROTECTION DONNÉES:
 * - Seuls les résumés texte sont affichés (médias supprimés)
 * - Rétention: 12 mois puis suppression automatique
 */

interface Summary {
  id: number;
  session_id: number;
  emergency_type: string;
  severity_level: string;
  address: string;
  emergency_started_at: string;
  emergency_closed_at: string;
  summary_generated_at: string;
  total_duration_seconds: number;
  media_deleted: boolean;
}

export default function SummariesPage() {
  const router = useRouter();

  // États
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Pagination
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);

  // Filtres
  const [filterType, setFilterType] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');

  // Charger les résumés
  useEffect(() => {
    fetchSummaries();
  }, [offset, filterType, filterSeverity]);

  const fetchSummaries = async () => {
    setLoading(true);
    setError('');

    try {
      // Construire l'URL avec filtres
      const params = new URLSearchParams({
        limit: limit.toString(),
        offset: offset.toString(),
      });

      if (filterType) params.append('emergency_type', filterType);
      if (filterSeverity) params.append('severity_level', filterSeverity);

      const response = await fetch(
        `https://auxilium-backend.onrender.com/emergency-summaries?${params}`
      );

      if (!response.ok) {
        throw new Error('Erreur chargement des résumés');
      }

      const data = await response.json();

      setSummaries(data.summaries);
      setTotal(data.total);
    } catch (err: any) {
      console.error('Erreur:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Formater la durée
  const formatDuration = (seconds: number | null) => {
    if (!seconds) return 'N/A';

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  // Formater la date
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';

    const date = new Date(dateString);
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  // Couleur selon gravité
  const getSeverityColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critique':
        return 'bg-red-100 text-red-800';
      case 'élevée':
        return 'bg-orange-100 text-orange-800';
      case 'moyenne':
        return 'bg-yellow-100 text-yellow-800';
      case 'faible':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // Pagination
  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = Math.ceil(total / limit);

  const goToNextPage = () => {
    if (offset + limit < total) {
      setOffset(offset + limit);
    }
  };

  const goToPrevPage = () => {
    if (offset >= limit) {
      setOffset(offset - limit);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          📄 Résumés d'Interventions
        </h1>
        <p className="text-gray-600">
          Historique complet des urgences clôturées (médias supprimés, résumés conservés 12 mois)
        </p>
      </div>

      {/* Statistiques */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-500 mb-1">Total Interventions</div>
          <div className="text-3xl font-bold text-blue-600">{total}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-500 mb-1">Cette page</div>
          <div className="text-3xl font-bold text-gray-900">{summaries.length}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <div className="text-sm text-gray-500 mb-1">Stockage économisé</div>
          <div className="text-3xl font-bold text-green-600">
            {(total * 3).toFixed(0)} MB
          </div>
          <div className="text-xs text-gray-500">~3 MB par urgence</div>
        </div>
      </div>

      {/* Filtres */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="flex gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Type d'urgence
            </label>
            <select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value);
                setOffset(0);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">Tous les types</option>
              <option value="Incendie">Incendie</option>
              <option value="Accident">Accident</option>
              <option value="Malaise">Malaise</option>
              <option value="Agression">Agression</option>
              <option value="Autre">Autre</option>
            </select>
          </div>

          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Gravité
            </label>
            <select
              value={filterSeverity}
              onChange={(e) => {
                setFilterSeverity(e.target.value);
                setOffset(0);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">Toutes les gravités</option>
              <option value="Critique">Critique</option>
              <option value="Élevée">Élevée</option>
              <option value="Moyenne">Moyenne</option>
              <option value="Faible">Faible</option>
            </select>
          </div>

          {(filterType || filterSeverity) && (
            <div className="flex items-end">
              <button
                onClick={() => {
                  setFilterType('');
                  setFilterSeverity('');
                  setOffset(0);
                }}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200"
              >
                Réinitialiser
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Liste des résumés */}
      {loading && (
        <div className="flex justify-center items-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Chargement des résumés...</p>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-800">❌ {error}</p>
        </div>
      )}

      {!loading && !error && summaries.length === 0 && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-8 text-center">
          <p className="text-gray-600">Aucun résumé trouvé</p>
        </div>
      )}

      {!loading && !error && summaries.length > 0 && (
        <div className="space-y-4">
          {summaries.map((summary) => (
            <div
              key={summary.id}
              onClick={() => router.push(`/dashboard/summaries/${summary.id}`)}
              className="bg-white rounded-lg shadow hover:shadow-md transition-shadow cursor-pointer p-6"
            >
              <div className="flex justify-between items-start mb-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-lg font-semibold text-gray-900">
                      Session #{summary.session_id}
                    </h3>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-medium ${getSeverityColor(
                        summary.severity_level
                      )}`}
                    >
                      {summary.severity_level}
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      {summary.emergency_type}
                    </span>
                  </div>

                  <p className="text-gray-600 text-sm mb-2">
                    📍 {summary.address || 'Adresse non spécifiée'}
                  </p>

                  <div className="flex gap-4 text-xs text-gray-500">
                    <span>
                      🕐 Début: {formatDate(summary.emergency_started_at)}
                    </span>
                    <span>
                      ✅ Fin: {formatDate(summary.emergency_closed_at)}
                    </span>
                    <span>
                      ⏱️ Durée: {formatDuration(summary.total_duration_seconds)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  {summary.media_deleted && (
                    <span className="px-2 py-1 rounded text-xs bg-green-100 text-green-700">
                      ✓ Médias supprimés
                    </span>
                  )}
                  <span className="text-xs text-gray-500">
                    Résumé: {formatDate(summary.summary_generated_at)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end">
                <button className="px-4 py-2 text-sm text-blue-600 hover:text-blue-800 font-medium">
                  Voir le résumé complet →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && !error && totalPages > 1 && (
        <div className="mt-6 flex justify-between items-center">
          <p className="text-sm text-gray-600">
            Page {currentPage} sur {totalPages} ({total} résumés au total)
          </p>

          <div className="flex gap-2">
            <button
              onClick={goToPrevPage}
              disabled={offset === 0}
              className="px-4 py-2 text-sm bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ← Précédent
            </button>
            <button
              onClick={goToNextPage}
              disabled={offset + limit >= total}
              className="px-4 py-2 text-sm bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Suivant →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
