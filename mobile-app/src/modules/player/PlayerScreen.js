import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { usePlayer } from "./PlayerContext";
import { useLibrary } from "../library/LibraryContext";
import LyricsView from "./LyricsView";

function formatMs(ms) {
  const sec = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${Math.floor(sec / 60)}:${sec % 60 < 10 ? "0" : ""}${sec % 60}`;
}

export default function PlayerScreen({ navigation }) {
  const [tab, setTab] = useState("disc");
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubMillis, setScrubMillis] = useState(0);
  const spin = useRef(new Animated.Value(0)).current;
  const barWidthRef = useRef(1);
  const durationRef = useRef(0);
  const scrubStartX = useRef(0);
  const scrubMillisRef = useRef(0);
  const seekToRef = useRef(null);

  const {
    currentSong,
    isPlaying,
    playbackError,
    positionMillis,
    durationMillis,
    isShuffle,
    repeatMode,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    toggleShuffle,
    cycleRepeatMode,
  } = usePlayer();
  const { isFavorite, toggleFavorite } = useLibrary();
  durationRef.current = durationMillis;
  seekToRef.current = seekTo;

  const updateScrubPosition = (x) => {
    const ratio = Math.min(1, Math.max(0, x / Math.max(1, barWidthRef.current)));
    const nextPosition = ratio * durationRef.current;
    scrubMillisRef.current = nextPosition;
    setScrubMillis(nextPosition);
  };

  const scrubResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => durationRef.current > 0,
      onMoveShouldSetPanResponder: () => durationRef.current > 0,
      onPanResponderGrant: (event) => {
        scrubStartX.current = event.nativeEvent.locationX;
        setIsScrubbing(true);
        updateScrubPosition(scrubStartX.current);
      },
      onPanResponderMove: (_, gestureState) => {
        updateScrubPosition(scrubStartX.current + gestureState.dx);
      },
      onPanResponderRelease: () => {
        setIsScrubbing(false);
        seekToRef.current?.(scrubMillisRef.current);
      },
      onPanResponderTerminate: () => {
        setIsScrubbing(false);
        seekToRef.current?.(scrubMillisRef.current);
      },
    })
  ).current;

  useEffect(() => {
    if (isPlaying) {
      const loop = Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: 14000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      loop.start();
      return () => loop.stop();
    }
  }, [isPlaying, spin]);

  if (!currentSong) return null;
  const liked = isFavorite(currentSong.videoId);
  const visiblePosition = isScrubbing ? scrubMillis : positionMillis;
  const pct = durationMillis > 0 ? Math.min(100, (visiblePosition / durationMillis) * 100) : 0;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-down" size={28} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <View style={styles.switchBar}>
          <TouchableOpacity onPress={() => setTab("disc")} style={[styles.switchTab, tab === "disc" && styles.switchActive]}>
            <Text style={[styles.switchText, tab === "disc" && styles.switchTextActive]}>Đĩa nhạc</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("lyrics")} style={[styles.switchTab, tab === "lyrics" && styles.switchActive]}>
            <Text style={[styles.switchText, tab === "lyrics" && styles.switchTextActive]}>Lời bài hát</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={() => toggleFavorite(currentSong)} style={styles.iconBtn}>
          <Ionicons name={liked ? "heart" : "heart-outline"} size={24} color={liked ? COLORS.danger : COLORS.textPrimary} />
        </TouchableOpacity>
      </View>

      {tab === "disc" ? (
        <View style={styles.discArea}>
          <Animated.View style={[styles.vinylOuter, { transform: [{ rotate }] }]}>
            <Image source={{ uri: currentSong.thumbnail }} style={styles.vinylArt} />
            <View style={styles.spindle} />
          </Animated.View>
          <Text style={styles.songTitle} numberOfLines={2}>{currentSong.title}</Text>
          <Text style={styles.artist}>{currentSong.artist}</Text>
        </View>
      ) : (
        <LyricsView song={currentSong} />
      )}

      <View style={styles.progressSection}>
        {playbackError ? <Text style={styles.errorText}>{playbackError}</Text> : null}
        <View
          {...scrubResponder.panHandlers}
          onLayout={(e) => {
            const width = e.nativeEvent.layout.width || 1;
            barWidthRef.current = width;
          }}
          style={styles.barHitBox}
        >
          <View style={styles.barBg}>
            <View style={[styles.barFill, { width: `${pct}%` }]} />
          </View>
        </View>
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>{formatMs(visiblePosition)}</Text>
          <Text style={styles.timeText}>{durationMillis > 0 ? formatMs(durationMillis) : currentSong.duration}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity onPress={toggleShuffle}>
          <Ionicons name="shuffle" size={23} color={isShuffle ? COLORS.primary : COLORS.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={playPrev}>
          <Ionicons name="play-skip-back" size={30} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.playBtn} onPress={togglePlayPause}>
          <Ionicons name={isPlaying ? "pause" : "play"} size={34} color={COLORS.onPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={playNext}>
          <Ionicons name="play-skip-forward" size={30} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={cycleRepeatMode}>
          <Ionicons name="repeat" size={23} color={repeatMode !== "off" ? COLORS.primary : COLORS.textSecondary} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, paddingHorizontal: 22 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8 },
  iconBtn: { padding: 6 },
  switchBar: { flexDirection: "row", backgroundColor: COLORS.card, borderRadius: 20, padding: 3 },
  switchTab: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 17 },
  switchActive: { backgroundColor: COLORS.primary },
  switchText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  switchTextActive: { color: COLORS.onPrimary },
  discArea: { flex: 1, alignItems: "center", justifyContent: "center" },
  vinylOuter: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#0E0A0D",
    borderWidth: 10,
    borderColor: COLORS.cardElevated,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  vinylArt: { width: 190, height: 190, borderRadius: 95 },
  spindle: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    borderWidth: 3,
    borderColor: COLORS.primary,
  },
  songTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "800", textAlign: "center" },
  artist: { color: COLORS.primary, fontSize: 15, fontWeight: "600", marginTop: 6 },
  progressSection: { marginBottom: 18 },
  barHitBox: { paddingVertical: 10 },
  barBg: { height: 5, backgroundColor: COLORS.border, borderRadius: 3 },
  barFill: { height: 5, backgroundColor: COLORS.primary, borderRadius: 3 },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  timeText: { color: COLORS.textSecondary, fontSize: 12 },
  errorText: { color: COLORS.danger, fontSize: 12, marginBottom: 8, textAlign: "center" },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 26,
    paddingHorizontal: 10,
  },
  playBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});

