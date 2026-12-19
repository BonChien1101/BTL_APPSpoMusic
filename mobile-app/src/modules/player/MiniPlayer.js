import React, { useMemo, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Animated,
  PanResponder,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { usePlayer } from "./PlayerContext";
import { useLibrary } from "../library/LibraryContext";

export default function MiniPlayer({ onOpenPlayer }) {
  const {
    currentSong,
    isPlaying,
    isLoading,
    positionMillis,
    durationMillis,
    togglePlayPause,
    playNext,
    playPrev,
  } = usePlayer();

  const { isFavorite, toggleFavorite } = useLibrary();

  const slideX = useRef(new Animated.Value(0)).current;
  const playNextRef = useRef(playNext);
  const playPrevRef = useRef(playPrev);
  playNextRef.current = playNext;
  playPrevRef.current = playPrev;

  const swipeResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderMove: (_, g) => {
          slideX.setValue(g.dx * 0.45);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx < -48) {
            playNextRef.current?.();
          } else if (g.dx > 48) {
            playPrevRef.current?.(true);
          }
          Animated.spring(slideX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 5,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(slideX, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [slideX]
  );

  if (!currentSong) return null;

  const liked = isFavorite(currentSong.videoId);
  const progress =
    durationMillis > 0
      ? Math.min(1, Math.max(0, positionMillis / durationMillis))
      : 0;

  return (
    <View style={styles.outerWrap} {...swipeResponder.panHandlers}>
      <Animated.View style={{ transform: [{ translateX: slideX }] }}>
        <TouchableOpacity
          style={styles.container}
          activeOpacity={0.92}
          onPress={onOpenPlayer}
        >
          <Image source={{ uri: currentSong.thumbnail }} style={styles.thumbnail} />

          <View style={styles.textWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {currentSong.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {currentSong.artist}
            </Text>
          </View>

          <View style={styles.controls}>
            <TouchableOpacity
              onPress={() => toggleFavorite(currentSong)}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <Ionicons
                name={liked ? "heart" : "heart-outline"}
                size={21}
                color={liked ? COLORS.primary : COLORS.textSecondary}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => playPrev(false)}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-back" size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={togglePlayPause}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Ionicons
                  name={isPlaying ? "pause" : "play"}
                  size={25}
                  color={COLORS.textPrimary}
                />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={playNext}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-forward" size={21} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardElevated,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  thumbnail: {
    width: 42,
    height: 42,
    borderRadius: 6,
    backgroundColor: COLORS.card,
    marginRight: 10,
  },
  textWrap: {
    flex: 1,
    marginRight: 8,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  artist: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  iconBtn: {
    padding: 5,
    minWidth: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 2.5,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  progressFill: {
    height: "100%",
    backgroundColor: COLORS.primary,
  },
});
