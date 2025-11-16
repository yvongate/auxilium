/**
 * Service de stockage local pour persister les données utilisateur
 * Permet de garder l'utilisateur connecté entre les sessions
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEYS = {
  USER_DATA: '@auxilium_user_data',
  IS_ONBOARDED: '@auxilium_is_onboarded',
};

export interface StoredUser {
  id: number;
  device_id: string;
  apple_user_id?: string;
  card_recto_url?: string;
  card_verso_url?: string;
  verified: boolean;
  created_at: string;
}

class StorageService {
  /**
   * Sauvegarder les données utilisateur après inscription/connexion
   */
  async saveUser(user: StoredUser): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user));
      console.log('✅ Utilisateur sauvegardé en local:', user.id);
    } catch (error) {
      console.error('❌ Erreur sauvegarde utilisateur:', error);
      throw error;
    }
  }

  /**
   * Récupérer les données utilisateur sauvegardées
   * Retourne null si aucun utilisateur n'est connecté
   */
  async getUser(): Promise<StoredUser | null> {
    try {
      const userData = await AsyncStorage.getItem(STORAGE_KEYS.USER_DATA);

      if (userData === null) {
        console.log('ℹ️  Aucun utilisateur connecté');
        return null;
      }

      const user = JSON.parse(userData) as StoredUser;
      console.log('✅ Utilisateur récupéré:', user.id);
      return user;
    } catch (error) {
      console.error('❌ Erreur récupération utilisateur:', error);
      return null;
    }
  }

  /**
   * Vérifier si un utilisateur est connecté
   */
  async isUserLoggedIn(): Promise<boolean> {
    const user = await this.getUser();
    return user !== null;
  }

  /**
   * Déconnecter l'utilisateur (supprimer les données locales)
   */
  async logout(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.USER_DATA);
      console.log('✅ Utilisateur déconnecté');
    } catch (error) {
      console.error('❌ Erreur déconnexion:', error);
      throw error;
    }
  }

  /**
   * Marquer l'onboarding comme complété
   */
  async setOnboardingCompleted(): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.IS_ONBOARDED, 'true');
      console.log('✅ Onboarding marqué comme complété');
    } catch (error) {
      console.error('❌ Erreur sauvegarde onboarding:', error);
    }
  }

  /**
   * Vérifier si l'utilisateur a déjà fait l'onboarding
   */
  async hasCompletedOnboarding(): Promise<boolean> {
    try {
      const value = await AsyncStorage.getItem(STORAGE_KEYS.IS_ONBOARDED);
      return value === 'true';
    } catch (error) {
      console.error('❌ Erreur vérification onboarding:', error);
      return false;
    }
  }

  /**
   * Réinitialiser toutes les données (pour debug/test)
   */
  async clearAll(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.USER_DATA,
        STORAGE_KEYS.IS_ONBOARDED,
      ]);
      console.log('✅ Toutes les données locales supprimées');
    } catch (error) {
      console.error('❌ Erreur suppression données:', error);
      throw error;
    }
  }

  /**
   * Mettre à jour les données utilisateur (après modification)
   */
  async updateUser(updates: Partial<StoredUser>): Promise<void> {
    const currentUser = await this.getUser();
    if (!currentUser) {
      throw new Error('Aucun utilisateur connecté');
    }

    const updatedUser = { ...currentUser, ...updates };
    await this.saveUser(updatedUser);
  }
}

export const storageService = new StorageService();
