import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getStreamInfo, hydrateServerUrl } from "../../config/api";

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
    const targetId =
      info.resolvedVideoId ||
      (info.streamUrl?.startsWith("yt://") ? info.streamUrl.slice(5) : song.videoId);
    const baseUrl = await hydrateServerUrl();

    const checkRes = await fetch(`${baseUrl}/stream/${encodeURIComponent(targetId)}`);
    if (!checkRes.ok) {
      let detail = `HTTP ${checkRes.status}`;
      try {
        const errBody = await checkRes.json();
        if (errBody?.detail) detail = errBody.detail;
      } catch (_) {}
      throw new Error(
        checkRes.status === 404
          ? `${detail}. Trên bản Web, server (${baseUrl}) không lấy được luồng tải; hãy dùng app di động hoặc kết nối server chạy cục bộ.`
          : detail
      );
    }
    const streamMeta = await checkRes.json().catch(() => ({}));
    const ext = streamMeta?.ext || info.ext || "m4a";
    const label = `${song.title || "Bai hat"} - ${song.artist || "SpoMusic"}`;
    const dlUrl = `${baseUrl}/audio/${encodeURIComponent(targetId)}?download=1&name=${encodeURIComponent(label)}`;
    const link = document.createElement("a");
    link.href = dlUrl;
    link.download = `${label}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onProgress?.(100);
    const current = await getOfflineSongs();
    return { entry: null, list: current };
  }

  const dir = await ensureOfflineDir();
  const safeId = song.videoId.replace(/[^a-zA-Z0-9_-]/g, "");

  const resolveDownloadMeta = async (candidateUrl) => {
    if (
      !candidateUrl ||
      candidateUrl.startsWith("yt://") ||
      candidateUrl.includes("googlevideo.com") ||
      candidateUrl.includes(".m3u8")
    ) {
      const info = await getStreamInfo(song.videoId, song);
      return {
        url: info.downloadUrl || info.streamUrl,
        contentLength: Number(info.contentLength) || 0,
        durationSec: Number(info.durationSeconds) || 0,
        userAgent: info.userAgent || "",
        ext: info.ext || "m4a",
      };
    }
    const guessedExt =
      candidateUrl.includes("zmdcdn.me") || /\.mp3(\?|$)/i.test(candidateUrl)
        ? "mp3"
        : "m4a";
    return {
      url: candidateUrl,
      contentLength: 0,
      durationSec: 0,
      userAgent: "",
      ext: guessedExt,
    };
  };

  const runDownload = async (meta, useRange) => {
    const targetUrl = meta.url;
    if (!targetUrl || targetUrl.startsWith("yt://") || targetUrl.includes(".m3u8")) {
      throw new Error("Nguồn phát hiện tại không hỗ trợ tải trực tiếp thành file Offline.");
    }

    const audioUri = `${dir}${safeId}.${meta.ext}`;
    for (const oldExt of ["m4a", "mp3", "webm"]) {
      if (oldExt !== meta.ext) {
        await FileSystem.deleteAsync(`${dir}${safeId}.${oldExt}`, { idempotent: true }).catch(() => { });
      }
    }

    const headers = {};
    if (meta.userAgent) {
      headers["User-Agent"] = meta.userAgent;
    }
    if (useRange && meta.contentLength > 0 && targetUrl.includes("googlevideo.com")) {
      headers.Range = `bytes=0-${meta.contentLength - 1}`;
    }

    const downloadOptions = Object.keys(headers).length > 0 ? { headers } : {};
    const resumable = FileSystem.createDownloadResumable(
      targetUrl,
      audioUri,
      downloadOptions,
      (evt) => {
        if (onProgress && evt.totalBytesExpectedToWrite > 0) {
          const pct = Math.round((evt.totalBytesWritten / evt.totalBytesExpectedToWrite) * 100);
          onProgress(Math.min(100, Math.max(0, pct)));
        }
      }
    );

    const dlRes = await resumable.downloadAsync();
    if (!dlRes?.uri) {
      throw new Error("Không tải được file âm thanh");
    }
    if (typeof dlRes.status === "number" && dlRes.status >= 400) {
      await FileSystem.deleteAsync(dlRes.uri, { idempotent: true }).catch(() => { });
      const err = new Error(`Máy chủ âm thanh từ chối tải xuống (HTTP ${dlRes.status})`);
      err.status = dlRes.status;
      throw err;
    }
    return dlRes;
  };

  let meta = await resolveDownloadMeta(existingStreamUrl);
  let result;
  try {
    result = await runDownload(meta, true);
  } catch (firstErr) {
    meta = await resolveDownloadMeta(null);
    result = await runDownload(meta, false);
  }

  const durationSec = meta.durationSec;
  const thumbUri = `${dir}${safeId}.jpg`;

  let localThumb = song.thumbnail || "";
  if (song.thumbnail && song.thumbnail.startsWith("http")) {
    try {
      const dl = await FileSystem.downloadAsync(song.thumbnail, thumbUri);
      if (dl?.uri) localThumb = dl.uri;
    } catch (_) { }
  }

  const resolvedDuration =
    formatDurationSec(durationSec) ||
    (song.duration && song.duration !== "0:00" ? song.duration : "");

  const remoteArt = song.remoteThumbnail || song.thumbnail || "";

  const fileInfo = await FileSystem.getInfoAsync(result.uri, { size: true });
  if (!fileInfo?.exists || (fileInfo.size || 0) < 10240) {
    await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => { });
    throw new Error("File âm thanh tải về bị lỗi hoặc rỗng.");
  }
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
    await FileSystem.deleteAsync(`${dir}${safeId}.webm`, { idempotent: true }).catch(() => { });
    await FileSystem.deleteAsync(`${dir}${safeId}.jpg`, { idempotent: true }).catch(() => { });
  }

  const current = await getOfflineSongs();
  const remaining = current.filter((s) => s.videoId !== videoId);
  await AsyncStorage.setItem(OFFLINE_KEY, JSON.stringify(remaining));
  return remaining;
}
