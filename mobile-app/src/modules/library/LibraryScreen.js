import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  Modal,
  TextInput,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { useLibrary } from "./LibraryContext";
import { usePlayer } from "../player/PlayerContext";

export default function LibraryScreen() {
  const [tab, setTab] = useState("favs");
  const [modalOpen, setModalOpen] = useState(false);
  const [plName, setPlName] = useState("");
  const { currentUser, favorites, playlists, offlineSongs, createPlaylist, deletePlaylist, openSettings } = useLibrary();
  const { playSong } = usePlayer();

  const handleCreate = async () => {
    if (!plName.trim()) return;
    await createPlaylist(plName.trim());
    setPlName("");
    setModalOpen(false);
  };

  const activeSongs = tab === "favs" ? favorites : offlineSongs;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Thư viện</Text>
          <Text style={styles.sub}>Tài khoản: {currentUser?.fullName || currentUser?.username}</Text>
        </View>
        <TouchableOpacity onPress={openSettings} style={styles.gearBtn}>
          <Ionicons name="settings-outline" size={22} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.tabRow}>
        {[
          { key: "favs", label: `Yêu thích (${favorites.length})` },
          { key: "playlists", label: `Playlist (${playlists.length})` },
          { key: "offline", label: `Offline (${offlineSongs.length})` },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[styles.tabBtn, tab === t.key && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "playlists" ? (
        <View style={{ flex: 1 }}>
          <TouchableOpacity style={styles.addPlBtn} onPress={() => setModalOpen(true)}>
            <Ionicons name="add-circle" size={20} color={COLORS.onPrimary} />
            <Text style={styles.addPlText}>Tạo Playlist mới</Text>
          </TouchableOpacity>
          <FlatList
            data={playlists}
            keyExtractor={(item) => item.id}
            ListEmptyComponent={<Text style={styles.empty}>Chưa có Playlist nào.</Text>}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <Ionicons name="musical-notes" size={24} color={COLORS.primary} style={{ marginRight: 12 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.songTitle}>{item.name}</Text>
                  <Text style={styles.artist}>{item.songs?.length || 0} bài hát</Text>
                </View>
                <TouchableOpacity onPress={() => deletePlaylist(item.id)}>
                  <Ionicons name="trash-outline" size={20} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
            )}
          />
        </View>
      ) : (
        <FlatList
          data={activeSongs}
          keyExtractor={(item) => item.videoId}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === "favs" ? "Chưa có bài hát yêu thích nào." : "Chưa có bài hát tải Offline."}
            </Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} onPress={() => playSong(item, activeSongs)}>
              <Image source={{ uri: item.thumbnail }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.songTitle} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.artist} numberOfLines={1}>{item.artist}</Text>
              </View>
              <Ionicons name="play-circle" size={26} color={COLORS.primary} />
            </TouchableOpacity>
          )}
        />
      )}

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Tạo Playlist mới</Text>
            <TextInput
              style={styles.input}
              placeholder="Nhập tên Playlist..."
              placeholderTextColor={COLORS.textSecondary}
              value={plName}
              onChangeText={setPlName}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setModalOpen(false)} style={styles.cancelBtn}>
                <Text style={{ color: COLORS.textSecondary, fontWeight: "700" }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreate} style={styles.saveBtn}>
                <Text style={{ color: COLORS.onPrimary, fontWeight: "800" }}>Tạo</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, paddingHorizontal: 18 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 },
  title: { color: COLORS.textPrimary, fontSize: 26, fontWeight: "800" },
  sub: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  gearBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabRow: { flexDirection: "row", gap: 8, marginVertical: 14 },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: COLORS.card,
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  tabTextActive: { color: COLORS.onPrimary, fontWeight: "800" },
  addPlBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 12,
    gap: 6,
    marginBottom: 12,
  },
  addPlText: { color: COLORS.onPrimary, fontWeight: "800", fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: 12,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  thumb: { width: 48, height: 48, borderRadius: 9, marginRight: 12 },
  songTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  artist: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  empty: { color: COLORS.textSecondary, textAlign: "center", marginTop: 36 },
  modalBg: { flex: 1, backgroundColor: COLORS.overlay, justifyContent: "center", padding: 24 },
  modalCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: COLORS.border },
  modalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: "800", marginBottom: 12 },
  input: {
    backgroundColor: COLORS.background,
    color: COLORS.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 12, marginTop: 16 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10 },
  saveBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
});

