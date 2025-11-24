"use client"

import { useEffect, useRef, useState } from 'react'
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff, Volume2, VolumeX, CheckCircle, AlertTriangle } from 'lucide-react'
import { api } from '@/lib/api'

interface VideoCallModalProps {
  sessionId: number
  firefighterId: number
  isOpen: boolean
  onClose: () => void
}

export default function VideoCallModal({
  sessionId,
  firefighterId,
  isOpen,
  onClose
}: VideoCallModalProps) {
  const [ws, setWs] = useState<WebSocket | null>(null)
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)

  const [isAudioEnabled, setIsAudioEnabled] = useState(true)
  const [isVideoEnabled, setIsVideoEnabled] = useState(true)
  const [isSpeakerEnabled, setIsSpeakerEnabled] = useState(true)
  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting')
  const [callDuration, setCallDuration] = useState(0)

  // Enregistrement audio de l'appel
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null)
  const [audioChunks, setAudioChunks] = useState<Blob[]>([])
  const [isRecordingCall, setIsRecordingCall] = useState(false)

  // Informations utilisateur
  const [userInfo, setUserInfo] = useState<{
    full_name?: string
    age?: number
    phone_number?: string
  } | null>(null)

  // Détails complets de la session
  const [sessionDetails, setSessionDetails] = useState<any>(null)
  const [showDetails, setShowDetails] = useState(true)

  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const callStartTimeRef = useRef<number | null>(null)

  // Configuration ICE servers (STUN)
  const iceServers = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ]
  }

  useEffect(() => {
    if (!isOpen) return

    initializeCall()

    return () => {
      cleanup()
    }
  }, [isOpen]) // ✅ Ne dépend que de isOpen pour éviter les re-renders inutiles

  // Timer pour la durée d'appel
  useEffect(() => {
    if (callStatus === 'connected' && !callStartTimeRef.current) {
      callStartTimeRef.current = Date.now()
    }

    const interval = setInterval(() => {
      if (callStartTimeRef.current) {
        const duration = Math.floor((Date.now() - callStartTimeRef.current) / 1000)
        setCallDuration(duration)
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [callStatus])

  // Assigner le stream distant à la vidéo quand il est disponible
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      console.log('✅ Assignation du stream distant à la vidéo')
      remoteVideoRef.current.srcObject = remoteStream
    }
  }, [remoteStream])

  // Démarrer l'enregistrement audio quand l'appel est connecté
  useEffect(() => {
    if (callStatus === 'connected' && !isRecordingCall && localStream && remoteStream) {
      // Petit délai pour s'assurer que les streams sont bien établis
      const timer = setTimeout(() => {
        startCallRecording()
      }, 2000)

      return () => clearTimeout(timer)
    }
  }, [callStatus, localStream, remoteStream, isRecordingCall])

  // Récupérer les informations de l'utilisateur et détails de la session
  useEffect(() => {
    if (!isOpen) return

    const fetchSessionDetails = async () => {
      try {
        // Utiliser le bon endpoint avec /details
        const sessionResponse = await fetch(`https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/details`)
        if (sessionResponse.ok) {
          const response = await sessionResponse.json()
          // L'API retourne {success: true, session: {...}}
          const sessionData = response.session
          setSessionDetails(sessionData) // Stocker tous les détails

          // Les user_info sont déjà inclus dans la réponse
          if (sessionData.user_info) {
            setUserInfo({
              full_name: sessionData.user_info.full_name,
              age: sessionData.user_info.age,
              phone_number: sessionData.user_info.phone_number
            })
          }
        }
      } catch (error) {
        console.error('Erreur lors de la récupération des informations:', error)
      }
    }

    fetchSessionDetails()
  }, [isOpen, sessionId])

  const initializeCall = async () => {
    try {
      console.log('🎥 Initialisation de l\'appel vidéo...')

      // 1. Obtenir les médias locaux
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true
        }
      })

      setLocalStream(stream)

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream
      }

      console.log('✓ Stream local obtenu')

      // 2. Créer la connexion WebRTC
      const pc = new RTCPeerConnection(iceServers)
      setPeerConnection(pc)

      // Ajouter les tracks locaux
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream)
      })

      console.log('✓ PeerConnection créée et tracks ajoutés')

      // 3. Gérer le stream distant
      pc.ontrack = (event) => {
        console.log('📹 Track distant reçu:', event.track.kind)
        console.log('📹 Nombre de streams:', event.streams.length)
        console.log('📹 Event complet:', event)

        if (event.streams && event.streams[0]) {
          const [remoteStream] = event.streams
          console.log('📺 Stream distant complet reçu, tracks:', remoteStream.getTracks().map(t => `${t.kind} (${t.enabled ? 'enabled' : 'disabled'})`))
          setRemoteStream(remoteStream)
          // Note: Ne pas assigner srcObject ici car remoteVideoRef peut être null
          // L'assignation se fera dans le useEffect qui surveille remoteStream
          setCallStatus('connected')
        } else {
          console.warn('⚠️ Aucun stream dans l\'événement ontrack')
        }
      }

      // 4. Gérer les candidats ICE
      pc.onicecandidate = (event) => {
        if (event.candidate && ws && ws.readyState === WebSocket.OPEN) {
          console.log('🧊 Envoi candidat ICE')
          ws.send(JSON.stringify({
            type: 'ice-candidate',
            candidate: event.candidate,
            session_id: sessionId
          }))
        }
      }

      // Gérer la connexion
      pc.onconnectionstatechange = () => {
        console.log('🔌 État connexion (POMPIER):', pc.connectionState)
        if (pc.connectionState === 'connected') {
          setCallStatus('connected')
        } else if (pc.connectionState === 'disconnected') {
          setCallStatus('disconnected')
          alert('L\'utilisateur s\'est déconnecté.')
        } else if (pc.connectionState === 'failed') {
          setCallStatus('disconnected')
          alert('La connexion avec l\'utilisateur a échoué. Vérifiez votre connexion internet.')
        }
      }

      // Gérer l'état ICE
      pc.oniceconnectionstatechange = () => {
        console.log('🧊 État ICE (POMPIER):', pc.iceConnectionState)
      }

      // 5. Créer la connexion WebSocket
      const websocket = api.createFirefighterWebSocket(firefighterId)
      setWs(websocket)

      websocket.onopen = async () => {
        console.log('✓ WebSocket connecté')

        // 1. D'abord, notifier que le pompier rejoint l'appel
        console.log('🚒 Envoi du message join_call')
        websocket.send(JSON.stringify({
          type: 'join_call',
          session_id: sessionId,
          firefighter_id: firefighterId
        }))

        // 2. Ensuite, créer et envoyer l'offer WebRTC
        try {
          // Attendre 3 secondes pour laisser le temps à l'utilisateur mobile de :
          // - Naviguer vers l'écran d'appel vidéo
          // - Demander les permissions caméra/micro
          // - Obtenir le stream local
          // - Créer la PeerConnection
          console.log('⏳ Attente de 3s pour que le mobile s\'initialise...')
          await new Promise(resolve => setTimeout(resolve, 3000))

          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)

          websocket.send(JSON.stringify({
            type: 'offer',
            offer: offer,
            session_id: sessionId
          }))

          console.log('✓ Offer envoyée')
        } catch (error) {
          console.error('❌ Erreur création offer:', error)
        }
      }

      websocket.onmessage = async (event) => {
        try {
          const message = JSON.parse(event.data)
          console.log('📩 Message WebSocket reçu (POMPIER):', message.type)

          if (message.type === 'webrtc_signal') {
            const signalData = message.data
            console.log('📡 Type de signal:', signalData.type)

            if (signalData.type === 'answer' && signalData.answer) {
              console.log('📥 Answer reçue du mobile')
              console.log('📋 Answer SDP:', signalData.answer.sdp?.substring(0, 100) + '...')
              await pc.setRemoteDescription(new RTCSessionDescription(signalData.answer))
              console.log('✅ RemoteDescription définie (POMPIER)')
              console.log('🔍 État PeerConnection après ANSWER:', {
                signalingState: pc.signalingState,
                connectionState: pc.connectionState,
                iceConnectionState: pc.iceConnectionState
              })
            } else if (signalData.type === 'ice-candidate' && signalData.candidate) {
              console.log('🧊 Candidat ICE reçu (POMPIER)')
              await pc.addIceCandidate(new RTCIceCandidate(signalData.candidate))
              console.log('✅ Candidat ICE ajouté (POMPIER)')
            }
          } else if (message.type === 'user_disconnected') {
            console.log('📱 Utilisateur déconnecté')
            setCallStatus('disconnected')
            alert('L\'utilisateur s\'est déconnecté. L\'appel est terminé.')
            cleanup()
            onClose()
          } else if (message.type === 'user_declined_video') {
            console.log('💬 Utilisateur a choisi le chat uniquement')

            // Fermer la modal vidéo
            cleanup()

            // Informer le pompier
            alert('L\'utilisateur a préféré communiquer par chat.\n\nLe chat va s\'ouvrir automatiquement.')

            // Fermer VideoCallModal
            onClose()

            // Note: Le chat s'ouvrira via le bouton "Ouvrir chat" dans le dashboard
            // car le statut de la session est "en_suivi"
          }
        } catch (error) {
          console.error('❌ Erreur traitement message (POMPIER):', error)
        }
      }

      websocket.onerror = (error) => {
        console.error('❌ Erreur WebSocket:', error)
      }

      websocket.onclose = () => {
        console.log('🔌 WebSocket fermé')
        setCallStatus('disconnected')
      }

    } catch (error) {
      console.error('❌ Erreur initialisation appel:', error)
      alert('Impossible de démarrer l\'appel vidéo. Vérifiez que votre navigateur a accès à la caméra et au microphone.')
      onClose()
    }
  }

  const startCallRecording = async () => {
    try {
      console.log('🎙️ Démarrage enregistrement audio de l\'appel...')

      // Combiner les streams audio (local + remote)
      const audioContext = new AudioContext()
      const destination = audioContext.createMediaStreamDestination()

      // Ajouter l'audio local
      if (localStream) {
        const localAudioTrack = localStream.getAudioTracks()[0]
        if (localAudioTrack) {
          const localSource = audioContext.createMediaStreamSource(new MediaStream([localAudioTrack]))
          localSource.connect(destination)
          console.log('✓ Audio pompier ajouté')
        }
      }

      // Ajouter l'audio distant (victime)
      if (remoteStream) {
        const remoteAudioTrack = remoteStream.getAudioTracks()[0]
        if (remoteAudioTrack) {
          const remoteSource = audioContext.createMediaStreamSource(new MediaStream([remoteAudioTrack]))
          remoteSource.connect(destination)
          console.log('✓ Audio victime ajouté')
        }
      }

      // Créer le MediaRecorder avec le stream combiné
      const recorder = new MediaRecorder(destination.stream, {
        mimeType: 'audio/webm'
      })

      const chunks: Blob[] = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data)
        }
      }

      recorder.onstop = () => {
        setAudioChunks(chunks)
        console.log(`✅ Enregistrement terminé: ${chunks.length} chunks`)
      }

      recorder.start(1000) // Capturer toutes les secondes
      setMediaRecorder(recorder)
      setIsRecordingCall(true)
      console.log('✅ Enregistrement audio de l\'appel démarré')

    } catch (error) {
      console.error('❌ Erreur démarrage enregistrement audio:', error)
    }
  }

  const stopCallRecording = async (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!mediaRecorder) {
        resolve(null)
        return
      }

      console.log('⏹️ Arrêt enregistrement audio...')

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' })
        console.log(`✅ Audio de l'appel: ${(audioBlob.size / 1024 / 1024).toFixed(2)} MB`)
        setIsRecordingCall(false)
        resolve(audioBlob)
      }

      mediaRecorder.stop()
    })
  }

  const uploadCallAudio = async (audioBlob: Blob) => {
    try {
      console.log('📤 Upload audio de l\'appel...')

      const formData = new FormData()
      formData.append('session_id', sessionId.toString())
      formData.append('file', audioBlob, 'call_audio.webm')

      const response = await fetch(
        `https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/call-audio`,
        {
          method: 'POST',
          body: formData
        }
      )

      if (response.ok) {
        console.log('✅ Audio de l\'appel uploadé avec succès')
      } else {
        console.error('❌ Erreur upload audio appel:', await response.text())
      }
    } catch (error) {
      console.error('❌ Erreur upload audio appel:', error)
    }
  }

  const cleanup = () => {
    // ⚠️ DEBUG: Tracer d'où vient l'appel à cleanup
    console.log('🧹 Nettoyage de l\'appel (POMPIER)')
    console.trace('📍 Stack trace cleanup pompier')

    // Arrêter l'enregistrement audio si actif
    if (mediaRecorder && isRecordingCall) {
      mediaRecorder.stop()
      setIsRecordingCall(false)
    }

    // Arrêter les streams
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop())
    }

    // Fermer la connexion peer
    if (peerConnection) {
      peerConnection.close()
    }

    // Fermer le WebSocket
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close()
    }

    setLocalStream(null)
    setRemoteStream(null)
    setPeerConnection(null)
    setWs(null)
    setCallStatus('disconnected')
    callStartTimeRef.current = null
  }

  const toggleAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0]
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled
        setIsAudioEnabled(audioTrack.enabled)
      }
    }
  }

  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled
        setIsVideoEnabled(videoTrack.enabled)
      }
    }
  }

  const toggleSpeaker = () => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = isSpeakerEnabled
      setIsSpeakerEnabled(!isSpeakerEnabled)
    }
  }

  const endCall = () => {
    // Notifier l'utilisateur mobile que le pompier raccroche
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'firefighter_disconnected'
      }))
    }

    cleanup()
    onClose()
  }

  const endSession = async () => {
    // Demander confirmation
    if (!confirm('Voulez-vous vraiment terminer cette session d\'urgence ? Elle sera clôturée définitivement.')) {
      return
    }

    try {
      // 1. Arrêter et uploader l'enregistrement audio de l'appel (si actif)
      if (isRecordingCall && mediaRecorder) {
        console.log('⏹️ Arrêt et upload audio de l\'appel avant clôture...')
        const audioBlob = await stopCallRecording()
        if (audioBlob) {
          await uploadCallAudio(audioBlob)
        }
      }

      // 2. Clôturer la session dans la base de données
      const response = await fetch(`https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          firefighter_id: firefighterId
        })
      })

      if (response.ok) {
        alert('Session terminée avec succès')
        cleanup()
        onClose()
      } else {
        alert('Impossible de clôturer la session')
      }
    } catch (error) {
      console.error('❌ Erreur clôture session:', error)
      alert('Impossible de clôturer la session')
    }
  }

  const blockUserForFakeCall = async () => {
    // Demander confirmation avec raison
    const reason = prompt('⚠️ BLOQUER L\'UTILISATEUR POUR FAUX SIGNALEMENT\n\nÊtes-vous sûr ? Cette action est irréversible.\n\nRaison du blocage (optionnel):')

    if (reason === null) {
      // L'utilisateur a annulé
      return
    }

    try {
      // 1. Récupérer les infos de la session pour obtenir l'user_id
      const sessionResponse = await fetch(`https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/details`)
      if (!sessionResponse.ok) {
        alert('Impossible de récupérer les informations de la session')
        return
      }

      const response = await sessionResponse.json()
      const userId = response.session.user_id

      // 2. Bloquer l'utilisateur
      const blockResponse = await fetch(`https://auxilium-backend.onrender.com/users/${userId}/block`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          blocked_by: firefighterId,
          reason: reason || 'Faux signalement d\'urgence',
          session_id: sessionId
        })
      })

      if (blockResponse.ok) {
        // 3. Notifier l'utilisateur mobile qu'il est bloqué
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'user_blocked',
            reason: 'Faux signalement détecté'
          }))
        }

        // 4. Clôturer la session
        await fetch(`https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/close`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            firefighter_id: firefighterId,
            closed_reason: 'Faux signalement - Utilisateur bloqué'
          })
        })

        alert('✅ Utilisateur bloqué avec succès.\n\nCe compte ne pourra plus accéder à l\'application.')
        cleanup()
        onClose()
      } else {
        const error = await blockResponse.json()
        alert(`Impossible de bloquer l'utilisateur: ${error.detail || 'Erreur inconnue'}`)
      }
    } catch (error) {
      console.error('❌ Erreur blocage utilisateur:', error)
      alert('Impossible de bloquer l\'utilisateur. Vérifiez votre connexion.')
    }
  }

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 bg-black flex">
      {/* Vidéo principale */}
      <div className={`flex-1 relative transition-all duration-300 ${showDetails ? 'mr-96' : ''}`}>
        {/* Header */}
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-b from-black/80 to-transparent p-6 z-10">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-white text-2xl font-bold">Appel d'urgence #{sessionId}</h2>
              <div className="flex items-center gap-2 mt-1">
                <div className={`h-2 w-2 rounded-full ${
                  callStatus === 'connected' ? 'bg-green-500' :
                  callStatus === 'connecting' ? 'bg-yellow-500 animate-pulse' :
                  'bg-red-500'
                }`} />
                <p className="text-white/80 text-sm">
                  {callStatus === 'connected' ? `En ligne - ${formatDuration(callDuration)}` :
                   callStatus === 'connecting' ? 'Connexion en cours...' :
                   'Déconnecté'}
                </p>
              </div>
              {/* Informations utilisateur compactes */}
              {userInfo && (userInfo.full_name || userInfo.age || userInfo.phone_number) && (
                <div className="mt-3 bg-white/10 backdrop-blur-sm rounded-lg px-4 py-2 border border-white/20">
                  <p className="text-white/60 text-xs font-semibold mb-1">Informations de la victime</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {userInfo.full_name && (
                      <div className="flex items-center gap-1">
                        <span className="text-white text-sm">👤</span>
                        <span className="text-white font-medium text-sm">{userInfo.full_name}</span>
                      </div>
                    )}
                    {userInfo.age && (
                      <div className="flex items-center gap-1">
                        <span className="text-white text-sm">🎂</span>
                        <span className="text-white font-medium text-sm">{userInfo.age} ans</span>
                      </div>
                    )}
                    {userInfo.phone_number && (
                      <div className="flex items-center gap-1">
                        <span className="text-white text-sm">📞</span>
                        <span className="text-white font-medium text-sm">{userInfo.phone_number}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bouton toggle détails */}
            <button
              onClick={() => setShowDetails(!showDetails)}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-all backdrop-blur-sm border border-white/20"
            >
              {showDetails ? '→ Masquer détails' : '← Afficher détails'}
            </button>
          </div>
        </div>

      {/* Vidéos */}
      <div className="h-full flex items-center justify-center relative">
        {/* Vidéo distante (principale) */}
        <div className="w-full h-full bg-gray-900 flex items-center justify-center">
          {remoteStream ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-white text-center">
              <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white mx-auto mb-4" />
              <p className="text-xl">En attente de la connexion...</p>
            </div>
          )}
        </div>

        {/* Vidéo locale (petit écran) */}
        <div className="absolute bottom-24 right-6 w-64 h-48 bg-gray-800 rounded-xl overflow-hidden shadow-2xl border-2 border-white/20">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover mirror"
          />
          <div className="absolute bottom-2 left-2 bg-black/60 px-2 py-1 rounded text-white text-xs">
            Vous
          </div>
        </div>
      </div>

      {/* Contrôles */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6">
        <div className="flex items-center justify-center gap-4">
          {/* Micro */}
          <button
            onClick={toggleAudio}
            className={`p-4 rounded-full transition-all ${
              isAudioEnabled
                ? 'bg-gray-700 hover:bg-gray-600 text-white'
                : 'bg-red-600 hover:bg-red-700 text-white'
            }`}
            title={isAudioEnabled ? 'Couper le micro' : 'Activer le micro'}
          >
            {isAudioEnabled ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
          </button>

          {/* Haut-parleur */}
          <button
            onClick={toggleSpeaker}
            className={`p-4 rounded-full transition-all ${
              isSpeakerEnabled
                ? 'bg-gray-700 hover:bg-gray-600 text-white'
                : 'bg-red-600 hover:bg-red-700 text-white'
            }`}
            title={isSpeakerEnabled ? 'Couper le son' : 'Activer le son'}
          >
            {isSpeakerEnabled ? <Volume2 className="h-6 w-6" /> : <VolumeX className="h-6 w-6" />}
          </button>

          {/* Raccrocher l'appel (sans clôturer) */}
          <button
            onClick={endCall}
            className="p-4 rounded-full bg-red-600 hover:bg-red-700 text-white transition-all shadow-lg"
            title="Raccrocher l'appel vidéo (l'urgence reste active pour le chat)"
          >
            <PhoneOff className="h-6 w-6" />
          </button>

          {/* Signaler faux appel */}
          <button
            onClick={blockUserForFakeCall}
            className="p-4 rounded-full bg-orange-600 hover:bg-orange-700 text-white transition-all shadow-lg"
            title="⚠️ Bloquer l'utilisateur pour faux signalement"
          >
            <AlertTriangle className="h-6 w-6" />
          </button>

          {/* Terminer définitivement la session */}
          <button
            onClick={endSession}
            className="p-4 rounded-full bg-green-600 hover:bg-green-700 text-white transition-all shadow-lg"
            title="✅ Clôturer définitivement l'urgence (terminée)"
          >
            <CheckCircle className="h-6 w-6" />
          </button>
        </div>
      </div>
      </div>

      {/* Panneau latéral des détails */}
      {showDetails && (
        <div className="w-96 bg-gray-900 border-l border-gray-700 overflow-y-auto">
          <div className="p-6 space-y-6">
            <h3 className="text-white text-xl font-bold">Détails de l'urgence</h3>

            {sessionDetails ? (
              <>
                {/* Adresse */}
                {sessionDetails.address && (
                  <div className="bg-gray-800 rounded-lg p-4">
                    <p className="text-gray-400 text-xs font-semibold mb-2">📍 ADRESSE</p>
                    <p className="text-white">{sessionDetails.address}</p>
                    {sessionDetails.location_lat && sessionDetails.location_lng && (
                      <p className="text-gray-500 text-xs mt-1">
                        {sessionDetails.location_lat.toFixed(6)}, {sessionDetails.location_lng.toFixed(6)}
                      </p>
                    )}
                  </div>
                )}

                {/* Analyse IA */}
                {sessionDetails.ia_result && sessionDetails.ia_result.result && (
                  <div className="bg-gray-800 rounded-lg p-4">
                    <p className="text-gray-400 text-xs font-semibold mb-3">🤖 ANALYSE IA</p>
                    {(sessionDetails.ia_result.result.raisonnement || sessionDetails.ia_result.result.reasoning) && (
                      <p className="text-white text-sm leading-relaxed">
                        {sessionDetails.ia_result.result.raisonnement || sessionDetails.ia_result.result.reasoning}
                      </p>
                    )}
                  </div>
                )}

                {/* Transcription audio */}
                {sessionDetails.transcript && (
                  <div className="bg-gray-800 rounded-lg p-4">
                    <p className="text-gray-400 text-xs font-semibold mb-2">🎤 TRANSCRIPTION AUDIO</p>
                    <p className="text-white text-sm italic">&quot;{sessionDetails.transcript}&quot;</p>
                  </div>
                )}

                {/* Statut */}
                <div className="bg-gray-800 rounded-lg p-4">
                  <p className="text-gray-400 text-xs font-semibold mb-2">ℹ️ STATUT</p>
                  <div className="space-y-1 text-sm">
                    <div>
                      <span className="text-gray-400">ID Session: </span>
                      <span className="text-white font-mono">#{sessionDetails.id}</span>
                    </div>
                    <div>
                      <span className="text-gray-400">Statut: </span>
                      <span className={`font-medium ${
                        sessionDetails.status === 'en_cours_appel' ? 'text-green-400' :
                        sessionDetails.status === 'en_attente' ? 'text-yellow-400' :
                        'text-gray-400'
                      }`}>{sessionDetails.status}</span>
                    </div>
                    {sessionDetails.created_at && (
                      <div>
                        <span className="text-gray-400">Créé: </span>
                        <span className="text-white">{new Date(sessionDetails.created_at).toLocaleString('fr-FR')}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Médias */}
                {(sessionDetails.photo_url || sessionDetails.audio_url) && (
                  <div className="bg-gray-800 rounded-lg p-4">
                    <p className="text-gray-400 text-xs font-semibold mb-3">📎 MÉDIAS</p>
                    <div className="space-y-2">
                      {sessionDetails.photo_url && (
                        <a
                          href={sessionDetails.photo_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded transition-colors"
                        >
                          🖼️ Voir la photo
                        </a>
                      )}
                      {sessionDetails.audio_url && (
                        <a
                          href={sessionDetails.audio_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded transition-colors"
                        >
                          🎵 Écouter l'audio
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
              </div>
            )}
          </div>
        </div>
      )}

      <style jsx>{`
        .mirror {
          transform: scaleX(-1);
        }
      `}</style>
    </div>
  )
}
