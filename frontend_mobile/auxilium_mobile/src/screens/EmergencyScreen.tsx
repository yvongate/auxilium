import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  StatusBar,
  Dimensions,
  Animated,
  Vibration,
  Image,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { emergencyService, EmergencyData, useEmergencyAudioRecorder } from '../services/emergencyService';
import { websocketService, WebSocketMessage } from '../services/websocketService';
import { useAuth } from '../contexts/AuthContext';
import { networkService } from '../services/networkService';

const { width, height } = Dimensions.get('window');

interface EmergencyScreenProps {
  navigation: any;
}

const EmergencyScreen: React.FC<EmergencyScreenProps> = ({ navigation }) => {
  const { user } = useAuth(); // Récupérer l'utilisateur depuis le contexte
  const [flowStep, setFlowStep] = useState<'idle' | 'photo_preview' | 'recording_audio' | 'submitting' | 'waiting_call'>('idle');
  const [location, setLocation] = useState<any>(null);
  const [pulseAnim] = useState(new Animated.Value(1));
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [maxRecordingTime] = useState(30); // 30 secondes max
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [waitingForCall, setWaitingForCall] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [audioTimer, setAudioTimer] = useState<NodeJS.Timeout | null>(null);

  // Compatibility: keep isEmergencyActive for backwards compatibility
  const isEmergencyActive = flowStep !== 'idle' && flowStep !== 'waiting_call';

  // Hook pour l'enregistrement audio
  const { 
    audioRecorder, 
    recorderState, 
    initializeAudio, 
    startRecording, 
    stopRecording 
  } = useEmergencyAudioRecorder();

  // Vérifier que l'utilisateur est bien connecté
  useEffect(() => {
    if (!user) {
      Alert.alert(
        'Non connecté',
        'Vous devez vous inscrire pour signaler une urgence',
        [{ text: 'OK', onPress: () => navigation.navigate('Onboarding') }]
      );
    }
  }, [user, navigation]);

  // Animation de pulsation pour le bouton d'urgence
  useEffect(() => {
    if (isEmergencyActive) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.1, duration: 500, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [isEmergencyActive, pulseAnim]);

  // Timer pour l'enregistrement audio
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (recorderState.isRecording) {
      interval = setInterval(() => {
        setRecordingTime(prev => {
          if (prev >= maxRecordingTime) {
            stopRecording();
            return maxRecordingTime;
          }
          return prev + 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [recorderState.isRecording, maxRecordingTime]);

  // Initialiser l'audio au démarrage et réinitialiser les états
  useEffect(() => {
    // Réinitialiser tous les états au démarrage
    setPhotoUri(null);
    setAudioUri(null);
    setAiResult(null);
    setRecordingTime(0);
    setIsAnalyzing(false);

    // Initialiser l'audio
    initializeAudio();
  }, []);

  // Surveiller l'état de la connexion Internet
  useEffect(() => {
    // Vérifier la connexion initiale
    networkService.isConnected().then(setIsConnected);

    // S'abonner aux changements de connexion
    const unsubscribe = networkService.subscribeToConnectionChanges((connected) => {
      setIsConnected(connected);
      if (!connected) {
        console.log('⚠️ Connexion Internet perdue');
      } else {
        console.log('✅ Connexion Internet rétablie');
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Réinitialiser l'état quand on revient de VideoCall
  useFocusEffect(
    React.useCallback(() => {
      // Vérifier si on a une session en attente dans AsyncStorage
      const checkPendingSession = async () => {
        try {
          const pendingSession = await emergencyService.getPendingSession();
          if (pendingSession && user?.id) {
            console.log('📌 Session en attente trouvée:', pendingSession.sessionId);

            // Vérifier le statut de la session auprès du backend
            try {
              const response = await networkService.fetchWithTimeout(
                `https://auxilium-backend.onrender.com/emergency-sessions/${pendingSession.sessionId}/details`,
                undefined,
                15000 // 15 secondes de timeout
              );

              if (response.ok) {
                const data = await response.json();
                const sessionStatus = data.session.status;

                console.log('📊 Statut de la session:', sessionStatus);

                // Si la session a été clôturée, nettoyer et informer l'utilisateur
                if (sessionStatus === 'cloture') {
                  console.log('🚫 Session déjà clôturée par les secours');
                  await emergencyService.clearPendingSession();

                  Alert.alert(
                    'Urgence terminée',
                    'Votre urgence a été clôturée par les secours pendant votre absence.',
                    [{ text: 'OK' }]
                  );
                  return;
                }
              }
            } catch (error) {
              console.error('⚠️ Erreur vérification statut session:', error);
              // Continuer la reconnexion même en cas d'erreur de vérification
            }

            setSessionId(pendingSession.sessionId);
            setWaitingForCall(true);
            setIsReconnecting(true);

            // Reconnecter au WebSocket
            try {
              await waitForFirefighter(pendingSession.sessionId, user.id);
              setIsReconnecting(false);
              console.log('✅ Reconnexion réussie à la session');
            } catch (error) {
              console.error('❌ Erreur reconnexion:', error);
              setIsReconnecting(false);
              // Nettoyer la session si la reconnexion échoue
              await emergencyService.clearPendingSession();
              setWaitingForCall(false);
              setSessionId(null);
            }
          } else {
            // Pas de session en attente, réinitialiser complètement
            setFlowStep('idle');
            setPhotoUri(null);
            setAudioUri(null);
            setAiResult(null);
            setSessionId(null);
            setWaitingForCall(false);
            setRecordingTime(0);
            setIsAnalyzing(false);

            // Déconnecter le WebSocket si connecté
            if (websocketService.isConnected()) {
              websocketService.disconnect();
            }

            console.log('✅ État d\'urgence réinitialisé');
          }
        } catch (error) {
          console.error('❌ Erreur vérification session:', error);
        }
      };

      checkPendingSession();
    }, [user])
  );

  // Note: L'userId est récupéré depuis le contexte AuthContext (user.id)

  // Mettre à jour audioUri quand l'enregistrement se termine
  useEffect(() => {
    console.log('🔍 État audio:', {
      uri: audioRecorder.uri,
      isRecording: recorderState.isRecording,
      isPrepared: recorderState.isPrepared,
      duration: recorderState.duration
    });
    
    if (audioRecorder.uri && !recorderState.isRecording) {
      setAudioUri(audioRecorder.uri);
      console.log('✅ Audio URI mis à jour:', audioRecorder.uri);
    }
  }, [audioRecorder.uri, recorderState.isRecording, recorderState.isPrepared, recorderState.duration]);

  const getCurrentLocation = async () => {
    try {
      const location = await emergencyService.getCurrentLocation();
      setLocation(location);
      return location;
    } catch (error) {
      console.error('Erreur localisation:', error);
      return null;
    }
  };

  const takePhoto = async () => {
    try {
      // Demander les permissions
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission requise', 'L\'accès à la caméra est nécessaire pour prendre une photo');
        return;
      }

      // Prendre la photo
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
        Alert.alert('Photo prise', 'Photo prise avec succès');
      }
    } catch (error) {
      console.error('Erreur prise photo:', error);
      Alert.alert('Erreur', 'Impossible de prendre la photo');
    }
  };

  const analyzeWithAI = async () => {
    if (!user?.id) {
      Alert.alert('Erreur', 'Utilisateur non identifié. Veuillez vous inscrire d\'abord.');
      return;
    }

    if (!photoUri || !audioUri) {
      Alert.alert('Données manquantes', 'Photo et audio requis');
      return;
    }

    // Vérifier la connexion Internet avant l'analyse
    const hasConnection = await networkService.checkConnectionWithAlert();
    if (!hasConnection) {
      return;
    }

    setFlowStep('submitting');
    setIsAnalyzing(true);
    try {
      // Obtenir la localisation
      const currentLocation = await getCurrentLocation();
      if (!currentLocation) {
        Alert.alert('Erreur', 'Impossible d\'obtenir votre position');
        return;
      }

      // Créer les données d'urgence
      const emergencyData: EmergencyData = {
        userId: user.id,
        location: {
          latitude: currentLocation.coords.latitude,
          longitude: currentLocation.coords.longitude,
          accuracy: currentLocation.coords.accuracy,
        },
        timestamp: new Date().toISOString(),
        photoUri: photoUri,
        audioUri: audioUri,
      };

      // Envoyer au backend pour analyse IA
      const result = await emergencyService.reportEmergency(emergencyData);

      if (result.success) {
        setAiResult(result);
        setSessionId(result.sessionId || null);
        console.log('Analyse IA terminée:', result);

        // Afficher le résultat de l'analyse
        // Compatibilité avec différents formats IA (urgence_pompiers OU is_emergency)
        const isUrgent = result.aiResult?.urgence_pompiers || result.aiResult?.result?.urgence_pompiers || result.aiResult?.result?.is_emergency;

        if (isUrgent) {
          Alert.alert(
            '🚨 Urgence enregistrée',
            'Vous êtes en train d\'être pris en charge.\n\nL\'appel démarre dans un instant.\n\n⚠️ Restez sur cette page.',
            [{
              text: 'Compris',
              style: 'destructive',
              onPress: () => {
                // Connecter au WebSocket pour attendre le pompier
                if (result.sessionId && user.id) {
                  setWaitingForCall(true);
                  waitForFirefighter(result.sessionId, user.id);
                }
              }
            }]
          );
        } else {
          Alert.alert(
            'Aucune urgence détectée',
            'Votre situation ne nécessite pas l\'intervention immédiate des secours.\n\nVous pouvez réessayer avec une meilleure photo et description, ou appeler directement le 180 si vous pensez qu\'il s\'agit vraiment d\'une urgence.',
            [
              {
                text: 'Réessayer',
                onPress: async () => {
                  await resetEmergency();
                }
              },
              {
                text: 'Appeler le 180',
                style: 'destructive',
                onPress: async () => {
                  // TODO: Implémenter l'appel direct au 180
                  await resetEmergency();
                }
              }
            ]
          );
        }
      } else {
        Alert.alert('Erreur', result.error || 'Impossible d\'analyser la situation');
      }
    } catch (error: any) {
      console.error('Erreur analyse IA:', error);

      // Déterminer le type d'erreur et afficher le message approprié
      let errorMessage = 'Une erreur est survenue. Veuillez réessayer.';

      if (error.message) {
        const msg = error.message.toLowerCase();
        if (msg.includes('network') || msg.includes('fetch') || msg.includes('connexion')) {
          // Erreur de connexion
          networkService.showEmergencyConnectionError();
          return;
        } else if (msg.includes('timeout') || msg.includes('timed out')) {
          errorMessage = 'La réponse prend trop de temps. Vérifiez votre connexion et réessayez.';
        } else if (msg.includes('500') || msg.includes('server error')) {
          errorMessage = 'Un problème est survenu. Veuillez réessayer dans quelques instants.';
        }
      }

      Alert.alert(
        'Erreur d\'envoi',
        errorMessage + '\n\nVos données (photo et audio) sont conservées. Voulez-vous réessayer ?',
        [
          {
            text: 'Annuler',
            style: 'cancel',
            onPress: async () => {
              // Réinitialiser tout
              await resetEmergency();
            }
          },
          {
            text: 'Réessayer',
            onPress: () => {
              // Garder photo/audio et réessayer
              // On reste sur flowStep='submitting' et on relance
              setTimeout(() => analyzeWithAI(), 500);
            }
          }
        ]
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleEmergencyPress = async () => {
    if (flowStep === 'idle') {
      // Vérifier la connexion Internet AVANT de commencer
      const hasConnection = await networkService.checkConnectionWithAlert();
      if (!hasConnection) {
        return; // Stopper si pas de connexion
      }

      // Étape 1: Prendre la photo directement
      Alert.alert(
        'Confirmer l\'urgence',
        'Vous allez prendre une photo de la situation. Êtes-vous sûr?',
        [
          {
            text: 'ANNULER',
            style: 'cancel',
          },
          {
            text: 'CONFIRMER',
            style: 'destructive',
            onPress: async () => {
              await takePhotoAndProceed();
            },
          },
        ]
      );
    } else {
      // Annuler le flow en cours
      if (audioTimer) {
        clearInterval(audioTimer);
        setAudioTimer(null);
      }
      await stopRecording();
      setFlowStep('idle');
      setPhotoUri(null);
      setAudioUri(null);
      setRecordingTime(0);
      Alert.alert('Urgence annulée', 'Votre signalement a été annulé.');
    }
  };

  const takePhotoAndProceed = async () => {
    try {
      // Demander les permissions
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission requise', 'L\'accès à la caméra est nécessaire');
        return;
      }

      // Prendre la photo
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
        setFlowStep('photo_preview');
      }
    } catch (error) {
      console.error('Erreur prise photo:', error);
      Alert.alert('Erreur', 'Impossible de prendre la photo');
    }
  };

  const handleValidatePhoto = async () => {
    // Étape 2: Lancer l'enregistrement audio automatiquement
    setFlowStep('recording_audio');
    setRecordingTime(0);

    const initialized = await initializeAudio();
    if (initialized) {
      await startRecording();

      // Timer pour le compte à rebours de 30s
      const timer = setInterval(() => {
        setRecordingTime((prev) => {
          if (prev >= maxRecordingTime - 1) {
            // Arrêter automatiquement à 30s
            handleStopAndSubmit();
            return maxRecordingTime;
          }
          return prev + 1;
        });
      }, 1000);

      setAudioTimer(timer);
    }
  };

  const handleRetakePhoto = () => {
    setPhotoUri(null);
    setFlowStep('idle');
  };

  const handleStopAndSubmit = async () => {
    // Arrêter le timer
    if (audioTimer) {
      clearInterval(audioTimer);
      setAudioTimer(null);
    }

    // Arrêter l'enregistrement
    const uri = await stopRecording();
    if (uri) {
      setAudioUri(uri);
      // Attendre un peu que l'URI soit bien set
      setTimeout(() => {
        analyzeWithAI();
      }, 500);
    }
  };

  const waitForFirefighter = async (sessionId: number, userId: number) => {
    try {
      console.log('⏳ Connexion au WebSocket en attente du pompier...');

      // Sauvegarder la session en attente dans AsyncStorage
      await emergencyService.savePendingSession(sessionId);

      // Connecter au WebSocket
      await websocketService.connectUser(sessionId, userId);

      let hasNavigated = false; // Flag pour empêcher la double navigation

      // Écouter quand le pompier rejoint
      websocketService.on('firefighter_joined', async (message: WebSocketMessage) => {
        if (hasNavigated) {
          console.log('⚠️ Navigation déjà effectuée, ignoré');
          return;
        }

        console.log('👨‍🚒 Pompier souhaite démarrer un appel vidéo');
        setWaitingForCall(false);

        // Demander la permission avant d'ouvrir la vidéo
        Alert.alert(
          '👨‍🚒 Un pompier veut vous aider',
          'Un pompier est disponible pour vous aider.\n\n🎥 Il souhaite vous voir en vidéo pour mieux comprendre votre situation.\n\n💬 Vous pouvez aussi choisir de communiquer par messages si vous préférez.',
          [
            {
              text: '💬 Messages uniquement',
              style: 'cancel',
              onPress: async () => {
                console.log('✅ Utilisateur a choisi le chat uniquement');
                hasNavigated = true;

                // Nettoyer la session en attente
                await emergencyService.clearPendingSession();

                // Informer le pompier que l'utilisateur a choisi le chat
                websocketService.send({
                  type: 'user_declined_video',
                  session_id: sessionId,
                  user_id: userId,
                  message: 'L\'utilisateur a choisi le chat uniquement'
                });

                // Navigation vers le chat
                navigation.navigate('EmergencyChat', {
                  sessionId: sessionId,
                  userId: userId,
                });
              }
            },
            {
              text: '📹 Accepter l\'appel vidéo',
              onPress: async () => {
                console.log('✅ Utilisateur a accepté l\'appel vidéo');
                hasNavigated = true;

                // Nettoyer la session en attente
                await emergencyService.clearPendingSession();

                // Navigation vers VideoCall
                navigation.navigate('VideoCall', {
                  sessionId: sessionId,
                  userId: userId,
                });
              }
            }
          ],
          { cancelable: false }
        );
      });

      // Écouter si l'urgence est auto-annulée (timeout 5 min)
      websocketService.on('emergency_cancelled', async (message: WebSocketMessage) => {
        console.log('🚫 Urgence auto-annulée après 5 minutes');
        setWaitingForCall(false);
        websocketService.disconnect();

        // Nettoyer la session en attente
        await emergencyService.clearPendingSession();

        Alert.alert(
          'Beaucoup d\'appels en cours',
          'Aucun pompier n\'était disponible dans les 5 dernières minutes.\n\n⚠️ RÉESSAYEZ MAINTENANT ! Des pompiers peuvent s\'être libérés entre temps.\n\nSi c\'est vraiment urgent, n\'hésitez pas à réessayer plusieurs fois ou appelez directement le 180.',
          [
            {
              text: 'RÉESSAYER MAINTENANT',
              onPress: () => resetEmergency()
            },
            {
              text: 'Appeler le 180',
              style: 'destructive',
              onPress: () => {
                // Ouvrir le dialer avec le 180
                resetEmergency();
              }
            }
          ]
        );
      });

      // Écouter si la session est clôturée par le pompier
      websocketService.on('session_closed', async (message: WebSocketMessage) => {
        console.log('✅ Session clôturée par les secours');
        setWaitingForCall(false);
        websocketService.disconnect();

        // Nettoyer la session en attente
        await emergencyService.clearPendingSession();

        Alert.alert(
          'Urgence terminée',
          'Les secours ont clôturé votre urgence. Merci d\'avoir utilisé cette page.',
          [{ text: 'OK', onPress: () => resetEmergency() }]
        );
      });

      console.log('✅ En attente du pompier sur WebSocket');
    } catch (error: any) {
      console.error('❌ Erreur connexion WebSocket:', error);
      setWaitingForCall(false);

      // Vérifier si c'est une erreur de connexion
      if (error.message && (error.message.includes('Network') || error.message.includes('network') ||
          error.message.includes('WebSocket') || error.message.includes('timeout'))) {
        networkService.showConnectionError('Impossible de se connecter. Vérifiez votre connexion.');
      } else {
        Alert.alert('Erreur', 'Impossible de se connecter. Vérifiez votre connexion.');
      }
    }
  };

  const resetEmergency = async () => {
    // Arrêter le timer audio si actif
    if (audioTimer) {
      clearInterval(audioTimer);
      setAudioTimer(null);
    }

    // Arrêter l'enregistrement si en cours
    if (recorderState.isRecording) {
      await stopRecording();
    }

    // Réinitialiser tous les états
    setFlowStep('idle');
    setPhotoUri(null);
    setAudioUri(null);
    setAiResult(null);
    setSessionId(null);
    setWaitingForCall(false);
    setRecordingTime(0);
    setIsAnalyzing(false);

    // Nettoyer la session en attente
    await emergencyService.clearPendingSession();

    // Déconnecter le WebSocket si connecté
    if (websocketService.isConnected()) {
      websocketService.disconnect();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Indicateur de connexion Internet */}
      {!isConnected && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            ⚠️ Pas de connexion - Vous devez être en ligne pour contacter les secours
          </Text>
        </View>
      )}

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
      >
        <View style={styles.content}>
        <Text style={styles.title}>
          {flowStep === 'idle' ? 'SIGNALER UNE URGENCE' :
           flowStep === 'photo_preview' ? 'VALIDER LA PHOTO' :
           flowStep === 'recording_audio' ? 'DÉCRIRE LA SITUATION' :
           flowStep === 'submitting' ? 'ENVOI EN COURS' : 'URGENCE SIGNALÉE'}
        </Text>
        <Text style={styles.subtitle}>
          {flowStep === 'idle' ? 'Appuyez sur le bouton pour prendre une photo de la situation' :
           flowStep === 'photo_preview' ? 'Vérifiez que la photo montre bien la situation' :
           flowStep === 'recording_audio' ? `Décrivez la situation (${maxRecordingTime - recordingTime}s restantes)` :
           flowStep === 'submitting' ? 'Vérification de votre urgence en cours...' :
           'Les secours sont prévenus'}
        </Text>

        {/* IDLE: Gros bouton pour démarrer */}
        {flowStep === 'idle' && (
          <View style={styles.sosContainer}>
            {/* Gradient radial - cercles concentriques */}
            <View style={styles.pulseRing1} />
            <View style={styles.pulseRing2} />
            <View style={styles.pulseRing3} />

            <Animated.View style={[styles.buttonContainer, { transform: [{ scale: pulseAnim }] }]}>
              <TouchableOpacity
                style={styles.emergencyButton}
                onPress={handleEmergencyPress}
                activeOpacity={0.85}
              >
                <View style={styles.buttonInner}>
                  <Text style={styles.buttonIcon}>📸</Text>
                  <Text style={styles.buttonText}>PRENDRE UNE PHOTO</Text>
                  <Text style={styles.buttonSubtext}>Situation d'urgence</Text>
                </View>
              </TouchableOpacity>
            </Animated.View>
          </View>
        )}

        {/* PHOTO PREVIEW: Validation de la photo */}
        {flowStep === 'photo_preview' && photoUri && (
          <View style={styles.photoValidationContainer}>
            <Image source={{ uri: photoUri }} style={styles.photoPreviewLarge} />
            <View style={styles.photoActionsRow}>
              <TouchableOpacity
                style={styles.retakeButton}
                onPress={handleRetakePhoto}
              >
                <Text style={styles.retakeButtonText}>📸 Reprendre</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.validateButton}
                onPress={handleValidatePhoto}
              >
                <Text style={styles.validateButtonText}>✅ Valider</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* RECORDING AUDIO: Enregistrement en cours */}
        {flowStep === 'recording_audio' && (
          <View style={styles.recordingContainer}>
            <View style={styles.recordingIndicator}>
              <View style={styles.recordingDot} />
              <Text style={styles.recordingText}>
                🎙️ Enregistrement... {recordingTime}s / {maxRecordingTime}s
              </Text>
            </View>
            <Text style={styles.recordingHint}>
              Expliquez clairement votre situation.{'\n'}
              L'enregistrement s'arrête automatiquement à 30s.
            </Text>
            <TouchableOpacity
              style={styles.stopButton}
              onPress={handleStopAndSubmit}
            >
              <Text style={styles.stopButtonText}>⏹ Arrêter et envoyer</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* SUBMITTING: Analyse en cours (masqué si en attente du pompier) */}
        {flowStep === 'submitting' && !waitingForCall && (
          <View style={styles.submittingContainer}>
            <ActivityIndicator size="large" color="#FF3B30" />
            <Text style={styles.submittingText}>
              Vérification de votre urgence en cours...
            </Text>
          </View>
        )}

        {/* En attente du pompier - visible pour toutes les urgences */}
        {waitingForCall && !isEmergencyActive && (
          <View style={styles.waitingCallContainer}>
            {isReconnecting && (
              <View style={styles.reconnectingBadge}>
                <Text style={styles.reconnectingBadgeText}>🔄 RECONNEXION</Text>
              </View>
            )}
            <ActivityIndicator size="large" color="#FF3B30" />
            <Text style={styles.waitingCallTitle}>
              {isReconnecting ? 'Reconnexion à votre urgence en cours' : 'Patienter, vous êtes en train d\'être pris en charge'}
            </Text>
            <Text style={styles.waitingCallText}>
              {isReconnecting
                ? 'Nous vous reconnectons à votre urgence en cours.\nVeuillez patienter...'
                : 'Les secours ont été prévenus de votre urgence.\nUn pompier vous contactera par appel vidéo dans quelques instants.'
              }
            </Text>
            <TouchableOpacity
              style={styles.cancelWaitButton}
              onPress={async () => {
                try {
                  // Annuler la session côté backend si elle existe
                  if (sessionId) {
                    await fetch(
                      `https://auxilium-backend.onrender.com/emergency-sessions/${sessionId}/cancel`,
                      { method: 'POST' }
                    );
                    console.log(`🚫 Session ${sessionId} annulée par l'utilisateur`);
                  }

                  // Nettoyer l'état local
                  setWaitingForCall(false);
                  setSessionId(null);
                  await emergencyService.clearPendingSession();
                  websocketService.disconnect();

                  Alert.alert('Urgence annulée', 'Votre demande d\'urgence a été annulée.');
                } catch (error) {
                  console.error('Erreur annulation:', error);
                  // Même en cas d'erreur, nettoyer l'état local
                  setWaitingForCall(false);
                  setSessionId(null);
                  await emergencyService.clearPendingSession();
                  websocketService.disconnect();
                }
              }}
            >
              <Text style={styles.cancelWaitButtonText}>Annuler</Text>
            </TouchableOpacity>
          </View>
        )}

        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  // Container principal - fond blanc pur
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },

  // Bannière offline - design minimaliste
  offlineBanner: {
    backgroundColor: '#FFE5E7',
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E63946',
  },
  offlineBannerText: {
    color: '#E63946',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 0.2,
  },

  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 32,
  },

  // Contenu principal
  content: {
    paddingHorizontal: 32,
    paddingTop: 40,
    alignItems: 'center',
  },

  // Titre - typographie claire
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: -0.5,
  },

  // Sous-titre
  subtitle: {
    fontSize: 15,
    color: '#666666',
    textAlign: 'center',
    marginBottom: 56,
    lineHeight: 22,
    paddingHorizontal: 20,
    fontWeight: '400',
  },

  // SOS Container principal avec gradient radial
  sosContainer: {
    width: width,
    height: width * 0.9,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginVertical: 32,
  },

  // Cercles concentriques pour effet gradient radial
  pulseRing1: {
    position: 'absolute',
    width: width * 0.95,
    height: width * 0.95,
    borderRadius: width * 0.475,
    backgroundColor: '#FFE5E7',
    opacity: 0.3,
  },
  pulseRing2: {
    position: 'absolute',
    width: width * 0.85,
    height: width * 0.85,
    borderRadius: width * 0.425,
    backgroundColor: '#FFB3BA',
    opacity: 0.4,
  },
  pulseRing3: {
    position: 'absolute',
    width: width * 0.77,
    height: width * 0.77,
    borderRadius: width * 0.385,
    backgroundColor: '#FF8A92',
    opacity: 0.5,
  },

  // Container du bouton d'urgence - cercle extérieur
  buttonContainer: {
    width: width * 0.7,
    height: width * 0.7,
    borderRadius: width * 0.35,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },

  // Bouton d'urgence principal - design premium avec glow
  emergencyButton: {
    width: width * 0.64,
    height: width * 0.64,
    borderRadius: width * 0.32,
    backgroundColor: '#E63946',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#E63946',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 16,
    borderWidth: 4,
    borderColor: '#FFFFFF',
  },

  emergencyButtonActive: {
    backgroundColor: '#C1121F',
  },

  // Inner container du bouton
  buttonInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Icône du bouton
  buttonIcon: {
    fontSize: 48,
    marginBottom: 8,
  },

  // Texte principal du bouton
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  // Sous-texte du bouton
  buttonSubtext: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 4,
    opacity: 0.9,
  },

  // Contrôles d'urgence - design épuré
  emergencyControls: {
    marginTop: 48,
    width: '100%',
    maxWidth: 420,
  },
  // Section de contrôle - cartes blanches
  controlSection: {
    marginBottom: 16,
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F0F0F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 16,
    letterSpacing: 0.2,
  },

  // Bouton d'action principal
  actionButton: {
    backgroundColor: '#E63946',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#E63946',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },

  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  photoContainer: {
    alignItems: 'center',
  },
  photoPreview: {
    width: 100,
    height: 100,
    borderRadius: 8,
    marginBottom: 10,
  },
  photoStatus: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: 'bold',
  },
  recordingContainer: {
    alignItems: 'center',
  },
  recordingText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  stopButton: {
    backgroundColor: '#FF3B30',
    padding: 10,
    borderRadius: 5,
  },
  stopButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  audioContainer: {
    alignItems: 'center',
  },
  audioStatus: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  retryButton: {
    backgroundColor: '#FF9800',
    padding: 10,
    borderRadius: 5,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  analyzeButton: {
    backgroundColor: '#2196F3',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  analyzeButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  analyzingContainer: {
    alignItems: 'center',
    padding: 20,
  },
  analyzingText: {
    color: '#FFFFFF',
    fontSize: 16,
    marginTop: 10,
  },
  resultContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    padding: 15,
    borderRadius: 8,
    marginTop: 20,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 10,
  },
  resultText: {
    fontSize: 16,
    color: '#FFFFFF',
    marginBottom: 10,
  },
  resultDescription: {
    fontSize: 14,
    color: '#E0E0E0',
    fontStyle: 'italic',
  },
  resetButton: {
    backgroundColor: '#9E9E9E',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  resetButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  statusSection: {
    backgroundColor: '#2C2C2E',
    padding: 15,
    borderRadius: 8,
    marginVertical: 10,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 10,
    textAlign: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusItem: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusReady: {
    color: '#4CAF50',
  },
  statusPending: {
    color: '#FF9800',
  },
  readyText: {
    fontSize: 16,
    color: '#4CAF50',
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
  },
  waitingSection: {
    backgroundColor: '#2C2C2E',
    padding: 20,
    borderRadius: 8,
    marginVertical: 10,
    alignItems: 'center',
  },
  waitingText: {
    fontSize: 14,
    color: '#FF9800',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  errorText: {
    fontSize: 16,
    color: '#F44336',
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  errorDescription: {
    fontSize: 14,
    color: '#FFCDD2',
    textAlign: 'center',
    marginBottom: 10,
    fontFamily: 'monospace',
  },
  retryText: {
    fontSize: 12,
    color: '#FFC107',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  dangerLevel: {
    fontSize: 14,
    color: '#FF9800',
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 10,
  },
  statusContainer: {
    marginTop: 40,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 16,
    color: '#E0E0E0',
    marginBottom: 10,
  },
  waitingCallContainer: {
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    padding: 20,
    borderRadius: 10,
    marginVertical: 20,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FF3B30',
  },
  waitingCallTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FF3B30',
    marginTop: 15,
    marginBottom: 10,
  },
  waitingCallText: {
    fontSize: 14,
    color: '#E0E0E0',
    textAlign: 'center',
    lineHeight: 22,
  },
  reconnectingBadge: {
    backgroundColor: '#FF9800',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 12,
  },
  reconnectingBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  cancelWaitButton: {
    backgroundColor: '#9E9E9E',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 20,
  },
  cancelWaitButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  // Nouveaux styles pour le flow optimisé
  photoValidationContainer: {
    width: '100%',
    marginTop: 24,
    alignItems: 'center',
  },
  photoPreviewLarge: {
    width: '100%',
    height: 300,
    borderRadius: 16,
    marginBottom: 20,
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 16,
    width: '100%',
  },
  retakeButton: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E0E0E0',
  },
  retakeButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#666666',
  },
  validateButton: {
    flex: 1,
    backgroundColor: '#10B981',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  validateButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 10,
  },
  recordingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FF3B30',
    opacity: 1,
  },
  recordingHint: {
    fontSize: 14,
    color: '#666666',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  submittingContainer: {
    marginTop: 48,
    alignItems: 'center',
  },
  submittingText: {
    fontSize: 16,
    color: '#666666',
    marginTop: 16,
    textAlign: 'center',
  },
});

export default EmergencyScreen;