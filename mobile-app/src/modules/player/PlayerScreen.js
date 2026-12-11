import React, { useState } from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { usePlayer } from "./PlayerContext";
import { useLibrary } from "../library/LibraryContext";
import LyricsView from "./LyricsView";

export default function PlayerScreen({ navigation }) {
  const [tab, setTab] = useState("disc");
  const { currentSong, isPlaying, togglePlayPause, playNext, playPrev } = usePlayer();
  const { isFavorite, toggleFavorite } = useLibrary();

  if (!currentSong) return null;
  const liked = isFavorite(currentSong.videoId);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-down" size={28} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <View style={styles.switchBar}>
          <TouchableOpacity onPress={() => setTab("disc")} style={[styles.switchTab, tab === "disc" && styles.switchActive]}>
            <Text style={[styles.switchText, tab === "disc" && styles.switchTextActive]}>Đĩa nhạc</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("lyrics")} style={[styles.switchTab, tab === "lyrics" && styles.switchActive]}>
            <Text style={[styles.switchText, tab === "lyrics" && styles.switchTextActive]}>Lời bài hát</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => toggleFavorite(currentSong)} style={styles.iconBtn}>
          <Ionicons name={liked ? "heart" : "heart-outline"} size={24} color={liked ? COLORS.danger : COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      {tab === "disc" ? (
        <View style={styles.discArea}>
          <View style={styles.vinylOuter}>
            <Image source={{ uri: currentSong.thumbnail }} style={styles.vinylArt} />
            <View style={styles.spindle} />
          </View>
          <Text style={styles.songTitle} numberOfLines={2}>{currentSong.title}</Text>
          <Text style={styles.artist}>{currentSong.artist}</Text>
        </View>
      ) : (
        <LyricsView song={currentSong} />
      )}

      <View style={styles.progressSection}>
        <View style={styles.barBg}>
          <View style={[styles.barFill, { width: "38%" }]} />
        </View>
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>1:24</Text>
          <Text style={styles.timeText}>{currentSong.duration || "4:20"}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Ionicons name="shuffle" size={22} color={COLORS.textSecondary} />
        <TouchableOpacity onPress={playPrev}>
          <Ionicons name="play-skip-back" size={30} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.playBtn} onPress={togglePlayPause}>
          <Ionicons name={isPlaying ? "pause" : "play"} size={34} color={COLORS.onPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={playNext}>
          <Ionicons name="play-skip-forward" size={30} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Ionicons name="repeat" size={22} color={COLORS.textSecondary} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, paddingHorizontal: 22 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8 },
  iconBtn: { padding: 6 },
  switchBar: { flexDirection: "row", backgroundColor: COLORS.card, borderRadius: 20, padding: 3 },
  switchTab: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 17 },
  switchActive: { backgroundColor: COLORS.primary },
  switchText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  switchTextActive: { color: COLORS.onPrimary },
  discArea: { flex: 1, alignItems: "center", justifyContent: "center" },
  vinylOuter: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#0E0A0D",
    borderWidth: 10,
    borderColor: COLORS.cardElevated,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  vinylArt: { width: 190, height: 190, borderRadius: 95 },
  spindle: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    borderWidth: 3,
    borderColor: COLORS.primary,
  },
  songTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "800", textAlign: "center" },
  artist: { color: COLORS.primary, fontSize: 15, fontWeight: "600", marginTop: 6 },
  progressSection: { marginBottom: 18 },
  barBg: { height: 5, backgroundColor: COLORS.border, borderRadius: 3 },
  barFill: { height: 5, backgroundColor: COLORS.primary, borderRadius: 3 },
  timeRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  timeText: { color: COLORS.textSecondary, fontSize: 12 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 26,
    paddingHorizontal: 10,
  },
  playBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});

