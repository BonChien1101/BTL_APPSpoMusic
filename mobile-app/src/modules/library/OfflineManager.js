import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getActiveServerUrl, getStreamInfo } from "../../config/api";

const OFFLINE_KEY = "@spomusic:offline_songs";

function getOfflineDir() {
  return FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}offline_music/`
    : null;
}

async function ensureOfflineDir() {
  const dir = getOfflineDir();
  if (!dir) {
    throw new Error("Thiết bị hiện tại không hỗ trợ lưu trữ file Offline.");
  }
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

export async function getOfflineSongs() {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    if (!FileSystem.documentDirectory) return parsed;

    const valid = [];
    for (const item of parsed) {
      if (item?.localUri) {
        const info = await FileSystem.getInfoAsync(item.localUri);
        if (info.exists) valid.push(item);
      }
    }

    if (valid.length !== parsed.length) {
      await AsyncStorage.setItem(OFFLINE_KEY, JSON.stringify(valid));
    }
    return valid;
  } catch (_) {
    return [];
  }
}

export async function getOfflineSongUri(videoId) {
  if (!videoId || !FileSystem.documentDirectory) return null;
  try {
    const list = await getOfflineSongs();
    const found = list.find((s) => s.videoId === videoId);
    if (!found?.localUri) return null;

    const info = await FileSystem.getInfoAsync(found.localUri);
    return info.exists ? found.localUri : null;
  } catch (_) {
    return null;
  }
}

function formatDurationSec(sec) {
  if (!sec || sec <= 0) return "";
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem < 10 ? "0" : ""}${rem}`;
}

export async function downloadSongToDevice(song, existingStreamUrl = null, onProgress = null) {
  if (!song?.videoId) throw new Error("Thông tin bài hát không hợp lệ");

  if (Platform.OS === "web" && typeof document !== "undefined") {
    const info = await getStreamInfo(song.videoId, song);
    const label = `${song.title || "Bai hat"} - ${song.artist || "SpoMusic"}`;
    const dlUrl = `${getActiveServerUrl()}/audio/${encodeURIComponent(song.videoId)}?download=1&name=${encodeURIComponent(label)}`;
    const link = document.createElement("a");
    link.href = dlUrl;
    link.download = `${label}.${info.ext || "m4a"}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onProgress?.(100);
    const current = await getOfflineSongs();
    return { entry: null, list: current };
  }

  const dir = await ensureOfflineDir();
  const safeId = song.videoId.replace(/[^a-zA-Z0-9_-]/g, "");

  let streamUrl = existingStreamUrl;
  let contentLength = 0;
  let durationSec = 0;
  let ext = "m4a";
  if (
    !streamUrl ||
    streamUrl.includes("googlevideo.com") ||
    streamUrl.includes(".m3u8")
  ) {
    const info = await getStreamInfo(song.videoId, song);
    streamUrl = info.downloadUrl || info.streamUrl;
    contentLength = Number(info.contentLength) || 0;
    durationSec = Number(info.durationSeconds) || 0;
    ext = info.ext || "m4a";
  } else if (streamUrl.includes("zmdcdn.me") || /\.mp3(\?|$)/i.test(streamUrl)) {
    ext = "mp3";
  }

  const audioUri = `${dir}${safeId}.${ext}`;
  const otherUri = `${dir}${safeId}.${ext === "mp3" ? "m4a" : "mp3"}`;
  const thumbUri = `${dir}${safeId}.jpg`;

  await FileSystem.deleteAsync(otherUri, { idempotent: true }).catch(() => { });

  const downloadOptions =
    contentLength > 0 && streamUrl.includes("googlevideo.com")
      ? { headers: { Range: `bytes=0-${contentLength - 1}` } }
      : {};

  const resumable = FileSystem.createDownloadResumable(
    streamUrl,
    audioUri,
    downloadOptions,
    (evt) => {
      if (onProgress && evt.totalBytesExpectedToWrite > 0) {
        const pct = Math.round((evt.totalBytesWritten / evt.totalBytesExpectedToWrite) * 100);
        onProgress(Math.min(100, Math.max(0, pct)));
      }
    }
  );

  const result = await resumable.downloadAsync();
  if (!result?.uri) throw new Error("Không tải được file âm thanh");

  let localThumb = song.thumbnail || "";
  if (song.thumbnail && song.thumbnail.startsWith("http")) {
    try {
      const dl = await FileSystem.downloadAsync(song.thumbnail, thumbUri);
      if (dl?.uri) localThumb = dl.uri;
    } catch (_) { }
  }

  const resolvedDuration =
    song.duration && song.duration !== "0:00"
      ? song.duration
      : formatDurationSec(durationSec) || "3:45";
  const remoteArt = song.remoteThumbnail || song.thumbnail || "";

  const fileInfo = await FileSystem.getInfoAsync(result.uri, { size: true });
  const entry = {
    videoId: song.videoId,
    title: song.title || "Bài hát",
    artist: song.artist || "Nghệ sĩ",
    duration: resolvedDuration,
    thumbnail: localThumb,
    remoteThumbnail: remoteArt.startsWith("http") ? remoteArt : "",
    localUri: result.uri,
    sizeBytes: fileInfo?.size || 0,
    downloadedAt: new Date().toISOString(),
  };

  const current = await getOfflineSongs();
  const updated = [entry, ...current.filter((s) => s.videoId !== song.videoId)];
  await AsyncStorage.setItem(OFFLINE_KEY, JSON.stringify(updated));
  onProgress?.(100);

  return { entry, list: updated };
}

export async function removeOfflineSongFromDevice(videoId) {
  if (!videoId) return [];

  const dir = getOfflineDir();
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");

  if (dir) {
    await FileSystem.deleteAsync(`${dir}${safeId}.m4a`, { idempotent: true }).catch(() => { });
    await FileSystem.deleteAsync(`${dir}${safeId}.mp3`, { idempotent: true }).catch(() => { });
    await FileSystem.deleteAsync(`${dir}${safeId}.jpg`, { idempotent: true }).catch(() => { });
  }

  const current = await getOfflineSongs();
  const remaining = current.filter((s) => s.videoId !== videoId);
  await AsyncStorage.setItem(OFFLINE_KEY, JSON.stringify(remaining));
  return remaining;
}
