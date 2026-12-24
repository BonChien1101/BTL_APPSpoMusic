import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { getActiveServerUrl, getHomeSongs, getMoodSongs } from "../../config/api";
import { usePlayer } from "../player/PlayerContext";
import { useLibrary } from "../library/LibraryContext";

const MOODS = [
  { key: "tat-ca", label: "Tất cả" },
  { key: "vpop", label: "V-Pop Hot" },
  { key: "ballad", label: "Ballad" },
  { key: "rap-viet", label: "Rap Việt" },
  { key: "lofi", label: "Lofi Chill" },
  { key: "us-uk", label: "US-UK" },
  { key: "kpop", label: "K-Pop" },
  { key: "remix", label: "Remix" },
];

function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Chào buổi sáng";
  if (hour >= 12 && hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

export default function HomeScreen({ navigation }) {
  const [selectedMood, setSelectedMood] = useState("tat-ca");
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const moodCache = useRef({});

  const {
    currentSong,
    isPlaying,
    manualNextIds,
    recentlyPlayed,
    clearRecentlyPlayed,
    playSong,
    playNextInQueue,
  } = usePlayer();
  const { currentUser, openSettings, isFavorite, toggleFavorite } = useLibrary();

  // Tải danh sách nhạc theo chủ đề 
  const loadSongs = useCallback(async (moodKey, forceRefresh = false) => {
    if (!forceRefresh && moodCache.current[moodKey]?.length > 0) {
      setSongs(moodCache.current[moodKey]);
      setLoading(false);
      setErrorMsg("");
      return;
    }

    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg("");

    try {
      const list =
        moodKey === "tat-ca"
          ? await getHomeSongs(forceRefresh)
          : await getMoodSongs(moodKey, forceRefresh);
      moodCache.current[moodKey] = list;
      setSongs(list);
    } catch (err) {
      setErrorMsg(err.message || "Không thể kết nối tới máy chủ.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSongs(selectedMood, false);
  }, [selectedMood, loadSongs]);

  const quickPicks = useMemo(() => songs.slice(0, 6), [songs]);
  const featuredSongs = useMemo(
    () => (songs.length > 6 ? songs.slice(2, 12) : songs),
    [songs]
  );

  const moodLabel = MOODS.find((m) => m.key === selectedMood)?.label || "Thịnh hành";

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadSongs(selectedMood, true)}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.brandBadgeRow}>
              <Ionicons name="sparkles" size={13} color={COLORS.primary} />
              <Text style={styles.brandBadgeText}>SPOMUSIC</Text>
            </View>
            <Text style={styles.greetingText}>{getGreeting()}</Text>
            <Text style={styles.userSubText} numberOfLines={1}>
              {currentUser?.fullName || "Khám phá âm nhạc hôm nay"}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerCircleBtn}
              onPress={() => navigation.navigate("SearchTab")}
            >
              <Ionicons name="search" size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerCircleBtn}
              onPress={openSettings}
            >
              <Ionicons name="settings-outline" size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.avatarMini}
              onPress={() => navigation.navigate("LibraryTab")}
            >
              <Text style={styles.avatarMiniText}>
                {(currentUser?.fullName || "U").charAt(0).toUpperCase()}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.moodList}
        >
          {MOODS.map((mood) => {
            const active = selectedMood === mood.key;
            return (
              <TouchableOpacity
                key={mood.key}
                style={[styles.moodChip, active && styles.moodChipActive]}
                onPress={() => setSelectedMood(mood.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.moodChipText, active && styles.moodChipTextActive]}>
                  {mood.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingHint}>Đang tải danh sách {moodLabel}...</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.errorCard}>
            <Ionicons name="cloud-offline-outline" size={40} color={COLORS.primary} />
            <Text style={styles.errorTitle}>Không kết nối được máy chủ</Text>
            <Text style={styles.errorDesc}>{errorMsg}</Text>
            <Text style={styles.serverHint}>Server: {getActiveServerUrl()}</Text>

            <View style={styles.errorBtnRow}>
              <TouchableOpacity
                style={styles.retryBtn}
                onPress={() => loadSongs(selectedMood, true)}
              >
                <Ionicons name="refresh" size={16} color="#000" />
                <Text style={styles.retryBtnText}>Thử lại</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={openSettings}
              >
                <Text style={styles.secondaryBtnText}>Đổi IP Server</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            {quickPicks.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>
                  {selectedMood === "tat-ca" ? "Nghe nhanh" : `Gợi ý ${moodLabel}`}
                </Text>
                <View style={styles.gridWrap}>
                  {quickPicks.map((item) => {
                    const active = currentSong?.videoId === item.videoId;
                    return (
                      <TouchableOpacity
                        key={`grid_${item.videoId}`}
                        style={[styles.gridCard, active && styles.gridCardActive]}
                        activeOpacity={0.82}
                        onPress={() => playSong(item, songs)}
                      >
                        <Image source={{ uri: item.thumbnail }} style={styles.gridThumb} />
                        <Text
                          style={[styles.gridTitle, active && { color: COLORS.primary }]}
                          numberOfLines={2}
                        >
                          {item.title}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {selectedMood === "tat-ca" && recentlyPlayed.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitleInline}>Vừa nghe gần đây</Text>
                  <TouchableOpacity onPress={clearRecentlyPlayed}>
                    <Text style={styles.clearText}>Xóa</Text>
                  </TouchableOpacity>
                </View>

                <FlatList
                  data={recentlyPlayed}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(item) => `recent_${item.videoId}`}
                  contentContainerStyle={styles.horizontalContent}
                  renderItem={({ item }) => {
                    const active = currentSong?.videoId === item.videoId;
                    return (
                      <TouchableOpacity
                        style={styles.recentCard}
                        activeOpacity={0.85}
                        onPress={() => playSong(item, recentlyPlayed)}
                      >
                        <Image source={{ uri: item.thumbnail }} style={styles.recentCover} />
                        <Text
                          style={[styles.cardTitle, active && { color: COLORS.primary }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <Text style={styles.cardArtist} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </TouchableOpacity>
                    );
                  }}
                />
              </View>
            )}

            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitleInline}>Đề xuất nổi bật</Text>
                <Text style={styles.sectionTag}>{moodLabel}</Text>
              </View>

              <FlatList
                data={featuredSongs}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => `feat_${item.videoId}`}
                contentContainerStyle={styles.horizontalContent}
                renderItem={({ item }) => {
                  const active = currentSong?.videoId === item.videoId;
                  return (
                    <TouchableOpacity
                      style={styles.featuredCard}
                      activeOpacity={0.85}
                      onPress={() => playSong(item, songs)}
                    >
                      <View style={styles.featuredCoverWrap}>
                        <Image source={{ uri: item.thumbnail }} style={styles.featuredCover} />
                        <View style={styles.playBadge}>
                          <Ionicons
                            name={active && isPlaying ? "pause" : "play"}
                            size={16}
                            color="#000"
                            style={!(active && isPlaying) ? { marginLeft: 1 } : undefined}
                          />
                        </View>
                      </View>
                      <Text
                        style={[styles.cardTitle, active && { color: COLORS.primary }]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text style={styles.cardArtist} numberOfLines={1}>
                        {item.artist}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />
            </View>

            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitleInline}>Thịnh hành</Text>
                {songs.length > 0 && (
                  <TouchableOpacity
                    style={styles.playAllBtn}
                    onPress={() => playSong(songs[0], songs)}
                  >
                    <Ionicons name="play" size={14} color="#000" />
                    <Text style={styles.playAllText}>Phát tất cả</Text>
                  </TouchableOpacity>
                )}
              </View>

              {songs.map((item, idx) => {
                const active = currentSong?.videoId === item.videoId;
                const liked = isFavorite(item.videoId);
                const queuedNext = manualNextIds?.includes(item.videoId);

                return (
                  <TouchableOpacity
                    key={`row_${item.videoId}`}
                    style={[styles.trackRow, active && styles.trackRowActive]}
                    activeOpacity={0.8}
                    onPress={() => playSong(item, songs)}
                  >
                    <Text style={[styles.rankNum, idx < 3 && { color: COLORS.primary }]}>
                      {idx + 1}
                    </Text>

                    <Image source={{ uri: item.thumbnail }} style={styles.trackThumb} />

                    <View style={styles.trackInfo}>
                      <Text
                        style={[styles.trackTitle, active && { color: COLORS.primary }]}
                        numberOfLines={1}
                      >
                        {item.title}
                      </Text>
                      <Text style={styles.trackSub} numberOfLines={1}>
                        {item.artist}
                        {item.duration ? ` • ${item.duration}` : ""}
                      </Text>

                    </View>

                    <TouchableOpacity
                      onPress={() => playNextInQueue(item)}
                      style={styles.rowAction}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Ionicons
                        name={queuedNext ? "checkmark-circle" : "return-down-forward-outline"}
                        size={21}
                        color={queuedNext ? COLORS.primary : COLORS.textSecondary}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => toggleFavorite(item)}
                      style={styles.rowAction}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Ionicons
                        name={liked ? "heart" : "heart-outline"}
                        size={20}
                        color={liked ? COLORS.primary : COLORS.textSecondary}
                      />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  brandBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 3,
  },
  brandBadgeText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  greetingText: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: "800",
  },
  userSubText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 3,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarMini: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarMiniText: {
    color: "#000",
    fontSize: 16,
    fontWeight: "800",
  },
  moodList: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    gap: 8,
  },
  moodChip: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  moodChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  moodChipText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  moodChipTextActive: {
    color: "#000",
    fontWeight: "800",
  },
  centerBox: {
    paddingVertical: 80,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingHint: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 12,
  },
  errorCard: {
    backgroundColor: COLORS.card,
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 16,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  errorTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginTop: 10,
  },
  errorDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  serverHint: {
    color: COLORS.primary,
    fontSize: 12,
    marginTop: 8,
    fontWeight: "600",
  },
  errorBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 6,
  },
  retryBtnText: {
    color: "#000",
    fontWeight: "700",
    fontSize: 14,
  },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.cardElevated,
  },
  secondaryBtnText: {
    color: COLORS.textPrimary,
    fontWeight: "600",
    fontSize: 14,
  },
  section: {
    marginTop: 16,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: "800",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionTitleInline: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: "800",
  },
  sectionTag: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  clearText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  gridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    justifyContent: "space-between",
    rowGap: 10,
  },
  gridCard: {
    width: "48.5%",
    height: 58,
    backgroundColor: COLORS.card,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  gridCardActive: {
    borderColor: COLORS.primary,
  },
  gridThumb: {
    width: 58,
    height: 58,
    backgroundColor: COLORS.cardElevated,
  },
  gridTitle: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "700",
    paddingHorizontal: 9,
  },
  horizontalContent: {
    paddingHorizontal: 16,
    gap: 14,
  },
  recentCard: {
    width: 112,
  },
  recentCover: {
    width: 112,
    height: 112,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    marginBottom: 6,
  },
  featuredCard: {
    width: 146,
  },
  featuredCoverWrap: {
    width: 146,
    height: 146,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: COLORS.card,
    marginBottom: 8,
  },
  featuredCover: {
    width: "100%",
    height: "100%",
  },
  playBadge: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  cardArtist: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  playAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
  },
  playAllText: {
    color: "#000",
    fontSize: 12,
    fontWeight: "700",
  },
  trackRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    marginHorizontal: 16,
    marginBottom: 9,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  trackRowActive: {
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  rankNum: {
    width: 24,
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.textSecondary,
    textAlign: "center",
    marginRight: 6,
  },
  trackThumb: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: COLORS.cardElevated,
    marginRight: 12,
  },
  trackInfo: {
    flex: 1,
    marginRight: 6,
  },
  trackTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  trackSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  rowAction: {
    padding: 6,
  },
});
