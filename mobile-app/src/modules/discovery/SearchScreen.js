import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "../../config/theme";
import { Ionicons } from "@expo/vector-icons"
import { usePlayer } from "../player/PlayerContext";
import { useLibrary } from "../library/LibraryContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { searchSongs } from "../../config/api";

const SEARCH_HISTORY_KEY = "@spomusic:seatch_history";
 
export default function SearchScreen() {
  const [keyword, setKeyword] = useState("");
  const [results,setResults] = useState([]);
  const [history,setHistory] = useState([]);
  const [loading,setLoading] = useState(false);

  const { playSong } = usePlayer();
  const { isFavorite, toggleFavorite } = useLibrary();


  useEffect(() => {
    AsyncStorage.getItem(SEARCH_HISTORY_KEY).then((raw) => {
      if (raw) setHistory(JSON.parse(raw));
    });
  }, []);
  
  useEffect(()=>{
    const q = keyword.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try{
        const items = await searchSongs(q);
        setResults(items);
        if (items.length > 0 ) {
          const next = [q, ...history.filter((h) => h.toLoweCase() !== q.toLowerCase())].slice(0,8);
          setHistory(next);
          AsyncStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next)).catch(() => {});
        }
      } catch (_) {
      } finally {
        setLoading(false);
      }
    }, 380);
    return () => clearTimeout(timer);
  }, [keyword]);

  const clearHistory = async () => {
    setHistory([]);
    await AsyncStorage.removeItem(SEARCH_HISTORY_KEY);
  }
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.heading}>Tìm kiếm</Text>
      <View style={styles.searchBox}>
        <Ionicons name='search' size={20} color={COLORS.textSecondary} />
        <TextInput
          style={styles.input}
          placeholder="Bài hát, nghệ sĩ, tâm trạng..." 
          placeholderTextColor={COLORS.textSecondary} 
          value={keyword} 
          onChangeText={setKeyword} 
        />
        {keyword.length > 0 && (
          <TouchableOpacity onPress={() => setKeyword("")}>
            <Ionicons name="close-circle" size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
      {!keyword.trim() && history.length > 0 && (
        <View style={styles.historySection}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Tìm kiếm gần đây</Text>
            <TouchableOpacity onPress={clearHistory}>
              <Text style={{ color: COLORS.danger, fontSize: 12, fontWeight: "700" }}>Xóa hết</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.tagsWrap}>
            {history.map((item) => (
              <TouchableOpacity key={item} style={styles.tagChip} onPress={() => setKeyword(item)}>
                <Ionicons name="time-outline" size={14} color={COLORS.primary} />
                <Text style={styles.tagText}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.videoId}
          contentContainerStyle={{ paddingTop: 14, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const liked = isFavorite(item.videoId); 
            return (
              <TouchableOpacity style={styles.row} onPress={() => playSong(item, results)}>
                <Image source={{ uri: item.thumbnail }} style={styles.thumb} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                  <Text style={styles.artist} numberOfLines={1}>{item.artist} • {item.duration}</Text>
                </View>
                <TouchableOpacity onPress={() => toggleFavorite(item)} style={{ padding: 6 }}>
                  <Ionicons
                    name={liked ? "heart" : "heart-outline"}
                    size={21}
                    color={liked ? COLORS.danger : COLORS.textSecondary}
                  />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
        />
      )}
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
  historySection: {marginTop: 16},
  historyHeader:{flexDirection:'row',justifyContent:"space-between",marginBottom:10},
    historyTitle: { color: COLORS.textSecondary, fontSize: 13, fontWeight: "700" },
  tagsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tagChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.card,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "600" },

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
  artist: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  title: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },

});

