import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  StatusBar,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RTCView, RTCPeerConnection, RTCSessionDescription, RTCIceCandidate, mediaDevices } from 'react-native-webrtc';
import { websocketService, WebSocketMessage } from '../services/websocketService';
import { networkService } from '../services/networkService';
import { Ionicons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

interface VideoCallScreenProps {
  route: any;
  navigation: any;
}

const VideoCallScreen: React.FC<VideoCallScreenProps> = ({ route, navigation }) => {
  const { sessionId, userId } = route.params;

  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [callStatus, setCallStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [callDuration, setCallDuration] = useState(0);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user'); // 'user' = avant, 'environment' = arrière
  const [isInitializing, setIsInitializing] = useState(true);
  const [networkQuality, setNetworkQuality] = useState<'good' | 'medium' | 'poor' | null>(null);
  const userEndedCall = useRef(false); // Flag pour savoir si c'est l'utilisateur qui a coupé

  const callStartTimeRef = useRef<number | null>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const networkQualityIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pendingWebRTCSignals = useRef<WebSocketMessage[]>([]);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null); // Ref synchrone pour éviter race conditions
  const hasProcessedOffer = useRef(false); // Flag pour éviter de traiter plusieurs OFFERS

  // Configuration ICE servers (STUN)
  const iceServers = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  };

  useEffect(() => {
    initializeCall();

    return () => {
      cleanup();
    };
  }, []);

  // Timer pour la durée d'appel
  useEffect(() => {
    if (callStatus === 'connected' && !callStartTimeRef.current) {
      callStartTimeRef.current = Date.now();
    }

    // Clear any existing interval first to prevent multiple intervals
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }

    if (callStatus === 'connected') {
      durationIntervalRef.current = setInterval(() => {
        if (callStartTimeRef.current) {
          const duration = Math.floor((Date.now() - callStartTimeRef.current) / 1000);
          setCallDuration(duration);
        }
      }, 1000);
    }

    return () => {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
    };
  }, [callStatus]);

  // Monitoring de la qualité réseau
  useEffect(() => {
    if (callStatus === 'connected' && peerConnectionRef.current) {
      // Checker la qualité toutes les 3 secondes
      networkQualityIntervalRef.current = setInterval(async () => {
        try {
          const pc = peerConnectionRef.current;
          if (!pc) return;

          const stats = await pc.getStats();
          let packetsLost = 0;
          let packetsReceived = 0;
          let jitter = 0;

          stats.forEach((report: any) => {
            if (report.type === 'inbound-rtp' && report.mediaType === 'video') {
              packetsLost = report.packetsLost || 0;
              packetsReceived = report.packetsReceived || 0;
              jitter = report.jitter || 0;
            }
          });

          // Calculer le taux de perte de paquets
          const totalPackets = packetsLost + packetsReceived;
          const lossRate = totalPackets > 0 ? (packetsLost / totalPackets) * 100 : 0;

          // Déterminer la qualité
          let quality: 'good' | 'medium' | 'poor' = 'good';
          if (lossRate > 5 || jitter > 50) {
            quality = 'poor';
          } else if (lossRate > 2 || jitter > 30) {
            quality = 'medium';
          }

          setNetworkQuality(quality);

          if (quality === 'poor') {
            console.log(`⚠️ Qualité réseau dégradée: ${lossRate.toFixed(1)}% perte, jitter: ${jitter.toFixed(1)}ms`);
          }
        } catch (error) {
          console.error('Erreur monitoring qualité réseau:', error);
        }
      }, 3000);
    }

    return () => {
      if (networkQualityIntervalRef.current) {
        clearInterval(networkQualityIntervalRef.current);
        networkQualityIntervalRef.current = null;
      }
    };
  }, [callStatus]);

  const initializeCall = async () => {
    try {
      setIsInitializing(true);
      console.log('🎥 Initialisation de l\'appel vidéo...');
      console.log('📝 SessionId:', sessionId, 'UserId:', userId);

      // 0. Vérifier que la session existe et est active
      console.log('🔍 Vérification du statut de la session...');
      try {
        const response = await networkService.fetchWithTimeout(
          `https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/details`,
          undefined,
          15000 // 15 secondes de timeout
        );

        if (!response.ok) {
          throw new Error(`Session non trouvée (${response.status})`);
        }

        const data = await response.json();
        const sessionStatus = data.session.status;

        console.log('📊 Statut session:', sessionStatus);

        if (sessionStatus === 'cloture') {
          console.log('⚠️ Session déjà clôturée');
          Alert.alert(
            'Appel terminé',
            'Cette urgence a déjà été clôturée par les secours.',
            [{
              text: 'OK',
              onPress: () => {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'Main' as never }],
                });
              }
            }]
          );
          return;
        }

        if (sessionStatus !== 'en_appel' && sessionStatus !== 'en_suivi') {
          console.log('⚠️ Session dans un état invalide:', sessionStatus);
          Alert.alert(
            'Appel non disponible',
            'Cette urgence n\'est plus disponible.',
            [{
              text: 'OK',
              onPress: () => {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'Main' as never }],
                });
              }
            }]
          );
          return;
        }

        console.log('✅ Session valide, poursuite de l\'initialisation');
      } catch (error) {
        console.error('❌ Erreur vérification session:', error);
        Alert.alert(
          'Erreur',
          'Impossible de vérifier l\'état de l\'urgence. Veuillez réessayer.',
          [{
            text: 'OK',
            onPress: () => {
              navigation.reset({
                index: 0,
                routes: [{ name: 'Main' as never }],
              });
            }
          }]
        );
        return;
      }

      // 1. Connecter au WebSocket
      console.log('🔌 Connexion au WebSocket...');
      await websocketService.connectUser(sessionId, userId);
      console.log('✅ WebSocket connecté');

      // 2. Obtenir les médias locaux
      console.log('📹 Demande d\'accès caméra/micro...');
      const stream = await mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: facingMode,
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      console.log('✅ Stream obtenu:', stream.getTracks().map((t: any) => `${t.kind} (${t.enabled ? 'enabled' : 'disabled'})`).join(', '));
      setLocalStream(stream);
      console.log('✅ Stream local sauvegardé dans state');

      // 3. Créer la connexion WebRTC
      console.log('🔗 Création PeerConnection avec ICE servers...');
      const pc = new RTCPeerConnection(iceServers);

      console.log('💾 Sauvegarde PeerConnection dans state ET ref...');
      setPeerConnection(pc);
      peerConnectionRef.current = pc; // Ref synchrone pour les handlers

      // Ajouter les tracks locaux
      console.log('➕ Ajout des tracks locaux à la PeerConnection...');
      stream.getTracks().forEach((track: any) => {
        console.log(`  - Ajout track ${track.kind}: ${track.id}`);
        pc.addTrack(track, stream);
      });

      console.log('✅ PeerConnection créée et tracks ajoutés');

      // 4. Gérer le stream distant
      pc.ontrack = (event: any) => {
        console.log('📹 Track distant reçu:', event.track.kind);
        if (event.streams && event.streams[0]) {
          console.log('📺 Stream distant complet reçu');
          setRemoteStream(event.streams[0]);
          setCallStatus('connected');
        }
      };

      // 5. Gérer les candidats ICE
      pc.onicecandidate = (event: any) => {
        if (event.candidate) {
          console.log('🧊 Envoi candidat ICE au pompier');
          websocketService.sendIceCandidate(sessionId, event.candidate);
        } else {
          console.log('✅ Tous les candidats ICE ont été envoyés');
        }
      };

      // Gérer l'état de connexion
      pc.onconnectionstatechange = () => {
        console.log('🔌 État connexion:', pc.connectionState);
        if (pc.connectionState === 'connected') {
          console.log('🎉 CONNEXION ÉTABLIE !');
          setCallStatus('connected');
        } else if (pc.connectionState === 'disconnected') {
          console.log('❌ Connexion perdue');
          setCallStatus('disconnected');

          // Ne pas afficher d'Alert si c'est l'utilisateur qui a coupé
          if (!userEndedCall.current) {
            Alert.alert(
              'Connexion interrompue',
              'La connexion avec les secours a été interrompue.',
              [{
                text: 'OK',
                onPress: () => {
                  cleanup();
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'Main' as never }],
                  });
                }
              }]
            );
          }
        } else if (pc.connectionState === 'failed') {
          console.log('❌ Échec de connexion');
          setCallStatus('disconnected');

          // Ne pas afficher d'Alert si c'est l'utilisateur qui a coupé
          if (!userEndedCall.current) {
            Alert.alert(
              'Problème de connexion',
              'Impossible de maintenir la connexion avec les secours. Vérifiez votre connexion.',
              [{
                text: 'OK',
                onPress: () => {
                  cleanup();
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'Main' as never }],
                  });
                }
              }]
            );
          }
        }
      };

      // Gérer les changements d'état ICE
      pc.oniceconnectionstatechange = () => {
        console.log('🧊 État ICE:', pc.iceConnectionState);
      };

      // 6. Écouter les messages WebSocket
      console.log('👂 Enregistrement des listeners WebSocket...');
      websocketService.on('firefighter_joined', handleFirefighterJoined);
      websocketService.on('webrtc_signal', handleWebRTCSignal);
      websocketService.on('firefighter_disconnected', handleFirefighterDisconnected);
      websocketService.on('session_closed', handleSessionClosed);
      websocketService.on('user_blocked', handleUserBlocked);

      // 7. Traiter les signaux WebRTC qui sont arrivés pendant l'initialisation
      console.log('📦 Vérification des signaux en attente...');
      await processPendingSignals(pc);

      console.log('✅ ✅ ✅ Appel initialisé et prêt à recevoir les signaux WebRTC');
      setIsInitializing(false);
    } catch (error) {
      console.error('❌ Erreur initialisation appel:', error);
      setIsInitializing(false);
      Alert.alert(
        'Caméra/micro requis',
        'Autoriser dans Paramètres > Auxilium',
        [
          { text: 'Annuler', style: 'cancel', onPress: () => navigation.navigate('emergency') },
          { text: 'Ouvrir les paramètres', onPress: () => navigation.navigate('emergency') }
        ]
      );
    }
  };

  const handleFirefighterJoined = async (message: WebSocketMessage) => {
    console.log('👨‍🚒 Pompier rejoint l\'appel');
    Alert.alert('Pompier connecté', 'Un pompier a pris votre appel en charge. Connexion en cours...');

    // Le pompier est l'initiateur : il va créer et envoyer l'OFFER
    // Le mobile attend juste de recevoir l'OFFER pour créer l'ANSWER
    // Pas besoin de créer d'OFFER ici
    console.log('⏳ En attente de l\'OFFER du pompier...');
  };

  const handleWebRTCSignal = async (message: WebSocketMessage) => {
    console.log('📩 Signal WebRTC reçu:', message.signal_type);

    // Utiliser la ref au lieu du state pour éviter les race conditions
    const pc = peerConnectionRef.current;

    if (!pc) {
      console.warn('⏳ PeerConnection pas encore prête, mise en buffer du signal');
      pendingWebRTCSignals.current.push(message);
      console.log(`   Buffer contient maintenant ${pendingWebRTCSignals.current.length} signal(s)`);
      return;
    }

    try {
      const signalData = message.data;

      if (signalData.type === 'answer' && signalData.answer) {
        console.log('📥 Answer reçue');
        await pc.setRemoteDescription(new RTCSessionDescription(signalData.answer));
      } else if (signalData.type === 'offer' && signalData.offer) {
        // Vérifier si on a déjà traité une OFFER
        if (hasProcessedOffer.current) {
          console.warn('⚠️ OFFER déjà traitée, ignorée (évite la double négociation)');
          return;
        }

        console.log('📥 Offer reçue du pompier');
        hasProcessedOffer.current = true; // Marquer comme traitée

        await pc.setRemoteDescription(new RTCSessionDescription(signalData.offer));

        // Créer et envoyer l'answer
        console.log('🔄 Création de l\'answer...');
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        websocketService.sendAnswer(sessionId, answer);
        console.log('✅ Answer envoyée au pompier');
      } else if (signalData.type === 'ice-candidate' && signalData.candidate) {
        console.log('🧊 Candidat ICE reçu');
        await pc.addIceCandidate(new RTCIceCandidate(signalData.candidate));
      }
    } catch (error) {
      console.error('❌ Erreur traitement signal:', error);
    }
  };

  const processPendingSignals = async (pc: RTCPeerConnection) => {
    const count = pendingWebRTCSignals.current.length;

    if (count === 0) {
      console.log('📦 Aucun signal en attente à traiter');
      return;
    }

    console.log(`📦 📦 📦 Traitement de ${count} signal(s) en attente...`);

    for (let i = 0; i < pendingWebRTCSignals.current.length; i++) {
      const message = pendingWebRTCSignals.current[i];

      try {
        console.log(`  [${i+1}/${count}] Type de signal:`, message.signal_type);
        const signalData = message.data;

        if (signalData.type === 'offer' && signalData.offer) {
          // Vérifier si on a déjà traité une OFFER
          if (hasProcessedOffer.current) {
            console.warn('  ⚠️ OFFER en buffer ignorée (déjà traitée)');
            continue;
          }

          console.log('  📥 Traitement OFFER en attente');
          hasProcessedOffer.current = true;

          console.log('  🔧 setRemoteDescription...');
          await pc.setRemoteDescription(new RTCSessionDescription(signalData.offer));
          console.log('  ✅ RemoteDescription définie');

          // Créer et envoyer l'answer
          console.log('  🔄 Création de l\'answer...');
          const answer = await pc.createAnswer();
          console.log('  📝 Answer créée');

          console.log('  🔧 setLocalDescription...');
          await pc.setLocalDescription(answer);
          console.log('  ✅ LocalDescription définie');

          console.log('  📤 Envoi answer via WebSocket...');
          const sent = websocketService.sendAnswer(sessionId, answer);
          console.log('  ✅ Answer envoyée:', sent);
        } else if (signalData.type === 'ice-candidate' && signalData.candidate) {
          console.log('  🧊 Traitement candidat ICE en attente');
          await pc.addIceCandidate(new RTCIceCandidate(signalData.candidate));
          console.log('  ✅ Candidat ICE ajouté');
        }
      } catch (error) {
        console.error(`  ❌ Erreur traitement signal ${i+1}:`, error);
      }
    }

    console.log('✅ Tous les signaux en attente ont été traités');
    pendingWebRTCSignals.current = [];
  };

  const handleFirefighterDisconnected = () => {
    // Si l'utilisateur a lui-même coupé, ne pas afficher d'alerte
    if (userEndedCall.current) {
      console.log('⏭️ Utilisateur a déjà coupé, ignoré');
      return;
    }

    console.log('👨‍🚒 Pompier déconnecté');
    setCallStatus('disconnected');
    Alert.alert(
      'Appel terminé',
      'Le pompier a raccroché. Vous pouvez continuer la conversation par chat.',
      [{
        text: 'Ouvrir le chat',
        onPress: () => {
          cleanup();
          // Naviguer vers le chat au lieu de retourner à Main
          navigation.replace('EmergencyChat', {
            sessionId: sessionId,
            userId: userId,
          });
        }
      }]
    );
  };

  const handleSessionClosed = () => {
    // Si l'utilisateur a lui-même coupé, ne pas afficher d'alerte
    if (userEndedCall.current) {
      console.log('⏭️ Utilisateur a déjà coupé, ignoré');
      return;
    }

    console.log('✅ Session clôturée par les secours');
    setCallStatus('disconnected');
    Alert.alert(
      'Session terminée',
      'Les secours ont terminé cette intervention. Merci d\'avoir utilisé cette page.',
      [{
        text: 'OK',
        onPress: () => {
          cleanup();
          navigation.reset({
            index: 0,
            routes: [{ name: 'Main' as never }],
          });
        }
      }]
    );
  };

  const handleUserBlocked = (message: WebSocketMessage) => {
    console.log('🚫 Utilisateur bloqué:', message);
    setCallStatus('disconnected');
    cleanup();

    // Afficher le message de blocage et rediriger vers l'écran de login
    Alert.alert(
      'Compte bloqué',
      'Votre compte a été bloqué pour faux signalement d\'urgence.\n\nVous ne pouvez plus utiliser cette application.\n\nSi vous pensez qu\'il s\'agit d\'une erreur, veuillez contacter les services d\'urgence.',
      [
        {
          text: 'OK',
          onPress: () => {
            // Déconnecter l'utilisateur et revenir au login
            navigation.reset({
              index: 0,
              routes: [{ name: 'Login' as never }],
            });
          }
        }
      ],
      { cancelable: false }
    );
  };

  const cleanup = () => {
    // ⚠️ DEBUG: Tracer d'où vient l'appel à cleanup
    console.log('🧹 Nettoyage de l\'appel');
    console.log('📍 Stack trace:', new Error().stack);

    // Arrêter les streams proprement
    if (localStream) {
      localStream.getTracks().forEach((track: any) => {
        if (track.readyState !== 'ended') {
          track.stop();
        }
      });
    }

    // Fermer la connexion peer
    if (peerConnection) {
      peerConnection.close();
    }

    // Déconnecter le WebSocket
    websocketService.disconnect();

    setLocalStream(null);
    setRemoteStream(null);
    setPeerConnection(null);
    peerConnectionRef.current = null; // Nettoyer la ref aussi
    hasProcessedOffer.current = false; // Reset le flag
    setCallStatus('disconnected');
    callStartTimeRef.current = null;

    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }

    if (networkQualityIntervalRef.current) {
      clearInterval(networkQualityIntervalRef.current);
      networkQualityIntervalRef.current = null;
    }
  };

  const toggleAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioEnabled(audioTrack.enabled);
      }
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoEnabled(videoTrack.enabled);
      }
    }
  };

  const switchCamera = async () => {
    try {
      console.log('🔄 Changement de caméra...');
      const newFacingMode = facingMode === 'user' ? 'environment' : 'user';

      // Arrêter les anciens tracks vidéo
      if (localStream) {
        localStream.getVideoTracks().forEach((track: any) => track.stop());
      }

      // Obtenir le nouveau stream avec la nouvelle caméra
      const newStream = await mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: newFacingMode,
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Remplacer le track vidéo dans la PeerConnection
      if (peerConnection) {
        const sender = peerConnection.getSenders().find((s: any) => s.track?.kind === 'video');
        if (sender) {
          const newVideoTrack = newStream.getVideoTracks()[0];
          await sender.replaceTrack(newVideoTrack);
          console.log('✅ Track vidéo remplacé dans PeerConnection');
        }
      }

      // Mettre à jour le stream local
      setLocalStream(newStream);
      setFacingMode(newFacingMode);
      console.log(`✅ Caméra changée vers: ${newFacingMode === 'user' ? 'Avant' : 'Arrière'}`);
    } catch (error) {
      console.error('❌ Erreur changement caméra:', error);
      Alert.alert(
        'Changement de caméra impossible',
        'Impossible de basculer vers l\'autre caméra. Vérifiez que votre appareil dispose bien de deux caméras.'
      );
    }
  };

  const endCall = async () => {
    // Marquer que c'est l'utilisateur qui coupe
    userEndedCall.current = true;

    // Notifier le pompier via WebSocket que l'utilisateur raccroche
    try {
      websocketService.send({
        type: 'user_disconnected',
        session_id: sessionId
      });
      console.log('📤 Notification de déconnexion envoyée au pompier');
    } catch (error) {
      console.error('❌ Erreur envoi notification:', error);
    }

    // Fermer la session côté backend
    try {
      await fetch(`https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          closed_by: 'user',
          reason: 'User ended call'
        }),
      });
      console.log('✅ Session fermée côté backend');
    } catch (error) {
      console.error('❌ Erreur fermeture session:', error);
    }

    cleanup();
    navigation.replace('Main');
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {/* Avatar pompier */}
          <View style={styles.firefighterAvatar}>
            <Ionicons name="people" size={24} color="#FFFFFF" />
          </View>
          <View>
            <Text style={styles.headerTitle}>Appel avec les secours</Text>
            <View style={styles.statusContainer}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      callStatus === 'connected' ? '#4CAF50' :
                      callStatus === 'connecting' ? '#FF9800' : '#F44336',
                  },
                ]}
              />
              <Text style={styles.statusText}>
                {callStatus === 'connected' ? `En ligne - ${formatDuration(callDuration)}` :
                 callStatus === 'connecting' ? 'Connexion en cours...' :
                 'Déconnecté'}
              </Text>
            </View>
            {/* Indicateur de qualité réseau */}
            {callStatus === 'connected' && networkQuality && (
              <View style={styles.networkQualityContainer}>
                <View
                  style={[
                    styles.networkQualityDot,
                    {
                      backgroundColor:
                        networkQuality === 'good' ? '#4CAF50' :
                        networkQuality === 'medium' ? '#FF9800' : '#F44336',
                    },
                  ]}
                />
                <Text style={styles.networkQualityText}>
                  {networkQuality === 'good' ? 'Excellente' :
                   networkQuality === 'medium' ? 'Moyenne' : 'Faible'}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Vidéos */}
      <View style={styles.videoContainer}>
        {/* Vidéo locale EN PLEIN ÉCRAN (comme un appareil photo) */}
        {localStream ? (
          <>
            <RTCView
              streamURL={localStream.toURL()}
              style={styles.localVideoFullScreen}
              objectFit="cover"
              mirror={facingMode === 'user'} // Effet miroir seulement pour caméra avant
            />

            {/* Bouton changement de caméra */}
            <TouchableOpacity
              onPress={switchCamera}
              style={styles.switchCameraButton}
            >
              <Ionicons name="camera-reverse" size={32} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Indicateur caméra active */}
            <View style={styles.cameraIndicator}>
              <Ionicons
                name={facingMode === 'user' ? 'person' : 'camera'}
                size={16}
                color="#FFFFFF"
              />
              <Text style={styles.cameraIndicatorText}>
                {facingMode === 'user' ? 'Caméra avant' : 'Caméra arrière'}
              </Text>
            </View>
          </>
        ) : (
          <View style={styles.waitingContainer}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.waitingText}>Initialisation caméra...</Text>
          </View>
        )}

        {/* Audio du pompier (invisible, juste pour l'entendre) */}
        {remoteStream && (
          <RTCView
            streamURL={remoteStream.toURL()}
            style={styles.hiddenRemoteAudio}
            objectFit="cover"
          />
        )}
      </View>

      {/* Contrôles */}
      <View style={styles.controls}>
        {/* Micro */}
        <View style={styles.controlGroup}>
          <TouchableOpacity
            onPress={toggleAudio}
            style={[styles.controlButton, !isAudioEnabled && styles.controlButtonOff]}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isAudioEnabled ? 'mic' : 'mic-off'}
              size={28}
              color="#FFFFFF"
            />
          </TouchableOpacity>
          <Text style={styles.controlLabel}>
            {isAudioEnabled ? 'Micro' : 'Muet'}
          </Text>
        </View>

        {/* Raccrocher */}
        <View style={styles.controlGroup}>
          <TouchableOpacity onPress={endCall} style={styles.endCallButton} activeOpacity={0.8}>
            <Ionicons name="call" size={32} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.endCallLabel}>Raccrocher</Text>
        </View>

        {/* Caméra */}
        <View style={styles.controlGroup}>
          <TouchableOpacity
            onPress={toggleVideo}
            style={[styles.controlButton, !isVideoEnabled && styles.controlButtonOff]}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isVideoEnabled ? 'videocam' : 'videocam-off'}
              size={28}
              color="#FFFFFF"
            />
          </TouchableOpacity>
          <Text style={styles.controlLabel}>
            {isVideoEnabled ? 'Vidéo' : 'Arrêtée'}
          </Text>
        </View>
      </View>

      {/* Loading overlay during initialization */}
      {isInitializing && (
        <View style={styles.initializingOverlay}>
          <View style={styles.initializingContent}>
            <ActivityIndicator size="large" color="#2196F3" />
            <Text style={styles.initializingText}>Initialisation de l'appel...</Text>
            <Text style={styles.initializingSubtext}>Connexion aux secours</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  firefighterAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 5,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  networkQualityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  networkQualityDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  networkQualityText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    fontWeight: '500',
  },
  videoContainer: {
    flex: 1,
    position: 'relative',
  },
  localVideoFullScreen: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  waitingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
  },
  waitingText: {
    fontSize: 18,
    color: '#FFFFFF',
    marginTop: 20,
  },
  switchCameraButton: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  cameraIndicator: {
    position: 'absolute',
    top: 20,
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  cameraIndicatorText: {
    color: '#FFFFFF',
    fontSize: 12,
    marginLeft: 6,
    fontWeight: '600',
  },
  hiddenRemoteAudio: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    paddingVertical: 30,
    paddingHorizontal: 40,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
  },
  controlGroup: {
    alignItems: 'center',
  },
  controlButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  controlButtonOff: {
    backgroundColor: '#E63946',
  },
  controlLabel: {
    color: '#FFFFFF',
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
  },
  endCallButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E63946',
    justifyContent: 'center',
    alignItems: 'center',
    transform: [{ rotate: '135deg' }],
    shadowColor: '#E63946',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
  },
  endCallLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    marginTop: 8,
    fontWeight: '700',
  },
  initializingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  initializingContent: {
    backgroundColor: '#FFFFFF',
    padding: 32,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  initializingText: {
    marginTop: 16,
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  initializingSubtext: {
    marginTop: 8,
    fontSize: 14,
    color: '#666',
  },
});

export default VideoCallScreen;
