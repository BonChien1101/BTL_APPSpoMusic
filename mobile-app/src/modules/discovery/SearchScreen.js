import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "../../config/theme";

// Phân hệ 1 (Chiến): Khung màn hình Tìm kiếm bài hát & nghệ sĩ
export default function SearchScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Tìm kiếm</Text>
      <Text style={styles.sub}>Nhập tên bài hát hoặc ca sĩ yêu thích</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20 },
  title: { fontSize: 24, fontWeight: "800", color: COLORS.textPrimary, marginTop: 12 },
  sub: { fontSize: 14, color: COLORS.textSecondary, marginTop: 6 },
});

