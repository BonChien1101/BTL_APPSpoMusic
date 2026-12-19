import { SAMPLE_SONGS } from "./theme";

export const BASE_URL = "http://localhost:8000";

async function fetchApiJson(path) {
  const response = await fetch(`${BASE_URL}${path}`);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Yêu cầu API thất bại (${response.status}): ${detail}`);
  }
  return response.json();
}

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
  const encodedId = encodeURIComponent(videoId);
  return fetchApiJson(`/related/${encodedId}`);
}

export async function resolveWebYoutubeId(query, excludeVideoId = "") {
  const params = new URLSearchParams({ q: query, exclude: excludeVideoId });
  const result = await fetchApiJson(`/resolve-yt?${params.toString()}`);
  return result.videoId || "";
}

export async function getStreamInfo(videoId) {
  const encodedId = encodeURIComponent(videoId);
  const streamInfo = await fetchApiJson(`/stream/${encodedId}`);
  if (!streamInfo.streamUrl) {
    throw new Error("Máy chủ không trả về luồng âm thanh cho bài hát này.");
  }
  return {
    ...streamInfo,
    streamUrl: `${BASE_URL}/audio/${encodedId}`,
  };
}

export async function getLyrics(trackName, artistName = "", videoId = "", duration = "") {
  const query = new URLSearchParams({
    track_name: trackName || "",
    artist_name: artistName || "",
    video_id: videoId || "",
    duration: duration || "",
  });
  return fetchApiJson(`/lyrics?${query.toString()}`);
}

export async function translateLyricsText(text) {
  if (!text) return "";
  const query = new URLSearchParams({ text });
  const result = await fetchApiJson(`/translate?${query.toString()}`);
  return result.translatedText || "";
}

