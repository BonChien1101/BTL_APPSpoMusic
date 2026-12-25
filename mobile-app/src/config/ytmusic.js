import AsyncStorage from "@react-native-async-storage/async-storage";

const YTM_SONGS_PARAMS = "EgWKAQIIAWoKEAkQBRAKEAMQBA==";
const CLIENT_CFG_STORAGE_KEY = "@spomusic:ytm_client_cfg_v1";
const YTDLP_BASE_URL =
  "https://raw.githubusercontent.com/yt-dlp/yt-dlp/master/yt_dlp/extractor/youtube/_base.py";

const CONFIG_SYNC_TTL_MS = 12 * 60 * 60 * 1000;
const CATALOG_TTL_MS = 15 * 60 * 1000;
const SEARCH_TTL_MS = 10 * 60 * 1000;
const RELATED_TTL_MS = 20 * 60 * 1000;


const DEFAULT_PLAYER_CLIENTS = [
  {
    key: "ios_producer",
    clientId: "92",
    userAgent:
      "com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    client: {
      clientName: "IOS_PRODUCER",
      clientVersion: "0.147.945",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
      osName: "iPhone",
      osVersion: "18.3.2.22D82",
    },
  },
  {
    key: "visionos",
    clientId: "101",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
    client: {
      clientName: "VISIONOS",
      clientVersion: "1.02",
      deviceMake: "Apple",
      deviceModel: "RealityDevice17,1",
      osName: "visionOS",
      osVersion: "26.5.23O471",
    },
  },
];

const MOOD_SEARCH_TERMS = {
  vpop: "nhạc trẻ việt nam hot",
  ballad: "nhạc ballad việt buồn tâm trạng",
  "rap-viet": "rap việt hiphop hot",
  lofi: "nhạc lofi chill việt nam",
  "us-uk": "top pop hits us uk",
  kpop: "kpop hits trending",
  remix: "nhạc trẻ remix việt hot",
};

const runtimeConfig = {
  webRemixVersion: "1.20261130.07.00",
  visitorData: "",
  playerClients: DEFAULT_PLAYER_CLIENTS,
  syncedAt: 0,
  sessionRefreshed: false,
  hydrated: false,
};

let activeSyncPromise = null;

const legacyIdCache = new Map();
const catalogCache = new Map();
const searchCache = new Map();
const relatedCache = new Map();
const DURATION_RE = /^\d{1,2}:\d{2}(:\d{2})?$/;
const durationCache = new Map();

function readTtlCache(map, key, ttlMs) {
  const hit = map.get(key);
  if (hit && Date.now() - hit.at < ttlMs) {
    return hit.data;
  }
  return null;
}

function getWebRemixContext() {
  const client = {
    clientName: "WEB_REMIX",
    clientVersion: runtimeConfig.webRemixVersion,
    hl: "vi",
    gl: "VN",
  };
  if (runtimeConfig.visitorData) {
    client.visitorData = runtimeConfig.visitorData;
  }
  return { client };
}

async function fetchTextWithTimeout(url, headers = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function parseYtdlpPlayerClients(pySource) {
  if (!pySource || typeof pySource !== "string") return [];
  const parsed = [];
  const blockRegex = /'([a-z0-9_]+)'\s*:\s*\{([\s\S]*?)\n    \},/g;
  let match;

  while ((match = blockRegex.exec(pySource)) !== null) {
    const key = match[1];
    const blk = match[2];
    if (!blk.includes("'REQUIRE_JS_PLAYER': False")) continue;
    if (blk.includes("GVS_PO_TOKEN_POLICY") && blk.includes("required=True")) continue;
    if (blk.includes("'REQUIRE_AUTH': True")) continue;

    const clientName = blk.match(/'clientName'\s*:\s*'([^']+)'/)?.[1];
    const clientVersion = blk.match(/'clientVersion'\s*:\s*'([^']+)'/)?.[1];
    const clientId = blk.match(/'INNERTUBE_CONTEXT_CLIENT_NAME'\s*:\s*(\d+)/)?.[1];
    if (!clientName || !clientVersion || !clientId) continue;

    const userAgent =
      blk.match(/'userAgent'\s*:\s*'([^']+)'/)?.[1] ||
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15";
    const deviceMake = blk.match(/'deviceMake'\s*:\s*'([^']+)'/)?.[1];
    const deviceModel = blk.match(/'deviceModel'\s*:\s*'([^']+)'/)?.[1];
    const osName = blk.match(/'osName'\s*:\s*'([^']+)'/)?.[1];
    const osVersion = blk.match(/'osVersion'\s*:\s*'([^']+)'/)?.[1];
    const sdkVer = blk.match(/'androidSdkVersion'\s*:\s*(\d+)/)?.[1];

    const client = { clientName, clientVersion };
    if (deviceMake) client.deviceMake = deviceMake;
    if (deviceModel) client.deviceModel = deviceModel;
    if (osName) client.osName = osName;
    if (osVersion) client.osVersion = osVersion;
    if (sdkVer) client.androidSdkVersion = Number(sdkVer);

    parsed.push({ key, clientId, userAgent, client });
  }

  parsed.sort((a, b) => {
    const order = { ios_producer: 0, visionos: 1 };
    return (order[a.key] ?? 9) - (order[b.key] ?? 9);
  });

  return parsed;
}

export async function syncYtmRuntimeConfig(force = false) {
  if (!runtimeConfig.hydrated) {
    runtimeConfig.hydrated = true;
    try {
      const raw = await AsyncStorage.getItem(CLIENT_CFG_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved?.webRemixVersion) runtimeConfig.webRemixVersion = saved.webRemixVersion;
        if (Array.isArray(saved?.playerClients) && saved.playerClients.length > 0) {
          runtimeConfig.playerClients = saved.playerClients;
        }
        if (typeof saved?.syncedAt === "number") runtimeConfig.syncedAt = saved.syncedAt;
      }
    } catch (_) { }
  }

  const now = Date.now();
  const needClientListSync = force || now - runtimeConfig.syncedAt > CONFIG_SYNC_TTL_MS;
  const needSessionVisitor = force || !runtimeConfig.sessionRefreshed || !runtimeConfig.visitorData;

  if (!needClientListSync && !needSessionVisitor) {
    return runtimeConfig;
  }
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    try {
      const tasks = [
        fetchTextWithTimeout(
          "https://music.youtube.com/sw.js_data",
          { Origin: "https://music.youtube.com" },
          7000
        ),
      ];
      if (needClientListSync) {
        tasks.push(fetchTextWithTimeout(YTDLP_BASE_URL, {}, 9000));
      }

      const [swRes, ytdlpRes] = await Promise.allSettled(tasks);

      if (swRes.status === "fulfilled" && swRes.value) {
        const verMatch = swRes.value.match(/"(1\.\d{8}\.\d{2}\.\d{2})"/);
        const visMatch = swRes.value.match(/"(Cg[A-Za-z0-9_%-]{20,})"/);
        if (verMatch?.[1]) runtimeConfig.webRemixVersion = verMatch[1];
        if (visMatch?.[1]) {
          try {
            runtimeConfig.visitorData = decodeURIComponent(visMatch[1]);
          } catch (_) {
            runtimeConfig.visitorData = visMatch[1];
          }
        }
        runtimeConfig.sessionRefreshed = true;
      }

      if (ytdlpRes?.status === "fulfilled" && ytdlpRes.value) {
        const freshClients = parseYtdlpPlayerClients(ytdlpRes.value);
        if (freshClients.length > 0) {
          runtimeConfig.playerClients = freshClients;
          runtimeConfig.syncedAt = Date.now();
        }
      }

      await AsyncStorage.setItem(
        CLIENT_CFG_STORAGE_KEY,
        JSON.stringify({
          webRemixVersion: runtimeConfig.webRemixVersion,
          playerClients: runtimeConfig.playerClients,
          syncedAt: runtimeConfig.syncedAt || Date.now(),
        })
      ).catch(() => { });
    } catch (_) {
    } finally {
      activeSyncPromise = null;
    }
    return runtimeConfig;
  })();

  return activeSyncPromise;
}

function ensureBackgroundConfigSync() {
  if (!runtimeConfig.sessionRefreshed) {
    syncYtmRuntimeConfig(false).catch(() => { });
  }
}

function collectByKey(node, key, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collectByKey(item, key, out);
    return out;
  }
  if (Object.prototype.hasOwnProperty.call(node, key)) {
    out.push(node[key]);
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === "object") collectByKey(val, key, out);
  }
  return out;
}

function joinRuns(runs) {
  if (!Array.isArray(runs)) return "";
  return runs.map((r) => (typeof r?.text === "string" ? r.text : "")).join("").trim();
}

function upgradeThumb(url, videoId) {
  if (typeof url === "string" && url.startsWith("http")) {
    return url.replace(/=w\d+-h\d+[^&]*/, "=w544-h544-l90-rj");
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function parseDurationSec(str) {
  if (!str || typeof str !== "string") return 0;
  const parts = str
    .split(":")
    .map((p) => p.trim())
    .filter((p) => /^\d+$/.test(p))
    .map((n) => parseInt(n, 10));
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function normalizeText(str) {
  if (!str) return "";
  return str
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanTitle(str) {
  if (!str) return "";
  return str
    .replace(/\(.*?\)|\[.*?\]/g, "")
    .split(/\||official\s*mv|official\s*music\s*video|lyrics?\s*video|ft\.|feat\./i)[0]
    .replace(/\s+/g, " ")
    .trim();
}

function getTitleVariants(trackName, artistName) {
  const base = cleanTitle(trackName);
  const list = [base];
  const artistNorm = normalizeText((artistName || "").split(",")[0]);

  if (base.includes(" - ")) {
    const [left, right] = base.split(" - ").map((s) => s.trim());
    if (artistNorm && normalizeText(left).includes(artistNorm) && right) {
      list.unshift(right);
    } else if (artistNorm && normalizeText(right).includes(artistNorm) && left) {
      list.unshift(left);
    } else {
      if (left) list.push(left);
      if (right) list.push(right);
    }
  }
  return Array.from(new Set(list.filter(Boolean)));
}

async function postJsonWithTimeout(url, body, headers, timeoutMs = 11000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function extractYtmDuration(item) {
  const fixedCols = Array.isArray(item?.fixedColumns) ? item.fixedColumns : [];
  for (const col of fixedCols) {
    const textObj = col?.musicResponsiveListItemFixedColumnRenderer?.text;
    const candidate = (textObj?.simpleText || joinRuns(textObj?.runs) || "").trim();
    if (DURATION_RE.test(candidate)) return candidate;
  }

  const flexCols = Array.isArray(item?.flexColumns) ? item.flexColumns : [];
  for (const col of flexCols) {
    const textObj = col?.musicResponsiveListItemFlexColumnRenderer?.text;
    const raw = (textObj?.simpleText || joinRuns(textObj?.runs) || "").trim();
    const parts = raw
      .split(/[•·]/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (DURATION_RE.test(parts[i])) return parts[i];
    }
  }

  const lt = item?.lengthText;
  const ltText = (lt?.simpleText || joinRuns(lt?.runs) || "").trim();
  if (DURATION_RE.test(ltText)) return ltText;

  return "";
}

function parseResponsiveSongItem(item) {
  if (!item || typeof item !== "object") return null;

  let videoId = item?.playlistItemData?.videoId || "";
  if (!videoId) {
    const watchEps = collectByKey(item, "watchEndpoint");
    videoId = watchEps.find((w) => typeof w?.videoId === "string")?.videoId || "";
  }
  if (!videoId) return null;

  const col0Runs = item?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  const col1Runs = item?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs;
  const title = joinRuns(col0Runs);
  if (!title) return null;

  const artistRuns = (col1Runs || []).filter((r) => {
    const pt =
      r?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
        ?.browseEndpointContextMusicConfig?.pageType;
    return pt === "MUSIC_PAGE_TYPE_ARTIST";
  });

  const segments = joinRuns(col1Runs)
    .split(" • ")
    .map((s) => s.trim())
    .filter(Boolean);

  let duration = extractYtmDuration(item);
  if (duration) {
    durationCache.set(videoId, duration);
  } else if (durationCache.has(videoId)) {
    duration = durationCache.get(videoId);
  }


  let artist = artistRuns.map((r) => r.text.trim()).filter(Boolean).join(", ");
  if (!artist) {
    const nonType = segments.find(
      (s) =>
        !/^(bài hát|song|video|đĩa đơn|single|album|ep)$/i.test(s) &&
        !/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)
    );
    artist = nonType || "Nghệ sĩ";
  }

  const thumbs = item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const rawThumb = thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : "";

  return {
    videoId,
    title,
    artist,
    duration,
    thumbnail: upgradeThumb(rawThumb, videoId),
  };
}

export function ytmHasCachedSearch(query) {
  const key = (query || "").trim().toLowerCase();
  return Boolean(key && readTtlCache(searchCache, key, SEARCH_TTL_MS));
}

export async function ytmSearchSongs(query, limit = 18, bypassCache = false) {
  ensureBackgroundConfigSync();
  const trimmed = (query || "").trim();
  if (!trimmed) return [];

  const cacheKey = `${trimmed.toLowerCase()}|${limit}`;
  if (!bypassCache) {
    const cached = readTtlCache(searchCache, cacheKey, SEARCH_TTL_MS);
    if (cached) return cached;
  }

  const data = await postJsonWithTimeout(
    "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
    { context: getWebRemixContext(), query: trimmed, params: YTM_SONGS_PARAMS },
    { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" }
  );

  const renderers = collectByKey(data, "musicResponsiveListItemRenderer");
  const songs = [];
  const seen = new Set();

  for (const r of renderers) {
    const parsed = parseResponsiveSongItem(r);
    if (parsed && !seen.has(parsed.videoId)) {
      seen.add(parsed.videoId);
      songs.push(parsed);
      if (songs.length >= limit) break;
    }
  }

  if (songs.length > 0) {
    searchCache.set(cacheKey, { data: songs, at: Date.now() });
    searchCache.set(trimmed.toLowerCase(), { data: songs, at: Date.now() });
  }
  return songs;
}

async function fetchDurationViaNext(videoId) {
  if (!videoId || videoId.startsWith("zm_") || videoId.startsWith("it_")) return "";
  try {
    const data = await postJsonWithTimeout(
      "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
      {
        context: getWebRemixContext(),
        videoId,
        playlistId: `RDAMVM${videoId}`,
        isAudioOnly: true,
      },
      { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" },
      4500
    );
    let matched = "";
    for (const p of collectByKey(data, "playlistPanelVideoRenderer")) {
      const pid = p?.videoId;
      if (!pid) continue;
      const dur = (p?.lengthText?.simpleText || joinRuns(p?.lengthText?.runs) || "").trim();
      if (DURATION_RE.test(dur)) {
        durationCache.set(pid, dur);
        if (pid === videoId) matched = dur;
      }
    }
    return matched;
  } catch (_) {
    return "";
  }
}

async function enrichMissingDurations(songs, concurrency = 5) {
  const missing = songs.filter((s) => s?.videoId && !s.duration);
  for (let i = 0; i < missing.length; i += concurrency) {
    const batch = missing.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (song) => {
        const cached = durationCache.get(song.videoId);
        if (cached) {
          song.duration = cached;
          return;
        }
        const dur = await fetchDurationViaNext(song.videoId);
        if (dur) song.duration = dur;
      })
    );
  }
}


export async function ytmGetHomeSongs(forceRefresh = false) {
  ensureBackgroundConfigSync();
  if (!forceRefresh) {
    const cached = readTtlCache(catalogCache, "home", CATALOG_TTL_MS);
    if (cached) return cached;
  }

  const [homeRes, chartRes] = await Promise.allSettled([
    postJsonWithTimeout(
      "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
      { context: getWebRemixContext(), browseId: "FEmusic_home" },
      { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" }
    ),
    ytmSearchSongs("nhạc trẻ việt nam hot", 20, forceRefresh),
  ]);
  const songs = [];
  const byId = new Map();

  if (homeRes.status === "fulfilled" && homeRes.value) {
    for (const r of collectByKey(homeRes.value, "musicResponsiveListItemRenderer")) {
      const parsed = parseResponsiveSongItem(r);
      if (parsed && !byId.has(parsed.videoId)) {
        byId.set(parsed.videoId, parsed);
        songs.push(parsed);
      }
    }
  }

  if (chartRes.status === "fulfilled" && Array.isArray(chartRes.value)) {
    for (const item of chartRes.value) {
      if (!item?.videoId) continue;
      if (item.duration) durationCache.set(item.videoId, item.duration);

      const existing = byId.get(item.videoId);
      if (existing) {
        if (!existing.duration && item.duration) {
          existing.duration = item.duration;
        }
      } else {
        const copy = { ...item };
        byId.set(copy.videoId, copy);
        songs.push(copy);
      }
    }
  }

  const finalSongs = songs.slice(0, 22);
  await enrichMissingDurations(finalSongs);

  if (finalSongs.length > 0) {
    catalogCache.set("home", { data: finalSongs, at: Date.now() });
  }
  return finalSongs;
}

export async function ytmGetMoodSongs(genre = "tat-ca", forceRefresh = false) {
  const key = (genre || "tat-ca").trim().toLowerCase();
  if (key === "tat-ca" || !MOOD_SEARCH_TERMS[key]) {
    return ytmGetHomeSongs(forceRefresh);
  }

  const cacheKey = `mood_${key}`;
  if (!forceRefresh) {
    const cached = readTtlCache(catalogCache, cacheKey, CATALOG_TTL_MS);
    if (cached) return cached;
  }

  const list = await ytmSearchSongs(MOOD_SEARCH_TERMS[key], 18, forceRefresh);
  if (list.length > 0) {
    catalogCache.set(cacheKey, { data: list, at: Date.now() });
  }
  return list;
}

export async function ytmResolveYoutubeId(videoId, songHint = null) {
  if (!videoId) return "";
  if (!videoId.startsWith("zm_") && !videoId.startsWith("it_")) {
    return videoId;
  }
  if (legacyIdCache.has(videoId)) {
    return legacyIdCache.get(videoId);
  }
  if (songHint?.title) {
    const q = `${cleanTitle(songHint.title)} ${songHint.artist || ""}`.trim();
    const matches = await ytmSearchSongs(q, 5);
    if (matches.length > 0) {
      legacyIdCache.set(videoId, matches[0].videoId);
      return matches[0].videoId;
    }
  }
  return "";
}

function mergePlayerClients(clients) {
  const merged = [];
  const seen = new Set();
  for (const entry of [...(Array.isArray(clients) ? clients : []), ...DEFAULT_PLAYER_CLIENTS]) {
    const key = `${entry?.client?.clientName || ""}|${entry?.client?.clientVersion || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(entry);
  }
  return merged;
}

async function tryPlayerClientsOnce(ytId, clients, visitorData) {
  const mergedClients = mergePlayerClients(clients);
  const visitorAttempts = visitorData ? [visitorData, ""] : [""];
  let lastReason = "";

  for (const curVisitor of visitorAttempts) {
    for (const entry of mergedClients) {
      try {
        const clientPayload = {
          ...entry.client,
          hl: "vi",
          gl: "VN",
        };
        if (curVisitor) {
          clientPayload.visitorData = curVisitor;
        }

        const headers = {
          "User-Agent": entry.userAgent,
          "X-YouTube-Client-Name": String(entry.clientId),
          "X-YouTube-Client-Version": entry.client.clientVersion,
        };
        if (curVisitor) {
          headers["X-Goog-Visitor-Id"] = curVisitor;
        }

        const data = await postJsonWithTimeout(
          "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
          {
            videoId: ytId,
            context: { client: clientPayload },
            contentCheckOk: true,
            racyCheckOk: true,
          },
          headers,
          9500
        );

        if (data?.playabilityStatus?.status !== "OK") {
          lastReason =
            data?.playabilityStatus?.reason ||
            data?.playabilityStatus?.status ||
            "Luồng không khả dụng";
          continue;
        }

        const adaptive = data?.streamingData?.adaptiveFormats || [];
        const m4aFormats = adaptive
          .filter((f) => typeof f?.mimeType === "string" && f.mimeType.includes("audio/mp4") && f.url)
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

        const audioFormats = adaptive
          .filter((f) => typeof f?.mimeType === "string" && f.mimeType.startsWith("audio/") && f.url)
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

        const chosen = m4aFormats[0] || audioFormats[0] || null;
        const hlsManifestUrl =
          typeof data?.streamingData?.hlsManifestUrl === "string"
            ? data.streamingData.hlsManifestUrl
            : "";

        const streamUrl = chosen?.url || hlsManifestUrl;
        if (!streamUrl) continue;

        const mime = (chosen?.mimeType || "").toLowerCase();
        return {
          streamUrl,
          hlsUrl: hlsManifestUrl,
          downloadUrl: chosen?.url || streamUrl,
          userAgent: entry.userAgent || "",
          durationSeconds: Number(data?.videoDetails?.lengthSeconds) || 0,
          contentLength: Number(chosen?.contentLength) || 0,
          ext: mime.includes("webm") ? "webm" : "m4a",
        };
      } catch (err) {
        lastReason = err?.message || "Lỗi kết nối";
      }
    }
  }

  throw new Error(lastReason || "Không trích xuất được luồng âm thanh");
}

export async function ytmGetStreamDirect(videoId, songHint = null) {
  await syncYtmRuntimeConfig(false);
  const ytId = await ytmResolveYoutubeId(videoId, songHint);
  if (!ytId) {
    throw new Error("Không xác định được mã bài hát YouTube Music");
  }

  try {
    return await tryPlayerClientsOnce(
      ytId,
      runtimeConfig.playerClients,
      runtimeConfig.visitorData
    );
  } catch (firstErr) {
    if (Date.now() - runtimeConfig.syncedAt > 5 * 60 * 1000) {
      await syncYtmRuntimeConfig(true);
      return await tryPlayerClientsOnce(
        ytId,
        runtimeConfig.playerClients,
        runtimeConfig.visitorData
      );
    }
    throw firstErr;
  }
}

export async function ytmGetRelatedSongs(videoId, songHint = null) {
  ensureBackgroundConfigSync();
  if (!videoId) return [];
  const cached = readTtlCache(relatedCache, videoId, RELATED_TTL_MS);
  if (cached) return cached;

  const ytId = await ytmResolveYoutubeId(videoId, songHint);
  if (!ytId) return [];

  const data = await postJsonWithTimeout(
    "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
    {
      context: getWebRemixContext(),
      videoId: ytId,
      playlistId: `RDAMVM${ytId}`,
      isAudioOnly: true,
      enablePersistentPlaylistPanel: true,
    },
    { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" }
  );

  const items = collectByKey(data, "playlistPanelVideoRenderer");
  const related = [];
  const seen = new Set([videoId, ytId]);

  for (const p of items) {
    const vid = p?.videoId;
    if (!vid || seen.has(vid)) continue;
    const title = joinRuns(p?.title?.runs);
    if (!title) continue;
    const artist = joinRuns(p?.shortBylineText?.runs) || "Nghệ sĩ";
    const rawDur = (p?.lengthText?.simpleText || joinRuns(p?.lengthText?.runs) || "").trim();
    const duration = DURATION_RE.test(rawDur) ? rawDur : durationCache.get(vid) || "";
    if (DURATION_RE.test(rawDur)) durationCache.set(vid, rawDur);

    const thumbs = p?.thumbnail?.thumbnails || [];
    const rawThumb = thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : "";

    seen.add(vid);
    related.push({
      videoId: vid,
      title,
      artist,
      duration,
      thumbnail: upgradeThumb(rawThumb, vid),
    });
    if (related.length >= 15) break;
  }

  if (related.length > 0) {
    relatedCache.set(videoId, { data: related, at: Date.now() });
  }
  return related;
}

export async function ytmGetLyricsDirect(trackName, artistName = "", videoId = "", duration = "") {
  ensureBackgroundConfigSync();
  let plainFallback = "";
  const ytId = await ytmResolveYoutubeId(videoId, { title: trackName, artist: artistName }).catch(
    () => ""
  );

  if (ytId) {
    try {
      const ctx = getWebRemixContext();
      const nextData = await postJsonWithTimeout(
        "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
        { context: ctx, videoId: ytId, isAudioOnly: true },
        { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" },
        7500
      );
      const browseIds = collectByKey(nextData, "browseId").filter(
        (b) => typeof b === "string" && b.startsWith("MPLYt")
      );

      if (browseIds[0]) {
        const lyrData = await postJsonWithTimeout(
          "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
          { context: ctx, browseId: browseIds[0] },
          { Origin: "https://music.youtube.com", Referer: "https://music.youtube.com/" },
          7500
        );

        const timedArr = collectByKey(lyrData, "timedLyricsData")[0];
        if (Array.isArray(timedArr) && timedArr.length > 0) {
          const lrcLines = [];
          const plainLines = [];
          for (const row of timedArr) {
            const text = (row?.lyricLine || "").trim();
            const ms = Number(row?.cueRange?.startTimeMilliseconds) || 0;
            const mins = String(Math.floor(ms / 60000)).padStart(2, "0");
            const secs = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
            const cs = String(Math.floor((ms % 1000) / 10)).padStart(2, "0");
            lrcLines.push(`[${mins}:${secs}.${cs}] ${text}`);
            if (text) plainLines.push(text);
          }
          if (lrcLines.length > 0) {
            return { syncedLyrics: lrcLines.join("\n"), plainLyrics: plainLines.join("\n") };
          }
        }

        for (const d of collectByKey(lyrData, "description")) {
          const txt = joinRuns(d?.runs);
          if (txt && txt.length > 30) {
            plainFallback = txt;
            break;
          }
        }
      }
    } catch (_) { }
  }

  const titleVariants = getTitleVariants(trackName, artistName);
  const titleNorms = titleVariants.map((t) => normalizeText(t)).filter(Boolean);
  const mainArtist = cleanTitle((artistName || "").split(",")[0]);
  const targetSec = parseDurationSec(duration);
  const artistNorm = normalizeText(mainArtist).replace(/\s+/g, "");

  const urls = [
    `https://lrclib.net/api/search?track_name=${encodeURIComponent(
      titleVariants[0] || trackName
    )}&artist_name=${encodeURIComponent(mainArtist)}`,
    `https://lrclib.net/api/search?q=${encodeURIComponent(
      `${titleVariants[0] || trackName} ${mainArtist}`.trim()
    )}`,
  ];

  let best = null;
  let bestScore = -1;

  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "SpoMusic/1.2" } });
      if (!res.ok) continue;
      const list = await res.json();

      for (const rec of list || []) {
        const rTitle = normalizeText(rec?.trackName || "");
        const rArtist = normalizeText(rec?.artistName || "").replace(/\s+/g, "");
        if (!rTitle) continue;

        const sameTitle = titleNorms.some(
          (tn) => rTitle === tn || rTitle.includes(tn) || tn.includes(rTitle)
        );
        if (!sameTitle) continue;

        const artistOk =
          !artistNorm ||
          (rArtist && (rArtist.includes(artistNorm) || artistNorm.includes(rArtist)));
        if (!artistOk) continue;

        const recSec = Math.round(Number(rec?.duration) || 0);
        const diff = targetSec > 0 && recSec > 0 ? Math.abs(recSec - targetSec) : 5;
        if (targetSec > 0 && recSec > 0 && diff > 14) continue;

        const exactBonus = titleNorms.includes(rTitle) ? 100 : 72;
        const score = exactBonus + (rec?.syncedLyrics ? 50 : 0) - diff;
        if (score > bestScore) {
          bestScore = score;
          best = rec;
        }
      }
      if (best?.syncedLyrics) break;
    } catch (_) { }
  }

  if (best) {
    return {
      syncedLyrics: best.syncedLyrics || "",
      plainLyrics: best.plainLyrics || plainFallback || "",
    };
  }

  return { syncedLyrics: "", plainLyrics: plainFallback };
}
