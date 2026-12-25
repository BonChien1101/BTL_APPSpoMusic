import AsyncStorage from "@react-native-async-storage/async-storage";
import { SAMPLE_SONGS } from "./theme";
import { Platform } from "react-native";
import {
  syncYtmRuntimeConfig,
  ytmGetHomeSongs,
  ytmGetLyricsDirect,
  ytmGetMoodSongs,
  ytmGetRelatedSongs,
  ytmGetStreamDirect,
  ytmHasCachedSearch,
  ytmSearchSongs,
} from "./ytmusic";


const IS_WEB = Platform.OS === "web";
function detectInitialBaseUrl() {
  if (IS_WEB && typeof window !== "undefined" && window.location?.origin?.startsWith("http")) {
    const port = window.location.port;
    if (port !== "8081" && port !== "19006") {
      return window.location.origin.replace(/\/+$/, "");
    }
  }
  return "https://spomusic-api.onrender.com";
}

export const BASE_URL = detectInitialBaseUrl();
const SERVER_URL_KEY = "@spomusic:server_url";
const DEFAULT_TIMEOUT = 35000;
let activeBaseUrl = BASE_URL;
let hydrated = false;

export async function hydrateServerUrl() {
  if (hydrated) return activeBaseUrl;
  try {
    const saved = await AsyncStorage.getItem(SERVER_URL_KEY);
    if (saved && saved.trim().startsWith("http")) {
      activeBaseUrl = saved.trim().replace(/\/+$/, "");
    }
  } catch (_) {}
  hydrated = true;
  return activeBaseUrl;
}
export function getActiveServerUrl() {
  return activeBaseUrl;
}
//luu , ap dung url sr ms 
export async function setCustomServerUrl(newUrl) {
  const clean = (newUrl || "").trim().replace(/\/+$/, "");
  if (!clean.startsWith("http://")&& !clean.startsWith("https://")) {  
    throw new Error("Địa chỉ Server phải bắt đầu bằng http:// hoặc https://");
  }
  activeBaseUrl = clean;
  hydrated = true;
  await AsyncStorage.setItem(SERVER_URL_KEY,clean);
  return activeBaseUrl;
}
async function requestJson(endpoint, { method = "GET", body = null,timeoutMs=DEFAULT_TIMEOUT } = {}) {
  await hydrateServerUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = { Accept: "application/json" };
    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${activeBaseUrl}${endpoint}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        if (errBody?.detail) msg = errBody.detail;
      } catch (_) {}
      const httpErr = new Error(msg);
      httpErr.status = res.status;
      throw httpErr;
    }

    return await res.json();
  } catch (err) {
    if (err.name === "AbortError") {
      const timeoutErr = new Error(`Quá thời gian kết nối tới ${activeBaseUrl}`);
      timeoutErr.isNetworkError = true;
      throw timeoutErr;
    }
    if (!err.status) {
      err.isNetworkError = true;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
async function fetchJson(endpoint, timeoutMs = DEFAULT_TIMEOUT) {
  return requestJson(endpoint, { method: "GET", timeoutMs });
}
// Đồng bộ lại cấu hình trích xuất nhạc
export async function refreshMusicEngineConfig() {
  if (IS_WEB) return true;
  return syncYtmRuntimeConfig(true);
}

const webSearchCache = new Map();

export async function getHomeSongs(forceRefresh = false) {
  if (!IS_WEB) {
    try {
      const direct = await ytmGetHomeSongs(forceRefresh);
      if (direct.length > 0) return direct;
    } catch (_) {}
  }

  const data = await fetchJson("/home");
  return Array.isArray(data) ? data : data?.songs || [];
}
//lay dsach theo the loai
export async function getMoodSongs(genre = "tat-ca", forceRefresh = false) {
  if (!IS_WEB) {
    try {
      const direct = await ytmGetMoodSongs(genre, forceRefresh);
      if (direct.length > 0) return direct;
    } catch (_) {}
  }

  const data = await fetchJson(`/moods?genre=${encodeURIComponent(genre)}`);
  return Array.isArray(data) ? data : [];
}

export async function searchSongs(query) {
  const trimmed = (query || "").trim();
  if (!trimmed) return [];
  if (!IS_WEB) {
    try {
      const direct = await ytmSearchSongs(trimmed, 18);
      if (direct.length > 0) return direct;
    } catch (_) {}
  } else {
    const cacheKey = trimmed.toLowerCase();
    const hit = webSearchCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < 5 * 60 * 1000) return hit.items;
  }

  const data = await fetchJson(`/search?q=${encodeURIComponent(trimmed)}`);
  const items = Array.isArray(data) ? data : [];
  if (IS_WEB && items.length > 0) {
    webSearchCache.set(trimmed.toLowerCase(), { items, ts: Date.now() });
  }
  return items;
}
//do id tu nguon khac t/ung
export async function resolveWebYoutubeId(query, excludeId = "") {
  const q = (query || "").trim();
  if (!q) return "";
  const qs = `q=${encodeURIComponent(q)}&exclude=${encodeURIComponent(excludeId || "")}`;
  const data = await fetchJson(`/resolve-yt?${qs}`, 12000);
  return data?.videoId || "";
}
//kiem tra tu khoa trog cache
export function hasCachedSearchQuery(query) {
  if (IS_WEB) {
    const key = (query || "").trim().toLowerCase();
    return Boolean(key && webSearchCache.has(key));
  }
  return ytmHasCachedSearch(query);
}
//auto play
export async function getRelatedSongs(videoId, songHint = null) {
  if (!videoId) return [];
  if (!IS_WEB) {
    try {
      const direct = await ytmGetRelatedSongs(videoId, songHint);
      if (direct.length > 0) return direct;
    } catch (_) {}
  }

  const data = await fetchJson(`/related/${encodeURIComponent(videoId)}`);
  return Array.isArray(data) ? data : [];
}
//lay tt lg phat nhac
export async function getStreamInfo(videoId, songHint = null) {
  if (!videoId) throw new Error("Thiếu videoId");

  if (IS_WEB) {
    let ytId = videoId;
    if (videoId.startsWith("zm_") || videoId.startsWith("it_")) {
      const hintQuery = `${songHint?.title || ""} ${songHint?.artist || ""}`.trim();
      const resolved = await resolveWebYoutubeId(hintQuery || videoId);
      if (!resolved) {
        throw new Error("Không tìm thấy nguồn phát cho bài hát này");
      }
      ytId = resolved;
    }
    return {
      resolvedVideoId: ytId,
      streamUrl: `yt://${ytId}`,
      hlsUrl: "",
      downloadUrl: `${activeBaseUrl}/audio/${encodeURIComponent(ytId)}?download=1`,
      durationSeconds: 0,
      contentLength: 0,
      ext: "m4a",
    };
  }

  let directErr = null;
  try {
    return await ytmGetStreamDirect(videoId, songHint);
  } catch (err) {
    directErr = err;
  }

  try {
    const data = await fetchJson(`/stream/${encodeURIComponent(videoId)}`, 30000);
    if (!data?.streamUrl) {
      throw new Error("Không lấy được đường dẫn phát nhạc");
    }

    return {
      streamUrl: data.streamUrl,
      hlsUrl: data.hlsUrl || "",
      downloadUrl: data.downloadUrl || data.streamUrl,
      userAgent: data.userAgent || "",
      durationSeconds: Number(data.durationSeconds) || 0,
      contentLength: Number(data.contentLength) || 0,
      ext: data.ext || "m4a",
    };
  } catch (serverErr) {
    if (directErr) {
      const combined = new Error(
        `${serverErr.message || "Không lấy được đường dẫn phát nhạc"} (Trực tiếp: ${directErr.message || "lỗi kết nối"})`
      );
      combined.status = serverErr.status;
      combined.cause = directErr;
      throw combined;
    }
    throw serverErr;
  }
}
export async function getStreamUrl(videoId, songHint = null) {
  const info = await getStreamInfo(videoId, songHint);
  return info.streamUrl;
}
export async function getLyrics(trackName, artistName = "", videoId = "", duration = "") {
  if (!IS_WEB) {
    try {
      const direct = await ytmGetLyricsDirect(trackName, artistName, videoId, duration);
      if (direct.syncedLyrics || direct.plainLyrics) {
        return direct;
      }
    } catch (_) {}
  }

  const qs =
    `track_name=${encodeURIComponent(trackName || "")}` +
    `&artist_name=${encodeURIComponent(artistName || "")}` +
    `&video_id=${encodeURIComponent(videoId || "")}` +
    `&duration=${encodeURIComponent(duration || "")}`;
  const data = await fetchJson(`/lyrics?${qs}`, 15000);
  return {
    syncedLyrics: data?.syncedLyrics || "",
    plainLyrics: data?.plainLyrics || "",
  };
}

export async function translateLyricsText(text) {
  const content = (text || "").trim();
  if (!content) return "";

  if (!IS_WEB) {
    try {
      const url =
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=vi&dt=t&q=" +
        encodeURIComponent(content);
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const parts = Array.isArray(json?.[0])
          ? json[0].map((seg) => (Array.isArray(seg) && seg[0] ? String(seg[0]) : "")).join("")
          : "";
        if (parts) return parts;
      }
    } catch (_) {}
  }

  const data = await fetchJson(`/translate?text=${encodeURIComponent(content)}`, 15000);
  return data?.translatedText || "";
}
export async function authRegisterApi({ fullName, username, password, favorites = [], playlists = [] }) {
  return requestJson("/auth/register", {
    method: "POST",
    body: { fullName, username, password, favorites, playlists },
    timeoutMs: 35000,
  });
}
export async function authLoginApi({ username, password }) {
  return requestJson("/auth/login", {
    method: "POST",
    body: { username, password },
    timeoutMs: 35000,
  });
}
export async function getUserSyncApi(username, token) {
  const qs = `username=${encodeURIComponent(username)}&token=${encodeURIComponent(token)}`;
  return fetchJson(`/user/sync?${qs}`, 20000);
}
export async function putUserSyncApi({ username, token, fullName, favorites, playlists }) {
  return requestJson("/user/sync", {
    method: "PUT",
    body: { username, token, fullName, favorites, playlists },
    timeoutMs: 20000,
  });
}
