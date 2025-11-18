import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useAuth } from '../contexts/AuthContext';
import { useEmergencyAudioRecorder } from '../services/emergencyService';
import { networkService } from '../services/networkService';

const AlertFirefighterScreen: React.FC = () => {
  const { user } = useAuth();
  const [flowStep, setFlowStep] = useState<'idle' | 'photo_preview' | 'recording_audio' | 'submitting'>('idle');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [maxRecordingTime] = useState(30);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [audioTimer, setAudioTimer] = useState<NodeJS.Timeout | null>(null);

  const {
    audioRecorder,
    recorderState,
    initializeAudio,
    startRecording,
    stopRecording,
  } = useEmergencyAudioRecorder();

  const startAlertFlow = async () => {
    // Vérifier la connexion Internet AVANT de commencer
    const hasConnection = await networkService.checkConnectionWithAlert();
    if (!hasConnection) {
      return; // Stopper si pas de connexion
    }

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission requise', 'Autoriser l\'accès à la caméra');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setPhotoUri(result.assets[0].uri);
        setFlowStep('photo_preview');
      }
    } catch (error) {
      console.error('Erreur photo:', error);
      Alert.alert('Erreur', 'Impossible de prendre la photo');
    }
  };

  const handleValidatePhoto = async () => {
    setFlowStep('recording_audio');
    setRecordingTime(0);

    const initialized = await initializeAudio();
    if (initialized) {
      await startRecording();

      const timer = setInterval(() => {
        setRecordingTime((prev) => {
          if (prev >= maxRecordingTime - 1) {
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
    if (audioTimer) {
      clearInterval(audioTimer);
      setAudioTimer(null);
    }

    const uri = await stopRecording();
    if (uri) {
      setAudioUri(uri);
      // Passer les URIs directement pour éviter les problèmes de timing d'état
      setTimeout(() => {
        submitAlert(photoUri, uri);
      }, 200);
    }
  };

  const submitAlert = async (currentPhotoUri?: string | null, currentAudioUri?: string | null) => {
    // Utiliser les URIs passés en paramètres OU les états (pour compatibilité retry)
    const photo = currentPhotoUri !== undefined ? currentPhotoUri : photoUri;
    const audio = currentAudioUri !== undefined ? currentAudioUri : audioUri;

    if (!photo || !audio) {
      Alert.alert('Erreur', 'Photo et audio requis');
      setFlowStep('idle');
      return;
    }

    if (!user?.id) {
      Alert.alert('Erreur', 'Utilisateur non connecté');
      setFlowStep('idle');
      return;
    }

    setFlowStep('submitting');
    setIsSubmitting(true);

    try {
      console.log('📤 Envoi alerte pompier...');

      // Obtenir la localisation
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Erreur', 'Permission de localisation requise');
        setIsSubmitting(false);
        setFlowStep('idle');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      console.log('📍 Localisation obtenue:', location.coords);

      // Préparer FormData
      const formData = new FormData();
      formData.append('reporter_id', user.id.toString());
      formData.append('latitude', location.coords.latitude.toString());
      formData.append('longitude', location.coords.longitude.toString());

      console.log('📸 Photo URI:', photo);
      formData.append('photo', {
        uri: photo,
        name: `alert_${user.id}_${Date.now()}.jpg`,
        type: 'image/jpeg',
      } as any);

      console.log('🎤 Audio URI:', audio);
      formData.append('audio', {
        uri: audio,
        name: `alert_${user.id}_${Date.now()}.m4a`,
        type: 'audio/m4a',
      } as any);

      console.log('🌐 Envoi au backend...');
      // Envoyer au backend avec timeout (IMPORTANT: NE PAS mettre Content-Type manuellement avec FormData!)
      const response = await networkService.fetchWithTimeout(
        'https://auxilium-backend.onrender.com/firefighter-alerts',
        {
          method: 'POST',
          body: formData,
        },
        30000 // 30 secondes timeout
      );

      console.log('📥 Réponse reçue:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Erreur serveur:', errorText);
        throw new Error('Erreur lors de l\'envoi de l\'alerte');
      }

      const result = await response.json();
      console.log('✅ Résultat:', result);

      // Toujours afficher "Alerte envoyée" à l'utilisateur
      // Si non validée par IA, elle ne s'affichera simplement pas chez les pompiers
      Alert.alert(
        'Alerte envoyée !',
        'Votre alerte a été transmise aux pompiers. Merci de votre vigilance.',
        [{ text: 'OK', onPress: () => resetForm() }]
      );
    } catch (error: any) {
      console.error('Erreur envoi alerte:', error);

      // Déterminer le type d'erreur
      let errorMessage = 'Une erreur est survenue. Veuillez réessayer.';

      if (error.message) {
        const msg = error.message.toLowerCase();
        if (msg.includes('network') || msg.includes('fetch') || msg.includes('connexion')) {
          networkService.showEmergencyConnectionError();
          setIsSubmitting(false);
          return;
        } else if (msg.includes('timeout') || msg.includes('trop de temps')) {
          errorMessage = 'La réponse prend trop de temps. Vérifiez votre connexion et réessayez.';
        }
      }

      // Proposer retry en conservant photo/audio
      Alert.alert(
        'Erreur d\'envoi',
        errorMessage + '\n\nVos données (photo et audio) sont conservées. Voulez-vous réessayer ?',
        [
          {
            text: 'Annuler',
            style: 'cancel',
            onPress: () => {
              resetForm();
            }
          },
          {
            text: 'Réessayer',
            onPress: () => {
              // Garder photo/audio et réessayer
              setTimeout(() => submitAlert(), 500);
            }
          }
        ]
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    if (audioTimer) {
      clearInterval(audioTimer);
      setAudioTimer(null);
    }
    setFlowStep('idle');
    setPhotoUri(null);
    setAudioUri(null);
    setRecordingTime(0);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.iconContainer}>
            <Ionicons name="megaphone" size={48} color="#FF9500" />
          </View>
          <Text style={styles.title}>Alerte Pompier</Text>
          <Text style={styles.subtitle}>
            Signalez une urgence ou un danger
          </Text>
        </View>

        {/* Flow état: IDLE */}
        {flowStep === 'idle' && (
          <>
            <View style={styles.infoBox}>
              <Ionicons name="information-circle" size={24} color="#FF9500" />
              <Text style={styles.infoText}>
                Signalez une urgence ou un danger potentiel.{'\n'}
                Prenez une photo de la situation.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.startButton}
              onPress={startAlertFlow}
            >
              <Ionicons name="alert-circle" size={48} color="#FFFFFF" />
              <Text style={styles.startButtonText}>🚨 SIGNALER UNE URGENCE</Text>
            </TouchableOpacity>
          </>
        )}

        {/* Flow état: PHOTO PREVIEW */}
        {flowStep === 'photo_preview' && photoUri && (
          <View style={styles.photoValidationContainer}>
            <Text style={styles.sectionTitle}>Valider la photo</Text>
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

        {/* Flow état: RECORDING AUDIO */}
        {flowStep === 'recording_audio' && (
          <View style={styles.recordingContainer}>
            <Text style={styles.sectionTitle}>Décrivez la situation</Text>
            <View style={styles.recordingIndicator}>
              <View style={styles.recordingDot} />
              <Text style={styles.recordingText}>
                🎙️ Enregistrement... {recordingTime}s / {maxRecordingTime}s
              </Text>
            </View>
            <Text style={styles.recordingHint}>
              Décrivez ce que vous voyez.{'\n'}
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

        {/* Flow état: SUBMITTING */}
        {flowStep === 'submitting' && (
          <View style={styles.submittingContainer}>
            <ActivityIndicator size="large" color="#FF9500" />
            <Text style={styles.submittingText}>
              Envoi de votre alerte...
            </Text>
          </View>
        )}

        <Text style={styles.warning}>
          ⚠️ À utiliser uniquement pour de vraies urgences
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1A1A1A',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#1E40AF',
    lineHeight: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 12,
  },
  captureButton: {
    backgroundColor: '#EF4444',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    gap: 12,
  },
  captureButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  mediaPreview: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
  },
  photoPreview: {
    width: '100%',
    height: 250,
    borderRadius: 16,
  },
  deleteButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
  },
  recordButton: {
    backgroundColor: '#10B981',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    gap: 12,
  },
  recordButtonActive: {
    backgroundColor: '#DC2626',
  },
  recordButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  audioPreview: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  audioText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#10B981',
  },
  deleteAudioButton: {
    marginTop: 8,
  },
  deleteAudioText: {
    fontSize: 14,
    color: '#EF4444',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#EF4444',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 8,
  },
  submitButtonDisabled: {
    backgroundColor: '#D1D5DB',
  },
  submitButtonText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  warning: {
    marginTop: 16,
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
    fontWeight: '600',
  },

  // Nouveaux styles pour le flow optimisé
  startButton: {
    backgroundColor: '#FF9500',
    width: 200,
    height: 200,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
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
  recordingContainer: {
    marginTop: 24,
    alignItems: 'center',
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
    backgroundColor: '#FF9500',
    opacity: 1,
  },
  recordingText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FF9500',
  },
  recordingHint: {
    fontSize: 14,
    color: '#666666',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  stopButton: {
    backgroundColor: '#FF9500',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    alignItems: 'center',
  },
  stopButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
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

export default AlertFirefighterScreen;
