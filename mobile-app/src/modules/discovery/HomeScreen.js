import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "../../config/theme";

// Phân hệ 1 (Chiến): Khung màn hình Trang chủ khám phá âm nhạc
export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.brand}>SpoMusic</Text>
        <Text style={styles.sub}>Khám phá xu hướng âm nhạc mỗi ngày</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 20 },
  header: { marginTop: 12 },
  brand: { fontSize: 28, fontWeight: "800", color: COLORS.primary },
  sub: { fontSize: 14, color: COLORS.textSecondary, marginTop: 6 },
});

