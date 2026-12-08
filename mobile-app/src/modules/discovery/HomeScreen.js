import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, SAMPLE_SONGS } from "../../config/theme";
import { usePlayer } from "../player/PlayerContext";
import { useLibrary } from "../library/LibraryContext";

const MOODS = [
  { id: "tat-ca", label: "Tất cả" },
  { id: "vpop", label: "V-Pop" },
  { id: "ballad", label: "Ballad" },
  { id: "rap-viet", label: "Rap Việt" },
  { id: "lofi", label: "Lofi Chill" },
  { id: "us-uk", label: "US-UK" },
];

export default function HomeScreen() {
  const [selectedMood, setSelectedMood] = useState("tat-ca");
  const { currentSong, isPlaying, playSong } = usePlayer();
  const { currentUser, isFavorite, toggleFavorite, openSettings } = useLibrary();

  const renderSongItem = ({ item, index }) => {
    const active = currentSong?.videoId === item.videoId;
    const liked = isFavorite(item.videoId);

    return (
      <TouchableOpacity
        style={[styles.card, active && styles.cardActive]}
        activeOpacity={0.85}
        onPress={() => playSong(item, SAMPLE_SONGS)}
      >
        <Text style={[styles.rank, active && { color: COLORS.primary }]}>{index + 1}</Text>
        <Image source={{ uri: item.thumbnail }} style={styles.thumb} />
        <View style={styles.meta}>
          <Text style={[styles.songTitle, active && { color: COLORS.primary }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {item.artist} • {item.duration}
          </Text>
        </View>
        <TouchableOpacity onPress={() => toggleFavorite(item)} style={styles.iconBtn}>
          <Ionicons
            name={liked ? "heart" : "heart-outline"}
            size={21}
            color={liked ? COLORS.danger : COLORS.textSecondary}
          />
        </TouchableOpacity>
        <Ionicons
          name={active && isPlaying ? "volume-high" : "play-circle"}
          size={26}
          color={COLORS.primary}
        />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.greeting}>Xin chào, {currentUser?.fullName || "bạn"} 👋</Text>
          <Text style={styles.brand}>SpoMusic</Text>
        </View>
        <TouchableOpacity style={styles.avatarBtn} onPress={openSettings}>
          <Ionicons name="settings-outline" size={22} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.moodWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moodRow}>
          {MOODS.map((m) => {
            const active = selectedMood === m.id;
            return (
              <TouchableOpacity
                key={m.id}
                onPress={() => setSelectedMood(m.id)}
                style={[styles.moodChip, active && styles.moodChipActive]}
              >
                <Text style={[styles.moodText, active && styles.moodTextActive]}>{m.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={SAMPLE_SONGS}
        keyExtractor={(item) => item.videoId}
        renderItem={renderSongItem}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.banner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTag}>GỢI Ý NỔI BẬT</Text>
              <Text style={styles.bannerTitle}>Giai điệu thịnh hành hôm nay</Text>
              <TouchableOpacity
                style={styles.bannerBtn}
                onPress={() => playSong(SAMPLE_SONGS[0], SAMPLE_SONGS)}
              >
                <Ionicons name="play" size={16} color={COLORS.onPrimary} />
                <Text style={styles.bannerBtnText}>Phát tất cả</Text>
              </TouchableOpacity>
            </View>
            <Ionicons name="musical-notes" size={56} color={COLORS.primary} />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
  },
  greeting: { color: COLORS.textSecondary, fontSize: 13 },
  brand: { color: COLORS.primary, fontSize: 26, fontWeight: "800", marginTop: 2 },
  avatarBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  moodWrap: { paddingVertical: 8 },
  moodRow: { paddingHorizontal: 18, gap: 8 },
  moodChip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  moodChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  moodText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: "600" },
  moodTextActive: { color: COLORS.onPrimary, fontWeight: "800" },
  listContent: { paddingHorizontal: 18, paddingBottom: 24 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardElevated,
    borderRadius: 18,
    padding: 18,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bannerTag: { color: COLORS.primary, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  bannerTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: "800", marginTop: 4 },
  bannerBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    marginTop: 12,
  },
  bannerBtnText: { color: COLORS.onPrimary, fontWeight: "800", fontSize: 13 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: 10,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardActive: { borderColor: COLORS.primary },
  rank: { width: 24, color: COLORS.textSecondary, fontWeight: "700", fontSize: 14, textAlign: "center" },
  thumb: { width: 52, height: 52, borderRadius: 10, marginHorizontal: 8 },
  meta: { flex: 1 },
  songTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  artist: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  iconBtn: { padding: 8 },
});

