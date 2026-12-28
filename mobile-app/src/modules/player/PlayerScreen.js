import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  PanResponder,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  TextInput,
  Animated,
  Easing,
  Share,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../../config/theme";
import { getRelatedSongs } from "../../config/api";
import { usePlayer } from "./PlayerContext";
import { useLibrary } from "../library/LibraryContext";
import LyricsView from "./LyricsView";

const { width: RAW_SCREEN_WIDTH } = Dimensions.get("window");
const SCREEN_WIDTH = Platform.OS === "web" ? Math.min(RAW_SCREEN_WIDTH, 480) : RAW_SCREEN_WIDTH;
const ARTWORK_SIZE = Math.min(SCREEN_WIDTH - 68, 292);

const SLEEP_OPTIONS = [
  { label: "5 phút", minutes: 5 },
  { label: "10 phút", minutes: 10 },
  { label: "15 phút", minutes: 15 },
  { label: "30 phút", minutes: 30 },
  { label: "45 phút", minutes: 45 },
  { label: "60 phút", minutes: 60 },
];

const SPEED_CYCLE = [1.0, 1.25, 1.5, 0.75];

function formatMillis(ms) {
  if (!ms || ms < 0) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function formatSleepSec(sec) {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? "0" : ""}${rem}`;
}

export default function PlayerScreen({ navigation }) {
  const {
    currentSong,
    currentStreamUrl,
    isPlayingOfflineFile,
    queue,
    currentIndex,
    manualNextIds,
    toastMessage,
    showPlayerToast,
    isPlaying,
    isLoading,
    positionMillis,
    durationMillis,
    isShuffle,
    repeatMode,
    infiniteRadio,
    playbackRate,
    vinylMode,
    setVinylMode,
    setInfiniteRadio,
    registerRelatedSongs,
    playerError,
    sleepRemainingSec,
    sleepEndOfTrack,
    playSong,
    playAtQueueIndex,
    playNextInQueue,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    changePlaybackRate,
    removeFromQueue,
    clearUpcomingQueue,
    toggleRepeatMode,
    toggleShuffle,
    setSleepTimerMinutes,
    activateSleepAtEndOfTrack,
    cancelSleepTimer,
  } = usePlayer();

  const {
    isFavorite,
    toggleFavorite,
    playlists,
    createPlaylist,
    addSongToPlaylist,
    isOfflineDownloaded,
    downloadingMap,
    downloadOffline,
  } = useLibrary();

  const [activePanel, setActivePanel] = useState("disc");
  const [sleepModalVisible, setSleepModalVisible] = useState(false);
  const [playlistModalVisible, setPlaylistModalVisible] = useState(false);
  const [quickPlaylistName, setQuickPlaylistName] = useState("");
  const [relatedSongs, setRelatedSongs] = useState([]);
  const [loadingRelated, setLoadingRelated] = useState(false);

  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinLoopRef = useRef(null);
  const swipeX = useRef(new Animated.Value(0)).current;

  const playNextRef = useRef(playNext);
  const playPrevRef = useRef(playPrev);
  playNextRef.current = playNext;
  playPrevRef.current = playPrev;

  useEffect(() => {
    if (isPlaying && vinylMode && activePanel === "disc") {
      spinLoopRef.current = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 14000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      spinLoopRef.current.start();
    } else {
      spinLoopRef.current?.stop();
      spinAnim.stopAnimation((val) => {
        spinAnim.setValue(val % 1);
      });
    }

    return () => spinLoopRef.current?.stop();
  }, [isPlaying, vinylMode, activePanel, currentSong?.videoId, spinAnim]);

  useEffect(() => {
    if (!currentSong?.videoId) return;
    let cancelled = false;
    setLoadingRelated(true);

    getRelatedSongs(currentSong.videoId, currentSong)
      .then((items) => {
        if (!cancelled) {
          const list = Array.isArray(items) ? items : [];
          setRelatedSongs(list);
          registerRelatedSongs?.(currentSong.videoId, list);
        }
      })
      .catch(() => {
        if (!cancelled) setRelatedSongs([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRelated(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentSong?.videoId, registerRelatedSongs]);

  const rotateDeg = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const artworkSwipeResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.25,
        onPanResponderMove: (_, g) => {
          swipeX.setValue(g.dx * 0.65);
        },
        onPanResponderRelease: (_, g) => {
          const goNext = g.dx < -52 || (g.dx < -28 && g.vx < -0.35);
          const goPrev = g.dx > 52 || (g.dx > 28 && g.vx > 0.35);

          if (goNext) {
            Animated.timing(swipeX, {
              toValue: -SCREEN_WIDTH * 0.45,
              duration: 130,
              useNativeDriver: true,
            }).start(() => {
              playNextRef.current?.();
              swipeX.setValue(SCREEN_WIDTH * 0.32);
              Animated.spring(swipeX, {
                toValue: 0,
                useNativeDriver: true,
                bounciness: 5,
              }).start();
            });
          } else if (goPrev) {
            Animated.timing(swipeX, {
              toValue: SCREEN_WIDTH * 0.45,
              duration: 130,
              useNativeDriver: true,
            }).start(() => {
              playPrevRef.current?.(true);
              swipeX.setValue(-SCREEN_WIDTH * 0.32);
              Animated.spring(swipeX, {
                toValue: 0,
                useNativeDriver: true,
                bounciness: 5,
              }).start();
            });
          } else {
            Animated.spring(swipeX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 6,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(swipeX, { toValue: 0, useNativeDriver: true }).start();
        },
      }),
    [swipeX]
  );

  const barWidthRef = useRef(1);
  const grantXRef = useRef(0);
  const durationRef = useRef(0);
  durationRef.current = durationMillis;

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubMillis, setScrubMillis] = useState(0);
  const scrubMillisRef = useRef(0);

  const seekResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          if (durationRef.current <= 0) return;
          setIsScrubbing(true);
          grantXRef.current = evt.nativeEvent.locationX;
          const ratio = Math.min(1, Math.max(0, grantXRef.current / barWidthRef.current));
          const target = ratio * durationRef.current;
          scrubMillisRef.current = target;
          setScrubMillis(target);
        },
        onPanResponderMove: (_, gestureState) => {
          if (durationRef.current <= 0) return;
          const posX = grantXRef.current + gestureState.dx;
          const ratio = Math.min(1, Math.max(0, posX / barWidthRef.current));
          const target = ratio * durationRef.current;
          scrubMillisRef.current = target;
          setScrubMillis(target);
        },
        onPanResponderRelease: () => {
          if (durationRef.current > 0) seekTo(scrubMillisRef.current);
          setIsScrubbing(false);
        },
        onPanResponderTerminate: () => setIsScrubbing(false),
      }),
    [seekTo]
  );

  const resolvedCurrentIdx = useMemo(() => {
    if (!currentSong) return -1;
    if (queue[currentIndex]?.videoId === currentSong.videoId) return currentIndex;
    return queue.findIndex((s) => s.videoId === currentSong.videoId);
  }, [queue, currentIndex, currentSong]);

  const manualSet = useMemo(() => new Set(manualNextIds || []), [manualNextIds]);

  const upcomingItems = useMemo(() => {
    if (!queue.length || resolvedCurrentIdx < 0) return [];
    const list = [];
    for (let i = resolvedCurrentIdx + 1; i < queue.length; i++) {
      if (queue[i]) {
        list.push({ song: queue[i], queueIndex: i, isPriority: manualSet.has(queue[i].videoId) });
      }
    }
    return list;
  }, [queue, resolvedCurrentIdx, manualSet]);

  const previousItems = useMemo(() => {
    if (!queue.length || resolvedCurrentIdx <= 0) return [];
    const list = [];
    for (let i = resolvedCurrentIdx - 1; i >= 0; i--) {
      if (queue[i]) list.push({ song: queue[i], queueIndex: i });
    }
    return list;
  }, [queue, resolvedCurrentIdx]);

  const filteredRelated = useMemo(() => {
    const known = new Set(queue.map((s) => s.videoId));
    if (currentSong?.videoId) known.add(currentSong.videoId);
    return relatedSongs.filter((s) => s?.videoId && !known.has(s.videoId));
  }, [relatedSongs, queue, currentSong?.videoId]);

  const nextPreviewSong =
    upcomingItems[0]?.song ||
    (repeatMode === "all" || !infiniteRadio ? queue[0] || null : filteredRelated[0] || null);

  if (!currentSong) {
    return (
      <SafeAreaView style={styles.emptyContainer}>
        <Text style={styles.emptyText}>Chưa có bài hát nào đang phát</Text>
        <TouchableOpacity style={styles.closeBackBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.closeBackText}>Quay lại</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const liked = isFavorite(currentSong.videoId);
  const downloaded =
    typeof isOfflineDownloaded === "function" && isOfflineDownloaded(currentSong.videoId);
  const downloadPercent = downloadingMap?.[currentSong.videoId];
  const isDownloadingNow = typeof downloadPercent === "number";
  const hasSleepTimer = sleepRemainingSec > 0 || sleepEndOfTrack;

  const displayedPosition = isScrubbing ? scrubMillis : positionMillis;
  const progressPercent =
    durationMillis > 0 ? Math.min(100, Math.max(0, (displayedPosition / durationMillis) * 100)) : 0;

  const handleCycleSpeed = () => {
    const idx = SPEED_CYCLE.indexOf(playbackRate);
    changePlaybackRate(SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length]);
  };

  const handleShareSong = async () => {
    try {
      await Share.share({
        message: `Đang nghe "${currentSong.title}" - ${currentSong.artist} trên SpoMusic!`,
      });
    } catch (_) {}
  };

  const handleDownloadOffline = async () => {
    if (typeof downloadOffline !== "function") {
      Alert.alert("Chưa hỗ trợ", "Tải Offline chưa được tích hợp trong LibraryContext.");
      return;
    }
    if (downloaded) {
      showPlayerToast("Bài hát này đã được lưu Offline");
      return;
    }
    if (isDownloadingNow) return;

    try {
      await downloadOffline(currentSong, currentStreamUrl);
      showPlayerToast(`Đã tải "${currentSong.title}" về máy!`);
    } catch (err) {
      Alert.alert("Lỗi tải xuống", err.message || "Vui lòng kiểm tra lại kết nối mạng.");
    }
  };

  const handleQuickAddPlaylist = async (playlistId) => {
    const res = await addSongToPlaylist(playlistId, currentSong);
    if (!res?.message) {
      Alert.alert("Chưa hỗ trợ", "Thêm bài vào playlist chưa được tích hợp trong LibraryContext.");
      return;
    }
    setPlaylistModalVisible(false);
    showPlayerToast(res.message);
  };

  const handleQuickCreatePlaylist = async () => {
    try {
      const created = await createPlaylist(quickPlaylistName);
      if (created) {
        const added = await addSongToPlaylist(created.id, currentSong);
        if (!added?.message) {
          Alert.alert("Chưa hỗ trợ", "Thêm bài vào playlist chưa được tích hợp trong LibraryContext.");
          return;
        }
        setQuickPlaylistName("");
        setPlaylistModalVisible(false);
        showPlayerToast(`Đã tạo "${created.name}" và thêm bài hát!`);
      }
    } catch (err) {
      Alert.alert("Thông báo", err.message);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {toastMessage ? (
        <View style={styles.playerToast} pointerEvents="none">
          <Ionicons name="checkmark-circle" size={17} color="#000" />
          <Text style={styles.playerToastText} numberOfLines={1}>
            {toastMessage}
          </Text>
        </View>
      ) : null}

      <View style={styles.headerBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerIconBtn}>
          <Ionicons name="chevron-down" size={28} color={COLORS.textPrimary} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerSubtitle}>
            {isPlayingOfflineFile ? "SPOMUSIC OFFLINE" : "SPOMUSIC PLAYER"}
          </Text>
          <Text style={styles.headerQueueTitle} numberOfLines={1}>
            {currentSong.artist}
          </Text>
        </View>

        <View style={styles.headerRightGroup}>
          <TouchableOpacity
            onPress={handleCycleSpeed}
            style={[styles.speedBadgeBtn, playbackRate !== 1.0 && styles.speedBadgeBtnActive]}
          >
            <Text style={[styles.speedBadgeText, playbackRate !== 1.0 && { color: "#000" }]}>
              {playbackRate}x
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleShareSong} style={styles.headerIconBtn}>
            <Ionicons name="share-social-outline" size={21} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.panelTabsRow}>
        {[
          { key: "disc", label: "Đĩa nhạc", icon: "disc-outline" },
          {
            key: "queue",
            label: `Tiếp theo (${upcomingItems.length})`,
            icon: "list-outline",
          },
          { key: "lyrics", label: "Lời hát", icon: "mic-outline" },
        ].map((tab) => {
          const active = activePanel === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.panelTabBtn, active && styles.panelTabBtnActive]}
              onPress={() => setActivePanel(tab.key)}
              activeOpacity={0.85}
            >
              <Ionicons
                name={tab.icon}
                size={15}
                color={active ? "#000" : COLORS.textSecondary}
              />
              <Text
                style={[styles.panelTabText, active && styles.panelTabTextActive]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.stageContainer}>
        {activePanel === "lyrics" ? (
          <LyricsView
            song={currentSong}
            positionMillis={positionMillis}
            onSeekLine={seekTo}
          />
        ) : activePanel === "queue" ? (
          <View style={styles.queuePageWrap}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.queueScrollContent}
            >
              <Text style={styles.queueSectionLabel}>ĐANG PHÁT</Text>
              <View style={styles.nowPlayingCard}>
                <Image source={{ uri: currentSong.thumbnail }} style={styles.nowPlayingThumb} />
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.nowPlayingTitle} numberOfLines={1}>
                    {currentSong.title}
                  </Text>
                  <Text style={styles.nowPlayingArtist} numberOfLines={1}>
                    {currentSong.artist}
                    {durationMillis > 0
                      ? ` • ${formatMillis(durationMillis)}`
                      : currentSong.duration && currentSong.duration !== "0:00"
                      ? ` • ${currentSong.duration}`
                      : ""}
                  </Text>

                </View>
                <View style={styles.playingLiveBadge}>
                  <Ionicons name="volume-high" size={14} color="#000" />
                  <Text style={styles.playingLiveText}>Đang phát</Text>
                </View>
              </View>

              <View style={styles.queueSectionHeader}>
                <Text style={styles.queueSectionLabelInline}>
                  DANH SÁCH TIẾP THEO ({upcomingItems.length})
                </Text>
                {upcomingItems.length > 0 && (
                  <TouchableOpacity onPress={clearUpcomingQueue}>
                    <Text style={styles.clearQueueText}>Xóa chờ</Text>
                  </TouchableOpacity>
                )}
              </View>

              {upcomingItems.length === 0 ? (
                <View style={styles.emptyQueueNote}>
                  <Text style={styles.emptyQueueNoteText}>
                    Hết danh sách hiện tại — SpoMusic sẽ tự động phát tiếp các bài gợi ý bên dưới.
                  </Text>
                </View>
              ) : (
                upcomingItems.map(({ song: item, queueIndex, isPriority }, idx) => (
                  <TouchableOpacity
                    key={`up_${item.videoId}_${queueIndex}`}
                    style={styles.queueItemRow}
                    activeOpacity={0.8}
                    onPress={() => playAtQueueIndex(queueIndex)}
                  >
                    <Text style={styles.queueOrderNum}>{idx + 1}</Text>
                    <Image source={{ uri: item.thumbnail }} style={styles.queueThumb} />
                    <View style={{ flex: 1, marginRight: 6 }}>
                      <View style={styles.queueTitleInlineRow}>
                        <Text style={styles.queueTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        {isPriority && (
                          <View style={styles.priorityTag}>
                            <Text style={styles.priorityTagText}>Phát kế</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.queueArtist} numberOfLines={1}>
                        {item.artist}
                        {item.duration ? ` • ${item.duration}` : ""}
                      </Text>

                    </View>

                    {idx > 0 && (
                      <TouchableOpacity
                        onPress={() => playNextInQueue(item)}
                        style={styles.queueIconAction}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                      >
                        <Ionicons
                          name="arrow-up-circle-outline"
                          size={21}
                          color={COLORS.primary}
                        />
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      onPress={() => removeFromQueue(item.videoId, queueIndex)}
                      style={styles.queueIconAction}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Ionicons
                        name="close-circle-outline"
                        size={21}
                        color={COLORS.textSecondary}
                      />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))
              )}

              <View style={[styles.queueSectionHeader, { marginTop: 14 }]}>
                <Text style={styles.queueSectionLabelInline}>TỰ ĐỘNG PHÁT TIẾP (RADIO)</Text>
                {repeatMode === "all" ? (
                  <TouchableOpacity onPress={toggleRepeatMode}>
                    <Text style={styles.clearQueueText}>Đang lặp DS • Tắt</Text>
                  </TouchableOpacity>
                ) : isShuffle ? (
                  <TouchableOpacity onPress={toggleShuffle}>
                    <Text style={styles.clearQueueText}>Đang trộn bài • Tắt</Text>
                  </TouchableOpacity>
                ) : !infiniteRadio ? (
                  <TouchableOpacity onPress={() => setInfiniteRadio(true)}>
                    <Text style={styles.clearQueueText}>Đang tắt • Bật Radio</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {loadingRelated ? (
                <View style={styles.relatedLoadingBox}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <Text style={styles.relatedLoadingText}>Đang tải bài hát tương tự...</Text>
                </View>
              ) : filteredRelated.length === 0 ? (
                <Text style={styles.relatedLoadingText}>Chưa có gợi ý mở rộng.</Text>
              ) : (
                filteredRelated.slice(0, 10).map((item) => (
                  <TouchableOpacity
                    key={`rel_${item.videoId}`}
                    style={styles.queueItemRow}
                    activeOpacity={0.8}
                    onPress={() => playSong(item, [...queue, ...filteredRelated])}
                  >
                    <Image source={{ uri: item.thumbnail }} style={styles.queueThumb} />
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.queueTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.queueArtist} numberOfLines={1}>
                        {item.artist}
                        {item.duration ? ` • ${item.duration}` : ""}
                      </Text>

                    </View>
                    <TouchableOpacity
                      style={styles.insertNextBtn}
                      onPress={() => playNextInQueue(item)}
                    >
                      <Text style={styles.insertNextBtnText}>+ Phát kế</Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))
              )}

              {previousItems.length > 0 && (
                <>
                  <View style={[styles.queueSectionHeader, { marginTop: 14 }]}>
                    <Text style={styles.queueSectionLabelInline}>
                      BÀI TRƯỚC ĐÓ ({previousItems.length})
                    </Text>
                  </View>
                  {previousItems.slice(0, 6).map(({ song: item, queueIndex }) => (
                    <TouchableOpacity
                      key={`prev_${item.videoId}_${queueIndex}`}
                      style={[styles.queueItemRow, { opacity: 0.78 }]}
                      onPress={() => playAtQueueIndex(queueIndex)}
                    >
                      <Image source={{ uri: item.thumbnail }} style={styles.queueThumb} />
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.queueTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.queueArtist} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </View>
                      <Ionicons name="play-circle-outline" size={21} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        ) : (
          <View style={styles.artworkStage} {...artworkSwipeResponder.panHandlers}>
            <Animated.View
              style={[styles.swipeableDiscWrap, { transform: [{ translateX: swipeX }] }]}
            >
              <TouchableOpacity
                activeOpacity={0.92}
                onPress={() => setVinylMode(!vinylMode)}
                style={styles.discTouchable}
              >
                {vinylMode ? (
                  <Animated.View
                    style={[styles.vinylOuterDisc, { transform: [{ rotate: rotateDeg }] }]}
                  >
                    <View style={styles.vinylGrooveRing}>
                      <Image
                        source={{ uri: currentSong.thumbnail }}
                        style={styles.vinylCenterArt}
                      />
                      <View style={styles.vinylCenterHole} />
                    </View>
                  </Animated.View>
                ) : (
                  <View style={styles.artworkShadow}>
                    <Image source={{ uri: currentSong.thumbnail }} style={styles.artworkImage} />
                  </View>
                )}
              </TouchableOpacity>
            </Animated.View>

            <Text style={styles.swipeGuideText}>
              ← Lướt trái: Bài tiếp theo • Lướt phải: Bài trước →
            </Text>

            {nextPreviewSong ? (
              <TouchableOpacity
                style={styles.upNextPreviewBar}
                activeOpacity={0.82}
                onPress={() => setActivePanel("queue")}
              >
                <Ionicons name="play-forward" size={14} color={COLORS.primary} />
                <Text style={styles.upNextPreviewLabel}>Tiếp theo:</Text>
                <Text style={styles.upNextPreviewTitle} numberOfLines={1}>
                  {nextPreviewSong.title} — {nextPreviewSong.artist}
                </Text>
                <Ionicons name="chevron-forward" size={15} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </View>

      <View style={styles.songMetaRow}>
        <View style={styles.songMetaText}>
          <Text style={styles.songTitle} numberOfLines={1}>
            {currentSong.title}
          </Text>
          <Text style={styles.songArtist} numberOfLines={1}>
            {currentSong.artist}
          </Text>
        </View>

        <View style={styles.songActionsRight}>
          <TouchableOpacity
            onPress={() => setPlaylistModalVisible(true)}
            style={styles.favBtn}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="add-circle-outline" size={27} color={COLORS.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => toggleFavorite(currentSong)}
            style={styles.favBtn}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons
              name={liked ? "heart" : "heart-outline"}
              size={28}
              color={liked ? COLORS.primary : COLORS.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {playerError ? (
        <Text style={styles.errorBanner} numberOfLines={2}>
          {playerError}
        </Text>
      ) : null}

      <View style={styles.seekSection}>
        <View
          style={styles.seekTouchArea}
          onLayout={(e) => {
            barWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
          }}
          {...seekResponder.panHandlers}
        >
          <View style={styles.seekTrackBackground} pointerEvents="none">
            <View style={[styles.seekTrackFill, { width: `${progressPercent}%` }]} />
          </View>
          <View
            pointerEvents="none"
            style={[
              styles.seekThumb,
              { left: `${progressPercent}%` },
              isScrubbing && styles.seekThumbActive,
            ]}
          />
        </View>

        <View style={styles.timeLabelsRow}>
          <Text style={styles.timeText}>{formatMillis(displayedPosition)}</Text>
          <Text style={styles.timeText}>
            {durationMillis > 0 ? formatMillis(durationMillis) : currentSong.duration || "0:00"}
          </Text>
        </View>
      </View>

      <View style={styles.transportRow}>
        <TouchableOpacity onPress={toggleShuffle} style={styles.sideControlBtn}>
          <Ionicons
            name="shuffle"
            size={24}
            color={isShuffle ? COLORS.primary : COLORS.textSecondary}
          />
        </TouchableOpacity>

        <TouchableOpacity onPress={() => playPrev(false)} style={styles.skipBtn}>
          <Ionicons name="play-skip-back" size={32} color={COLORS.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={togglePlayPause}
          style={styles.playCircleBtn}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator size="large" color="#000" />
          ) : (
            <Ionicons
              name={isPlaying ? "pause" : "play"}
              size={34}
              color="#000"
              style={!isPlaying ? { marginLeft: 3 } : undefined}
            />
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={playNext} style={styles.skipBtn}>
          <Ionicons name="play-skip-forward" size={32} color={COLORS.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity onPress={toggleRepeatMode} style={styles.sideControlBtn}>
          <View>
            <Ionicons
              name="repeat"
              size={24}
              color={repeatMode !== "off" ? COLORS.primary : COLORS.textSecondary}
            />
            {repeatMode === "one" && <Text style={styles.repeatOneBadge}>1</Text>}
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.bottomActionsRow}>
        <TouchableOpacity
          style={[styles.featurePill, downloaded && styles.featurePillSuccess]}
          onPress={handleDownloadOffline}
          activeOpacity={0.8}
        >
          {isDownloadingNow ? (
            <>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.featurePillText}>{downloadPercent}%</Text>
            </>
          ) : (
            <>
              <Ionicons
                name={downloaded ? "checkmark-circle" : "download-outline"}
                size={17}
                color={downloaded ? COLORS.primary : COLORS.textPrimary}
              />
              <Text
                style={[styles.featurePillText, downloaded && { color: COLORS.primary }]}
                numberOfLines={1}
              >
                {downloaded ? "Đã tải" : "Offline"}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.featurePill, hasSleepTimer && styles.featurePillSuccess]}
          onPress={() => setSleepModalVisible(true)}
          activeOpacity={0.8}
        >
          <Ionicons
            name={hasSleepTimer ? "moon" : "moon-outline"}
            size={17}
            color={hasSleepTimer ? COLORS.primary : COLORS.textPrimary}
          />
          <Text
            style={[styles.featurePillText, hasSleepTimer && { color: COLORS.primary }]}
            numberOfLines={1}
          >
            {sleepEndOfTrack
              ? "Hết bài"
              : sleepRemainingSec > 0
              ? formatSleepSec(sleepRemainingSec)
              : "Hẹn giờ"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.featurePill,
            activePanel === "queue" && styles.featurePillLyricsActive,
          ]}
          onPress={() => setActivePanel((prev) => (prev === "queue" ? "disc" : "queue"))}
          activeOpacity={0.8}
        >
          <Ionicons
            name="list"
            size={17}
            color={activePanel === "queue" ? "#000" : COLORS.textPrimary}
          />
          <Text
            style={[
              styles.featurePillText,
              activePanel === "queue" && { color: "#000", fontWeight: "800" },
            ]}
            numberOfLines={1}
          >
            Danh sách
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={sleepModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSleepModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="moon" size={20} color={COLORS.primary} />
                <Text style={styles.modalTitle}>Hẹn giờ tắt nhạc</Text>
              </View>
              <TouchableOpacity onPress={() => setSleepModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            {hasSleepTimer && (
              <View style={styles.activeSleepBanner}>
                <Text style={styles.activeSleepText}>
                  {sleepEndOfTrack
                    ? "Tự dừng khi hết bài hiện tại"
                    : `Còn lại: ${formatSleepSec(sleepRemainingSec)}`}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    cancelSleepTimer();
                    setSleepModalVisible(false);
                  }}
                >
                  <Text style={styles.turnOffSleepText}>Tắt</Text>
                </TouchableOpacity>
              </View>
            )}

            {SLEEP_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.minutes}
                style={styles.sleepOptionRow}
                onPress={() => {
                  setSleepTimerMinutes(opt.minutes);
                  setSleepModalVisible(false);
                }}
              >
                <Text style={styles.sleepOptionText}>{opt.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={[styles.sleepOptionRow, { borderBottomWidth: 0 }]}
              onPress={() => {
                activateSleepAtEndOfTrack();
                setSleepModalVisible(false);
              }}
            >
              <Text
                style={[
                  styles.sleepOptionText,
                  sleepEndOfTrack && { color: COLORS.primary, fontWeight: "700" },
                ]}
              >
                Khi hết bài hát hiện tại
              </Text>
              <Ionicons name="musical-note" size={18} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={playlistModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPlaylistModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Ionicons name="musical-notes" size={20} color={COLORS.primary} />
                <Text style={styles.modalTitle}>Thêm vào Playlist</Text>
              </View>
              <TouchableOpacity onPress={() => setPlaylistModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.quickPlRow}>
              <TextInput
                style={styles.quickPlInput}
                placeholder="Tên playlist mới..."
                placeholderTextColor={COLORS.textSecondary}
                value={quickPlaylistName}
                onChangeText={setQuickPlaylistName}
              />
              <TouchableOpacity style={styles.quickPlBtn} onPress={handleQuickCreatePlaylist}>
                <Text style={styles.quickPlBtnText}>Tạo & Thêm</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 240 }} showsVerticalScrollIndicator={false}>
              {playlists.length === 0 ? (
                <Text style={styles.relatedLoadingText}>
                  Chưa có playlist nào. Nhập tên ở trên để tạo nhanh.
                </Text>
              ) : (
                playlists.map((pl) => (
                  <TouchableOpacity
                    key={pl.id}
                    style={styles.sleepOptionRow}
                    onPress={() => handleQuickAddPlaylist(pl.id)}
                  >
                    <View>
                      <Text style={styles.sleepOptionText}>{pl.name}</Text>
                      <Text style={styles.queueArtist}>{pl.songs.length} bài hát</Text>
                    </View>
                    <Ionicons name="add-circle-outline" size={22} color={COLORS.primary} />
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 20,
    justifyContent: "space-between",
    paddingBottom: 14,
  },
  playerToast: {
    position: "absolute",
    top: 52,
    left: 20,
    right: 20,
    zIndex: 999,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    gap: 8,
    elevation: 6,
  },
  playerToastText: {
    flex: 1,
    color: "#000",
    fontSize: 13,
    fontWeight: "700",
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 16,
    marginBottom: 16,
  },
  closeBackBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  closeBackText: {
    color: "#000",
    fontWeight: "700",
  },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  headerIconBtn: {
    width: 34,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 4,
  },
  headerSubtitle: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  headerQueueTitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  headerRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  speedBadgeBtn: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  speedBadgeBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  speedBadgeText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: "800",
  },
  panelTabsRow: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 4,
    marginTop: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  panelTabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 10,
    gap: 5,
  },
  panelTabBtnActive: {
    backgroundColor: COLORS.primary,
  },
  panelTabText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  panelTabTextActive: {
    color: "#000",
    fontWeight: "800",
  },
  stageContainer: {
    flex: 1,
    marginVertical: 8,
    justifyContent: "center",
  },
  artworkStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  swipeableDiscWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  discTouchable: {
    alignItems: "center",
    justifyContent: "center",
  },
  artworkShadow: {
    width: ARTWORK_SIZE,
    height: ARTWORK_SIZE,
    borderRadius: 18,
    backgroundColor: COLORS.card,
    elevation: 10,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
  },
  artworkImage: {
    width: "100%",
    height: "100%",
    borderRadius: 18,
  },
  vinylOuterDisc: {
    width: ARTWORK_SIZE,
    height: ARTWORK_SIZE,
    borderRadius: ARTWORK_SIZE / 2,
    backgroundColor: "#140F12",
    padding: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#352930",
    elevation: 12,
  },
  vinylGrooveRing: {
    width: "100%",
    height: "100%",
    borderRadius: ARTWORK_SIZE / 2,
    borderWidth: 18,
    borderColor: "#221A1F",
    alignItems: "center",
    justifyContent: "center",
  },
  vinylCenterArt: {
    width: ARTWORK_SIZE * 0.56,
    height: ARTWORK_SIZE * 0.56,
    borderRadius: (ARTWORK_SIZE * 0.56) / 2,
    borderWidth: 3,
    borderColor: COLORS.primary,
  },
  vinylCenterHole: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.background,
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  swipeGuideText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginTop: 12,
    opacity: 0.85,
  },
  upNextPreviewBar: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    maxWidth: "100%",
    gap: 6,
  },
  upNextPreviewLabel: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  upNextPreviewTitle: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  queuePageWrap: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingTop: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  queueScrollContent: {
    paddingBottom: 16,
  },
  queueSectionLabel: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  queueSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 6,
  },
  queueSectionLabelInline: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  clearQueueText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  nowPlayingCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    padding: 9,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  nowPlayingThumb: {
    width: 46,
    height: 46,
    borderRadius: 8,
    marginRight: 10,
    backgroundColor: COLORS.cardElevated,
  },
  nowPlayingTitle: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: "800",
  },
  nowPlayingArtist: {
    color: COLORS.textPrimary,
    fontSize: 12,
    marginTop: 2,
  },
  playingLiveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  playingLiveText: {
    color: "#000",
    fontSize: 11,
    fontWeight: "800",
  },
  emptyQueueNote: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: COLORS.cardElevated,
  },
  emptyQueueNoteText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  queueItemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  queueOrderNum: {
    width: 22,
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
    marginRight: 4,
  },
  queueThumb: {
    width: 42,
    height: 42,
    borderRadius: 7,
    backgroundColor: COLORS.cardElevated,
    marginRight: 10,
  },
  queueTitleInlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  queueTitle: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  priorityTag: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  priorityTagText: {
    color: "#000",
    fontSize: 10,
    fontWeight: "800",
  },
  queueArtist: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  queueIconAction: {
    padding: 5,
  },
  insertNextBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  insertNextBtnText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: "700",
  },
  relatedLoadingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    gap: 8,
  },
  relatedLoadingText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 8,
  },
  songMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  songMetaText: {
    flex: 1,
    marginRight: 12,
  },
  songTitle: {
    color: COLORS.textPrimary,
    fontSize: 21,
    fontWeight: "800",
  },
  songArtist: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 3,
  },
  favBtn: {
    padding: 4,
  },
  songActionsRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  quickPlRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  quickPlInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: COLORS.cardElevated,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickPlBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  quickPlBtnText: {
    color: "#000",
    fontSize: 13,
    fontWeight: "700",
  },
  errorBanner: {
    color: COLORS.danger,
    fontSize: 12,
    textAlign: "center",
    marginVertical: 4,
  },
  seekSection: {
    marginTop: 2,
  },
  seekTouchArea: {
    height: 28,
    justifyContent: "center",
  },
  seekTrackBackground: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.16)",
    overflow: "hidden",
  },
  seekTrackFill: {
    height: "100%",
    backgroundColor: COLORS.primary,
  },
  seekThumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.primary,
    marginLeft: -7,
  },
  seekThumbActive: {
    transform: [{ scale: 1.3 }],
  },
  timeLabelsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: -2,
  },
  timeText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  transportRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginVertical: 6,
  },
  sideControlBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  repeatOneBadge: {
    position: "absolute",
    right: -5,
    top: -4,
    fontSize: 9,
    fontWeight: "900",
    color: COLORS.primary,
  },
  skipBtn: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  playCircleBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
  },
  bottomActionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  featurePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.card,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 5,
  },
  featurePillSuccess: {
    borderColor: COLORS.primary,
  },
  featurePillLyricsActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  featurePillText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "800",
  },
  activeSleepBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  activeSleepText: {
    color: COLORS.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  turnOffSleepText: {
    color: COLORS.danger,
    fontWeight: "800",
    fontSize: 13,
  },
  sleepOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sleepOptionText: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
});
