import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlaylist, setAudioModeAsync } from "expo-audio";
import {
  getStreamInfo,
  getRelatedSongs,
  getHomeSongs,
  searchSongs,
  resolveWebYoutubeId,
} from "../../config/api";
import { getOfflineSongUri } from "../library/OfflineManager";

const SETTINGS_KEY = "@spomusic:player_settings";
const RECENT_KEY = "@spomusic:recently_played";
const MAX_RECENT = 20;

const IS_WEB = Platform.OS === "web";
const IS_EXPO_GO = Constants.executionEnvironment === "storeClient";
const CAN_USE_LOCK_SCREEN = IS_WEB || Platform.OS === "ios" || !IS_EXPO_GO;

const LOCK_SCREEN_OPTIONS = {
  showSeekForward: false,
  showSeekBackward: false,
  showNextTrack: true,
  showPreviousTrack: true,
  isLiveStream: false,
  seekForwardIntervalSeconds: 10,
  seekBackwardIntervalSeconds: 10,
};

const SILENT_WAV_BASE64 =
  "UklGRsQPAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAPAAAA" + "A".repeat(5332);

let cachedSentinelUri = "";
let sharedWebAudio = null;
let sharedYtPlayer = null;
let ytReady = false;
let ytPendingAction = null;
const ytCallbacks = { onEnded: null, onError: null, onState: null };

function ensureWebYoutubeBridge() {
  if (!IS_WEB || typeof window === "undefined" || typeof document === "undefined") return;
  if (sharedYtPlayer || document.getElementById("spomusic-yt-host")) return;

  const host = document.createElement("div");
  host.id = "spomusic-yt-host";
  Object.assign(host.style, {
    position: "fixed",
    width: "1px",
    height: "1px",
    bottom: "0",
    right: "0",
    opacity: "0.001",
    pointerEvents: "none",
    zIndex: "-1",
    overflow: "hidden",
  });
  const mount = document.createElement("div");
  mount.id = "spomusic-yt-mount";
  host.appendChild(mount);
  document.body.appendChild(host);

  const bootPlayer = () => {
    if (sharedYtPlayer || !window.YT?.Player) return;
    sharedYtPlayer = new window.YT.Player("spomusic-yt-mount", {
      width: "1",
      height: "1",
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: () => {
          ytReady = true;
          if (ytPendingAction) {
            const fn = ytPendingAction;
            ytPendingAction = null;
            fn();
          }
        },
        onStateChange: (evt) => {
          ytCallbacks.onState?.(evt?.data);
          if (evt?.data === 0) {
            ytCallbacks.onEnded?.();
          }
        },
        onError: (evt) => {
          ytCallbacks.onError?.(evt?.data);
        },
      },
    });
  };

  if (window.YT?.Player) {
    bootPlayer();
  } else {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      bootPlayer();
    };
    if (!document.getElementById("spomusic-yt-script")) {
      const tag = document.createElement("script");
      tag.id = "spomusic-yt-script";
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  }
}

if (IS_WEB && typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureWebYoutubeBridge, { once: true });
  } else {
    setTimeout(ensureWebYoutubeBridge, 0);
  }
}

function createWebAudioPlaylist() {
  ensureWebYoutubeBridge();
  if (!sharedWebAudio && typeof window !== "undefined") {
    const el = document.createElement("audio");
    el.preload = "auto";
    el.setAttribute("playsinline", "true");
    el.setAttribute("webkit-playsinline", "true");
    sharedWebAudio = el;
  }

  const audio = sharedWebAudio;
  let sources = [];
  let activeIdx = 1;
  let desiredRate = 1.0;
  let mode = "yt";
  let activeYtId = "";
  let currentMeta = { title: "", artist: "" };
  let retriedEmbedFallback = false;
  let isYtPlaying = false;
  const statusListeners = new Set();
  const trackListeners = new Set();

  const runYt = (fn) => {
    ensureWebYoutubeBridge();
    if (ytReady && sharedYtPlayer) {
      try {
        fn(sharedYtPlayer);
      } catch (_) { }
    } else {
      ytPendingAction = () => {
        if (sharedYtPlayer) {
          try {
            fn(sharedYtPlayer);
          } catch (_) { }
        }
      };
    }
  };

  const emitStatus = () => {
    let dur = 0;
    let pos = 0;
    let playing = false;

    if (mode === "yt") {
      if (ytReady && sharedYtPlayer) {
        const d = Number(sharedYtPlayer.getDuration?.() || 0);
        const p = Number(sharedYtPlayer.getCurrentTime?.() || 0);
        const st = sharedYtPlayer.getPlayerState?.();
        dur = Number.isFinite(d) && d > 0 ? d : 0;
        pos = Number.isFinite(p) && p >= 0 ? p : 0;
        playing = st === 1;
        isYtPlaying = playing;
      }
    } else if (audio) {
      dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      pos = Number.isFinite(audio.currentTime) && audio.currentTime >= 0 ? audio.currentTime : 0;
      playing = !audio.paused && !audio.ended;
    }

    const payload = { currentIndex: activeIdx, playing, currentTime: pos, duration: dur };
    statusListeners.forEach((fn) => fn(payload));

    if (typeof navigator !== "undefined" && navigator.mediaSession?.setPositionState && dur > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: desiredRate || 1.0,
          position: Math.min(pos, dur),
        });
      } catch (_) { }
    }
  };

  const emitTrackBoundary = (targetIdx) => {
    const prev = activeIdx;
    activeIdx = targetIdx;
    trackListeners.forEach((fn) => fn({ previousIndex: prev, currentIndex: targetIdx }));
  };

  const onEnded = () => emitTrackBoundary(2);
  const onError = () => {
    if (mode === "html5" && sources[1]) emitTrackBoundary(2);
  };

  ytCallbacks.onState = () => emitStatus();
  ytCallbacks.onEnded = () => {
    if (mode === "yt") emitTrackBoundary(2);
  };
  ytCallbacks.onError = async (code) => {
    if (mode !== "yt") return;
    if ((code === 101 || code === 150) && !retriedEmbedFallback) {
      retriedEmbedFallback = true;
      try {
        const q = `${currentMeta.title || ""} ${currentMeta.artist || ""} topic`.trim();
        const altId = await resolveWebYoutubeId(q, activeYtId);
        if (altId && altId !== activeYtId) {
          activeYtId = altId;
          sources[1] = `yt://${altId}`;
          runYt((p) => {
            p.loadVideoById(altId);
            p.setPlaybackRate?.(desiredRate);
            p.playVideo?.();
          });
          return;
        }
      } catch (_) { }
    }
    emitTrackBoundary(2);
  };

  if (audio) {
    audio.addEventListener("timeupdate", emitStatus);
    audio.addEventListener("play", emitStatus);
    audio.addEventListener("pause", emitStatus);
    audio.addEventListener("loadedmetadata", emitStatus);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
  }

  const timer = setInterval(emitStatus, 250);

  const syncMediaSessionMeta = (meta) => {
    currentMeta = { title: meta?.title || "", artist: meta?.artist || "" };
    if (typeof navigator === "undefined" || !navigator.mediaSession || typeof window === "undefined" || !window.MediaMetadata) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: meta?.title || "SpoMusic",
        artist: meta?.artist || "Nghệ sĩ",
        album: meta?.albumTitle || "SpoMusic",
        artwork: meta?.artworkUrl ? [{ src: meta.artworkUrl, sizes: "512x512", type: "image/jpeg" }] : [],
      });
      navigator.mediaSession.setActionHandler("play", () => {
        if (mode === "yt") runYt((p) => p.playVideo?.());
        else audio?.play?.().catch(() => { });
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (mode === "yt") runYt((p) => p.pauseVideo?.());
        else audio?.pause?.();
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => emitTrackBoundary(0));
      navigator.mediaSession.setActionHandler("nexttrack", () => emitTrackBoundary(2));
      navigator.mediaSession.setActionHandler("seekto", (details) => {
        if (Number.isFinite(details?.seekTime)) {
          const target = Math.max(0, details.seekTime);
          if (mode === "yt") runYt((p) => p.seekTo?.(target, true));
          else if (audio) audio.currentTime = target;
          emitStatus();
        }
      });
    } catch (_) { }
  };

  return {
    get playing() {
      if (mode === "yt") return isYtPlaying;
      return Boolean(audio && !audio.paused && !audio.ended);
    },
    get currentIndex() {
      return activeIdx;
    },
    get playbackRate() {
      return desiredRate;
    },
    set playbackRate(val) {
      desiredRate = Number(val) || 1.0;
      if (mode === "yt") {
        runYt((p) => p.setPlaybackRate?.(desiredRate));
      } else if (audio) {
        audio.defaultPlaybackRate = desiredRate;
        audio.playbackRate = desiredRate;
      }
    },
    clear() {
      sources = [];
    },
    add(item) {
      sources.push(item?.uri || "");
    },
    skipTo(idx) {
      activeIdx = idx;
      const uri = sources[1] || "";
      if (idx === 1 && uri) {
        if (uri.startsWith("yt://")) {
          mode = "html5";
          audio?.pause?.();
          mode = "yt";
          const nextYtId = uri.slice(5);
          const sameTrack = activeYtId === nextYtId;
          activeYtId = nextYtId;
          retriedEmbedFallback = false;
          runYt((p) => {
            if (sameTrack && p.seekTo) {
              p.seekTo(0, true);
            } else {
              p.loadVideoById(nextYtId);
            }
            p.setPlaybackRate?.(desiredRate);
          });
        } else {
          mode = "html5";
          if (ytReady && sharedYtPlayer) {
            try {
              sharedYtPlayer.pauseVideo?.();
            } catch (_) { }
          }
          if (audio) {
            if (audio.src !== uri) {
              audio.src = uri;
              audio.load();
            } else {
              try {
                audio.currentTime = 0;
              } catch (_) { }
            }
            audio.defaultPlaybackRate = desiredRate;
            audio.playbackRate = desiredRate;
          }
        }
      }
    },
    play() {
      if (mode === "yt") {
        runYt((p) => p.playVideo?.());
        return;
      }
      if (!audio) return;
      const p = audio.play();
      if (p && typeof p.catch === "function") p.catch(() => { });
    },
    pause() {
      if (mode === "yt") {
        isYtPlaying = false;
        runYt((p) => p.pauseVideo?.());
        return;
      }
      audio?.pause?.();
    },
    async seekTo(sec) {
      const target = Math.max(0, Number(sec) || 0);
      if (mode === "yt") {
        runYt((p) => p.seekTo?.(target, true));
      } else if (audio) {
        audio.currentTime = target;
      }
      emitStatus();
    },
    setActiveForLockScreen(_, meta) {
      syncMediaSessionMeta(meta);
    },
    updateLockScreenMetadata(meta) {
      syncMediaSessionMeta(meta);
    },
    clearLockScreenControls() { },
    addListener(eventName, fn) {
      const set = eventName === "playlistStatusUpdate" ? statusListeners : trackListeners;
      set.add(fn);
      return { remove: () => set.delete(fn) };
    },
    destroy() {
      clearInterval(timer);
      statusListeners.clear();
      trackListeners.clear();
      if (mode === "yt" && ytReady && sharedYtPlayer) {
        try {
          sharedYtPlayer.pauseVideo?.();
        } catch (_) { }
      }
      if (audio) {
        audio.pause();
        audio.removeEventListener("timeupdate", emitStatus);
        audio.removeEventListener("play", emitStatus);
        audio.removeEventListener("pause", emitStatus);
        audio.removeEventListener("loadedmetadata", emitStatus);
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
      }
    },
  };
}

async function ensureNavSentinelUri() {
  if (IS_WEB) return "web-sentinel";
  if (cachedSentinelUri) return cachedSentinelUri;
  const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!dir) {
    return `data:audio/wav;base64,${SILENT_WAV_BASE64}`;
  }
  const path = `${dir}spomusic_nav_pad.wav`;
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) {
      await FileSystem.writeAsStringAsync(path, SILENT_WAV_BASE64, {
        encoding: FileSystem.EncodingType.Base64,
      });
    }
    cachedSentinelUri = path;
    return path;
  } catch (_) {
    return `data:audio/wav;base64,${SILENT_WAV_BASE64}`;
  }
}

const PlayerContext = createContext(null);

function parseDurationMs(durationStr) {
  if (!durationStr || typeof durationStr !== "string") return 0;
  const parts = durationStr
    .split(":")
    .map((p) => p.trim())
    .filter((p) => /^\d+$/.test(p))
    .map((p) => parseInt(p, 10));

  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return 0;
}

async function applyAudioMode(shouldPlayInBackground) {
  if (IS_WEB) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground,
      interruptionMode: "doNotMixPersistent",
      allowsRecording: false,
    });
  } catch (_) { }
}

export function PlayerProvider({ children }) {
  const [currentSong, setCurrentSong] = useState(null);
  const [currentStreamUrl, setCurrentStreamUrl] = useState(null);
  const [isPlayingOfflineFile, setIsPlayingOfflineFile] = useState(false);
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [manualNextIds, setManualNextIds] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [toastMessage, setToastMessage] = useState("");

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState("off");
  const [playbackRate, setPlaybackRateState] = useState(1.0);
  const [playerError, setPlayerError] = useState(null);

  const [backgroundPlay, setBackgroundPlayState] = useState(true);
  const [autoPlayNext, setAutoPlayNextState] = useState(true);
  const [infiniteRadio, setInfiniteRadioState] = useState(true);
  const [vinylMode, setVinylModeState] = useState(true);
  const [autoTranslateLyrics, setAutoTranslateLyricsState] = useState(false);

  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [sleepEndOfTrack, setSleepEndOfTrack] = useState(false);

  const queueRef = useRef([]);
  const currentIndexRef = useRef(-1);
  const currentSongRef = useRef(null);
  const manualNextSetRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const lockScreenActiveRef = useRef(false);

  const liveRef = useRef({});
  liveRef.current = {
    isShuffle,
    repeatMode,
    backgroundPlay,
    autoPlayNext,
    infiniteRadio,
    playbackRate,
    sleepEndOfTrack,
  };

  const playerRef = useRef(null);
  const statusSubRef = useRef(null);
  const trackSubRef = useRef(null);
  const armTimerRef = useRef(null);
  const consecutiveFailRef = useRef(0);
  const runtimeRef = useRef({
    requestId: 0,
    expectedDurationMs: 0,
    lastRealPositionMs: 0,
    fallbackAudioUri: "",
    usedFallbackUri: false,
    retriedFreshNetwork: false,
    armedForBoundary: false,
    finishedGuard: false,
    switchingSource: false,
    userPaused: false,
    seenNearStart: false,
    hasStartedAudio: false,
    prefetchedForId: "",
  });
  const streamCacheRef = useRef(new Map());
  const relatedBySeedRef = useRef({ seedId: "", items: [] });
  const expandingRadioRef = useRef(false);
  const onTrackEndedRef = useRef(null);
  const playNextRef = useRef(null);
  const playPrevRef = useRef(null);

  const registerRelatedSongs = useCallback((seedId, items) => {
    if (!seedId || !Array.isArray(items)) return;
    relatedBySeedRef.current = { seedId, items };
  }, []);

  const commitQueue = useCallback((nextQueue, nextIndex) => {
    queueRef.current = nextQueue;
    currentIndexRef.current = nextIndex;
    setQueue(nextQueue);
    setCurrentIndex(nextIndex);
  }, []);

  const syncManualNextState = useCallback(() => {
    setManualNextIds(Array.from(manualNextSetRef.current));
  }, []);

  const showPlayerToast = useCallback((msg) => {
    if (!msg) return;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage("");
    }, 2300);
  }, []);

  const armBoundaryAfterSettle = useCallback((expectedReqId) => {
    if (armTimerRef.current) clearTimeout(armTimerRef.current);
    runtimeRef.current.armedForBoundary = false;
    armTimerRef.current = setTimeout(() => {
      if (runtimeRef.current.requestId === expectedReqId && !runtimeRef.current.switchingSource) {
        runtimeRef.current.armedForBoundary = true;
      }
    }, 260);
  }, []);

  const releasePlayer = useCallback(() => {
    if (armTimerRef.current) {
      clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    runtimeRef.current.armedForBoundary = false;
    lockScreenActiveRef.current = false;

    const statusSub = statusSubRef.current;
    statusSubRef.current = null;
    if (statusSub) {
      try {
        statusSub.remove();
      } catch (_) { }
    }

    const trackSub = trackSubRef.current;
    trackSubRef.current = null;
    if (trackSub) {
      try {
        trackSub.remove();
      } catch (_) { }
    }

    const old = playerRef.current;
    playerRef.current = null;
    if (old) {
      try {
        if (CAN_USE_LOCK_SCREEN) old.clearLockScreenControls?.();
        old.pause?.();
        if (typeof old.destroy === "function") old.destroy();
        else if (typeof old.remove === "function") old.remove();
      } catch (_) { }
    }
  }, []);

  useEffect(() => {
    (async () => {
      let bgPlay = true;
      try {
        const [rawSettings, rawRecent] = await Promise.all([
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(RECENT_KEY),
        ]);

        if (rawSettings) {
          const s = JSON.parse(rawSettings);
          if (typeof s.backgroundPlay === "boolean") {
            bgPlay = s.backgroundPlay;
            setBackgroundPlayState(s.backgroundPlay);
          }
          if (typeof s.autoPlayNext === "boolean") setAutoPlayNextState(s.autoPlayNext);
          if (typeof s.infiniteRadio === "boolean") setInfiniteRadioState(s.infiniteRadio);
          if (typeof s.vinylMode === "boolean") setVinylModeState(s.vinylMode);
          if (typeof s.autoTranslateLyrics === "boolean") {
            setAutoTranslateLyricsState(s.autoTranslateLyrics);
          }
          if (typeof s.playbackRate === "number") setPlaybackRateState(s.playbackRate);
          if (typeof s.isShuffle === "boolean") setIsShuffle(s.isShuffle);
          if (s.repeatMode === "off" || s.repeatMode === "once" || s.repeatMode === "one") {
            setRepeatMode(s.repeatMode);
          } else if (s.repeatMode === "all") {
            setRepeatMode("off");
            AsyncStorage.setItem(
              SETTINGS_KEY,
              JSON.stringify({ ...s, repeatMode: "off" })
            ).catch(() => { });
          }
        }

        if (rawRecent) {
          const parsed = JSON.parse(rawRecent);
          if (Array.isArray(parsed)) setRecentlyPlayed(parsed);
        }
      } catch (_) { }

      await applyAudioMode(bgPlay);
      ensureNavSentinelUri().catch(() => { });
    })();

    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      releasePlayer();
    };
  }, [releasePlayer]);

  const saveSettings = useCallback(async (patch) => {
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_KEY);
      const prev = raw ? JSON.parse(raw) : {};
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...prev, ...patch }));
    } catch (_) { }
  }, []);

  const recordRecent = useCallback((song) => {
    if (!song?.videoId) return;
    setRecentlyPlayed((prev) => {
      const next = [song, ...prev.filter((item) => item.videoId !== song.videoId)].slice(
        0,
        MAX_RECENT
      );
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => { });
      return next;
    });
  }, []);

  const clearRecentlyPlayed = useCallback(async () => {
    setRecentlyPlayed([]);
    await AsyncStorage.removeItem(RECENT_KEY);
  }, []);

  const setBackgroundPlay = useCallback(
    async (val) => {
      setBackgroundPlayState(val);
      saveSettings({ backgroundPlay: val });
      await applyAudioMode(val);
    },
    [saveSettings]
  );

  const setAutoPlayNext = useCallback(
    (val) => {
      setAutoPlayNextState(val);
      saveSettings({ autoPlayNext: val });
    },
    [saveSettings]
  );

  const setInfiniteRadio = useCallback(
    (val) => {
      setInfiniteRadioState(val);
      saveSettings({ infiniteRadio: val });
    },
    [saveSettings]
  );

  const setVinylMode = useCallback(
    (val) => {
      setVinylModeState(val);
      saveSettings({ vinylMode: val });
    },
    [saveSettings]
  );

  const setAutoTranslateLyrics = useCallback(
    (val) => {
      setAutoTranslateLyricsState(val);
      saveSettings({ autoTranslateLyrics: val });
    },
    [saveSettings]
  );

  const isSleepCounting = sleepRemainingSec > 0;
  useEffect(() => {
    if (!isSleepCounting) return;

    const timer = setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          runtimeRef.current.userPaused = true;
          try {
            playerRef.current?.pause();
          } catch (_) { }
          setIsPlaying(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isSleepCounting]);

  const setSleepTimerMinutes = useCallback((mins) => {
    setSleepEndOfTrack(false);
    setSleepRemainingSec(!mins || mins <= 0 ? 0 : Math.round(mins * 60));
  }, []);

  const activateSleepAtEndOfTrack = useCallback(() => {
    setSleepRemainingSec(0);
    setSleepEndOfTrack(true);
  }, []);

  const cancelSleepTimer = useCallback(() => {
    setSleepRemainingSec(0);
    setSleepEndOfTrack(false);
  }, []);

  const handleTrackChanged = useCallback((event) => {
    if (!event || typeof event.currentIndex !== "number") return;
    const rt = runtimeRef.current;
    if (!rt.armedForBoundary || rt.switchingSource || rt.finishedGuard) return;
    if (event.previousIndex !== 1) return;

    if (event.currentIndex === 2) {
      rt.armedForBoundary = false;
      rt.finishedGuard = true;

      if (!rt.hasStartedAudio) {
        const activeSong = currentSongRef.current;
        if (activeSong?.videoId) {
          streamCacheRef.current.delete(activeSong.videoId);
        }

        const playlist = playerRef.current;
        if (playlist && rt.fallbackAudioUri && !rt.usedFallbackUri) {
          rt.usedFallbackUri = true;
          rt.switchingSource = true;
          ensureNavSentinelUri()
            .then((sentinelUri) => {
              if (!playerRef.current || rt.switchingSource === false) return;
              playlist.clear();
              playlist.add({ uri: sentinelUri });
              playlist.add({ uri: rt.fallbackAudioUri });
              playlist.add({ uri: sentinelUri });
              playlist.skipTo(1);
              rt.finishedGuard = false;
              rt.switchingSource = false;
              playlist.play();
              armBoundaryAfterSettle(rt.requestId);
            })
            .catch(() => {
              rt.switchingSource = false;
            });
          return;
        }

        if (playlist && activeSong?.videoId && !rt.retriedFreshNetwork) {
          rt.retriedFreshNetwork = true;
          rt.switchingSource = true;
          Promise.all([ensureNavSentinelUri(), getStreamInfo(activeSong.videoId, activeSong)])
            .then(([sentinelUri, freshInfo]) => {
              if (!playerRef.current || rt.switchingSource === false) return;
              streamCacheRef.current.set(activeSong.videoId, { info: freshInfo, at: Date.now() });
              const freshUri =
                Platform.OS === "ios" && freshInfo.hlsUrl ? freshInfo.hlsUrl : freshInfo.streamUrl;
              playlist.clear();
              playlist.add({ uri: sentinelUri });
              playlist.add({ uri: freshUri });
              playlist.add({ uri: sentinelUri });
              playlist.skipTo(1);
              rt.finishedGuard = false;
              rt.switchingSource = false;
              playlist.play();
              armBoundaryAfterSettle(rt.requestId);
            })
            .catch(() => {
              rt.switchingSource = false;
            });
          return;
        }

        consecutiveFailRef.current += 1;
        if (consecutiveFailRef.current >= 2) {
          setIsPlaying(false);
          setPlayerError("Không thể phát luồng nhạc lúc này, vui lòng thử lại.");
          return;
        }
      }

      const naturalEnd =
        rt.hasStartedAudio &&
        rt.expectedDurationMs > 0 &&
        rt.lastRealPositionMs >= Math.max(1500, rt.expectedDurationMs - 3000);

      if (naturalEnd) {
        onTrackEndedRef.current?.();
      } else {
        playNextRef.current?.();
      }
    } else if (event.currentIndex === 0) {
      rt.armedForBoundary = false;
      rt.finishedGuard = true;
      playPrevRef.current?.(true);
    }
  }, [armBoundaryAfterSettle]);

  const handleStatusUpdate = useCallback((status) => {
    if (!status) return;
    const rt = runtimeRef.current;
    if (rt.switchingSource) return;

    if (typeof status.currentIndex === "number" && status.currentIndex !== 1) {
      return;
    }

    const playingNow = Boolean(status.playing);
    setIsPlaying((prev) => (prev === playingNow ? prev : playingNow));

    let durationMs = rt.expectedDurationMs;
    if (Number.isFinite(status.duration) && status.duration > 3) {
      const reportedMs = Math.floor(status.duration * 1000);
      const isDoubleQuirk = rt.expectedDurationMs > 0 && reportedMs > rt.expectedDurationMs * 1.75;
      if (!isDoubleQuirk) {
        durationMs = reportedMs;
        rt.expectedDurationMs = reportedMs;
        setDurationMillis((prev) => (prev === reportedMs ? prev : reportedMs));
      } else {
        setDurationMillis((prev) => (prev === durationMs ? prev : durationMs));
      }
    }

    let rawPosMs = 0;
    if (Number.isFinite(status.currentTime) && status.currentTime >= 0) {
      rawPosMs = Math.floor(status.currentTime * 1000);
      if (rawPosMs < 8000) {
        rt.seenNearStart = true;
      }
      if (playingNow && (rt.seenNearStart || rawPosMs > 1000) && rawPosMs >= 150) {
        rt.hasStartedAudio = true;
        consecutiveFailRef.current = 0;
      }

      const clamped = durationMs > 0 ? Math.min(rawPosMs, durationMs) : rawPosMs;
      rt.lastRealPositionMs = clamped;
      setPositionMillis(clamped);

      const activeSong = currentSongRef.current;
      const activeQueue = queueRef.current;
      const activeIdx = currentIndexRef.current;
      if (
        durationMs > 15000 &&
        rawPosMs >= durationMs - 28000 &&
        rt.prefetchedForId !== activeSong?.videoId
      ) {
        rt.prefetchedForId = activeSong?.videoId || "";
        if (activeQueue.length > 1) {
          let nextItem = null;
          if (activeIdx + 1 < activeQueue.length) {
            nextItem = activeQueue[activeIdx + 1];
          } else if (liveRef.current.infiniteRadio) {
            const known = new Set(activeQueue.map((s) => s.videoId));
            const cachedRel =
              relatedBySeedRef.current.seedId === activeSong?.videoId
                ? relatedBySeedRef.current.items
                : [];
            nextItem = cachedRel.find((s) => s?.videoId && !known.has(s.videoId)) || null;
          } else {
            nextItem = activeQueue[0];
          }
          if (nextItem?.videoId && !streamCacheRef.current.has(nextItem.videoId)) {
            getStreamInfo(nextItem.videoId, nextItem)
              .then((info) =>
                streamCacheRef.current.set(nextItem.videoId, { info, at: Date.now() })
              )
              .catch(() => { });
          }
        }
      }
    }
  }, []);

  const loadAndPlay = useCallback(
    async (song, nextQueue, nextIndex) => {
      if (!song?.videoId) return;

      const rt = runtimeRef.current;
      const reqId = ++rt.requestId;
      const initialDurationMs = parseDurationMs(song.duration);

      if (armTimerRef.current) {
        clearTimeout(armTimerRef.current);
        armTimerRef.current = null;
      }

      Object.assign(rt, {
        expectedDurationMs: initialDurationMs,
        lastRealPositionMs: 0,
        fallbackAudioUri: "",
        usedFallbackUri: false,
        retriedFreshNetwork: false,
        armedForBoundary: false,
        finishedGuard: true,
        switchingSource: true,
        userPaused: false,
        seenNearStart: false,
        hasStartedAudio: false,
        prefetchedForId: "",
      });

      if (manualNextSetRef.current.has(song.videoId)) {
        manualNextSetRef.current.delete(song.videoId);
        syncManualNextState();
      }

      currentSongRef.current = song;
      setPlayerError(null);
      setIsLoading(true);
      setCurrentSong(song);
      setPositionMillis(0);
      setDurationMillis(initialDurationMs);
      commitQueue(nextQueue, nextIndex);
      recordRecent(song);

      try {
        playerRef.current?.pause?.();
      } catch (_) { }

      try {
        let sentinelUri = "web-sentinel";
        let localUri = null;
        if (!IS_WEB) {
          await applyAudioMode(liveRef.current.backgroundPlay);
          [sentinelUri, localUri] = await Promise.all([
            ensureNavSentinelUri(),
            getOfflineSongUri(song.videoId),
          ]);
        }
        let audioUri = localUri;

        if (localUri) {
          setIsPlayingOfflineFile(true);
          setCurrentStreamUrl(null);
        } else if (IS_WEB && !song.videoId.startsWith("zm_") && !song.videoId.startsWith("it_")) {
          setIsPlayingOfflineFile(false);
          audioUri = `yt://${song.videoId}`;
          setCurrentStreamUrl(audioUri);
        } else {
          setIsPlayingOfflineFile(false);
          const cached = streamCacheRef.current.get(song.videoId);
          const fresh = cached && Date.now() - cached.at < 20 * 60 * 1000;
          let info;
          if (fresh) {
            info = cached.info;
          } else {
            try {
              info = await getStreamInfo(song.videoId, song);
            } catch (_) {
              streamCacheRef.current.delete(song.videoId);
              info = await getStreamInfo(song.videoId, song);
            }
            streamCacheRef.current.set(song.videoId, { info, at: Date.now() });
          }

          const preferHlsOnIos = Platform.OS === "ios" && Boolean(info.hlsUrl);
          audioUri = preferHlsOnIos ? info.hlsUrl : info.streamUrl;
          rt.fallbackAudioUri = preferHlsOnIos ? info.downloadUrl || info.streamUrl : info.hlsUrl || "";

          if (reqId === rt.requestId) {
            setCurrentStreamUrl(info.downloadUrl || info.streamUrl);
            if (info.durationSeconds > 0) {
              const serverMs = Math.floor(info.durationSeconds * 1000);
              rt.expectedDurationMs = serverMs;
              setDurationMillis(serverMs);
            }
          }
        }

        if (reqId !== rt.requestId) return;

        let playlist = playerRef.current;
        if (playlist) {
          try {
            playlist.clear();
            playlist.add({ uri: sentinelUri });
            playlist.add({ uri: audioUri });
            playlist.add({ uri: sentinelUri });
            playlist.skipTo(1);
          } catch (_) {
            releasePlayer();
            playlist = null;
          }
        }

        if (!playlist) {
          playlist = IS_WEB
            ? createWebAudioPlaylist()
            : createAudioPlaylist({
              sources: [{ uri: sentinelUri }, { uri: audioUri }, { uri: sentinelUri }],
              updateInterval: 250,
              loop: "none",
            });
          if (IS_WEB) {
            playlist.add({ uri: sentinelUri });
            playlist.add({ uri: audioUri });
            playlist.add({ uri: sentinelUri });
          }
          if (reqId !== rt.requestId) {
            playlist.destroy?.();
            return;
          }
          playlist.skipTo(1);
          statusSubRef.current = playlist.addListener("playlistStatusUpdate", handleStatusUpdate);
          trackSubRef.current = playlist.addListener("trackChanged", handleTrackChanged);
          playerRef.current = playlist;
        }

        const rate = liveRef.current.playbackRate;
        try {
          playlist.playbackRate = rate;
        } catch (_) { }

        const rawArtwork = song.remoteThumbnail || song.thumbnail || "";
        const lockMeta = {
          title: song.title || "SpoMusic",
          artist: song.artist || "Nghệ sĩ",
          albumTitle: "SpoMusic",
          artworkUrl:
            typeof rawArtwork === "string" && rawArtwork.startsWith("http")
              ? rawArtwork
              : undefined,
        };

        if (CAN_USE_LOCK_SCREEN) {
          try {
            if (!lockScreenActiveRef.current || Platform.OS === "ios") {
              playlist.setActiveForLockScreen(true, lockMeta, LOCK_SCREEN_OPTIONS);
              lockScreenActiveRef.current = true;
            } else if (playlist.updateLockScreenMetadata) {
              playlist.updateLockScreenMetadata(lockMeta);
            } else {
              playlist.setActiveForLockScreen(true, lockMeta, LOCK_SCREEN_OPTIONS);
            }
          } catch (_) { }
        }

        rt.finishedGuard = false;
        rt.switchingSource = false;
        playlist.play();
        setIsPlaying(true);
        armBoundaryAfterSettle(reqId);
      } catch (err) {
        if (reqId === rt.requestId) {
          rt.switchingSource = false;
          streamCacheRef.current.delete(song.videoId);
          setPlayerError(err.message || "Không thể phát bài hát này.");
          setIsPlaying(false);

          if (Array.isArray(nextQueue) && nextQueue.length > 1) {
            showPlayerToast("Bài hát tạm gián đoạn, đang chuyển bài kế tiếp...");
            setTimeout(() => {
              if (reqId === runtimeRef.current.requestId) {
                onTrackEndedRef.current?.();
              }
            }, 1100);
          }
        }
      } finally {
        if (reqId === rt.requestId) {
          setIsLoading(false);
        }
      }
    },
    [
      armBoundaryAfterSettle,
      commitQueue,
      handleStatusUpdate,
      handleTrackChanged,
      recordRecent,
      releasePlayer,
      showPlayerToast,
      syncManualNextState,
    ]
  );

  const togglePlayPause = useCallback(async () => {
    if (isLoading) return;

    const active = playerRef.current;
    if (!active) {
      if (currentSongRef.current) {
        await loadAndPlay(
          currentSongRef.current,
          queueRef.current,
          Math.max(0, currentIndexRef.current)
        );
      }
      return;
    }

    try {
      if (Boolean(active.playing) || isPlaying) {
        runtimeRef.current.userPaused = true;
        active.pause();
        setIsPlaying(false);
      } else {
        runtimeRef.current.userPaused = false;
        runtimeRef.current.finishedGuard = false;
        if (typeof active.currentIndex === "number" && active.currentIndex !== 1) {
          runtimeRef.current.switchingSource = true;
          active.skipTo(1);
          runtimeRef.current.switchingSource = false;
          armBoundaryAfterSettle(runtimeRef.current.requestId);
        }
        active.play();
        setIsPlaying(true);
      }
    } catch (_) {
      releasePlayer();
      if (currentSongRef.current) {
        await loadAndPlay(
          currentSongRef.current,
          queueRef.current,
          Math.max(0, currentIndexRef.current)
        );
      }
    }
  }, [armBoundaryAfterSettle, isLoading, isPlaying, loadAndPlay, releasePlayer]);

  const playSong = useCallback(
    async (song, customQueue = null) => {
      if (!song?.videoId) return;
      const currentQ = queueRef.current;
      const baseQueue =
        Array.isArray(customQueue) && customQueue.length > 0
          ? customQueue
          : currentQ.length > 0
            ? currentQ
            : [song];

      let idx = baseQueue.findIndex((item) => item.videoId === song.videoId);
      let finalQueue = baseQueue;
      if (idx === -1) {
        finalQueue = [song, ...baseQueue];
        idx = 0;
      }

      if (
        currentSongRef.current?.videoId === song.videoId &&
        playerRef.current &&
        !playerError &&
        !runtimeRef.current.switchingSource
      ) {
        commitQueue(finalQueue, idx);
        await togglePlayPause();
        return;
      }

      await loadAndPlay(song, finalQueue, idx);
    },
    [commitQueue, loadAndPlay, playerError, togglePlayPause]
  );

  const playAtQueueIndex = useCallback(
    async (targetIdx) => {
      const activeQ = queueRef.current;
      if (targetIdx < 0 || targetIdx >= activeQ.length) return;
      const targetSong = activeQ[targetIdx];
      if (!targetSong?.videoId) return;
      await loadAndPlay(targetSong, activeQ, targetIdx);
    },
    [loadAndPlay]
  );

  const playNextInQueue = useCallback(
    (song) => {
      if (!song?.videoId) return;
      const currSong = currentSongRef.current;
      if (!currSong) {
        showPlayerToast(`Đang phát "${song.title}"`);
        playSong(song, [song]);
        return;
      }

      const prev = queueRef.current.length > 0 ? queueRef.current : [currSong];
      const rawCurrIdx = currentIndexRef.current;
      const activeIdx =
        prev[rawCurrIdx]?.videoId === currSong.videoId
          ? rawCurrIdx
          : Math.max(0, prev.findIndex((s) => s.videoId === currSong.videoId));

      const head = [];
      for (let i = 0; i <= activeIdx; i++) {
        const item = prev[i];
        if (!item) continue;
        if (i === activeIdx || item.videoId !== song.videoId) {
          head.push(item);
        }
      }

      const tail = [];
      for (let i = activeIdx + 1; i < prev.length; i++) {
        const item = prev[i];
        if (item && item.videoId !== song.videoId) {
          tail.push(item);
        }
      }

      const newCurrIdx = head.length - 1;
      const nextQueue = [...head, song, ...tail];

      manualNextSetRef.current.add(song.videoId);
      syncManualNextState();
      runtimeRef.current.prefetchedForId = "";
      commitQueue(nextQueue, newCurrIdx);
      showPlayerToast(`Sẽ phát "${song.title}" tiếp theo`);
    },
    [commitQueue, playSong, showPlayerToast, syncManualNextState]
  );

  const addToQueueEnd = useCallback(
    (song) => {
      if (!song?.videoId) return;
      if (!currentSongRef.current) {
        showPlayerToast(`Đang phát "${song.title}"`);
        playSong(song, [song]);
        return;
      }
      const prev = queueRef.current;
      if (!prev.some((s) => s.videoId === song.videoId)) {
        const nextQueue = [...prev, song];
        commitQueue(nextQueue, currentIndexRef.current);
      }
      showPlayerToast(`Đã thêm "${song.title}" vào cuối danh sách`);
    },
    [commitQueue, playSong, showPlayerToast]
  );

  const fetchRadioExpansion = useCallback(async (activeQueue, seed) => {
    const known = new Set(activeQueue.map((s) => s?.videoId).filter(Boolean));
    const filterFresh = (list) => {
      if (!Array.isArray(list)) return [];
      const seen = new Set();
      const out = [];
      for (const s of list) {
        if (!s?.videoId || known.has(s.videoId) || seen.has(s.videoId)) continue;
        seen.add(s.videoId);
        out.push(s);
      }
      return out;
    };

    let primaryRelated = [];
    if (
      relatedBySeedRef.current.seedId === seed.videoId &&
      Array.isArray(relatedBySeedRef.current.items) &&
      relatedBySeedRef.current.items.length > 0
    ) {
      primaryRelated = relatedBySeedRef.current.items;
      const freshFromCache = filterFresh(primaryRelated);
      if (freshFromCache.length > 0) return freshFromCache;
    }

    if (primaryRelated.length === 0) {
      try {
        primaryRelated = await getRelatedSongs(seed.videoId, seed);
        if (primaryRelated.length > 0) {
          relatedBySeedRef.current = { seedId: seed.videoId, items: primaryRelated };
        }
        const freshPrimary = filterFresh(primaryRelated);
        if (freshPrimary.length > 0) return freshPrimary;
      } catch (_) { }
    }

    const fallbackSeeds = [];
    if (primaryRelated[0]?.videoId) fallbackSeeds.push(primaryRelated[0]);
    if (activeQueue.length > 2) {
      fallbackSeeds.push(activeQueue[Math.floor(activeQueue.length / 2)]);
    }
    if (activeQueue[0]?.videoId && activeQueue[0].videoId !== seed.videoId) {
      fallbackSeeds.push(activeQueue[0]);
    }

    for (const altSeed of fallbackSeeds) {
      if (!altSeed?.videoId || altSeed.videoId === seed.videoId) continue;
      try {
        const altList = await getRelatedSongs(altSeed.videoId, altSeed);
        const freshAlt = filterFresh(altList);
        if (freshAlt.length > 0) return freshAlt;
      } catch (_) { }
    }

    const mainArtist = (seed.artist || "").split(/[,&]/)[0].trim();
    if (mainArtist && mainArtist.toLowerCase() !== "nghệ sĩ") {
      try {
        const artistList = await searchSongs(mainArtist);
        const freshArtist = filterFresh(artistList);
        if (freshArtist.length > 0) return freshArtist;
      } catch (_) { }
    }

    try {
      const homeList = await getHomeSongs(false);
      const freshHome = filterFresh(homeList);
      if (freshHome.length > 0) return freshHome;
    } catch (_) { }

    for (const q of ["nhạc trẻ việt nam mới", "vpop remix hot", "top pop hits"]) {
      try {
        const extraList = await searchSongs(q);
        const freshExtra = filterFresh(extraList);
        if (freshExtra.length > 0) return freshExtra;
      } catch (_) { }
    }

    return [];
  }, []);

  const playNext = useCallback(async () => {
    const { isShuffle: shuf, infiniteRadio: radio } = liveRef.current;
    let activeQueue = queueRef.current;
    let currIdx = currentIndexRef.current;
    const curr = currentSongRef.current;

    if ((!activeQueue || activeQueue.length === 0) && curr) {
      activeQueue = [curr];
      currIdx = 0;
    }
    if (!activeQueue || activeQueue.length === 0) return;

    if (curr && activeQueue[currIdx]?.videoId !== curr.videoId) {
      const found = activeQueue.findIndex((s) => s.videoId === curr.videoId);
      currIdx = found !== -1 ? found : activeQueue.length - 1;
    } else if (currIdx < 0) {
      currIdx = activeQueue.length - 1;
    }

    const immediateIdx = currIdx + 1;

    if (
      immediateIdx < activeQueue.length &&
      manualNextSetRef.current.has(activeQueue[immediateIdx]?.videoId)
    ) {
      await loadAndPlay(activeQueue[immediateIdx], activeQueue, immediateIdx);
      return;
    }

    if (shuf && activeQueue.length > 1) {
      let randIdx = currIdx;
      while (randIdx === currIdx) {
        randIdx = Math.floor(Math.random() * activeQueue.length);
      }
      await loadAndPlay(activeQueue[randIdx], activeQueue, randIdx);
      return;
    }

    if (immediateIdx < activeQueue.length) {
      await loadAndPlay(activeQueue[immediateIdx], activeQueue, immediateIdx);
      return;
    }

    const seed = curr || activeQueue[activeQueue.length - 1];
    if (radio && seed?.videoId) {
      if (expandingRadioRef.current) return;
      const startReqId = runtimeRef.current.requestId;
      expandingRadioRef.current = true;
      try {
        setIsLoading(true);
        const fresh = await fetchRadioExpansion(activeQueue, seed);
        if (runtimeRef.current.requestId !== startReqId) return;
        if (fresh.length > 0) {
          const expanded = [...activeQueue, ...fresh];
          showPlayerToast(`Radio: ${fresh[0].title}`);
          await loadAndPlay(expanded[activeQueue.length], expanded, activeQueue.length);
          return;
        }
        showPlayerToast("Chưa tìm được bài Radio mới — phát lại từ đầu");
      } catch (_) {
        if (runtimeRef.current.requestId === startReqId) {
          setIsLoading(false);
          showPlayerToast("Lỗi tải Radio — phát lại từ đầu");
        }
      } finally {
        expandingRadioRef.current = false;
      }
      if (runtimeRef.current.requestId !== startReqId) return;
      setIsLoading(false);
    } else if (!radio) {
      showPlayerToast("Đang tắt Radio tự động trong Cài đặt");
    }

    if (activeQueue[0]) {
      await loadAndPlay(activeQueue[0], activeQueue, 0);
    }
  }, [fetchRadioExpansion, loadAndPlay, showPlayerToast]);

  const playPrev = useCallback(
    async (forceTrackChange = false) => {
      const shouldForce = forceTrackChange === true;
      const activeQueue = queueRef.current;
      let currIdx = currentIndexRef.current;
      const curr = currentSongRef.current;
      if (!activeQueue || activeQueue.length === 0) return;

      if (curr && activeQueue[currIdx]?.videoId !== curr.videoId) {
        const found = activeQueue.findIndex((s) => s.videoId === curr.videoId);
        if (found !== -1) currIdx = found;
      }

      if (activeQueue.length === 1 && playerRef.current) {
        try {
          Object.assign(runtimeRef.current, {
            armedForBoundary: false,
            switchingSource: true,
            finishedGuard: false,
            userPaused: false,
            seenNearStart: true,
            lastRealPositionMs: 0,
          });
          playerRef.current.skipTo(1);
          runtimeRef.current.switchingSource = false;
          playerRef.current.play();
          armBoundaryAfterSettle(runtimeRef.current.requestId);
          setPositionMillis(0);
          return;
        } catch (_) {
          runtimeRef.current.switchingSource = false;
        }
      }

      if (!shouldForce && playerRef.current && positionMillis > 4500 && currIdx === 0) {
        try {
          Object.assign(runtimeRef.current, {
            finishedGuard: false,
            userPaused: false,
            seenNearStart: true,
            lastRealPositionMs: 0,
          });
          await playerRef.current.seekTo(0);
          playerRef.current.play();
          setPositionMillis(0);
          return;
        } catch (_) { }
      }

      const prevIdx = currIdx - 1 < 0 ? activeQueue.length - 1 : currIdx - 1;
      if (activeQueue[prevIdx]) {
        await loadAndPlay(activeQueue[prevIdx], activeQueue, prevIdx);
      }
    },
    [armBoundaryAfterSettle, loadAndPlay, positionMillis]
  );

  playNextRef.current = playNext;
  playPrevRef.current = playPrev;

  useEffect(() => {
    onTrackEndedRef.current = async () => {
      const live = liveRef.current;
      const playlist = playerRef.current;

      if (live.sleepEndOfTrack) {
        setSleepEndOfTrack(false);
        Object.assign(runtimeRef.current, {
          armedForBoundary: false,
          switchingSource: true,
          userPaused: true,
          lastRealPositionMs: 0,
        });
        setIsPlaying(false);
        playlist?.pause?.();
        playlist?.skipTo?.(1);
        runtimeRef.current.switchingSource = false;
        armBoundaryAfterSettle(runtimeRef.current.requestId);
        setPositionMillis(0);
        return;
      }

      if ((live.repeatMode === "once" || live.repeatMode === "one") && playlist) {
        if (live.repeatMode === "once") {
          liveRef.current.repeatMode = "off";
          setRepeatMode("off");
          saveSettings({ repeatMode: "off" });
        }
        Object.assign(runtimeRef.current, {
          armedForBoundary: false,
          switchingSource: true,
          finishedGuard: false,
          userPaused: false,
          seenNearStart: true,
          lastRealPositionMs: 0,
        });
        playlist.skipTo(1);
        runtimeRef.current.switchingSource = false;
        playlist.play();
        armBoundaryAfterSettle(runtimeRef.current.requestId);
        setPositionMillis(0);
        return;
      }

      if (!live.autoPlayNext) {
        Object.assign(runtimeRef.current, {
          armedForBoundary: false,
          switchingSource: true,
          userPaused: true,
          lastRealPositionMs: 0,
        });
        setIsPlaying(false);
        setPositionMillis(0);
        playlist?.pause?.();
        playlist?.skipTo?.(1);
        runtimeRef.current.switchingSource = false;
        armBoundaryAfterSettle(runtimeRef.current.requestId);
        return;
      }

      await playNext();
    };
  }, [armBoundaryAfterSettle, playNext, saveSettings, showPlayerToast]);

  const seekTo = useCallback(async (millis) => {
    if (!playerRef.current) return;
    try {
      const target = Math.max(0, Math.floor(millis));
      Object.assign(runtimeRef.current, {
        finishedGuard: false,
        seenNearStart: true,
        hasStartedAudio: true,
        lastRealPositionMs: target,
      });
      setPositionMillis(target);
      await playerRef.current.seekTo(target / 1000);
    } catch (_) { }
  }, []);

  const changePlaybackRate = useCallback(
    (rate) => {
      setPlaybackRateState(rate);
      saveSettings({ playbackRate: rate });
      try {
        if (playerRef.current) {
          playerRef.current.playbackRate = rate;
        }
      } catch (_) { }
    },
    [saveSettings]
  );

  const removeFromQueue = useCallback(
    (videoId, targetIdx = null) => {
      if (!videoId) return;
      const prev = queueRef.current;
      const next =
        typeof targetIdx === "number"
          ? prev.filter((_, idx) => idx !== targetIdx)
          : prev.filter((s) => s.videoId !== videoId);

      manualNextSetRef.current.delete(videoId);
      syncManualNextState();

      const currId = currentSongRef.current?.videoId;
      const newCurrIdx = currId ? next.findIndex((s) => s.videoId === currId) : -1;
      commitQueue(next, newCurrIdx);
    },
    [commitQueue, syncManualNextState]
  );

  const clearUpcomingQueue = useCallback(() => {
    const curr = currentSongRef.current;
    manualNextSetRef.current.clear();
    syncManualNextState();
    if (curr) {
      commitQueue([curr], 0);
    } else {
      commitQueue([], -1);
    }
    showPlayerToast("Đã xóa danh sách chờ tiếp theo");
  }, [commitQueue, showPlayerToast, syncManualNextState]);

  const toggleRepeatMode = useCallback(() => {
    const prev = liveRef.current.repeatMode;
    const next = prev === "off" ? "once" : prev === "once" ? "one" : "off";
    liveRef.current.repeatMode = next;
    setRepeatMode(next);
    saveSettings({ repeatMode: next });
    if (next === "once") showPlayerToast();
    else if (next === "one") showPlayerToast();
    else showPlayerToast();
  }, [saveSettings, showPlayerToast]);

  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => {
      const next = !prev;
      saveSettings({ isShuffle: next });
      return next;
    });
  }, [saveSettings]);

  const stopPlayback = useCallback(async () => {
    runtimeRef.current.requestId += 1;
    runtimeRef.current.userPaused = true;
    runtimeRef.current.expectedDurationMs = 0;
    runtimeRef.current.lastRealPositionMs = 0;
    currentSongRef.current = null;
    manualNextSetRef.current.clear();
    syncManualNextState();
    releasePlayer();
    setCurrentSong(null);
    setCurrentStreamUrl(null);
    setIsPlayingOfflineFile(false);
    commitQueue([], -1);
    setIsPlaying(false);
    setIsLoading(false);
    setPositionMillis(0);
    setDurationMillis(0);
    setPlayerError(null);
    setSleepRemainingSec(0);
    setSleepEndOfTrack(false);
  }, [commitQueue, releasePlayer, syncManualNextState]);

  return (
    <PlayerContext.Provider
      value={{
        currentSong,
        currentStreamUrl,
        isPlayingOfflineFile,
        queue,
        currentIndex,
        manualNextIds,
        recentlyPlayed,
        clearRecentlyPlayed,
        toastMessage,
        showPlayerToast,
        isPlaying,
        isLoading,
        positionMillis,
        durationMillis,
        isShuffle,
        repeatMode,
        playbackRate,
        playerError,
        backgroundPlay,
        autoPlayNext,
        infiniteRadio,
        vinylMode,
        autoTranslateLyrics,
        sleepRemainingSec,
        sleepEndOfTrack,
        playSong,
        playAtQueueIndex,
        playNextInQueue,
        addToQueueEnd,
        togglePlayPause,
        playNext,
        playPrev,
        seekTo,
        changePlaybackRate,
        removeFromQueue,
        clearUpcomingQueue,
        toggleRepeatMode,
        toggleShuffle,
        registerRelatedSongs,
        setBackgroundPlay,
        setAutoPlayNext,
        setInfiniteRadio,
        setVinylMode,
        setAutoTranslateLyrics,
        setSleepTimerMinutes,
        activateSleepAtEndOfTrack,
        cancelSleepTimer,
        stopPlayback,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}
