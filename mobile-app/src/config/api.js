import { SAMPLE_SONGS } from "./theme";

export const BASE_URL = "http://localhost:8000";

export function getActiveServerUrl() {
  return BASE_URL;
}

export async function hydrateServerUrl() {
  return BASE_URL;
}

export async function setCustomServerUrl(url) {
  return url || BASE_URL;
}

export async function getHomeSongs() {
  return SAMPLE_SONGS;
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

