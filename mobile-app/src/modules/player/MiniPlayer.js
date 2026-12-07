import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { usePlayer } from "./PlayerContext";

// Phân hệ 2 (Hưng): Khung trình phát thu nhỏ phía trên thanh Tab
export default function MiniPlayer({ onOpenPlayer }) {
  const { currentSong, isPlaying, togglePlayPause } = usePlayer();
  if (!currentSong) return null;

  return (
    <TouchableOpacity style={styles.bar} onPress={onOpenPlayer} activeOpacity={0.9}>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>{currentSong.title}</Text>
        <Text style={styles.artist} numberOfLines={1}>{currentSong.artist}</Text>
      </View>
      <TouchableOpacity onPress={togglePlayPause} style={styles.btn}>
        <Ionicons name={isPlaying ? "pause" : "play"} size={22} color={COLORS.primary} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  info: { flex: 1, marginRight: 10 },
  title: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "700" },
  artist: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  btn: { padding: 6 },
});

