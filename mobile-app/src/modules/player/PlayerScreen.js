import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { usePlayer } from "./PlayerContext";

// Phân hệ 2 (Hưng): Khung màn hình phát nhạc chính
export default function PlayerScreen({ navigation }) {
  const { currentSong, isPlaying, togglePlayPause } = usePlayer();

  return (
    <SafeAreaView style={styles.container}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
        <Ionicons name="chevron-down" size={28} color={COLORS.textPrimary} />
      </TouchableOpacity>
      <View style={styles.center}>
        <Text style={styles.title}>{currentSong?.title || "Chưa chọn bài hát"}</Text>
        <Text style={styles.artist}>{currentSong?.artist || "SpoMusic"}</Text>
        <TouchableOpacity onPress={togglePlayPause} style={styles.playCircle}>
          <Ionicons name={isPlaying ? "pause" : "play"} size={32} color={COLORS.onPrimary} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20 },
  closeBtn: { alignSelf: "flex-start", padding: 6 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  title: { fontSize: 22, fontWeight: "800", color: COLORS.textPrimary, textAlign: "center" },
  artist: { fontSize: 15, color: COLORS.textSecondary },
  playCircle: {
    marginTop: 20,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});

