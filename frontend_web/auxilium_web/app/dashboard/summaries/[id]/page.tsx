"use client";

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Page de détail d'un résumé d'urgence.
 *
 * AFFICHE:
 * - Résumé IA complet (Markdown formaté)
 * - Transcription audio originale
 * - Messages chat entre victime et pompier
 * - Analyse IA et décision
 * - Métadonnées de l'intervention
 *
 * PROTECTION DONNÉES:
 * - Médias (photo/audio) déjà supprimés
 * - Seul le résumé texte est conservé
 * - Rétention: 12 mois
 */

interface SummaryDetail {
  id: number;
  session_id: number;
  ai_summary: string;
  transcript: string;
  chat_messages: Array<{
    sender_type: string;
    text: string;
    content: string;
    created_at: string;
  }>;
  ia_analysis: string;
  emergency_type: string;
  severity_level: string;
  response_time_seconds: number | null;
  total_duration_seconds: number | null;
  address: string;
  location_lat: number;
  location_lng: number;
  user_id: number;
  firefighter_id: number;
  emergency_started_at: string;
  emergency_closed_at: string;
  summary_generated_at: string;
  media_deleted_at: string | null;
}

export default function SummaryDetailPage() {
  const params = useParams();
  const router = useRouter();
  const summaryId = params.id as string;

  const [summary, setSummary] = useState<SummaryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'summary' | 'transcript' | 'chat' | 'analysis'>('summary');

  useEffect(() => {
    fetchSummary();
  }, [summaryId]);

  const fetchSummary = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `https://auxilium-backend.onrender.com/emergency-summaries/${summaryId}`
      );

      if (!response.ok) {
        throw new Error('Résumé non trouvé');
      }

      const data = await response.json();
      setSummary(data);
    } catch (err: any) {
      console.error('Erreur:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return 'N/A';

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    return `${minutes}m ${secs}s`;
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';

    const date = new Date(dateString);
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  };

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

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement du résumé...</p>
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <p className="text-red-800">❌ {error || 'Résumé non trouvé'}</p>
          <button
            onClick={() => router.push('/dashboard/summaries')}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            ← Retour aux résumés
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-4">
          <button
            onClick={() => router.push('/dashboard/summaries')}
            className="text-blue-600 hover:text-blue-800"
          >
            ← Retour aux résumés
          </button>

          <button
            onClick={() => window.open(`https://auxilium-backend.onrender.com/emergency-summaries/${summaryId}/download`, '_blank')}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Télécharger PDF
          </button>
        </div>

        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              Résumé d'Intervention #{summary.session_id}
            </h1>
            <div className="flex gap-3 items-center">
              <span
                className={`px-3 py-1 rounded-full text-sm font-medium ${getSeverityColor(
                  summary.severity_level
                )}`}
              >
                {summary.severity_level}
              </span>
              <span className="px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                {summary.emergency_type}
              </span>
              {summary.media_deleted_at && (
                <span className="px-3 py-1 rounded-full text-sm bg-green-100 text-green-700">
                  ✓ Médias supprimés
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Métadonnées */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-xs text-gray-500 mb-1">Début</div>
          <div className="text-sm font-medium">{formatDate(summary.emergency_started_at)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-xs text-gray-500 mb-1">Fin</div>
          <div className="text-sm font-medium">{formatDate(summary.emergency_closed_at)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-xs text-gray-500 mb-1">Durée totale</div>
          <div className="text-sm font-medium">{formatDuration(summary.total_duration_seconds)}</div>
        </div>
        <div className="bg-white rounded-lg shadow p-4">
          <div className="text-xs text-gray-500 mb-1">Résumé généré</div>
          <div className="text-sm font-medium">{formatDate(summary.summary_generated_at)}</div>
        </div>
      </div>

      {/* Localisation */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">📍 Localisation</h3>
        <p className="text-gray-700 mb-2">{summary.address || 'Adresse non spécifiée'}</p>
        {summary.location_lat && summary.location_lng && (
          <p className="text-sm text-gray-500">
            GPS: {summary.location_lat.toFixed(6)}, {summary.location_lng.toFixed(6)}
          </p>
        )}
      </div>

      {/* Onglets */}
      <div className="bg-white rounded-lg shadow mb-6">
        <div className="border-b border-gray-200">
          <div className="flex">
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-6 py-3 font-medium ${
                activeTab === 'summary'
                  ? 'border-b-2 border-blue-600 text-blue-600'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              📄 Résumé IA
            </button>
            <button
              onClick={() => setActiveTab('transcript')}
              className={`px-6 py-3 font-medium ${
                activeTab === 'transcript'
                  ? 'border-b-2 border-blue-600 text-blue-600'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              🎤 Transcription
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-6 py-3 font-medium ${
                activeTab === 'chat'
                  ? 'border-b-2 border-blue-600 text-blue-600'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              💬 Messages Chat ({summary.chat_messages.length})
            </button>
            <button
              onClick={() => setActiveTab('analysis')}
              className={`px-6 py-3 font-medium ${
                activeTab === 'analysis'
                  ? 'border-b-2 border-blue-600 text-blue-600'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              🤖 Analyse IA
            </button>
          </div>
        </div>

        <div className="p-6">
          {/* Résumé IA */}
          {activeTab === 'summary' && (
            <div className="prose prose-blue max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {summary.ai_summary}
              </ReactMarkdown>
            </div>
          )}

          {/* Transcription */}
          {activeTab === 'transcript' && (
            <div>
              {summary.transcript ? (
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-gray-800 whitespace-pre-wrap">{summary.transcript}</p>
                </div>
              ) : (
                <p className="text-gray-500 italic">Aucune transcription disponible</p>
              )}
            </div>
          )}

          {/* Messages chat */}
          {activeTab === 'chat' && (
            <div className="space-y-4">
              {summary.chat_messages.length > 0 ? (
                summary.chat_messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-lg ${
                      msg.sender_type === 'user'
                        ? 'bg-blue-50 border-l-4 border-blue-600'
                        : msg.sender_type === 'firefighter'
                        ? 'bg-green-50 border-l-4 border-green-600'
                        : 'bg-gray-50 border-l-4 border-gray-400'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-medium text-sm">
                        {msg.sender_type === 'user'
                          ? '👤 Victime'
                          : msg.sender_type === 'firefighter'
                          ? '🚒 Pompier'
                          : '⚙️ Système'}
                      </span>
                      <span className="text-xs text-gray-500">{formatDate(msg.created_at)}</span>
                    </div>
                    <p className="text-gray-800">{msg.text || msg.content}</p>
                  </div>
                ))
              ) : (
                <p className="text-gray-500 italic">Aucun message échangé</p>
              )}
            </div>
          )}

          {/* Analyse IA */}
          {activeTab === 'analysis' && (
            <div>
              {summary.ia_analysis ? (
                <pre className="bg-gray-900 text-green-400 p-4 rounded-lg overflow-x-auto text-sm">
                  {JSON.stringify(JSON.parse(summary.ia_analysis), null, 2)}
                </pre>
              ) : (
                <p className="text-gray-500 italic">Aucune analyse IA disponible</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Métadonnées techniques */}
      <div className="bg-gray-50 rounded-lg p-4 text-xs text-gray-600">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <span className="font-medium">ID Résumé:</span> {summary.id}
          </div>
          <div>
            <span className="font-medium">ID Session:</span> {summary.session_id}
          </div>
          <div>
            <span className="font-medium">User ID:</span> {summary.user_id}
          </div>
          <div>
            <span className="font-medium">Firefighter ID:</span> {summary.firefighter_id}
          </div>
        </div>
      </div>
    </div>
  );
}
