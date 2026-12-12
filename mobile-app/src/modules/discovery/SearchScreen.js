import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Image,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SAMPLE_SONGS } from "../../config/theme";
import { Ionicons } from "@expo/vector-icons"
import { usePlayer } from "../player/PlayerContext";
import { useLibrary } from "../library/LibraryContext";
const SUGGESTED_TAGS = ["Sơn Tùng M-TP", "Mono", "Vũ", "Ballad Việt", "Lofi"];

export default function SearchScreen() {
  const [keyword, setKeyword] = useState("");
  const { playSong } = usePlayer();
  const { isFavorite, toggleFavorite } = useLibrary();
  //logic loc bai
  const results = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return SAMPLE_SONGS;
    return SAMPLE_SONGS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)
    );
  }, [keyword]);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.heading}>Tìm kiếm</Text>
      <View style={styles.searchBox}>
        <Ionicons name='search' size={20} color={COLORS.textSecondary} />
        <TextInput style={styles.input} placeholder="Bài hát, nghệ sĩ, tâm trạng..." placeholderTextColor={COLORS.textSecondary} value={keyword} onChangeText={setKeyword} />
        {keyword.length > 0 && (
          <TouchableOpacity onPress={() => setKeyword("")}>
            <Ionicons name="close-circle" size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.tagsWrap}>
        {SUGGESTED_TAGS.map((tag) => (
          <TouchableOpacity key={tag} style={styles.tagChip} onPress={() => setKeyword(tag)}>
            <Text style={styles.tagText}>{tag}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList data={results}
        keyExtractor={(item) => item.videoId}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={<Text style={styles.empty}>Không tìm thấy bài hát phù hợp. </Text>}
        renderItem={({ item }) => {
          const liked = isFavorite(item.videoId);
          return (
            <TouchableOpacity style={styles.row} onPress={() => playSong(item, results)}>
              <Image source={{ uri: item.thumbnail }} style={styles.thumb} />
              <View style={styles.info}>
                <Text style={styles.info} numberOfLines={1}>{item.tittle}</Text>
                <Text style={styles.artist} numberOfLines={1}>{item.artist} • {item.duration}</Text>
              </View>
              {/*doi mau icon liked */}
              <TouchableOpacity onPress={() => toggleFavorite(item)} style={{ padding: 6 }}>
                <Ionicons
                  name={liked ? "heart" : "heart-outline"}
                  size={21}
                  color={liked ? COLORS.danger : COLORS.textSecondary} />
              </TouchableOpacity>
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, paddingHorizontal: 18 },
  heading: { color: COLORS.textPrimary, fontSize: 26, fontWeight: "800", marginTop: 12, marginBottom: 12 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  input: { flex: 1, color: COLORS.textPrimary, fontSize: 15 },
  tagsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 14 },
  tagChip: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  tagText: { color: COLORS.primary, fontSize: 12, fontWeight: "700" },

  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    padding: 10,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  thumb: { width: 50, height: 50, borderRadius: 10, marginRight: 12 },
  info: { flex: 1 },
  artist: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  empty: { color: COLORS.textSecondary, textAlign: "center", marginTop: 32 },
  tittle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },

});

