import React from "react";
import { ScrollView, Text, StyleSheet } from "react-native";
import { COLORS } from "../../config/theme";

const MOCK_LYRICS = [
  "♪ Giai điệu mở đầu bài hát...",
  "Từng câu hát vang lên thật êm dịu",
  "Đưa cảm xúc trôi theo từng nhịp đàn",
  "Dòng chữ đang hát được tô sáng nổi bật",
  "Giúp người nghe theo dõi lời Karaoke dễ dàng",
  "SpoMusic — Trải nghiệm âm nhạc mọi lúc mọi nơi ♪",
];

export default function LyricsView() {
  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      {MOCK_LYRICS.map((line, idx) => {
        const active = idx === 3;
        return (
          <Text key={idx} style={[styles.line, active && styles.activeLine]}>
            {line}
          </Text>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 36, alignItems: "center", gap: 18 },
  line: { color: COLORS.textSecondary, fontSize: 16, textAlign: "center", lineHeight: 24 },
  activeLine: { color: COLORS.primary, fontSize: 19, fontWeight: "800" },
});

