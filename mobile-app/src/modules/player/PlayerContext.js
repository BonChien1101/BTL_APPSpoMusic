import React, { createContext, useContext, useState, useCallback } from "react";

const PlayerContext = createContext(null);

// Phân hệ 2 (Hưng): Khung quản lý trạng thái trình phát nhạc
export function PlayerProvider({ children }) {
  const [currentSong, setCurrentSong] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(240000);

  const playSong = useCallback((song, customQueue = null) => {
    if (!song) return;
    const list = Array.isArray(customQueue) && customQueue.length > 0 ? customQueue : [song];
    const idx = Math.max(0, list.findIndex((s) => s.videoId === song.videoId));
    setQueue(list);
    setCurrentIndex(idx);
    setCurrentSong(song);
    setPositionMillis(0);
    setIsPlaying(true);
  }, []);

  const togglePlayPause = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const playNext = useCallback(() => {
    if (!queue.length) return;
    const nextIdx = (currentIndex + 1) % queue.length;
    setCurrentIndex(nextIdx);
    setCurrentSong(queue[nextIdx]);
    setPositionMillis(0);
  }, [queue, currentIndex]);

  const playPrev = useCallback(() => {
    if (!queue.length) return;
    const prevIdx = (currentIndex - 1 + queue.length) % queue.length;
    setCurrentIndex(prevIdx);
    setCurrentSong(queue[prevIdx]);
    setPositionMillis(0);
  }, [queue, currentIndex]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    setCurrentSong(null);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        currentSong,
        isPlaying,
        isLoading: false,
        queue,
        currentIndex,
        recentlyPlayed: [],
        positionMillis,
        durationMillis,
        isShuffle: false,
        repeatMode: "off",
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
        seekTo: (ms) => setPositionMillis(ms),
        stopPlayback,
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

