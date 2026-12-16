import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, ActivityIndicator, View, StyleSheet } from "react-native";
import { COLORS } from "../../config/theme";
import { getLyrics } from "../../config/api";
import { usePlayer } from "./PlayerContext";

function parseLrc(lrcText) {
  if (!lrcText) return [];
  const rows = [];
  for (const line of lrcText.split("\n")) {
    const m = line.match(/\[(\d+):(\d+)(?:[.:](\d+))?\](.*)/);
    if (m) {
      const ms = parseInt(m[1], 10) * 60000 + parseInt(m[2], 10) * 1000 + parseInt((m[3] || "0").padEnd(3, "0").slice(0, 3), 10);
      const text = m[4].trim();
      if (text) rows.push({ ms, text });
    }
  }
  return rows.sort((a, b) => a.ms - b.ms);
}

export default function LyricsView() {
  const { currentSong, positionMillis } = usePlayer();
  const [lyricsData, setLyricsData] = useState({ syncedLyrics: "", plainLyrics: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [layoutVersion, setLayoutVersion] = useState(0);
  const scrollRef = useRef(null);
  const lineOffsets = useRef({});

  useEffect(() => {
    if (!currentSong?.videoId) return;
    let cancelled = false;
    lineOffsets.current = {};
    setLyricsData({ syncedLyrics: "", plainLyrics: "" });
    setError("");
    setLoading(true);
    getLyrics(currentSong.title, currentSong.artist, currentSong.videoId, currentSong.duration)
      .then((res) => {
        if (!cancelled) setLyricsData(res || { syncedLyrics: "", plainLyrics: "" });
      })
      .catch((fetchError) => {
        if (!cancelled) {
          setError(fetchError instanceof Error ? fetchError.message : "Không thể tải lời bài hát.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentSong?.videoId]);

  const syncedLines = useMemo(() => parseLrc(lyricsData.syncedLyrics), [lyricsData.syncedLyrics]);

  const activeIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (positionMillis >= syncedLines[i].ms) idx = i;
      else break;
    }
    return idx;
  }, [syncedLines, positionMillis]);

  useEffect(() => {
    const lineTop = lineOffsets.current[activeIdx];
    if (activeIdx >= 0 && typeof lineTop === "number") {
      scrollRef.current?.scrollTo({ y: Math.max(0, lineTop - 100), animated: true });
    }
  }, [activeIdx, layoutVersion]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (syncedLines.length > 0) {
    return (
      <ScrollView ref={scrollRef} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {syncedLines.map((item, idx) => (
          <Text
            key={idx}
            onLayout={(event) => {
              lineOffsets.current[idx] = event.nativeEvent.layout.y;
              if (idx === activeIdx) setLayoutVersion((version) => version + 1);
            }}
            style={[styles.line, idx === activeIdx && styles.activeLine]}
          >
            {item.text}
          </Text>
        ))}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Text style={styles.line}>{lyricsData.plainLyrics || "Chưa tìm thấy lời cho bài hát này."}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { paddingVertical: 28, alignItems: "center", gap: 16 },
  line: { color: COLORS.textSecondary, fontSize: 16, textAlign: "center", lineHeight: 24 },
  activeLine: { color: COLORS.primary, fontSize: 19, fontWeight: "800" },
  errorText: { color: COLORS.danger, fontSize: 13, textAlign: "center" },
});

