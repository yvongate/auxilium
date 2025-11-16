import { useNavigation } from "@react-navigation/native";
import LottieView from "lottie-react-native";
import React, { useState } from "react";
import {
    Dimensions,
    FlatList,
    NativeScrollEvent,
    NativeSyntheticEvent,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
    ActivityIndicator,
    Alert,
    Platform,
} from "react-native";
import * as AppleAuthentication from 'expo-apple-authentication';
import { authService } from '../services/authService';
import { useAuth } from '../contexts/AuthContext';

const { width, height } = Dimensions.get("window");

const slides = [
  {
    id: "1",
    backgroundColor: "#FFFFFF",
    lottieSource: require("../assets/hopital.json"),
    title: "Urgence Médicale",
    subtitle: "Assistance médicale d'urgence disponible 24/7",
  },
  {
    id: "2",
    backgroundColor: "#FFFFFF",
    lottieSource: require("../assets/battement.json"),
    title: "Réponse Rapide",
    subtitle: "Les pompiers notifiés instantanément",
  },
  {
    id: "3",
    backgroundColor: "#FFFFFF",
    lottieSource: require("../assets/pompier.json"),
    title: "Appel Vidéo Direct",
    subtitle: "Communication directe avec les secours",
  },
];

interface SlideItem {
  id: string;
  backgroundColor: string;
  lottieSource: any;
  title: string;
  subtitle: string;
}

const Slide = ({
  item,
  currentIndex,
  totalSlides,
}: {
  item: SlideItem;
  currentIndex: number;
  totalSlides: number;
}) => {
  return (
    <View
      style={{
        width: width,
        height: height,
        backgroundColor: '#FFFFFF',
      }}
    >
      {/* Indicateurs de pagination - minimalistes */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "center",
          paddingTop: 60,
          paddingBottom: 30,
        }}
      >
        {Array.from({ length: totalSlides }, (_, index) => (
          <View
            key={index}
            style={{
              height: 2,
              width: currentIndex === index ? 32 : 8,
              backgroundColor: currentIndex === index ? '#E63946' : '#E5E5E5',
              marginHorizontal: 4,
              borderRadius: 1,
            }}
          />
        ))}
      </View>

      {/* Contenu principal */}
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 40,
          paddingBottom: 160,
        }}
      >
        <LottieView
          source={item.lottieSource}
          autoPlay
          loop
          style={{
            width: width * 0.6,
            height: height * 0.3,
          }}
        />
        <View
          style={{
            marginTop: 48,
            alignItems: "center",
          }}
        >
          <Text
            style={{
              color: '#1A1A1A',
              fontSize: 32,
              fontWeight: '700',
              textAlign: "center",
              marginBottom: 16,
              letterSpacing: -0.5,
            }}
          >
            {item.title}
          </Text>
          <Text
            style={{
              color: '#666666',
              fontSize: 16,
              fontWeight: '400',
              textAlign: "center",
              lineHeight: 24,
              letterSpacing: 0.2,
            }}
          >
            {item.subtitle}
          </Text>
        </View>
      </View>
    </View>
  );
};

const OnboardingScreen = () => {
  const navigation = useNavigation<any>();
  const { login } = useAuth();
  const [currentSlideIndex, setCurrentSlideIndex] = React.useState(0);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const flatListRef = React.useRef<FlatList<SlideItem>>(null);

  const updateCurrentSlideIndex = (
    e: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const contentOffsetX = e.nativeEvent.contentOffset.x;
    const currentIndex = Math.round(contentOffsetX / width);
    setCurrentSlideIndex(currentIndex);
  };

  const goToNextSlide = () => {
    const nextSlideIndex = currentSlideIndex + 1;
    if (nextSlideIndex < slides.length) {
      const offset = nextSlideIndex * width;
      flatListRef?.current?.scrollToOffset({ offset, animated: true });
      setCurrentSlideIndex(nextSlideIndex);
    }
  };

  /**
   * Gère la création du compte (différent selon la plateforme)
   */
  const handleStartUsingApp = async () => {
    if (isAuthenticating) return;

    setIsAuthenticating(true);

    try {
      const result = await authService.signInOrCreateAccount();

      if (result.success && result.user) {
        console.log('Authentification réussie:', result.user);

        // IMPORTANT: Mettre à jour le contexte AuthContext
        // Cela permet à toute l'app d'avoir accès aux données utilisateur
        await login(result.user);

        // Navigation vers l'écran des informations personnelles
        navigation.replace('UserInfo', { userId: result.user.id });
      } else {
        setIsAuthenticating(false);
        Alert.alert(
          'Erreur',
          result.error || 'Impossible de créer le compte'
        );
      }
    } catch (error) {
      console.error('Erreur authentification:', error);
      setIsAuthenticating(false);
      Alert.alert(
        'Erreur',
        'Une erreur est survenue lors de la création du compte'
      );
    }
  };

  const onSkip = () => {
    // Aller au dernier slide
    const offset = (slides.length - 1) * width;
    flatListRef?.current?.scrollToOffset({ offset, animated: true });
    setCurrentSlideIndex(slides.length - 1);
  };

  const currentSlide = slides[currentSlideIndex];
  const isLastSlide = currentSlideIndex === slides.length - 1;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: currentSlide.backgroundColor,
      }}
    >
      <StatusBar
        backgroundColor={currentSlide.backgroundColor}
        barStyle={
          currentSlide.backgroundColor === "#FFFFFF"
            ? "dark-content"
            : "light-content"
        }
        translucent={false}
      />

      {/* FlatList avec les slides */}
      <FlatList
        ref={flatListRef}
        onMomentumScrollEnd={updateCurrentSlideIndex}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        horizontal
        data={slides}
        pagingEnabled
        bounces={false}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <Slide
            item={item}
            currentIndex={currentSlideIndex}
            totalSlides={slides.length}
          />
        )}
        snapToAlignment="center"
        decelerationRate="fast"
      />

      {/* Boutons PASSER et SUIVANT - Design minimaliste */}
      {currentSlideIndex !== slides.length - 1 && (
        <View
          style={{
            position: "absolute",
            bottom: 50,
            left: 32,
            right: 32,
            flexDirection: "row",
            gap: 16,
          }}
        >
          {/* Bouton PASSER */}
          <TouchableOpacity
            style={{
              flex: 1,
              height: 56,
              borderRadius: 12,
              borderColor: "#E5E5E5",
              borderWidth: 1.5,
              backgroundColor: "#FFFFFF",
              justifyContent: "center",
              alignItems: "center",
            }}
            onPress={onSkip}
            activeOpacity={0.7}
          >
            <Text
              style={{
                fontWeight: "600",
                fontSize: 15,
                color: "#666666",
                letterSpacing: 0.3,
              }}
            >
              Passer
            </Text>
          </TouchableOpacity>

          {/* Bouton SUIVANT */}
          <TouchableOpacity
            style={{
              flex: 1,
              height: 56,
              borderRadius: 12,
              backgroundColor: "#E63946",
              justifyContent: "center",
              alignItems: "center",
              shadowColor: "#E63946",
              shadowOffset: {
                width: 0,
                height: 4,
              },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 6,
            }}
            onPress={goToNextSlide}
            activeOpacity={0.8}
          >
            <Text
              style={{
                fontWeight: "600",
                fontSize: 15,
                color: "#FFFFFF",
                letterSpacing: 0.3,
              }}
            >
              Suivant
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Écran final avec bouton de connexion/création compte - Design minimaliste */}
      {isLastSlide && (
        <View
          style={{
            position: "absolute",
            bottom: 50,
            left: 32,
            right: 32,
            alignItems: "center",
          }}
        >
          {/* iOS: Bouton Sign in with Apple */}
          {Platform.OS === 'ios' && !isAuthenticating && (
            <>
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={12}
                style={{
                  width: width - 64,
                  height: 56,
                  marginBottom: 12,
                }}
                onPress={handleStartUsingApp}
              />
              <Text
                style={{
                  color: "#666666",
                  fontSize: 13,
                  fontWeight: '400',
                  textAlign: "center",
                  paddingHorizontal: 20,
                  lineHeight: 18,
                }}
              >
                Connexion sécurisée avec votre compte Apple
              </Text>
            </>
          )}

          {/* Android: Bouton simple */}
          {Platform.OS === 'android' && !isAuthenticating && (
            <>
              <TouchableOpacity
                onPress={handleStartUsingApp}
                style={{
                  height: 56,
                  borderRadius: 12,
                  backgroundColor: "#E63946",
                  justifyContent: "center",
                  alignItems: "center",
                  width: width - 64,
                  shadowColor: "#E63946",
                  shadowOffset: {
                    width: 0,
                    height: 4,
                  },
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                  elevation: 6,
                  marginBottom: 12,
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={{
                    fontWeight: "600",
                    fontSize: 16,
                    color: "#FFFFFF",
                    letterSpacing: 0.3,
                  }}
                >
                  Commencer
                </Text>
              </TouchableOpacity>
              <Text
                style={{
                  color: "#666666",
                  fontSize: 13,
                  fontWeight: '400',
                  textAlign: "center",
                  paddingHorizontal: 20,
                  lineHeight: 18,
                }}
              >
                Votre compte sera créé automatiquement
              </Text>
            </>
          )}

          {/* Loading */}
          {isAuthenticating && (
            <View
              style={{
                height: 56,
                borderRadius: 12,
                backgroundColor: "#F5F5F5",
                width: width - 64,
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <ActivityIndicator color="#E63946" size="small" />
              <Text
                style={{
                  color: "#666666",
                  fontSize: 15,
                  fontWeight: "500",
                  marginLeft: 12,
                }}
              >
                {Platform.OS === 'ios' ? 'Authentification...' : 'Création du compte...'}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

export default OnboardingScreen;