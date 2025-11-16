import { deviceIdService } from './deviceIdService';
import { appleAuthService } from './appleAuthService';
import { storageService } from './storageService';
import { Platform } from 'react-native';

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  createdAt: string;
}

export interface CardUploadResult {
  success: boolean;
  user?: User;
  error?: string;
}

class CardService {
  private baseUrl = 'https://auxilium-backend.onrender.com'; // Backend hébergé sur Render

  async createUser(personalInfo: {
    full_name: string;
    age: number;
    phone_number: string;
  }): Promise<CardUploadResult> {
    try {
      // 1. Obtenir le Device ID unique et permanent du téléphone
      const deviceId = await deviceIdService.getUniqueDeviceId();
      console.log('🔑 Device ID permanent du téléphone:', deviceId);

      // Obtenir les informations supplémentaires de l'appareil (pour logging/sécurité)
      const deviceInfo = await deviceIdService.getDeviceInfo();
      console.log('📱 Informations appareil:', deviceInfo);

      // 2. Sur iOS : Demander l'authentification avec Apple (protection maximale)
      let appleUserId: string | undefined;
      if (Platform.OS === 'ios') {
        try {
          const isAvailable = await appleAuthService.isAvailable();
          if (isAvailable) {
            console.log('🍎 Demande d\'authentification Apple...');
            const appleAuth = await appleAuthService.signIn();
            appleUserId = appleAuth.appleUserId;
            console.log('✅ Apple User ID obtenu:', appleUserId);
          } else {
            console.log('⚠️ Sign in with Apple non disponible sur cet appareil');
          }
        } catch (error: any) {
          if (error.message === 'CANCELED') {
            console.log('⚠️ Utilisateur a annulé l\'authentification Apple');
            return {
              success: false,
              error: 'Vous devez vous connecter avec Apple pour utiliser Auxilium sur iOS',
            };
          }
          console.error('❌ Erreur Sign in with Apple:', error);
          // Continuer sans Apple ID (fallback sur device_id uniquement)
        }
      }

      // 3. Créer l'utilisateur via l'API
      console.log('Création du compte utilisateur...');
      const userData = {
        device_id: deviceId,
        apple_user_id: appleUserId,  // Apple User ID (iOS uniquement, undefined sur Android)
        verified: true,
        full_name: personalInfo.full_name,
        age: personalInfo.age,
        phone_number: personalInfo.phone_number,
      };

      const response = await fetch(`${this.baseUrl}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      console.log('Response create user status:', response.status);

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Erreur création utilisateur:', errorData);
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }

      const user = await response.json();
      console.log('Utilisateur créé:', user);

      // Sauvegarder l'utilisateur en local pour le garder connecté
      await storageService.saveUser(user);
      await storageService.setOnboardingCompleted();
      console.log('✅ Session utilisateur sauvegardée');

      return {
        success: true,
        user: user,
      };
    } catch (error) {
      console.error('Erreur création compte:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur inconnue',
      };
    }
  }

  async getUserCards(userId: string): Promise<User[]> {
    try {
      const response = await fetch(`${this.baseUrl}/users/${userId}/cards`);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Erreur récupération cartes:', error);
      throw error;
    }
  }
}

export const cardService = new CardService();
