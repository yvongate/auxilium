import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useAudioRecorder,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorderState,
} from 'expo-audio';

export interface EmergencyData {
  userId: number;
  location: {
    latitude: number;
    longitude: number;
    accuracy?: number;
  };
  timestamp: string;
  audioUri?: string;
  photoUri?: string;
}

export interface EmergencyResponse {
  success: boolean;
  sessionId?: number;
  aiResult?: any;
  error?: string;
}

// Fonction utilitaire pour l'enregistrement audio (à utiliser dans les composants React)
export const useEmergencyAudioRecorder = () => {
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  const initializeAudio = async () => {
    try {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        throw new Error('Permission microphone refusée');
      }

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });

      return true;
    } catch (error) {
      console.error('❌ Erreur initialisation audio:', error);
      return false;
    }
  };

  const startRecording = async () => {
    try {
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      console.log('✅ Enregistrement démarré');
    } catch (error) {
      console.error('❌ Erreur démarrage enregistrement:', error);
    }
  };

  const stopRecording = async (): Promise<string | null> => {
    try {
      await audioRecorder.stop();
      const uri = audioRecorder.uri;
      console.log('✅ Enregistrement arrêté:', uri);
      return uri;
    } catch (error) {
      console.error('❌ Erreur arrêt enregistrement:', error);
      return null;
    }
  };

  return {
    audioRecorder,
    recorderState,
    initializeAudio,
    startRecording,
    stopRecording,
  };
};

class EmergencyService {
  private baseUrl = 'https://auxilium-backend.onrender.com'; // Backend hébergé sur Render

  // Signaler une urgence
  async reportEmergency(emergencyData: EmergencyData): Promise<EmergencyResponse> {
    try {
      const formData = new FormData();
      formData.append('user_id', emergencyData.userId.toString());
      formData.append('latitude', emergencyData.location.latitude.toString());
      formData.append('longitude', emergencyData.location.longitude.toString());

      if (emergencyData.audioUri) {
        const audioFileName = `audio_${emergencyData.userId}_${Date.now()}.m4a`;
        formData.append('audio', {
          uri: emergencyData.audioUri,
          name: audioFileName,
          type: 'audio/m4a',
        } as any);
      }

      if (emergencyData.photoUri) {
        const photoFileName = `photo_${emergencyData.userId}_${Date.now()}.jpg`;
        formData.append('photo', {
          uri: emergencyData.photoUri,
          name: photoFileName,
          type: 'image/jpeg',
        } as any);
      }

      const response = await fetch(`${this.baseUrl}/emergency-sessions`, {
        method: 'POST',
        body: formData,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      return {
        success: true,
        sessionId: result.session_id,
        aiResult: result.ai_result // Ajouter le résultat IA
      };
    } catch (error: any) {
      console.error('Erreur signalement urgence:', error);

      // Détection d'erreurs de connexion réseau
      if (error.message && (
        error.message.includes('Network request failed') ||
        error.message.includes('Failed to fetch') ||
        error.message.includes('NetworkError') ||
        error.message.includes('timeout')
      )) {
        return {
          success: false,
          error: 'Impossible de contacter le serveur. Vérifiez votre connexion Internet.'
        };
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      };
    }
  }

  // Obtenir la localisation actuelle
  async getCurrentLocation(): Promise<Location.LocationObject | null> {
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        throw new Error('Permission de localisation refusée');
      }

      let location = await Location.getCurrentPositionAsync({});
      return location;
    } catch (error) {
      console.error('Erreur localisation:', error);
      return null;
    }
  }

  // Obtenir l'historique des urgences
  async getEmergencyHistory(userId: number): Promise<any[]> {
    try {
      const response = await fetch(`${this.baseUrl}/users/${userId}/emergency-sessions`);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return response.json();
    } catch (error: any) {
      console.error('Erreur récupération historique urgences:', error);

      // Log si c'est une erreur réseau
      if (error.message && (
        error.message.includes('Network request failed') ||
        error.message.includes('Failed to fetch') ||
        error.message.includes('NetworkError')
      )) {
        console.log('⚠️ Erreur réseau lors de la récupération de l\'historique');
      }

      return [];
    }
  }

  // Gestion de la persistance des sessions en attente (pour la reconnexion)
  private PENDING_SESSION_KEY = '@auxilium_pending_session';

  async savePendingSession(sessionId: number): Promise<void> {
    try {
      await AsyncStorage.setItem(
        this.PENDING_SESSION_KEY,
        JSON.stringify({
          sessionId,
          timestamp: new Date().toISOString(),
        })
      );
      console.log('💾 Session en attente sauvegardée:', sessionId);
    } catch (error) {
      console.error('❌ Erreur sauvegarde session:', error);
    }
  }

  async getPendingSession(): Promise<{ sessionId: number; timestamp: string } | null> {
    try {
      const data = await AsyncStorage.getItem(this.PENDING_SESSION_KEY);
      if (data) {
        const session = JSON.parse(data);
        console.log('📖 Session en attente récupérée:', session);
        return session;
      }
      return null;
    } catch (error) {
      console.error('❌ Erreur récupération session:', error);
      return null;
    }
  }

  async clearPendingSession(): Promise<void> {
    try {
      await AsyncStorage.removeItem(this.PENDING_SESSION_KEY);
      console.log('🧹 Session en attente nettoyée');
    } catch (error) {
      console.error('❌ Erreur nettoyage session:', error);
    }
  }
}

export const emergencyService = new EmergencyService();
