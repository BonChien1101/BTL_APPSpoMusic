import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { getStreamInfo } from "../../config/api";

const PlayerContext = createContext(null);

export function PlayerProvider({ children }) {
  const [currentSong, setCurrentSong] = useState(null);
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [playbackError, setPlaybackError] = useState("");
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState("off");

  const playerRef = useRef(null);
  const subRef = useRef(null);
  const queueRef = useRef([]);
  const indexRef = useRef(-1);

  const cleanup = useCallback(() => {
    subRef.current?.remove?.();
    subRef.current = null;
    playerRef.current?.pause?.();
    playerRef.current?.remove?.();
    playerRef.current = null;
  }, []);

  const loadTrack = useCallback(async (song, list, idx) => {
    if (!song?.videoId) return;
    cleanup();
    setCurrentSong(song);
    setQueue(list);
    setCurrentIndex(idx);
    queueRef.current = list;
    indexRef.current = idx;
    setPlaybackError("");
    setPositionMillis(0);
    setDurationMillis(0);
    setIsLoading(true);

    try {
      await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true });
      const info = await getStreamInfo(song.videoId);
      const player = createAudioPlayer({ uri: info.streamUrl }, { updateInterval: 300 });
      playerRef.current = player;

      subRef.current = player.addListener("playbackStatusUpdate", (st) => {
        setIsPlaying(Boolean(st.playing));
        if (st.duration > 0) setDurationMillis(Math.floor(st.duration * 1000));
        if (st.currentTime >= 0) setPositionMillis(Math.floor(st.currentTime * 1000));
        if (st.didJustFinish) {
          const q = queueRef.current;
          if (q.length > 0) {
            const next = (indexRef.current + 1) % q.length;
            loadTrack(q[next], q, next);
          }
        }
      });

      player.play();
      setIsPlaying(true);
    } catch (error) {
      setIsPlaying(false);
      setPlaybackError(error instanceof Error ? error.message : "Không thể phát bài hát.");
    } finally {
      setIsLoading(false);
    }
  }, [cleanup]);

  const playSong = useCallback((song, customQueue = null) => {
    const list = Array.isArray(customQueue) && customQueue.length > 0 ? customQueue : [song];
    const idx = Math.max(0, list.findIndex((s) => s.videoId === song.videoId));
    loadTrack(song, list, idx);
  }, [loadTrack]);

  const togglePlayPause = useCallback(() => {
    if (!playerRef.current) return;
    if (isPlaying) {
      playerRef.current.pause();
      setIsPlaying(false);
    } else {
      playerRef.current.play();
      setIsPlaying(true);
    }
  }, [isPlaying]);

  const playNext = useCallback(() => {
    const q = queueRef.current;
    if (!q.length) return;
    const next = isShuffle
      ? Math.floor(Math.random() * q.length)
      : (indexRef.current + 1) % q.length;
    loadTrack(q[next], q, next);
  }, [isShuffle, loadTrack]);

  const playPrev = useCallback(() => {
    const q = queueRef.current;
    if (!q.length) return;
    const prev = (indexRef.current - 1 + q.length) % q.length;
    loadTrack(q[prev], q, prev);
  }, [loadTrack]);

  const seekTo = useCallback(async (ms) => {
    if (!playerRef.current) return;
    setPositionMillis(ms);
    await playerRef.current.seekTo(ms / 1000);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        currentSong,
        isPlaying,
        isLoading,
        playbackError,
        queue,
        currentIndex,
        recentlyPlayed: [],
        positionMillis,
        durationMillis,
        isShuffle,
        repeatMode,
        playbackRate: 1.0,
        vinylMode: true,
        backgroundPlay: true,
        autoPlayNext: true,
        infiniteRadio: true,
        autoTranslateLyrics: false,
        sleepRemainingSec: 0,
        sleepEndOfTrack: false,
        toastMessage: "",
        playSong,
        togglePlayPause,
        playNext,
        playPrev,
        seekTo,
        toggleShuffle: () => setIsShuffle((p) => !p),
        cycleRepeatMode: () =>
          setRepeatMode((m) => (m === "off" ? "all" : m === "all" ? "one" : "off")),
        stopPlayback: cleanup,
        showPlayerToast: () => {},
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerContext);
}

