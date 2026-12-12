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

export async function getMoodSongs() {
  return SAMPLE_SONGS;
}

export async function searchSongs(query) {
  const kw = (query || "").trim().toLowerCase();
  if (!kw) return [];
  return SAMPLE_SONGS.filter(
    (s) => s.title.toLowerCase().includes(kw) || s.artist.toLowerCase().includes(kw)
  );
}

export function hasCachedSearchQuery() {
  return false;
}

export async function getRelatedSongs(videoId) {
  return SAMPLE_SONGS.filter((s) => s.videoId !== videoId);
}

export async function getLyrics(trackName) {
  return { syncedLyrics: "", plainLyrics: `Lời bài hát mẫu: ${trackName || ""}` };
}

export async function translateLyricsText(text) {
  return text || "";
}

