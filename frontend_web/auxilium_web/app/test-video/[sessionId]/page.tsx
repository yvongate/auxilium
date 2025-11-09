"use client"

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'

export default function TestVideoPage() {
  const params = useParams()
  const sessionId = parseInt(params.sessionId as string)

  const [ws, setWs] = useState<WebSocket | null>(null)
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState('Initialisation...')

  const localVideoRef = useRef<HTMLVideoElement>(null)
  const remoteVideoRef = useRef<HTMLVideoElement>(null)
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null)

  const iceServers = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ]
  }

  useEffect(() => {
    initializeCall()

    return () => {
      cleanup()
    }
  }, [])

  // Assigner le stream distant quand disponible
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream
    }
  }, [remoteStream])

  const initializeCall = async () => {
    try {
      setStatus('Demande accès caméra/micro...')

      // 1. Obtenir le stream local
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true }
      })

      setLocalStream(stream)
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream
      }

      setStatus('Création de la connexion WebRTC...')

      // 2. Créer PeerConnection
      const pc = new RTCPeerConnection(iceServers)
      setPeerConnection(pc)
      peerConnectionRef.current = pc

      // Ajouter les tracks
      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream)
      })

      // Gérer le stream distant
      pc.ontrack = (event) => {
        console.log('Track reçu:', event.track.kind)
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0])
          setStatus('Connecté !')
        }
      }

      // Gérer les candidats ICE
      pc.onicecandidate = (event) => {
        if (event.candidate && ws) {
          ws.send(JSON.stringify({
            type: 'ice-candidate',
            candidate: event.candidate,
            session_id: sessionId
          }))
        }
      }

      pc.onconnectionstatechange = () => {
        console.log('État connexion:', pc.connectionState)
        if (pc.connectionState === 'connected') {
          setStatus('Connecté !')
        }
      }

      setStatus('Connexion au serveur...')

      // 3. Connecter au WebSocket (utilisateur ID fictif = 999)
      const websocket = new WebSocket(`ws://localhost:8002/ws/user/${sessionId}/999`)
      setWs(websocket)

      websocket.onopen = () => {
        setStatus('En attente du pompier...')
        console.log('WebSocket connecté')
      }

      websocket.onmessage = async (event) => {
        try {
          const message = JSON.parse(event.data)
          console.log('Message reçu:', message.type)

          if (message.type === 'webrtc_signal') {
            const signalData = message.data

            if (signalData.type === 'offer' && signalData.offer) {
              console.log('OFFER reçue du pompier')
              await pc.setRemoteDescription(new RTCSessionDescription(signalData.offer))

              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)

              websocket.send(JSON.stringify({
                type: 'answer',
                answer: answer,
                session_id: sessionId
              }))

              console.log('ANSWER envoyée')
            } else if (signalData.type === 'ice-candidate' && signalData.candidate) {
              await pc.addIceCandidate(new RTCIceCandidate(signalData.candidate))
            }
          } else if (message.type === 'firefighter_joined') {
            setStatus('Pompier connecté ! En attente de l\'appel...')
          }
        } catch (error) {
          console.error('Erreur traitement message:', error)
        }
      }

      websocket.onerror = (error) => {
        console.error('Erreur WebSocket:', error)
        setStatus('Erreur de connexion')
      }

    } catch (error) {
      console.error('Erreur:', error)
      setStatus('Erreur : ' + (error as Error).message)
    }
  }

  const cleanup = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop())
    }
    if (peerConnection) {
      peerConnection.close()
    }
    if (ws) {
      ws.close()
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <div className="bg-blue-600 p-4">
        <h1 className="text-2xl font-bold">🧪 TEST VIDÉO - Simulation Utilisateur Mobile</h1>
        <p className="text-sm mt-1">Session #{sessionId}</p>
        <div className="mt-2 flex items-center gap-2">
          <div className={`h-3 w-3 rounded-full ${
            status.includes('Connecté') ? 'bg-green-500' :
            status.includes('Erreur') ? 'bg-red-500' :
            'bg-yellow-500 animate-pulse'
          }`} />
          <span>{status}</span>
        </div>
      </div>

      {/* Instructions */}
      <div className="p-6 bg-gray-900 border-b border-gray-700">
        <h2 className="text-lg font-bold mb-2">📋 Instructions :</h2>
        <ol className="list-decimal list-inside space-y-1 text-sm">
          <li>Cette page simule un utilisateur mobile en appel</li>
          <li>Ouvrez le dashboard pompier dans un autre onglet/navigateur</li>
          <li>Cliquez sur "Prendre en charge" pour la session #{sessionId}</li>
          <li>L'appel vidéo devrait s'établir automatiquement</li>
        </ol>
      </div>

      {/* Vidéos */}
      <div className="flex h-[calc(100vh-200px)]">
        {/* Vidéo distante (pompier) */}
        <div className="flex-1 bg-gray-900 flex items-center justify-center p-4">
          <div className="w-full h-full relative">
            <h3 className="absolute top-2 left-2 bg-black/60 px-3 py-1 rounded">
              📹 Pompier
            </h3>
            {remoteStream ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-800">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4" />
                  <p>En attente du pompier...</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Vidéo locale (vous) */}
        <div className="w-1/3 bg-gray-800 flex items-center justify-center p-4">
          <div className="w-full h-full relative">
            <h3 className="absolute top-2 left-2 bg-black/60 px-3 py-1 rounded">
              📹 Vous (Utilisateur Mobile)
            </h3>
            {localStream ? (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-contain bg-black transform scale-x-[-1]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gray-700">
                <p>Chargement...</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
