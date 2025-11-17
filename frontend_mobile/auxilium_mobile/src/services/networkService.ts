import NetInfo from '@react-native-community/netinfo';
import { Alert } from 'react-native';

class NetworkService {
  private defaultTimeout = 30000; // 30 secondes par défaut

  /**
   * Fetch avec timeout automatique
   * @param url URL à fetcher
   * @param options Options fetch
   * @param timeoutMs Timeout en millisecondes (défaut 30s)
   * @returns Promise<Response>
   */
  async fetchWithTimeout(
    url: string,
    options?: RequestInit,
    timeoutMs: number = this.defaultTimeout
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return response;
    } catch (error: any) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') {
        throw new Error('La requête a pris trop de temps. Veuillez réessayer.');
      }
      throw error;
    }
  }

  /**
   * Vérifie si l'appareil est connecté à Internet
   */
  async isConnected(): Promise<boolean> {
    try {
      const state = await NetInfo.fetch();
      return state.isConnected === true && state.isInternetReachable !== false;
    } catch (error) {
      console.error('Erreur vérification connexion:', error);
      return false;
    }
  }

  /**
   * Vérifie la connexion et affiche une alerte si non connecté
   * @returns true si connecté, false sinon
   */
  async checkConnectionWithAlert(): Promise<boolean> {
    const connected = await this.isConnected();

    if (!connected) {
      Alert.alert(
        'Pas de connexion Internet',
        'Cette action nécessite une connexion Internet active. Veuillez vérifier votre connexion et réessayer.',
        [{ text: 'OK' }]
      );
    }

    return connected;
  }

  /**
   * Affiche une alerte d'erreur de connexion personnalisée
   */
  showConnectionError(message?: string) {
    Alert.alert(
      'Erreur de connexion',
      message || 'Impossible de se connecter au serveur. Vérifiez votre connexion Internet et réessayez.',
      [{ text: 'OK' }]
    );
  }

  /**
   * Affiche une alerte d'erreur réseau pour les urgences
   */
  showEmergencyConnectionError() {
    Alert.alert(
      '⚠️ Connexion Internet requise',
      'Pour contacter les pompiers, l\'application nécessite une connexion Internet active.\n\nVeuillez vérifier votre connexion et réessayer.',
      [{ text: 'OK' }]
    );
  }

  /**
   * Écoute les changements de connexion
   * @param callback Fonction appelée lors d'un changement de connexion
   * @returns Fonction de désabonnement
   */
  subscribeToConnectionChanges(callback: (isConnected: boolean) => void) {
    return NetInfo.addEventListener(state => {
      const connected = state.isConnected === true && state.isInternetReachable !== false;
      callback(connected);
    });
  }

  /**
   * Obtient l'état détaillé de la connexion
   */
  async getConnectionState() {
    try {
      const state = await NetInfo.fetch();
      return {
        isConnected: state.isConnected,
        isInternetReachable: state.isInternetReachable,
        type: state.type,
        details: state.details,
      };
    } catch (error) {
      console.error('Erreur récupération état connexion:', error);
      return null;
    }
  }
}

export const networkService = new NetworkService();
