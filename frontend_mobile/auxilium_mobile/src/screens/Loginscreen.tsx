import React, { useState, useEffect, useRef } from "react";
import {
    ActivityIndicator,
    Alert,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { cardService, CardUploadResult } from "../services/cardService";
import { useAuth } from "../contexts/AuthContext";

const Loginscreen = () => {
  const navigation = useNavigation<any>();
  const { login } = useAuth();
  const [step, setStep] = useState("intro"); // intro, personal_info, done
  const [isLoading, setIsLoading] = useState(false);
  const navigationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Informations personnelles
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (navigationTimeoutRef.current) {
        clearTimeout(navigationTimeoutRef.current);
      }
    };
  }, []);

  const submitPersonalInfo = async () => {
    // Validation
    if (!fullName.trim()) {
      Alert.alert("Erreur", "Veuillez entrer votre nom complet");
      return;
    }
    if (!age.trim() || isNaN(Number(age)) || Number(age) < 1 || Number(age) > 120) {
      Alert.alert("Erreur", "Veuillez entrer un âge valide");
      return;
    }
    if (!phoneNumber.trim() || phoneNumber.length < 8) {
      Alert.alert("Erreur", "Veuillez entrer un numéro de téléphone valide");
      return;
    }

    setIsLoading(true);
    try {
      // Créer l'utilisateur avec les informations personnelles
      const result: CardUploadResult = await cardService.createUser({
        full_name: fullName.trim(),
        age: Number(age),
        phone_number: phoneNumber.trim()
      });

      if (result.success && result.user) {
        console.log("Utilisateur créé:", result.user);

        // Mettre à jour le contexte d'authentification
        await login(result.user);

        setStep("done");

        // Rediriger vers l'écran d'urgence après 1 seconde
        if (navigationTimeoutRef.current) {
          clearTimeout(navigationTimeoutRef.current);
        }
        navigationTimeoutRef.current = setTimeout(() => {
          navigation.replace("emergency", { userId: result.user.id });
        }, 1000);
      } else {
        // Vérifier si c'est un blocage de compte
        if (result.error?.includes("bloqué") || result.error?.includes("blocked")) {
          Alert.alert(
            "Compte bloqué",
            "Votre compte a été bloqué pour faux signalement d'urgence.\n\nVous ne pouvez plus utiliser cette application.\n\nSi vous pensez qu'il s'agit d'une erreur, veuillez contacter les services d'urgence.",
            [{ text: "OK" }],
            { cancelable: false }
          );
        } else {
          Alert.alert(
            "Erreur",
            result.error || "Impossible d'enregistrer les informations"
          );
        }
      }
    } catch (error: any) {
      console.error("Erreur création compte:", error);
      // Vérifier si c'est un blocage de compte
      if (error?.message?.includes("bloqué") || error?.message?.includes("blocked") || error?.message?.includes("403")) {
        Alert.alert(
          "Compte bloqué",
          "Votre compte a été bloqué pour faux signalement d'urgence.\n\nVous ne pouvez plus utiliser cette application.\n\nSi vous pensez qu'il s'agit d'une erreur, veuillez contacter les services d'urgence.",
          [{ text: "OK" }],
          { cancelable: false }
        );
      } else {
        Alert.alert("Erreur", "Impossible de créer le compte");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartRegistration = () => {
    setStep("personal_info");
  };

  // Écran d'introduction
  if (step === "intro") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          {/* Icône */}
          <View style={styles.iconContainer}>
            <View style={styles.cardIcon}>
              <Text style={styles.cardIconText}>🚨</Text>
            </View>
          </View>

          {/* Titre principal */}
          <Text style={styles.title}>Bienvenue sur Auxilium</Text>

          {/* Description */}
          <Text style={styles.description}>
            L'application d'urgence qui vous met en relation avec les secours
          </Text>

          <Text style={styles.subDescription}>
            Pour commencer, nous avons besoin de quelques informations
          </Text>

          {/* Instructions */}
          <View style={styles.instructionsContainer}>
            <Text style={styles.instructionsTitle}>Pourquoi ces informations ?</Text>
            <Text style={styles.instruction}>
              • Identification rapide en cas d'urgence
            </Text>
            <Text style={styles.instruction}>
              • Meilleure prise en charge par les secours
            </Text>
            <Text style={styles.instruction}>
              • Gain de temps précieux pendant l'intervention
            </Text>
          </View>

          {/* Bouton de démarrage */}
          <TouchableOpacity
            style={styles.scanButton}
            onPress={handleStartRegistration}
            activeOpacity={0.8}
          >
            <Text style={styles.scanButtonText}>Commencer</Text>
          </TouchableOpacity>

          {/* Note de sécurité */}
          <Text style={styles.securityNote}>
            🔒 Vos données sont sécurisées et cryptées
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // Formulaire d'informations personnelles
  if (step === "personal_info") {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.content}>
              <View style={styles.iconContainer}>
                <View style={styles.cardIcon}>
                  <Text style={styles.cardIconText}>👤</Text>
                </View>
              </View>

              <Text style={styles.title}>Vos informations</Text>
              <Text style={styles.description}>
                Pour une meilleure prise en charge en cas d'urgence
              </Text>

              <View style={styles.formContainer}>
                <Text style={styles.inputLabel}>Nom complet *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Jean Dupont"
                  placeholderTextColor="#999"
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  autoCorrect={false}
                  editable={!isLoading}
                />

                <Text style={styles.inputLabel}>Âge *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="25"
                  placeholderTextColor="#999"
                  value={age}
                  onChangeText={setAge}
                  keyboardType="number-pad"
                  maxLength={3}
                  editable={!isLoading}
                />

                <Text style={styles.inputLabel}>Numéro de téléphone *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="+33 6 12 34 56 78"
                  placeholderTextColor="#999"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  keyboardType="phone-pad"
                  editable={!isLoading}
                />
              </View>

              <TouchableOpacity
                style={[styles.scanButton, isLoading && styles.scanButtonDisabled]}
                onPress={submitPersonalInfo}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.scanButtonText}>Créer mon compte</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.backButton}
                onPress={() => setStep("intro")}
                disabled={isLoading}
              >
                <Text style={styles.backButtonText}>← Retour</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // Terminé
  if (step === "done") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <View style={styles.iconContainer}>
            <View style={styles.successIcon}>
              <Text style={styles.successIconText}>✅</Text>
            </View>
          </View>
          <Text style={styles.title}>Inscription réussie !</Text>
          <Text style={styles.description}>
            Votre compte a été créé avec succès
          </Text>
          <Text style={styles.subDescription}>
            Vous pouvez maintenant utiliser l&apos;application
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return null;
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  iconContainer: {
    marginBottom: 32,
  },
  cardIcon: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#e3f2fd",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#2196f3",
  },
  cardIconText: {
    fontSize: 48,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#1a1a1a",
    textAlign: "center",
    marginBottom: 16,
  },
  description: {
    fontSize: 18,
    color: "#666",
    textAlign: "center",
    marginBottom: 12,
    lineHeight: 24,
  },
  subDescription: {
    fontSize: 16,
    color: "#888",
    textAlign: "center",
    marginBottom: 32,
    lineHeight: 22,
  },
  instructionsContainer: {
    backgroundColor: "#fff",
    padding: 20,
    borderRadius: 12,
    marginBottom: 32,
    width: "100%",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  instructionsTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1a1a1a",
    marginBottom: 12,
  },
  instruction: {
    fontSize: 16,
    color: "#666",
    marginBottom: 8,
    lineHeight: 22,
  },
  scanButton: {
    backgroundColor: "#2196f3",
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 25,
    marginBottom: 24,
    width: "100%",
    shadowColor: "#2196f3",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 8,
  },
  scanButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  securityNote: {
    fontSize: 14,
    color: "#4caf50",
    textAlign: "center",
    fontWeight: "500",
  },
  successIcon: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#e8f5e8",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#4caf50",
  },
  successIconText: {
    fontSize: 48,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
  },
  formContainer: {
    width: "100%",
    marginTop: 24,
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1a1a1a",
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    fontSize: 16,
    color: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  scanButtonDisabled: {
    backgroundColor: "#CCCCCC",
    shadowOpacity: 0.1,
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  backButtonText: {
    color: "#2196f3",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
});

export default Loginscreen;
