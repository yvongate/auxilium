import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';

import EmergencyScreen from '../screens/EmergencyScreen';
import AlertFirefighterScreen from '../screens/AlertFirefighterScreen';

const Tab = createBottomTabNavigator();

const MainTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          position: 'absolute',
          bottom: 25,
          left: 20,
          right: 20,
          elevation: 0,
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          height: 70,
        },
        tabBarBackground: () => (
          <BlurView
            intensity={80}
            tint="light"
            style={{
              ...StyleSheet.absoluteFillObject,
              borderRadius: 25,
              overflow: 'hidden',
              backgroundColor: 'rgba(255, 255, 255, 0.8)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.3)',
              shadowColor: '#000',
              shadowOffset: {
                width: 0,
                height: 10,
              },
              shadowOpacity: 0.15,
              shadowRadius: 20,
            }}
          />
        ),
        tabBarActiveTintColor: '#EF4444',
        tabBarInactiveTintColor: '#9CA3AF',
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginBottom: 5,
        },
        tabBarIconStyle: {
          marginTop: 5,
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap;

          if (route.name === 'EmergencyTab') {
            iconName = focused ? 'alert-circle' : 'alert-circle-outline';
          } else if (route.name === 'AlertTab') {
            iconName = focused ? 'megaphone' : 'megaphone-outline';
          } else {
            iconName = 'help-circle-outline';
          }

          return (
            <View
              style={{
                width: 50,
                height: 50,
                borderRadius: 25,
                backgroundColor: focused ? 'rgba(239, 68, 68, 0.15)' : 'transparent',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <Ionicons name={iconName} size={focused ? 28 : 24} color={color} />
            </View>
          );
        },
      })}
    >
      <Tab.Screen
        name="EmergencyTab"
        component={EmergencyScreen}
        options={{
          tabBarLabel: 'Urgence',
        }}
      />
      <Tab.Screen
        name="AlertTab"
        component={AlertFirefighterScreen}
        options={{
          tabBarLabel: 'Alerte',
        }}
      />
    </Tab.Navigator>
  );
};

export default MainTabNavigator;
