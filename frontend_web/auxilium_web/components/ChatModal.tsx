"use client"

import { X, Send, Phone, Video, Image as ImageIcon } from 'lucide-react'
import { EmergencySession } from '@/lib/api'
import { useEffect, useState, useRef } from 'react'
import { api } from '@/lib/api'

interface ChatModalProps {
  session: EmergencySession
  isOpen: boolean
  onClose: () => void
  onStartCall?: (sessionId: number) => void
  ws: WebSocket | null
}

interface ChatMessage {
  id: number
  type: string
  text?: string
  media_url?: string
  sender_id: number
  sender_type: string
  sender_name: string
  is_read: boolean
  created_at: string
}

export default function ChatModal({
  session,
  isOpen,
  onClose,
  onStartCall,
  ws
}: ChatModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const firefighterId = parseInt(localStorage.getItem('firefighter_id') || '0')

  // Charger l'historique des messages
  useEffect(() => {
    if (isOpen && session.id) {
      loadMessages()
    }
  }, [isOpen, session.id])

  // Écouter les nouveaux messages via WebSocket
  useEffect(() => {
    if (!ws) return

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data)

        if (data.type === 'chat_message' && data.data.session_id === session.id) {
          // Ajouter le nouveau message à la liste
          const newMsg: ChatMessage = {
            id: data.data.message_id,
            type: data.data.text ? 'chat_text' : (data.data.media_type === 'photo' ? 'chat_photo' : 'chat_video'),
            text: data.data.text,
            media_url: data.data.media_url,
            sender_id: data.data.sender_id,
            sender_type: data.data.sender_type,
            sender_name: data.data.sender_name,
            is_read: false,
            created_at: data.data.timestamp
          }

          setMessages(prev => {
            // Éviter les doublons
            if (prev.find(m => m.id === newMsg.id)) {
              return prev
            }
            return [...prev, newMsg]
          })

          // Scroll vers le bas
          setTimeout(() => scrollToBottom(), 100)
        }
      } catch (error) {
        console.error('Erreur parsing message WebSocket:', error)
      }
    }

    ws.addEventListener('message', handleMessage)

    return () => {
      ws.removeEventListener('message', handleMessage)
    }
  }, [ws, session.id])

  // Scroll automatique vers le bas
  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const loadMessages = async () => {
    try {
      setLoading(true)
      const response = await api.getChatMessages(session.id)
      if (response.success && response.messages) {
        setMessages(response.messages)
        setTimeout(() => scrollToBottom(), 100)
      }
    } catch (error) {
      console.error('Erreur chargement messages:', error)
    } finally {
      setLoading(false)
    }
  }

  const sendMessage = async () => {
    if (!newMessage.trim() || sending) return

    try {
      setSending(true)
      await api.sendChatMessage(session.id, firefighterId, 'firefighter', newMessage)
      setNewMessage('')
    } catch (error) {
      console.error('Erreur envoi message:', error)
      alert('Erreur lors de l\'envoi du message')
    } finally {
      setSending(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-4 border-b flex items-center justify-between bg-orange-500 text-white rounded-t-lg">
          <div>
            <h2 className="text-xl font-bold">
              💬 Chat - {session.user_display_name || session.user_info?.full_name || 'Utilisateur'}
            </h2>
            <p className="text-sm text-orange-100">
              Session #{session.id} - {session.ia_result ? JSON.parse(session.ia_result).type_urgence : 'Urgence'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:bg-orange-600 rounded-full p-2 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50">
          {/* Info multi-pompiers */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-2">
            <div className="flex items-start gap-2">
              <span className="text-blue-600 text-sm">ℹ️</span>
              <p className="text-xs text-blue-700">
                <strong>Chat collaboratif :</strong> Plusieurs pompiers peuvent participer à cette conversation.
                Chaque message affiche le nom du pompier qui l'a envoyé.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-gray-400">
              Aucun message. Commencez la conversation !
            </div>
          ) : (
            messages.map((msg) => {
              const isFromFirefighter = msg.sender_type === 'firefighter'

              return (
                <div
                  key={msg.id}
                  className={`flex ${isFromFirefighter ? 'justify-start' : 'justify-end'}`}
                >
                  <div
                    className={`max-w-[70%] rounded-lg p-3 ${
                      isFromFirefighter
                        ? 'bg-white border border-gray-200'
                        : 'bg-orange-500 text-white'
                    }`}
                  >
                    {/* Nom de l'expéditeur avec icône */}
                    <div className={`flex items-center gap-1 text-xs font-semibold mb-1 ${
                      isFromFirefighter ? 'text-gray-700' : 'text-orange-100'
                    }`}>
                      {isFromFirefighter && (
                        <span className="text-sm">🚒</span>
                      )}
                      <span>{msg.sender_name}</span>
                    </div>

                    {/* Contenu */}
                    {msg.type === 'chat_text' && (
                      <div className="text-sm whitespace-pre-wrap break-words">
                        {msg.text}
                      </div>
                    )}

                    {msg.type === 'chat_photo' && msg.media_url && (
                      <div>
                        <img
                          src={msg.media_url}
                          alt="Photo"
                          className="max-w-full rounded cursor-pointer hover:opacity-90"
                          onClick={() => window.open(msg.media_url, '_blank')}
                        />
                      </div>
                    )}

                    {msg.type === 'chat_video' && msg.media_url && (
                      <div>
                        <video
                          src={msg.media_url}
                          controls
                          className="max-w-full rounded"
                        />
                      </div>
                    )}

                    {/* Heure */}
                    <div className={`text-xs mt-1 ${
                      isFromFirefighter ? 'text-gray-400' : 'text-orange-100'
                    }`}>
                      {formatTime(msg.created_at)}
                    </div>
                  </div>
                </div>
              )
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Actions - Boutons */}
        <div className="p-3 border-t bg-white flex gap-2">
          {onStartCall && (
            <button
              onClick={() => onStartCall(session.id)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              title="Relancer l'appel vidéo"
            >
              <Video size={20} />
              <span className="hidden sm:inline">Rappeler</span>
            </button>
          )}

          <button
            onClick={() => {
              if (confirm('Êtes-vous sûr de vouloir clôturer cette urgence ?')) {
                api.closeEmergency(session.id, { firefighter_id: firefighterId })
                  .then(() => {
                    alert('Urgence clôturée avec succès')
                    onClose()
                  })
                  .catch(err => {
                    console.error('Erreur clôture:', err)
                    alert('Erreur lors de la clôture')
                  })
              }
            }}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            Clôturer
          </button>
        </div>

        {/* Input */}
        <div className="p-4 border-t bg-white rounded-b-lg">
          <div className="flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Écrire un message..."
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              disabled={sending}
            />
            <button
              onClick={sendMessage}
              disabled={!newMessage.trim() || sending}
              className="px-6 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {sending ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
              ) : (
                <>
                  <Send size={20} />
                  <span>Envoyer</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
