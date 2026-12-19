import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { getLyrics, translateLyricsText } from "../../config/api";
import { usePlayer } from "./PlayerContext";

const lyricsCache = new Map();
const translateCache = new Map();
const FONT_SCALES = [0.88, 1.0, 1.18];

export function parseLrcString(lrcText) {
  if (!lrcText || typeof lrcText !== "string") return [];

  const entries = [];
  const timeRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const row of lrcText.split(/\r?\n/)) {
    const matches = [...row.matchAll(timeRegex)];
    if (matches.length === 0) continue;

    const lyricText = row.replace(timeRegex, "").trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10) || 0;
      const secs = parseInt(m[2], 10) || 0;
      const frac = (m[3] || "0").padEnd(3, "0").slice(0, 3);

      entries.push({
        timeMs: mins * 60000 + secs * 1000 + parseInt(frac, 10),
        text: lyricText || "♪ • • •",
      });
    }
  }

  return entries.sort((a, b) => a.timeMs - b.timeMs);
}

export default function LyricsView({ song, positionMillis, onSeekLine }) {
  const { autoTranslateLyrics } = usePlayer();

  const [loading, setLoading] = useState(false);
  const [syncedLyrics, setSyncedLyrics] = useState("");
  const [plainLyrics, setPlainLyrics] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [translating, setTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);
  const [translatedLines, setTranslatedLines] = useState([]);
  const [translatedPlain, setTranslatedPlain] = useState("");
  const [fontScaleIdx, setFontScaleIdx] = useState(1);

  const scrollRef = useRef(null);
  const lineLayouts = useRef({});
  const viewportHeight = useRef(360);
  const autoTranslatedId = useRef("");
  const userScrollPauseUntil = useRef(0);

  const scale = FONT_SCALES[fontScaleIdx];

  useEffect(() => {
    if (!song?.videoId) return;

    lineLayouts.current = {};
    setErrorMsg("");

    const savedTrans = translateCache.get(song.videoId);
    if (savedTrans) {
      setTranslatedLines(savedTrans.lines || []);
      setTranslatedPlain(savedTrans.plain || "");
    } else {
      setTranslatedLines([]);
      setTranslatedPlain("");
      setShowTranslation(false);
    }

    const cached = lyricsCache.get(song.videoId);
    if (cached) {
      setSyncedLyrics(cached.syncedLyrics || "");
      setPlainLyrics(cached.plainLyrics || "");
      setLoading(false);
      scrollRef.current?.scrollTo?.({ y: 0, animated: false });
      return;
    }

    setSyncedLyrics("");
    setPlainLyrics("");
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });

    let cancelled = false;
    setLoading(true);

    getLyrics(song.title, song.artist, song.videoId, song.duration)
      .then((res) => {
        if (cancelled) return;
        lyricsCache.set(song.videoId, res);
        setSyncedLyrics(res.syncedLyrics || "");
        setPlainLyrics(res.plainLyrics || "");
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg("Không thể tải lời bài hát lúc này.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [song?.videoId, song?.title, song?.artist, song?.duration]);

  const parsedLines = useMemo(() => parseLrcString(syncedLyrics), [syncedLyrics]);

  const activeIndex = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    const pos = (positionMillis || 0) + 150;
    let current = -1;
    for (let i = 0; i < parsedLines.length; i++) {
      if (parsedLines[i].timeMs <= pos) current = i;
      else break;
    }
    return current;
  }, [parsedLines, positionMillis]);

  useEffect(() => {
    if (activeIndex < 0 || !scrollRef.current) return;
    if (Date.now() < userScrollPauseUntil.current) return;
    const layout = lineLayouts.current[activeIndex];
    if (!layout) return;

    const targetY = Math.max(0, layout.y - viewportHeight.current * 0.38 + layout.height / 2);
    scrollRef.current.scrollTo({ y: targetY, animated: true });
  }, [activeIndex]);

  const handleToggleTranslate = async () => {
    if (!song?.videoId) return;

    if (showTranslation) {
      setShowTranslation(false);
      return;
    }

    if (translatedLines.length > 0 || translatedPlain) {
      setShowTranslation(true);
      return;
    }

    setTranslating(true);
    try {
      if (parsedLines.length > 0) {
        const viText = await translateLyricsText(parsedLines.map((l) => l.text).join("\n"));
        const lines = viText.split(/\r?\n/);
        setTranslatedLines(lines);
        translateCache.set(song.videoId, { lines, plain: "" });
      } else if (plainLyrics) {
        const viPlain = await translateLyricsText(plainLyrics);
        setTranslatedPlain(viPlain);
        translateCache.set(song.videoId, { lines: [], plain: viPlain });
      }
      setShowTranslation(true);
    } catch (err) {
      setErrorMsg(err.message || "Không thể dịch lời bài hát.");
    } finally {
      setTranslating(false);
    }
  };

  useEffect(() => {
    if (
      autoTranslateLyrics &&
      song?.videoId &&
      autoTranslatedId.current !== song.videoId &&
      !loading &&
      !translating &&
      !showTranslation &&
      (parsedLines.length > 0 || Boolean(plainLyrics))
    ) {
      autoTranslatedId.current = song.videoId;
      handleToggleTranslate();
    }
  }, [autoTranslateLyrics, song?.videoId, loading, parsedLines.length, plainLyrics]);

  const hasLyrics = parsedLines.length > 0 || Boolean(plainLyrics);

  return (
    <View style={styles.wrapper}>
      <View style={styles.topHeader}>
        <View style={styles.badgeRow}>
          <Ionicons name="mic-outline" size={18} color={COLORS.primary} />
          <Text style={styles.headerTitle}>
            {parsedLines.length > 0 ? "Lời đồng bộ (.LRC)" : "Lời bài hát"}
          </Text>
        </View>

        {hasLyrics && (
          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.fontSizeBtn}
              onPress={() => setFontScaleIdx((prev) => (prev + 1) % 3)}
            >
              <Text style={styles.fontSizeBtnText}>
                {fontScaleIdx === 0 ? "A-" : fontScaleIdx === 1 ? "Aa" : "A+"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.translateBtn, showTranslation && styles.translateBtnActive]}
              onPress={handleToggleTranslate}
              disabled={translating}
            >
              {translating ? (
                <ActivityIndicator
                  size="small"
                  color={showTranslation ? "#000" : COLORS.primary}
                />
              ) : (
                <>
                  <Ionicons
                    name="language"
                    size={15}
                    color={showTranslation ? "#000" : COLORS.primary}
                  />
                  <Text
                    style={[
                      styles.translateBtnText,
                      showTranslation && styles.translateBtnTextActive,
                    ]}
                  >
                    {showTranslation ? "Ẩn dịch" : "Dịch VI"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.stateSubText}>Đang tải lời bài hát...</Text>
        </View>
      ) : !hasLyrics ? (
        <View style={styles.centerState}>
          <Ionicons name="document-text-outline" size={44} color={COLORS.textSecondary} />
          <Text style={styles.stateTitle}>Chưa có lời cho bài hát này</Text>
          <Text style={styles.stateSubText}>
            {errorMsg || "Hệ thống hiện chưa có dữ liệu lời bài hát."}
          </Text>
        </View>
      ) : parsedLines.length > 0 ? (
        <ScrollView
          ref={scrollRef}
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollInner}
          showsVerticalScrollIndicator={false}
          onScrollBeginDrag={() => {
            userScrollPauseUntil.current = Date.now() + 3500;
          }}
          onLayout={(e) => {
            viewportHeight.current = e.nativeEvent.layout.height;
          }}
        >
          {parsedLines.map((line, index) => {
            const isActive = index === activeIndex;
            const isPassed = index < activeIndex;
            const viLine = translatedLines[index];

            return (
              <TouchableOpacity
                key={`${line.timeMs}_${index}`}
                activeOpacity={0.75}
                onPress={() => onSeekLine?.(line.timeMs)}
                onLayout={(e) => {
                  lineLayouts.current[index] = e.nativeEvent.layout;
                }}
                style={[styles.lyricLineWrap, isActive && styles.lyricLineWrapActive]}
              >
                <Text
                  style={[
                    styles.lyricText,
                    { fontSize: Math.round(17 * scale), lineHeight: Math.round(25 * scale) },
                    isPassed && styles.lyricTextPassed,
                    isActive && [
                      styles.lyricTextActive,
                      { fontSize: Math.round(20 * scale), lineHeight: Math.round(29 * scale) },
                    ],
                  ]}
                >
                  {line.text}
                </Text>

                {showTranslation && viLine ? (
                  <Text
                    style={[
                      styles.translatedLineText,
                      isActive && styles.translatedLineTextActive,
                    ]}
                  >
                    {viLine}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollInner}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.plainLyricsText, { fontSize: Math.round(16 * scale) }]}>
            {plainLyrics}
          </Text>
          {showTranslation && translatedPlain ? (
            <View style={styles.plainTranslationBox}>
              <Text style={styles.plainTranslationLabel}>Bản dịch tiếng Việt:</Text>
              <Text style={styles.plainTranslatedBody}>{translatedPlain}</Text>
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  fontSizeBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fontSizeBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: "800",
  },
  translateBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.primary,
    gap: 5,
  },
  translateBtnActive: {
    backgroundColor: COLORS.primary,
  },
  translateBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  translateBtnTextActive: {
    color: "#000",
  },
  scrollArea: {
    flex: 1,
  },
  scrollInner: {
    paddingVertical: 28,
  },
  lyricLineWrap: {
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  lyricLineWrapActive: {
    backgroundColor: COLORS.primarySoft,
  },
  lyricText: {
    fontWeight: "600",
    color: COLORS.textSecondary,
  },
  lyricTextPassed: {
    color: "rgba(179, 179, 179, 0.55)",
  },
  lyricTextActive: {
    fontWeight: "800",
    color: COLORS.primary,
  },
  translatedLineText: {
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(255, 255, 255, 0.65)",
    fontStyle: "italic",
    marginTop: 3,
  },
  translatedLineTextActive: {
    color: COLORS.textPrimary,
    fontWeight: "600",
  },
  plainLyricsText: {
    color: COLORS.textPrimary,
    lineHeight: 26,
  },
  plainTranslationBox: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  plainTranslationLabel: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 8,
  },
  plainTranslatedBody: {
    color: COLORS.textSecondary,
    fontSize: 15,
    lineHeight: 24,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  stateTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 12,
    textAlign: "center",
  },
  stateSubText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 6,
    textAlign: "center",
    lineHeight: 19,
  },
});
