import React, { useCallback } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { NavigationContainer, DarkTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";

import { COLORS } from "./src/config/theme";
import HomeScreen from "./src/modules/discovery/HomeScreen";
import SearchScreen from "./src/modules/discovery/SearchScreen";
import { PlayerProvider } from "./src/modules/player/PlayerContext";
import MiniPlayer from "./src/modules/player/MiniPlayer";
import PlayerScreen from "./src/modules/player/PlayerScreen";
import { LibraryProvider, useLibrary } from "./src/modules/library/LibraryContext";
import AuthScreen from "./src/modules/library/AuthScreen";
import LibraryScreen from "./src/modules/library/LibraryScreen";
import SettingsModal from "./src/modules/library/SettingsModal";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: COLORS.primary,
    background: COLORS.background,
    card: COLORS.card,
    text: COLORS.textPrimary,
    border: COLORS.border,
  },
};

const TABS = [
  { name: "HomeTab", label: "Trang chủ", activeIcon: "home", inactiveIcon: "home-outline" },
  { name: "SearchTab", label: "Tìm kiếm", activeIcon: "search", inactiveIcon: "search-outline" },
  { name: "LibraryTab", label: "Thư viện", activeIcon: "library", inactiveIcon: "library-outline" },
];

// Thanh điều hướng 3 phân hệ chính kết hợp trình phát thu nhỏ
function BottomBarWithPlayer({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const openPlayer = useCallback(() => navigation.navigate("PlayerModal"), [navigation]);

  return (
    <View style={styles.tabHost}>
      <MiniPlayer onOpenPlayer={openPlayer} />
      <View style={[styles.tabRow, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {state.routes.map((route, idx) => {
          const focused = state.index === idx;
          const tab = TABS.find((t) => t.name === route.name) || TABS[0];
          return (
            <TouchableOpacity
              key={route.key}
              onPress={() => !focused && navigation.navigate(route.name)}
              activeOpacity={0.8}
              style={styles.tabBtn}
            >
              <Ionicons
                name={focused ? tab.activeIcon : tab.inactiveIcon}
                size={23}
                color={focused ? COLORS.primary : COLORS.textSecondary}
              />
              <Text style={[styles.tabLabel, { color: focused ? COLORS.primary : COLORS.textSecondary }]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

function MainTabs() {
  const renderTabBar = useCallback((props) => <BottomBarWithPlayer {...props} />, []);
  return (
    <Tab.Navigator tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="HomeTab" component={HomeScreen} />
      <Tab.Screen name="SearchTab" component={SearchScreen} />
      <Tab.Screen name="LibraryTab" component={LibraryScreen} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { currentUser, isAuthLoading } = useLibrary();

  if (isAuthLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!currentUser ? (
            <Stack.Screen name="Auth" component={AuthScreen} />
          ) : (
            <>
              <Stack.Screen name="MainTabs" component={MainTabs} />
              <Stack.Screen
                name="PlayerModal"
                component={PlayerScreen}
                options={{ presentation: "modal", animation: "slide_from_bottom" }}
              />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      {currentUser ? <SettingsModal /> : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor={COLORS.background} />
      <LibraryProvider>
        <PlayerProvider>
          <RootNavigator />
        </PlayerProvider>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
  },
  tabHost: { backgroundColor: COLORS.background },
  tabRow: {
    flexDirection: "row",
    backgroundColor: COLORS.background,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: 8,
  },
  tabBtn: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: "600" },
});

