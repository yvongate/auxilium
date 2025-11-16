/**
 * Service pour gérer l'authentification avec Apple
 * Fournit un identifiant unique et permanent par compte Apple
 * Cet ID ne change JAMAIS, même après désinstallation/réinstallation
 */

import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';

export interface AppleAuthResult {
  appleUserId: string;
  email?: string;
  fullName?: {
    givenName?: string;
    familyName?: string;
  };
}

class AppleAuthService {
  /**
   * Vérifie si Sign in with Apple est disponible sur cet appareil
   * Disponible uniquement sur iOS 13+
   */
  async isAvailable(): Promise<boolean> {
    if (Platform.OS !== 'ios') {
      return false;
    }

    try {
      return await AppleAuthentication.isAvailableAsync();
    } catch (error) {
      console.error('Erreur vérification disponibilité Apple Auth:', error);
      return false;
    }
  }

  /**
   * Lance le processus d'authentification avec Apple
   * Affiche la popup native iOS pour se connecter avec Apple
   *
   * @returns AppleAuthResult avec l'identifiant unique permanent
   * @throws Error si l'utilisateur annule ou si une erreur survient
   */
  async signIn(): Promise<AppleAuthResult> {
    if (Platform.OS !== 'ios') {
      throw new Error('Sign in with Apple est disponible uniquement sur iOS');
    }

    try {
      console.log('🍎 Début Sign in with Apple...');

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        ],
      });

      console.log('✅ Sign in with Apple réussi !');
      console.log('🔑 Apple User ID:', credential.user);

      // ⚠️ IMPORTANT : email et fullName sont fournis UNIQUEMENT lors de la PREMIÈRE connexion
      // Lors des connexions suivantes, ils seront null
      // Il faut donc les sauvegarder en local dès la première fois
      if (credential.email) {
        console.log('📧 Email:', credential.email);
      }
      if (credential.fullName) {
        console.log('👤 Nom:', credential.fullName.givenName, credential.fullName.familyName);
      }

      return {
        appleUserId: credential.user,
        email: credential.email || undefined,
        fullName: credential.fullName ? {
          givenName: credential.fullName.givenName || undefined,
          familyName: credential.fullName.familyName || undefined,
        } : undefined,
      };

    } catch (error: any) {
      if (error.code === 'ERR_CANCELED') {
        console.log('⚠️ Utilisateur a annulé Sign in with Apple');
        throw new Error('CANCELED');
      }

      console.error('❌ Erreur Sign in with Apple:', error);
      throw new Error('Échec de l\'authentification avec Apple');
    }
  }

  /**
   * Vérifie l'état de la connexion Apple
   * Utile pour savoir si l'utilisateur est toujours connecté
   */
  async getCredentialState(appleUserId: string): Promise<'AUTHORIZED' | 'REVOKED' | 'NOT_FOUND' | 'TRANSFERRED'> {
    if (Platform.OS !== 'ios') {
      return 'NOT_FOUND';
    }

    try {
      const state = await AppleAuthentication.getCredentialStateAsync(appleUserId);

      switch (state) {
        case AppleAuthentication.AppleAuthenticationCredentialState.AUTHORIZED:
          return 'AUTHORIZED';
        case AppleAuthentication.AppleAuthenticationCredentialState.REVOKED:
          return 'REVOKED';
        case AppleAuthentication.AppleAuthenticationCredentialState.NOT_FOUND:
          return 'NOT_FOUND';
        case AppleAuthentication.AppleAuthenticationCredentialState.TRANSFERRED:
          return 'TRANSFERRED';
        default:
          return 'NOT_FOUND';
      }
    } catch (error) {
      console.error('Erreur vérification credential state:', error);
      return 'NOT_FOUND';
    }
  }

  /**
   * Déconnexion (côté client uniquement)
   * Note: Cela ne révoque pas réellement les credentials Apple
   * Il faut que l'utilisateur le fasse dans les paramètres iOS
   */
  async signOut(): Promise<void> {
    // Sur iOS, on ne peut pas vraiment "déconnecter" un utilisateur
    // C'est géré par le système iOS dans Réglages > Apple ID > Mot de passe et sécurité
    console.log('ℹ️ Sign out Apple (local uniquement)');
    // Supprimer les données locales stockées
  }
}

export const appleAuthService = new AppleAuthService();
