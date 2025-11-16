/**
 * Contexte d'authentification pour gérer l'état global de l'utilisateur
 * Permet de garder l'utilisateur connecté dans toute l'application
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { storageService, StoredUser } from '../services/storageService';

interface AuthContextType {
  user: StoredUser | null;
  isLoading: boolean;
  isLoggedIn: boolean;
  login: (user: StoredUser) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (updates: Partial<StoredUser>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Charger l'utilisateur au démarrage de l'app
  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      console.log('🔄 Chargement de l\'utilisateur...');
      const savedUser = await storageService.getUser();

      if (savedUser) {
        setUser(savedUser);
        console.log('✅ Utilisateur chargé:', savedUser.id);
      } else {
        console.log('ℹ️  Aucun utilisateur sauvegardé');
      }
    } catch (error) {
      console.error('❌ Erreur chargement utilisateur:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (userData: StoredUser) => {
    try {
      await storageService.saveUser(userData);
      setUser(userData);
      console.log('✅ Utilisateur connecté:', userData.id);
    } catch (error) {
      console.error('❌ Erreur connexion:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await storageService.logout();
      setUser(null);
      console.log('✅ Déconnexion réussie');
    } catch (error) {
      console.error('❌ Erreur déconnexion:', error);
      throw error;
    }
  };

  const updateUser = async (updates: Partial<StoredUser>) => {
    try {
      await storageService.updateUser(updates);
      if (user) {
        setUser({ ...user, ...updates });
      }
      console.log('✅ Utilisateur mis à jour');
    } catch (error) {
      console.error('❌ Erreur mise à jour utilisateur:', error);
      throw error;
    }
  };

  const value: AuthContextType = {
    user,
    isLoading,
    isLoggedIn: user !== null,
    login,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Hook pour utiliser le contexte d'authentification
 * Exemple : const { user, isLoggedIn, login, logout } = useAuth();
 */
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth doit être utilisé dans un AuthProvider');
  }

  return context;
};
