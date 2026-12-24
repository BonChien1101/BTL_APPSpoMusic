import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { hasCachedSearchQuery, searchSongs } from "../../config/api";
import { usePlayer } from "../player/PlayerContext";
import { useLibrary } from "../library/LibraryContext";

export const SEARCH_HISTORY_KEY = "@spomusic:search_history";
const MAX_HISTORY = 10;

const SUGGESTIONS = [
  "Sơn Tùng M-TP",
  "Nhạc Trẻ Hot",
  "HIEUTHUHAI",
  "Ballad Việt",
  "MONO",
  "Lofi Chill",
];

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [history, setHistory] = useState([]);

  const [selectedSong, setSelectedSong] = useState(null);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  const {
    currentSong,
    isPlaying,
    manualNextIds,
    playSong,
    playNextInQueue,
    showPlayerToast,
  } = usePlayer();
  const {
    isFavorite,
    toggleFavorite,
    playlists,
    createPlaylist,
    addSongToPlaylist,
  } = useLibrary();

  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem(SEARCH_HISTORY_KEY)
        .then((raw) => {
          const parsed = raw ? JSON.parse(raw) : [];
          setHistory(Array.isArray(parsed) ? parsed : []);
        })
        .catch(() => {});
    }, [])
  );

  const saveHistory = useCallback((keyword) => {
    const clean = (keyword || "").trim();
    if (clean.length < 2) return;

    setHistory((prev) => {
      const next = [
        clean,
        ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, MAX_HISTORY);
      AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const removeHistoryItem = async (keyword) => {
    const next = history.filter((item) => item !== keyword);
    setHistory(next);
    await AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  };

  const clearHistory = async () => {
    setHistory([]);
    await AsyncStorage.removeItem(SEARCH_HISTORY_KEY);
  };

  // Debounce 300ms khi gõ mới, phản hồi tức thì nếu từ khóa đã có trong cache
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setErrorMsg("");
      return;
    }

    let cancelled = false;
    const isCached = hasCachedSearchQuery(trimmed);
    if (!isCached) setSearching(true);
    setErrorMsg("");

    const delayMs = isCached ? 0 : 300;
    const timer = setTimeout(async () => {
      try {
        const list = await searchSongs(trimmed);
        if (!cancelled) {
          setResults(list);
          if (list.length > 0) saveHistory(trimmed);
        }
      } catch (err) {
        if (!cancelled) setErrorMsg(err.message || "Không thể tìm kiếm bài hát.");
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, saveHistory]);

  const handleAddToPlaylist = async (playlistId) => {
    if (!selectedSong) return;
    const res = await addSongToPlaylist(playlistId, selectedSong);
    setSelectedSong(null);
    showPlayerToast(res.message);
  };

  const handleCreateAndAdd = async () => {
    if (!selectedSong) return;
    try {
      const created = await createPlaylist(newPlaylistName);
      if (created) {
        await addSongToPlaylist(created.id, selectedSong);
        setNewPlaylistName("");
        setSelectedSong(null);
        showPlayerToast(`Đã tạo "${created.name}" và thêm bài hát!`);
      }
    } catch (err) {
      Alert.alert("Thông báo", err.message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.headerWrap}>
        <Text style={styles.screenTitle}>Tìm kiếm</Text>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={COLORS.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Bài hát, nghệ sĩ..."
            placeholderTextColor={COLORS.textSecondary}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => saveHistory(query)}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")}>
              <Ionicons name="close-circle" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {query.trim().length === 0 ? (
        <FlatList
          data={history}
          keyExtractor={(item) => item}
          contentContainerStyle={styles.historyContainer}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
              <Text style={styles.subHeading}>Gợi ý tìm kiếm</Text>
              <View style={styles.tagsWrap}>
                {SUGGESTIONS.map((kw) => (
                  <TouchableOpacity
                    key={kw}
                    style={styles.keywordChip}
                    onPress={() => setQuery(kw)}
                  >
                    <Ionicons name="trending-up" size={14} color={COLORS.primary} />
                    <Text style={styles.keywordChipText}>{kw}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {history.length > 0 && (
                <View style={styles.historyHeaderRow}>
                  <Text style={styles.subHeading}>Tìm kiếm gần đây</Text>
                  <TouchableOpacity onPress={clearHistory}>
                    <Text style={styles.clearAllText}>Xóa tất cả</Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="musical-notes-outline" size={42} color={COLORS.textSecondary} />
              <Text style={styles.emptyText}>
                Nhập tên bài hát hoặc ca sĩ để bắt đầu tìm kiếm.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.historyRow} onPress={() => setQuery(item)}>
              <Ionicons name="time-outline" size={20} color={COLORS.textSecondary} />
              <Text style={styles.historyText} numberOfLines={1}>
                {item}
              </Text>
              <TouchableOpacity
                onPress={() => removeHistoryItem(item)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      ) : searching ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.stateHint}>Đang tìm "{query.trim()}"...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={42} color={COLORS.danger} />
          <Text style={styles.stateHint}>{errorMsg}</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.videoId}
          contentContainerStyle={styles.resultsList}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.centerState}>
              <Ionicons name="search-outline" size={44} color={COLORS.textSecondary} />
              <Text style={styles.stateHint}>
                Không tìm thấy kết quả cho "{query.trim()}".
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const active = currentSong?.videoId === item.videoId;
            const liked = isFavorite(item.videoId);
            const queuedNext = manualNextIds?.includes(item.videoId);

            return (
              <TouchableOpacity
                style={[styles.resultCard, active && styles.resultCardActive]}
                activeOpacity={0.82}
                onPress={() => {
                  saveHistory(query);
                  playSong(item, results);
                }}
              >
                <Image source={{ uri: item.thumbnail }} style={styles.resultThumb} />

                <View style={styles.resultInfo}>
                  <Text
                    style={[styles.resultTitle, active && { color: COLORS.primary }]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text style={styles.resultArtist} numberOfLines={1}>
                    {item.artist}
                    {item.duration ? ` • ${item.duration}` : ""}
                  </Text>

                </View>

                {active && isPlaying && (
                  <Ionicons
                    name="stats-chart"
                    size={16}
                    color={COLORS.primary}
                    style={{ marginRight: 4 }}
                  />
                )}

                <TouchableOpacity
                  style={styles.actionIconBtn}
                  onPress={() => playNextInQueue(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                >
                  <Ionicons
                    name={queuedNext ? "checkmark-circle" : "return-down-forward-outline"}
                    size={21}
                    color={queuedNext ? COLORS.primary : COLORS.textSecondary}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionIconBtn}
                  onPress={() => toggleFavorite(item)}
                >
                  <Ionicons
                    name={liked ? "heart" : "heart-outline"}
                    size={22}
                    color={liked ? COLORS.primary : COLORS.textSecondary}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionIconBtn}
                  onPress={() => setSelectedSong(item)}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={23}
                    color={COLORS.textPrimary}
                  />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <Modal
        visible={Boolean(selectedSong)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedSong(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.modalTitle}>Thêm vào Playlist</Text>
                <Text style={styles.modalSongSub} numberOfLines={1}>
                  {selectedSong?.title} — {selectedSong?.artist}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedSong(null)}>
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.quickCreateRow}>
              <TextInput
                style={styles.quickCreateInput}
                placeholder="Tên playlist mới..."
                placeholderTextColor={COLORS.textSecondary}
                value={newPlaylistName}
                onChangeText={setNewPlaylistName}
              />
              <TouchableOpacity style={styles.quickCreateBtn} onPress={handleCreateAndAdd}>
                <Text style={styles.quickCreateBtnText}>Tạo & Thêm</Text>
              </TouchableOpacity>
            </View>

            {playlists.length === 0 ? (
              <Text style={styles.noPlaylistHint}>
                Chưa có playlist nào. Nhập tên ở trên để tạo mới.
              </Text>
            ) : (
              <FlatList
                data={playlists}
                keyExtractor={(item) => item.id}
                style={{ maxHeight: 260 }}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.playlistRow}
                    onPress={() => handleAddToPlaylist(item.id)}
                  >
                    <View style={styles.playlistIcon}>
                      <Ionicons name="musical-notes" size={20} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.playlistName}>{item.name}</Text>
                      <Text style={styles.playlistCount}>{item.songs.length} bài hát</Text>
                    </View>
                    <Ionicons name="add" size={22} color={COLORS.primary} />
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  screenTitle: {
    color: COLORS.textPrimary,
    fontSize: 26,
    fontWeight: "800",
    marginBottom: 12,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 15,
  },
  historyContainer: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  subHeading: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 8,
    marginBottom: 10,
  },
  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 18,
  },
  keywordChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  keywordChipText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  historyHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  clearAllText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  historyText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 28,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 19,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  stateHint: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 12,
    textAlign: "center",
  },
  resultsList: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  resultCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: 10,
    borderRadius: 12,
    marginBottom: 10,
  },
  resultCardActive: {
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  resultThumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: COLORS.cardElevated,
    marginRight: 12,
  },
  resultInfo: {
    flex: 1,
    marginRight: 6,
  },
  resultTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  resultArtist: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  actionIconBtn: {
    padding: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  modalSongSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  quickCreateRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  quickCreateInput: {
    flex: 1,
    backgroundColor: COLORS.cardElevated,
    color: COLORS.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickCreateBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  quickCreateBtnText: {
    color: "#000",
    fontWeight: "700",
    fontSize: 13,
  },
  noPlaylistHint: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 18,
  },
  playlistRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  playlistIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: COLORS.cardElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  playlistName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  playlistCount: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
});
