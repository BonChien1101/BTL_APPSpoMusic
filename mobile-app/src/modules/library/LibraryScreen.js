import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  Modal,
  TextInput,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { useLibrary } from "./LibraryContext";
import { usePlayer } from "../player/PlayerContext";

function formatMB(bytes) {
  if (!bytes || bytes <= 0) return "Audio";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function LibraryScreen() {
  const {
    currentUser,
    openSettings,
    logout,
    favorites,
    toggleFavorite,
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
    offlineSongs,
    removeOffline,
  } = useLibrary();

  const { currentSong, isPlaying, manualNextIds, playSong, playNextInQueue } = usePlayer();

  const [activeTab, setActiveTab] = useState("favorites");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameText, setRenameText] = useState("");
  const [addSongModalVisible, setAddSongModalVisible] = useState(false);

  const [filterQuery, setFilterQuery] = useState("");
  const [sortAlphabetical, setSortAlphabetical] = useState(false);

  const selectedPlaylist = useMemo(
    () => playlists.find((pl) => pl.id === selectedPlaylistId) || null,
    [playlists, selectedPlaylistId]
  );

  const filterAndSort = (list) => {
    const kw = filterQuery.trim().toLowerCase();
    const res = kw
      ? list.filter(
        (s) =>
          (s.title || "").toLowerCase().includes(kw) ||
          (s.artist || "").toLowerCase().includes(kw)
      )
      : [...list];

    if (sortAlphabetical) {
      res.sort((a, b) => (a.title || "").localeCompare(b.title || "", "vi"));
    }
    return res;
  };

  const displayedFavorites = useMemo(
    () => filterAndSort(favorites),
    [favorites, filterQuery, sortAlphabetical]
  );

  const displayedOffline = useMemo(
    () => filterAndSort(offlineSongs),
    [offlineSongs, filterQuery, sortAlphabetical]
  );

  const candidateSongs = useMemo(() => {
    const map = new Map();
    [...favorites, ...offlineSongs].forEach((s) => {
      if (s?.videoId && !map.has(s.videoId)) map.set(s.videoId, s);
    });
    return Array.from(map.values());
  }, [favorites, offlineSongs]);

  const handleCreatePlaylist = async () => {
    try {
      await createPlaylist(newPlaylistName);
      setNewPlaylistName("");
      setCreateModalVisible(false);
    } catch (err) {
      Alert.alert("Thông báo", err.message);
    }
  };

  const handleConfirmRename = async () => {
    if (!renameTarget) return;
    try {
      await renamePlaylist(renameTarget.id, renameText);
      setRenameTarget(null);
      setRenameText("");
    } catch (err) {
      Alert.alert("Thông báo", err.message);
    }
  };

  const confirmDeletePlaylist = (playlist) => {
    Alert.alert("Xóa Playlist", `Xóa playlist "${playlist.name}"?`, [
      { text: "Hủy", style: "cancel" },
      {
        text: "Xóa",
        style: "destructive",
        onPress: async () => {
          if (selectedPlaylistId === playlist.id) setSelectedPlaylistId(null);
          await deletePlaylist(playlist.id);
        },
      },
    ]);
  };

  const renderSongRow = (item, queueList, rightAction) => {
    const isCurrent = currentSong?.videoId === item.videoId;
    const queuedNext = manualNextIds?.includes(item.videoId);
    return (
      <TouchableOpacity
        style={[styles.songCard, isCurrent && styles.songCardActive]}
        onPress={() => playSong(item, queueList)}
        activeOpacity={0.8}
      >
        <Image source={{ uri: item.thumbnail }} style={styles.songThumb} />
        <View style={styles.songInfo}>
          <Text
            style={[styles.songTitle, isCurrent && styles.songTitleActive]}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text style={styles.songArtist} numberOfLines={1}>
            {item.artist}
            {item.duration ? ` • ${item.duration}` : ""}
          </Text>

        </View>
        {isCurrent && isPlaying && (
          <Ionicons
            name="stats-chart"
            size={18}
            color={COLORS.primary}
            style={{ marginRight: 6 }}
          />
        )}
        <TouchableOpacity
          onPress={() => playNextInQueue(item)}
          style={styles.iconHitbox}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
        >
          <Ionicons
            name={queuedNext ? "checkmark-circle" : "return-down-forward-outline"}
            size={21}
            color={queuedNext ? COLORS.primary : COLORS.textSecondary}
          />
        </TouchableOpacity>
        {rightAction}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.profileHeader}>
        <View style={styles.profileLeft}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarLetter}>
              {(currentUser?.fullName || "U").charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileTextWrap}>
            <Text style={styles.profileName} numberOfLines={1}>
              {currentUser?.fullName || "Người dùng"}
            </Text>
            <Text style={styles.profileHandle}>
              @{currentUser?.username} • {favorites.length} thích • {offlineSongs.length} offline
            </Text>
          </View>
        </View>

        <View style={styles.headerBtnGroup}>
          <TouchableOpacity
            style={styles.settingsIconBtn}
            onPress={openSettings}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-outline" size={19} color={COLORS.textPrimary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={logout}
            activeOpacity={0.8}
          >
            <Ionicons name="log-out-outline" size={18} color={COLORS.textPrimary} />
            <Text style={styles.logoutText}>Thoát</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.segmentRow}>
        {[
          { key: "favorites", label: "Yêu thích", icon: "heart" },
          { key: "playlists", label: "Playlist", icon: "musical-notes" },
          { key: "offline", label: "Đã tải Offline", icon: "cloud-done" },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.segmentChip, active && styles.segmentChipActive]}
              onPress={() => {
                setActiveTab(tab.key);
                setSelectedPlaylistId(null);
              }}
            >
              <Ionicons
                name={tab.icon}
                size={15}
                color={active ? "#000" : COLORS.textSecondary}
              />
              <Text
                style={[styles.segmentText, active && styles.segmentTextActive]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.filterBarWrap}>
        <View style={styles.filterInputBox}>
          <Ionicons name="search" size={16} color={COLORS.textSecondary} />
          <TextInput
            style={styles.filterInput}
            placeholder="Lọc bài hát trong thư viện..."
            placeholderTextColor={COLORS.textSecondary}
            value={filterQuery}
            onChangeText={setFilterQuery}
          />
          {filterQuery.length > 0 && (
            <TouchableOpacity onPress={() => setFilterQuery("")}>
              <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={[styles.sortBtn, sortAlphabetical && styles.sortBtnActive]}
          onPress={() => setSortAlphabetical((prev) => !prev)}
        >
          <Ionicons
            name="swap-vertical"
            size={15}
            color={sortAlphabetical ? "#000" : COLORS.textPrimary}
          />
          <Text
            style={[
              styles.sortBtnText,
              sortAlphabetical && { color: "#000", fontWeight: "800" },
            ]}
          >
            {sortAlphabetical ? "A-Z" : "Mới"}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === "favorites" && (
        <View style={styles.contentArea}>
          {displayedFavorites.length > 0 && (
            <View style={styles.actionBanner}>
              <Text style={styles.countLabel}>{displayedFavorites.length} bài hát</Text>
              <TouchableOpacity
                style={styles.playAllBtn}
                onPress={() => playSong(displayedFavorites[0], displayedFavorites)}
              >
                <Ionicons name="play" size={16} color="#000" />
                <Text style={styles.playAllText}>Phát tất cả</Text>
              </TouchableOpacity>
            </View>
          )}

          <FlatList
            data={displayedFavorites}
            keyExtractor={(item) => item.videoId}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="heart-outline" size={48} color={COLORS.textSecondary} />
                <Text style={styles.emptyTitle}>Chưa có bài hát yêu thích</Text>
                <Text style={styles.emptySub}>
                  Nhấn biểu tượng trái tim trên bài hát để lưu vào đây.
                </Text>
              </View>
            }
            renderItem={({ item }) =>
              renderSongRow(
                item,
                displayedFavorites,
                <TouchableOpacity
                  onPress={() => toggleFavorite(item)}
                  style={styles.iconHitbox}
                >
                  <Ionicons name="heart" size={22} color={COLORS.primary} />
                </TouchableOpacity>
              )
            }
          />
        </View>
      )}

      {activeTab === "playlists" && !selectedPlaylist && (
        <View style={styles.contentArea}>
          <View style={styles.actionBanner}>
            <Text style={styles.countLabel}>{playlists.length} playlist</Text>
            <TouchableOpacity
              style={styles.playAllBtn}
              onPress={() => setCreateModalVisible(true)}
            >
              <Ionicons name="add" size={18} color="#000" />
              <Text style={styles.playAllText}>Tạo Playlist</Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={playlists}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="albums-outline" size={48} color={COLORS.textSecondary} />
                <Text style={styles.emptyTitle}>Chưa có Playlist nào</Text>
                <Text style={styles.emptySub}>
                  Tạo playlist mới và thêm các bài hát yêu thích của bạn.
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.playlistCard}
                onPress={() => setSelectedPlaylistId(item.id)}
                activeOpacity={0.8}
              >
                <View style={styles.playlistIconBox}>
                  {item.songs[0]?.thumbnail ? (
                    <Image
                      source={{ uri: item.songs[0].thumbnail }}
                      style={styles.playlistCoverImg}
                    />
                  ) : (
                    <Ionicons name="musical-notes" size={26} color={COLORS.primary} />
                  )}
                </View>
                <View style={styles.songInfo}>
                  <Text style={styles.songTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.songArtist}>{item.songs.length} bài hát</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setRenameTarget(item);
                    setRenameText(item.name);
                  }}
                  style={styles.iconHitbox}
                >
                  <Ionicons name="create-outline" size={20} color={COLORS.textSecondary} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => confirmDeletePlaylist(item)}
                  style={styles.iconHitbox}
                >
                  <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
                </TouchableOpacity>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {activeTab === "playlists" && selectedPlaylist && (
        <View style={styles.contentArea}>
          <View style={styles.playlistDetailHeader}>
            <TouchableOpacity
              style={styles.backRow}
              onPress={() => setSelectedPlaylistId(null)}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
              <Text style={styles.backText}>Danh sách Playlist</Text>
            </TouchableOpacity>

            <View style={styles.playlistTitleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.playlistDetailName} numberOfLines={1}>
                  {selectedPlaylist.name}
                </Text>
                <Text style={styles.songArtist}>{selectedPlaylist.songs.length} bài hát</Text>
              </View>

              <View style={styles.playlistHeaderBtns}>
                <TouchableOpacity
                  style={styles.outlineSmallBtn}
                  onPress={() => setAddSongModalVisible(true)}
                >
                  <Ionicons name="add" size={16} color={COLORS.primary} />
                  <Text style={styles.outlineSmallBtnText}>Thêm bài</Text>
                </TouchableOpacity>

                {selectedPlaylist.songs.length > 0 && (
                  <TouchableOpacity
                    style={styles.playAllBtn}
                    onPress={() =>
                      playSong(selectedPlaylist.songs[0], selectedPlaylist.songs)
                    }
                  >
                    <Ionicons name="play" size={16} color="#000" />
                    <Text style={styles.playAllText}>Phát</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>

          <FlatList
            data={filterAndSort(selectedPlaylist.songs)}
            keyExtractor={(item) => item.videoId}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="musical-note-outline" size={44} color={COLORS.textSecondary} />
                <Text style={styles.emptyTitle}>Playlist chưa có bài hát</Text>
                <Text style={styles.emptySub}>
                  Nhấn "+ Thêm bài" hoặc thêm từ màn hình Tìm kiếm.
                </Text>
              </View>
            }
            renderItem={({ item }) =>
              renderSongRow(
                item,
                selectedPlaylist.songs,
                <TouchableOpacity
                  onPress={() =>
                    removeSongFromPlaylist(selectedPlaylist.id, item.videoId)
                  }
                  style={styles.iconHitbox}
                >
                  <Ionicons name="remove-circle-outline" size={22} color={COLORS.danger} />
                </TouchableOpacity>
              )
            }
          />
        </View>
      )}

      {activeTab === "offline" && (
        <View style={styles.contentArea}>
          <View style={styles.offlineNotice}>
            <Ionicons name="checkmark-done-circle" size={18} color={COLORS.primary} />
            <Text style={styles.offlineNoticeText}>
              Đã lưu trên thiết bị — phát trực tiếp ngay cả khi tắt mạng.
            </Text>
          </View>

          {displayedOffline.length > 0 && (
            <View style={styles.actionBanner}>
              <Text style={styles.countLabel}>{displayedOffline.length} bài hát</Text>
              <TouchableOpacity
                style={styles.playAllBtn}
                onPress={() => playSong(displayedOffline[0], displayedOffline)}
              >
                <Ionicons name="play" size={16} color="#000" />
                <Text style={styles.playAllText}>Phát Offline</Text>
              </TouchableOpacity>
            </View>
          )}

          <FlatList
            data={displayedOffline}
            keyExtractor={(item) => item.videoId}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons
                  name="cloud-download-outline"
                  size={48}
                  color={COLORS.textSecondary}
                />
                <Text style={styles.emptyTitle}>Chưa có nhạc Offline</Text>
                <Text style={styles.emptySub}>
                  Mở trình phát nhạc và chọn "Offline" để tải bài hát về máy.
                </Text>
              </View>
            }
            renderItem={({ item }) =>
              renderSongRow(
                item,
                displayedOffline,
                <View style={styles.offlineRightWrap}>
                  <Text style={styles.sizeBadge}>{formatMB(item.sizeBytes)}</Text>
                  <TouchableOpacity
                    onPress={() => removeOffline(item.videoId)}
                    style={styles.iconHitbox}
                  >
                    <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>
              )
            }
          />
        </View>
      )}

      <Modal
        visible={createModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Tạo Playlist mới</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Nhập tên playlist..."
              placeholderTextColor={COLORS.textSecondary}
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setNewPlaylistName("");
                  setCreateModalVisible(false);
                }}
              >
                <Text style={styles.modalCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleCreatePlaylist}
              >
                <Text style={styles.modalConfirmText}>Tạo</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(renameTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Đổi tên Playlist</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Tên playlist mới..."
              placeholderTextColor={COLORS.textSecondary}
              value={renameText}
              onChangeText={setRenameText}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRenameTarget(null)}
              >
                <Text style={styles.modalCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleConfirmRename}
              >
                <Text style={styles.modalConfirmText}>Lưu</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={addSongModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddSongModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: "70%" }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Thêm vào "{selectedPlaylist?.name}"</Text>
              <TouchableOpacity onPress={() => setAddSongModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            {candidateSongs.length === 0 ? (
              <Text style={styles.emptySub}>
                Hãy thích bài hát hoặc thêm trực tiếp từ màn hình Tìm kiếm.
              </Text>
            ) : (
              <FlatList
                data={candidateSongs}
                keyExtractor={(item) => item.videoId}
                renderItem={({ item }) => {
                  const exists = selectedPlaylist?.songs.some(
                    (s) => s.videoId === item.videoId
                  );
                  return (
                    <View style={styles.candidateRow}>
                      <Image source={{ uri: item.thumbnail }} style={styles.candidateThumb} />
                      <View style={styles.songInfo}>
                        <Text style={styles.songTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.songArtist} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </View>
                      <TouchableOpacity
                        disabled={exists}
                        style={[styles.addMiniBtn, exists && styles.addMiniBtnDone]}
                        onPress={() =>
                          selectedPlaylist && addSongToPlaylist(selectedPlaylist.id, item)
                        }
                      >
                        <Text
                          style={[
                            styles.addMiniBtnText,
                            exists && { color: COLORS.textSecondary },
                          ]}
                        >
                          {exists ? "Đã có" : "+ Thêm"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                }}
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
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: COLORS.card,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  profileLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },
  headerBtnGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarLetter: {
    fontSize: 20,
    fontWeight: "800",
    color: "#000",
  },
  profileTextWrap: {
    flex: 1,
  },
  profileName: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  profileHandle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  settingsIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.cardElevated,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logoutText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  segmentRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    marginTop: 14,
    marginBottom: 10,
    gap: 8,
  },
  segmentChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 20,
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: "#000",
    fontWeight: "700",
  },
  filterBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },
  filterInputBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  filterInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13,
  },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  sortBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  sortBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  contentArea: {
    flex: 1,
  },
  actionBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  countLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "500",
  },
  playAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    gap: 5,
  },
  playAllText: {
    color: "#000",
    fontSize: 13,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  songCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: 10,
    borderRadius: 12,
    marginBottom: 10,
  },
  songCardActive: {
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  songThumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: COLORS.cardElevated,
    marginRight: 12,
  },
  songInfo: {
    flex: 1,
    marginRight: 8,
  },
  songTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  songTitleActive: {
    color: COLORS.primary,
  },
  songArtist: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 3,
  },
  iconHitbox: {
    padding: 6,
  },
  playlistCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: 12,
    borderRadius: 12,
    marginBottom: 10,
  },
  playlistIconBox: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: COLORS.cardElevated,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    overflow: "hidden",
  },
  playlistCoverImg: {
    width: "100%",
    height: "100%",
  },
  playlistDetailHeader: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  backText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  playlistTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  playlistDetailName: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "800",
  },
  playlistHeaderBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  outlineSmallBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 18,
    gap: 4,
  },
  outlineSmallBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  offlineNotice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primarySoft,
    marginHorizontal: 16,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    gap: 8,
  },
  offlineNoticeText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    flex: 1,
  },
  offlineRightWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  sizeBadge: {
    fontSize: 11,
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    fontWeight: "600",
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 56,
    paddingHorizontal: 28,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    marginTop: 12,
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 14,
  },
  modalInput: {
    backgroundColor: COLORS.cardElevated,
    color: COLORS.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: COLORS.cardElevated,
  },
  modalCancelText: {
    color: COLORS.textSecondary,
    fontWeight: "600",
  },
  modalConfirmBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
  },
  modalConfirmText: {
    color: "#000",
    fontWeight: "700",
  },
  candidateRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  candidateThumb: {
    width: 42,
    height: 42,
    borderRadius: 6,
    marginRight: 10,
  },
  addMiniBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  addMiniBtnDone: {
    backgroundColor: COLORS.cardElevated,
  },
  addMiniBtnText: {
    color: "#000",
    fontSize: 12,
    fontWeight: "700",
  },
});
