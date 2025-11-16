import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as React from "react";
import { registerRootComponent } from "expo";
import { View, ActivityIndicator } from "react-native";
import { AuthProvider, useAuth } from "./src/contexts/AuthContext";
import OnboardingScreen from "./src/screens/Onboardingscreen";
import UserInfoScreen from "./src/screens/UserInfoScreen";
import MainTabNavigator from "./src/navigation/MainTabNavigator";
import VideoCallScreen from "./src/screens/VideoCallScreen";
import EmergencyChatScreen from "./src/screens/EmergencyChatScreen";

const Stack = createNativeStackNavigator();

function RootStack() {
  const { isLoggedIn, isLoading } = useAuth();

  // Afficher un loader pendant le chargement de l'état de connexion
  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator size="large" color="#EF4444" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false }}
      initialRouteName={isLoggedIn ? "Main" : "Onboarding"}
    >
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="UserInfo" component={UserInfoScreen} />
      <Stack.Screen name="Main" component={MainTabNavigator} />
      <Stack.Screen name="VideoCall" component={VideoCallScreen} />
      <Stack.Screen name="EmergencyChat" component={EmergencyChatScreen} />
    </Stack.Navigator>
  );
}

function App() {
  return (
    <AuthProvider>
      <NavigationContainer>
        <RootStack />
      </NavigationContainer>
    </AuthProvider>
  );
}

// Enregistrer l'application avec Expo
registerRootComponent(App);
