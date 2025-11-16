/**
 * Service pour obtenir un Device ID unique et permanent
 * Ce Device ID est basé sur le matériel du téléphone et ne change jamais
 * même si l'utilisateur désinstalle/réinstalle l'app
 */

import DeviceInfo from 'react-native-device-info';
import { Platform } from 'react-native';

class DeviceIdService {
  private cachedDeviceId: string | null = null;

  /**
   * Obtient un Device ID unique et permanent pour ce téléphone
   *
   * Sur Android : Utilise l'Android ID (unique par téléphone, persiste après désinstallation)
   * Sur iOS : Utilise l'IDFV (Identifier For Vendor) qui persiste tant qu'une app du dev est installée
   *
   * ⚠️ LIMITATIONS :
   * - Android : L'Android ID est réinitialisé uniquement lors d'un factory reset complet
   * - iOS : L'IDFV est réinitialisé si l'utilisateur désinstalle TOUTES les apps du même développeur
   *
   * Pour un ban vraiment permanent, il faudrait combiner avec d'autres infos (numéro de téléphone, etc.)
   */
  async getUniqueDeviceId(): Promise<string> {
    // Retourner le cache si disponible
    if (this.cachedDeviceId) {
      return this.cachedDeviceId;
    }

    try {
      let deviceId: string;

      if (Platform.OS === 'android') {
        // Android : Utiliser l'Android ID
        // Cet ID est unique par téléphone et persiste après désinstallation
        // Il est réinitialisé uniquement lors d'un factory reset
        deviceId = await DeviceInfo.getAndroidId();
        console.log('🔑 Android ID obtenu:', deviceId);
      } else {
        // iOS : Utiliser l'Identifier For Vendor (IDFV)
        // Cet ID est unique par développeur et persiste après désinstallation
        // Il change seulement si l'utilisateur supprime TOUTES les apps du même développeur
        deviceId = await DeviceInfo.getUniqueId();
        console.log('🔑 iOS IDFV obtenu:', deviceId);
      }

      // Préfixer pour identifier la plateforme
      const prefix = Platform.OS === 'android' ? 'android' : 'ios';
      const finalId = `${prefix}_${deviceId}`;

      // Mettre en cache
      this.cachedDeviceId = finalId;

      console.log('✅ Device ID permanent généré:', finalId);
      return finalId;

    } catch (error) {
      console.error('❌ Erreur obtention Device ID unique:', error);

      // Fallback : générer un ID basé sur plusieurs attributs matériels
      // Ce n'est pas parfait mais mieux que rien
      return this.generateFallbackDeviceId();
    }
  }

  /**
   * Fallback en cas d'erreur : génère un ID basé sur plusieurs attributs matériels
   * Cet ID est moins fiable mais combine plusieurs facteurs pour être plus stable
   */
  private async generateFallbackDeviceId(): Promise<string> {
    try {
      // Combiner plusieurs attributs du téléphone
      const brand = await DeviceInfo.getBrand(); // ex: Samsung, Apple
      const model = await DeviceInfo.getModel(); // ex: SM-G973F, iPhone12,1
      const systemVersion = await DeviceInfo.getSystemVersion(); // ex: 11, 14.5
      const buildNumber = await DeviceInfo.getBuildNumber(); // ex: 1.0.0

      // Créer un hash simple basé sur ces attributs
      const combined = `${brand}_${model}_${systemVersion}_${buildNumber}`;
      const hash = this.simpleHash(combined);

      const fallbackId = `${Platform.OS}_fallback_${hash}`;
      console.log('⚠️ Utilisation du Device ID fallback:', fallbackId);

      this.cachedDeviceId = fallbackId;
      return fallbackId;

    } catch (error) {
      console.error('❌ Erreur génération fallback Device ID:', error);

      // Dernier recours : ID basé sur le timestamp (non idéal)
      const lastResortId = `${Platform.OS}_emergency_${Date.now()}`;
      console.error('🚨 Utilisation du Device ID d\'urgence (non permanent):', lastResortId);
      return lastResortId;
    }
  }

  /**
   * Hash simple pour créer un identifiant à partir d'une chaîne
   */
  private simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash).toString(36);
  }

  /**
   * Obtient des informations supplémentaires sur l'appareil
   * Utile pour la détection de fraude et le logging
   */
  async getDeviceInfo(): Promise<{
    deviceId: string;
    brand: string;
    model: string;
    systemName: string;
    systemVersion: string;
    isEmulator: boolean;
  }> {
    const deviceId = await this.getUniqueDeviceId();
    const brand = await DeviceInfo.getBrand();
    const model = await DeviceInfo.getModel();
    const systemName = DeviceInfo.getSystemName();
    const systemVersion = await DeviceInfo.getSystemVersion();
    const isEmulator = await DeviceInfo.isEmulator();

    return {
      deviceId,
      brand,
      model,
      systemName,
      systemVersion,
      isEmulator,
    };
  }

  /**
   * Réinitialise le cache (pour les tests uniquement)
   */
  resetCache(): void {
    this.cachedDeviceId = null;
    console.log('🔄 Cache Device ID réinitialisé');
  }
}

export const deviceIdService = new DeviceIdService();
