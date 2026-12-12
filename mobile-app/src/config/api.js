import AsyncStorage from "@react-native-async-storage/async-storage";
import { SAMPLE_SONGS } from "./theme";

export const BASE_URL = "https://spomusic-api.onrender.com";
const SERVER_URL_KEY = "@spomusic:server_url";

export async function hydrateServerUrl() {
  try {
    const saved = await AsyncStorage.getItem(SERVER_URL_KEY);
    if (saved && saved.startsWith("http")) {
      activeBaseUrl = saved.trim().replace(/\/+$/,"");
    }
  } catch (_) {}
  return activeBaseUrl;
}
export function getActiveServerUrl() {
  return activeBaseUrl;
}

export async function setCustomServerUrl(newUrl) {
  const clean = (newUrl || "").trim().replace(/\/+$/, "");
  if (!clean.startsWith("http")) {  
    throw new Error("Địa chỉ Server phải bắt đầu bằng http:// hoặc https://");
  }
  activeBaseUrl = clean;
  await AsyncStorage.setItem(SERVER_URL_KEY,clean);
  return activeBaseUrl;
}
async function requestJson(endpoint, { method = "GET", body = null } = {}) {
  await hydrateServerUrl();
  const headers = { Accept: "application/json" };
  if (body !== null) headers["Content-Type"] = "application/json";

  const res = await fetch(`${activeBaseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      if (err?.detail) detail = err.detail;
    } catch (_) {}
    throw new Error(detail);
  }
  return res.json();
}

export async function getHomeSongs() {
  try {
    const data = await requestJson("/home");
    return Array.isArray(data) && data.length ? data : SAMPLE_SONGS;
  } catch(_) {
    return SAMPLE_SONGS;
  }
}

export async function getMoodSongs(genre = "tat-ca") {
  try {
    const data = await requestJson(`/moods?genre=${encodeURIComponent(genre)}`);
    return Array.isArray(data) && data.length ? data : SAMPLE_SONGS;
  } catch (_) {
    return SAMPLE_SONGS;
  }
}

export async function searchSongs(query) {
  const q = (query || "").trim();
  if (!q) return [];
  const data = await requestJson(`/search?q=${encodeURIComponent(q)}`);
  return Array.isArray(data) ? data : [];
}

export function hasCachedSearchQuery() {
  return false;
}

export async function getRelatedSongs(videoId) {
  if(!videoId) return [];
  try {
    const data = await requestJson(`/related/${encodeURIComponent(videoId)}`);
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return SAMPLE_SONGS.filter((s) => s.videoId !== videoId);
  }
}
export async function getStreamInfo(videoId) {
  return requestJson(`/stream/${encodeURIComponent(videoId)}`);
}
export async function getLyrics(trackName, artistName = "",videoId = "",duration = "") {
  const qs = 
  `track_name=${encodeURIComponent(trackName || "")}` +
  `&artist_name=${encodeURIComponent(artistName || "")}` +
  `&video_id=${encodeURIComponent(videoId || "")}` +
  `&duration=${encodeURIComponent(duration || "")}`;
  return requestJson(`/Lyrics?${qs}`);
}

export async function translateLyricsText(text) {
  const data = await requestJson(`translate?text=${encodeURIComponent(text || "")}`);
  return data?.translateLyricsText || "";
}
export async function authRegisterApi(payload) {
  return requestJson("/auth/register",{method: "POST",body: payload});
}
export async function authLoginApi(payload) {
  return requestJson("/auth/login", {method: "POST", body: payload});
}
export async function getUserSyncApi(username,token) {
  return requestJson(`/user/sync?username=${encodeURIComponent(username)}&token=${encodeURIComponent(token)}`);
}
export async function putUserSyncApi(payload) {
  return requestJson("/user/sync", {method: "PUT", body: payload});
}
