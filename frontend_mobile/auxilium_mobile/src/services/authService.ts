/**
 * Service d'authentification simplifié
 *
 * iOS: Utilise Sign in with Apple (obligatoire)
 * Android: Utilise l'Android ID automatiquement
 *
 * Plus besoin de scanner les cartes d'identité
 */

import { Platform } from 'react-native';
import { deviceIdService } from './deviceIdService';
import { appleAuthService } from './appleAuthService';
import { storageService } from './storageService';

export interface User {
  id: number;
  device_id?: string;
  apple_user_id?: string;
  verified: boolean;
  created_at: string;
}

export interface AuthResult {
  success: boolean;
  user?: User;
  error?: string;
}

class AuthService {
  private baseUrl = 'https://auxilium-backend.onrender.com';

  /**
   * Créer ou récupérer un compte utilisateur
   *
   * iOS: Demande Sign in with Apple (obligatoire)
   * Android: Utilise automatiquement l'Android ID
   */
  async signInOrCreateAccount(): Promise<AuthResult> {
    try {
      if (Platform.OS === 'ios') {
        // iOS: Sign in with Apple obligatoire
        return await this.signInWithApple();
      } else {
        // Android: Créer le compte automatiquement avec l'Android ID
        return await this.signInWithAndroidId();
      }
    } catch (error) {
      console.error('Erreur authentification:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur inconnue'
      };
    }
  }

  /**
   * iOS: Connexion avec Sign in with Apple
   */
  private async signInWithApple(): Promise<AuthResult> {
    try {
      // Vérifier la disponibilité
      const isAvailable = await appleAuthService.isAvailable();
      if (!isAvailable) {
        throw new Error('Sign in with Apple n\'est pas disponible sur cet appareil (iOS 13+ requis)');
      }

      console.log('Demande d\'authentification Apple...');

      // Demander l'authentification Apple
      const appleAuth = await appleAuthService.signIn();

      console.log('Apple User ID obtenu:', appleAuth.appleUserId);

      // Créer ou récupérer l'utilisateur via l'API
      const userData = {
        apple_user_id: appleAuth.appleUserId,
        device_id: null, // Pas de device_id sur iOS avec Apple Sign In
        verified: true
      };

      const response = await fetch(`${this.baseUrl}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }

      const user = await response.json();
      console.log('Utilisateur créé/récupéré:', user);

      // Sauvegarder en local
      await storageService.saveUser(user);
      await storageService.setOnboardingCompleted();
      console.log('Session utilisateur sauvegardée');

      return {
        success: true,
        user: user,
      };

    } catch (error: any) {
      console.error('Erreur Sign in with Apple:', error);

      if (error.message === 'CANCELED') {
        return {
          success: false,
          error: 'Vous devez vous connecter avec Apple pour utiliser Auxilium sur iOS'
        };
      }

      return {
        success: false,
        error: error.message || 'Erreur d\'authentification avec Apple'
      };
    }
  }

  /**
   * Android: Connexion automatique avec Android ID
   */
  private async signInWithAndroidId(): Promise<AuthResult> {
    try {
      // Obtenir l'Android ID unique de l'appareil
      const deviceId = await deviceIdService.getUniqueDeviceId();
      console.log('Android Device ID obtenu:', deviceId);

      // Créer ou récupérer l'utilisateur via l'API
      const userData = {
        device_id: deviceId,
        apple_user_id: null, // Pas d'Apple ID sur Android
        verified: true
      };

      const response = await fetch(`${this.baseUrl}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
      }

      const user = await response.json();
      console.log('Utilisateur créé/récupéré:', user);

      // Sauvegarder en local
      await storageService.saveUser(user);
      await storageService.setOnboardingCompleted();
      console.log('Session utilisateur sauvegardée');

      return {
        success: true,
        user: user,
      };

    } catch (error) {
      console.error('Erreur création compte Android:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur de création du compte'
      };
    }
  }

  /**
   * Vérifier si un utilisateur est déjà connecté
   */
  async checkExistingSession(): Promise<User | null> {
    try {
      const user = await storageService.getUser();
      return user;
    } catch (error) {
      console.error('Erreur vérification session:', error);
      return null;
    }
  }

  /**
   * Déconnexion
   */
  async signOut(): Promise<void> {
    try {
      await storageService.clearUser();
      await storageService.clearOnboardingCompleted();
      console.log('Déconnexion réussie');
    } catch (error) {
      console.error('Erreur déconnexion:', error);
    }
  }
}

export const authService = new AuthService();
