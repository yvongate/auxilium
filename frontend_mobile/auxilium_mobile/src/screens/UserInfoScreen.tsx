import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, BorderRadius, Typography, Shadows } from '../theme/colors';
import { useAuth } from '../contexts/AuthContext';

interface UserInfoScreenProps {
  route: {
    params: {
      userId: number;
    };
  };
}

const UserInfoScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // États de validation
  const [fullNameValid, setFullNameValid] = useState(false);
  const [ageValid, setAgeValid] = useState(false);
  const [phoneValid, setPhoneValid] = useState(false);

  // Validation en temps réel
  const handleNameChange = (text: string) => {
    setFullName(text);
    setFullNameValid(text.trim().length >= 3);
  };

  const handleAgeChange = (text: string) => {
    setAge(text);
    const ageNum = parseInt(text);
    setAgeValid(!isNaN(ageNum) && ageNum >= 1 && ageNum <= 120);
  };

  const handlePhoneChange = (text: string) => {
    setPhoneNumber(text);
    setPhoneValid(text.trim().length >= 8);
  };

  const validateInputs = (): boolean => {
    if (!fullNameValid) {
      Alert.alert('Erreur', 'Veuillez entrer votre nom complet (minimum 3 caractères)');
      return false;
    }

    if (!ageValid) {
      Alert.alert('Erreur', 'Veuillez entrer un âge valide (1-120)');
      return false;
    }

    if (!phoneValid) {
      Alert.alert('Erreur', 'Veuillez entrer un numéro de téléphone valide (minimum 8 chiffres)');
      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    if (!validateInputs()) {
      return;
    }

    setIsLoading(true);

    try {
      const userId = user?.id || route.params?.userId;
      if (!userId) {
        throw new Error('ID utilisateur introuvable');
      }

      const response = await fetch(
        `https://auxilium-backend.onrender.com/users/${userId}/info`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            full_name: fullName.trim(),
            age: parseInt(age),
            phone_number: phoneNumber.trim(),
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Erreur lors de la mise à jour');
      }

      const updatedUser = await response.json();
      console.log('Informations utilisateur enregistrées:', updatedUser);

      // Navigate to Main screen
      navigation.replace('Main');
    } catch (error) {
      console.error('Erreur enregistrement informations:', error);
      Alert.alert(
        'Erreur',
        error instanceof Error ? error.message : 'Impossible d\'enregistrer vos informations'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Calculer la progression
  const filledFields = [fullNameValid, ageValid, phoneValid].filter(Boolean).length;
  const progress = (filledFields / 3) * 100;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.iconContainer}>
                <Ionicons name="clipboard-outline" size={32} color={Colors.primary} />
              </View>
              <Text style={styles.title}>Vos informations</Text>
              <Text style={styles.subtitle}>
                Pour une meilleure prise en charge en cas d'urgence
              </Text>

              {/* Progress indicator */}
              <View style={styles.progressContainer}>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${progress}%` }]} />
                </View>
                <Text style={styles.progressText}>{filledFields}/3 champs remplis</Text>
              </View>
            </View>

            {/* Form */}
            <View style={styles.form}>
              {/* Full Name Card */}
              <View style={[styles.inputCard, fullNameValid && styles.inputCardValid]}>
                <View style={styles.labelRow}>
                  <Ionicons name="person" size={20} color={Colors.primary} />
                  <Text style={styles.label}>Nom complet</Text>
                  {fullNameValid && (
                    <Ionicons name="checkmark-circle" size={20} color={Colors.success} style={styles.checkmark} />
                  )}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Jean Dupont"
                  placeholderTextColor={Colors.text.disabled}
                  value={fullName}
                  onChangeText={handleNameChange}
                  autoCapitalize="words"
                  returnKeyType="next"
                  editable={!isLoading}
                />
              </View>

              {/* Age Card */}
              <View style={[styles.inputCard, ageValid && styles.inputCardValid]}>
                <View style={styles.labelRow}>
                  <Ionicons name="calendar" size={20} color={Colors.primary} />
                  <Text style={styles.label}>Âge</Text>
                  {ageValid && (
                    <Ionicons name="checkmark-circle" size={20} color={Colors.success} style={styles.checkmark} />
                  )}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: 25"
                  placeholderTextColor={Colors.text.disabled}
                  value={age}
                  onChangeText={handleAgeChange}
                  keyboardType="number-pad"
                  returnKeyType="next"
                  maxLength={3}
                  editable={!isLoading}
                />
              </View>

              {/* Phone Number Card */}
              <View style={[styles.inputCard, phoneValid && styles.inputCardValid]}>
                <View style={styles.labelRow}>
                  <Ionicons name="call" size={20} color={Colors.primary} />
                  <Text style={styles.label}>Numéro de téléphone</Text>
                  {phoneValid && (
                    <Ionicons name="checkmark-circle" size={20} color={Colors.success} style={styles.checkmark} />
                  )}
                </View>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: 0701020304"
                  placeholderTextColor={Colors.text.disabled}
                  value={phoneNumber}
                  onChangeText={handlePhoneChange}
                  keyboardType="phone-pad"
                  returnKeyType="done"
                  editable={!isLoading}
                  onSubmitEditing={handleSubmit}
                />
              </View>

              {/* Info Banner */}
              <View style={styles.infoBanner}>
                <Ionicons name="information-circle" size={20} color="#1976D2" />
                <Text style={styles.infoBannerText}>
                  Ces informations permettront aux secours de mieux vous identifier et vous porter assistance.
                </Text>
              </View>

              {/* Submit Button */}
              <TouchableOpacity
                style={[
                  styles.button,
                  (isLoading || !fullNameValid || !ageValid || !phoneValid) && styles.buttonDisabled
                ]}
                onPress={handleSubmit}
                disabled={isLoading || !fullNameValid || !ageValid || !phoneValid}
                activeOpacity={0.8}
              >
                {isLoading ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <>
                    <Text style={styles.buttonText}>Continuer</Text>
                    <Ionicons name="arrow-forward" size={20} color={Colors.white} style={{ marginLeft: 8 }} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: Spacing.xl,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
  },
  header: {
    marginBottom: Spacing.xl,
    alignItems: 'center',
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: Typography.fontSize.xxl,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: Typography.fontSize.md,
    color: Colors.text.secondary,
    lineHeight: Typography.fontSize.md * Typography.lineHeight.normal,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  progressContainer: {
    width: '100%',
    marginTop: Spacing.lg,
  },
  progressBar: {
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.sm,
  },
  progressText: {
    fontSize: Typography.fontSize.xs,
    color: Colors.text.secondary,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  form: {
    flex: 1,
  },
  inputCard: {
    backgroundColor: Colors.white,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 2,
    borderColor: Colors.border,
    ...Shadows.small,
  },
  inputCardValid: {
    borderColor: Colors.success,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  label: {
    fontSize: Typography.fontSize.md,
    fontWeight: Typography.fontWeight.semibold,
    color: Colors.text.primary,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  checkmark: {
    marginLeft: 'auto',
  },
  input: {
    fontSize: Typography.fontSize.lg,
    color: Colors.text.primary,
    paddingVertical: Spacing.xs,
  },
  infoBanner: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: '#90CAF9',
  },
  infoBannerText: {
    flex: 1,
    fontSize: Typography.fontSize.sm,
    color: '#1565C0',
    marginLeft: Spacing.sm,
    lineHeight: Typography.fontSize.sm * Typography.lineHeight.relaxed,
  },
  button: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    minHeight: 56,
    ...Shadows.medium,
  },
  buttonDisabled: {
    backgroundColor: Colors.text.disabled,
    ...Shadows.small,
  },
  buttonText: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.semibold,
    color: Colors.white,
  },
});

export default UserInfoScreen;
