import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS} from "../../config/theme";
import { usePlayer } from "../player/PlayerContext";
import { useLibrary } from "../library/LibraryContext";
import { getHomeSongs, getMoodSongs } from "../../config/api";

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
  const [songs, setSongs] = useState([]);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  
  const { currentSong, isPlaying, playSong } = usePlayer();
  const { currentUser, isFavorite, toggleFavorite, openSettings } = useLibrary();

  const loadData =  useCallback(async (moodkey, isRefresh = false) =>{
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = moodKey === "tat-ca" ? await getHomeSongs() : await getMoodSongs(moodkey);
      setSongs(data);
    } finally{
      setLoading(false);
      setRefreshing(false);
    }
  },[]);

  useEffect(()=> {
    loadData(selectedMood);
  }, [selectedMood,loadData]);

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

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={songs}
          keyExtractor={(item) => item.videoId}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(selectedMood, true)}
              tintColor={COLORS.primary}
            />
          }
          renderItem={({ item, index }) => {
            const active = currentSong?.videoId === item.videoId;
            const liked = isFavorite(item.videoId);
            return (
              <TouchableOpacity
                style={[styles.card, active && styles.cardActive]}
                onPress={() => playSong(item, songs)}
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
                <TouchableOpacity onPress={() => toggleFavorite(item)} style={{ padding: 8 }}>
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
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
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
  listContent: { paddingHorizontal: 18, paddingBottom: 24, paddingTop: 6 },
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
});

