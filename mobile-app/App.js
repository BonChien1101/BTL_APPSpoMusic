import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  AppState,
  Alert,
  Platform,
  StyleSheet,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { NavigationContainer, DarkTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";

import { COLORS } from "./src/config/theme";
import HomeScreen from "./src/modules/discovery/HomeScreen";
import SearchScreen from "./src/modules/discovery/SearchScreen";
import { PlayerProvider, usePlayer } from "./src/modules/player/PlayerContext";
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

const emptyHeader = () => null;

if (Platform.OS === "web" && typeof window !== "undefined") {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join("\n\n");
    if (Array.isArray(buttons) && buttons.length >= 2) {
      const cancelBtn = buttons.find((b) => b?.style === "cancel") || buttons[0];
      const actionBtn = buttons.find((b) => b !== cancelBtn) || buttons[buttons.length - 1];
      if (window.confirm(text)) {
        actionBtn?.onPress?.();
      } else {
        cancelBtn?.onPress?.();
      }
      return;
    }
    window.alert(text);
    if (Array.isArray(buttons) && buttons[0]?.onPress) {
      buttons[0].onPress();
    }
  };
}

function BottomBarWithPlayer({ state, navigation }) {
  const insets = useSafeAreaInsets();

  const openPlayer = useCallback(() => {
    navigation.navigate("PlayerModal");
  }, [navigation]);

  return (
    <View style={styles.tabHost}>
      <MiniPlayer onOpenPlayer={openPlayer} />

      <View style={[styles.tabRow, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {state.routes.map((route, idx) => {
          const focused = state.index === idx;
          const tab = TABS.find((t) => t.name === route.name) || TABS[0];

          const handlePress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <TouchableOpacity
              key={route.key}
              onPress={handlePress}
              activeOpacity={0.8}
              style={styles.tabBtn}
            >
              <Ionicons
                name={focused ? tab.activeIcon : tab.inactiveIcon}
                size={23}
                color={focused ? COLORS.primary : COLORS.textSecondary}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: focused ? COLORS.primary : COLORS.textSecondary },
                ]}
              >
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
    <Tab.Navigator
      tabBar={renderTabBar}
      screenOptions={{ headerShown: false, header: emptyHeader }}
    >
      <Tab.Screen name="HomeTab" component={HomeScreen} />
      <Tab.Screen name="SearchTab" component={SearchScreen} />
      <Tab.Screen name="LibraryTab" component={LibraryScreen} />
    </Tab.Navigator>
  );
}

function AutoOtaUpdater() {
  const { isPlaying, showPlayerToast } = usePlayer();
  const insets = useSafeAreaInsets();
  const [readyToReload, setReadyToReload] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const checkingRef = useRef(false);
  const lastCheckRef = useRef(0);

  const checkOtaSilently = useCallback(async () => {
    if (Platform.OS === "web" || !Updates.isEnabled || checkingRef.current) return;
    const now = Date.now();
    if (now - lastCheckRef.current < 120000) return;

    checkingRef.current = true;
    lastCheckRef.current = now;
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew) {
          if (!isPlayingRef.current) {
            showPlayerToast("Đang áp dụng bản cập nhật mới...");
            setTimeout(() => {
              Updates.reloadAsync().catch(() => {});
            }, 900);
          } else {
            setReadyToReload(true);
          }
        }
      }
    } catch (_) {
    } finally {
      checkingRef.current = false;
    }
  }, [showPlayerToast]);

  useEffect(() => {
    checkOtaSilently();
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        checkOtaSilently();
      }
    });
    return () => sub.remove();
  }, [checkOtaSilently]);

  if (!readyToReload) return null;

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => Updates.reloadAsync().catch(() => {})}
      style={[styles.otaReadyBanner, { top: Math.max(insets.top + 8, 18) }]}
    >
      <Ionicons name="sparkles" size={16} color="#000" />
      <Text style={styles.otaReadyText} numberOfLines={1}>
        Đã tải xong bản mới — Chạm để cập nhật ngay
      </Text>
      <Ionicons name="refresh" size={16} color="#000" />
    </TouchableOpacity>
  );
}

function GlobalPlayerToast() {
  const { toastMessage } = usePlayer();
  const insets = useSafeAreaInsets();
  if (!toastMessage) return null;

  return (
    <View
      pointerEvents="none"
      style={[styles.globalToast, { top: Math.max(insets.top + 8, 18) }]}
    >
      <Ionicons name="checkmark-circle" size={18} color="#000" />
      <Text style={styles.globalToastText} numberOfLines={1}>
        {toastMessage}
      </Text>
    </View>
  );
}

function RootNavigator() {
  const { currentUser, isAuthLoading } = useLibrary();
  const { stopPlayback } = usePlayer();
  const prevUserRef = useRef(null);

  useEffect(() => {
    if (prevUserRef.current && !currentUser) {
      stopPlayback();
    }
    prevUserRef.current = currentUser;
  }, [currentUser, stopPlayback]);

  if (isAuthLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const content = (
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
                options={{
                  presentation: "modal",
                  animation: "slide_from_bottom",
                }}
              />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
      {currentUser ? <SettingsModal /> : null}
      <AutoOtaUpdater />
      <GlobalPlayerToast />
    </View>
  );

  if (Platform.OS === "web") {
    return (
      <View style={styles.webBackdrop}>
        <View style={styles.webPhoneShell}>{content}</View>
      </View>
    );
  }

  return content;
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
  webBackdrop: {
    flex: 1,
    backgroundColor: "#0c090b",
    alignItems: "center",
    justifyContent: "center",
  },
  webPhoneShell: {
    flex: 1,
    width: "100%",
    maxWidth: 480,
    backgroundColor: COLORS.background,
    overflow: "hidden",
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
  },
  tabHost: {
    backgroundColor: COLORS.background,
  },
  tabRow: {
    flexDirection: "row",
    backgroundColor: COLORS.background,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: 8,
  },
  tabBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  otaReadyBanner: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 9998,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
    elevation: 8,
  },
  otaReadyText: {
    flex: 1,
    color: "#000",
    fontSize: 13,
    fontWeight: "800",
  },
  globalToast: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 9999,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  globalToastText: {
    flex: 1,
    color: "#000",
    fontSize: 13,
    fontWeight: "700",
  },
});
