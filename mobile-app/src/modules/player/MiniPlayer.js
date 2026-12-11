import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { usePlayer } from "./PlayerContext";
import { useLibrary } from "../library/LibraryContext";

export default function MiniPlayer({ onOpenPlayer }) {
  const { currentSong, isPlaying, togglePlayPause, playNext, positionMillis, durationMillis } = usePlayer();
  const { isFavorite, toggleFavorite } = useLibrary();

  if (!currentSong) return null;
  const liked = isFavorite(currentSong.videoId);
  const progressPct = durationMillis > 0 ? Math.min(100, (positionMillis / durationMillis) * 100) : 35;

  return (
    <TouchableOpacity style={styles.wrap} onPress={onOpenPlayer} activeOpacity={0.92}>
      <View style={styles.row}>
        <Image source={{ uri: currentSong.thumbnail }} style={styles.art} />
        <View style={styles.meta}>
          <Text style={styles.title} numberOfLines={1}>{currentSong.title}</Text>
          <Text style={styles.artist} numberOfLines={1}>{currentSong.artist}</Text>
        </View>
        <TouchableOpacity onPress={() => toggleFavorite(currentSong)} style={styles.iconBtn}>
          <Ionicons name={liked ? "heart" : "heart-outline"} size={20} color={liked ? COLORS.danger : COLORS.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={togglePlayPause} style={styles.iconBtn}>
          <Ionicons name={isPlaying ? "pause" : "play"} size={23} color={COLORS.primary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={playNext} style={styles.iconBtn}>
          <Ionicons name="play-skip-forward" size={21} color={COLORS.textPrimary} />
        </TouchableOpacity>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.cardElevated,
    marginHorizontal: 10,
    marginBottom: 6,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 8 },
  art: { width: 42, height: 42, borderRadius: 8, marginRight: 10 },
  meta: { flex: 1 },
  title: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "700" },
  artist: { color: COLORS.textSecondary, fontSize: 12, marginTop: 1 },
  iconBtn: { padding: 7 },
  progressTrack: { height: 2.5, backgroundColor: COLORS.border },
  progressFill: { height: 2.5, backgroundColor: COLORS.primary },
});

