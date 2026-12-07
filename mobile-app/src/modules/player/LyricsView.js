import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { COLORS } from "../../config/theme";

// Phân hệ 2 (Hưng): Khung hiển thị lời bài hát
export default function LyricsView() {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>Khung hiển thị lời bài hát Karaoke</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  text: { color: COLORS.textSecondary, fontSize: 14 },
});

