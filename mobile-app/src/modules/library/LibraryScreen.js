import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "../../config/theme";

export default function LibraryScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Thư viện của tôi</Text>
      <Text style={styles.sub}>Quản lý bài hát yêu thích, Playlist và nhạc đã tải</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20 },
  title: { fontSize: 24, fontWeight: "800", color: COLORS.textPrimary, marginTop: 12 },
  sub: { fontSize: 14, color: COLORS.textSecondary, marginTop: 6 },
});

