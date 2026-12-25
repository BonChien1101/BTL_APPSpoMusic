import re
import unicodedata
import time
import hashlib
import hmac
import threading
from concurrent.futures import ThreadPoolExecutor

from typing import Optional,Dict,List
from urllib.parse import unquote, urlencode

import requests

CATALOG_TTL = 15 * 60
STREAM_TTL = 25 * 60
CLIENT_SYNC_TTL = 12 * 3600
YTDLP_BASE_URL = (
    "https://raw.githubusercontent.com/yt-dlp/yt-dlp/master/yt_dlp/extractor/youtube/_base.py"
)
#chuoi ma hoa base64: bo loc tim kiem chi lay bai hat
YTM_SONGS_PARAMS = "EgWKAQIIAWoKEAkQBRAKEAMQBA=="
#goi tt ngu canh
WEB_REMIX_CTX = {
    "client": {
        "clientName": "WEB_REMIX",
        "clientVersion": "1.20261130.07.00",
        "hl": "vi",
        "gl": "VN",
    }
}
#bo http headers gia lap req
YTM_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Content-Type": "application/json",
    "Origin": "https://music.youtube.com",
    "Referer": "https://music.youtube.com/",
}
#gia lap thiet bi lay link
_player_clients = [
    {
        "key": "ios_producer", #youtuber producer ip 
        "clientId": "92",
        "userAgent": "com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
        "client": {
            "clientName": "IOS_PRODUCER",
            "clientVersion": "0.147.945",
            "deviceMake": "Apple",
            "deviceModel": "iPhone16,2",
            "osName": "iPhone",
            "osVersion": "18.3.2.22D82",
        },
    },
    {
        "key": "visionos", #gia lap trinhf duyen safari
        "clientId": "101",
        "userAgent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
        "client": {
            "clientName": "VISIONOS",
            "clientVersion": "1.02",
            "deviceMake": "Apple",
            "deviceModel": "RealityDevice17,1",
            "osName": "visionOS",
            "osVersion": "26.5.23O471",
        },
    },
]
_DEFAULT_PLAYER_CLIENTS = [
    {**entry, "client": dict(entry["client"])} for entry in _player_clients
]
#luu trang thai dong bo, ss voi Client_syns_TTL
_client_sync_state = {"ts": 0.0, "visitorData": ""}

ZING_API_KEY = "X5BM3w8N7MKozC0B85o4KMlzLZKhV00y"
ZING_SECRET = "acOrvUS15XRW2o9JksiK1KgQ6Vbds8ZW"
ZING_VERSION = "1.11.21"
#anh xa cac the loai 
MOOD_QUERIES = {
    "vpop": "nhạc trẻ việt nam hot",
    "ballad": "nhạc ballad việt buồn tâm trạng",
    "rap-viet": "rap việt hiphop hot",
    "lofi": "nhạc lofi chill việt nam",
    "us-uk": "top pop hits us uk",
    "kpop": "kpop hits trending",
    "remix": "nhạc trẻ remix việt hot",
}

FALLBACK_SONGS = [
    {
        "videoId": "7u4g483WTzw",
        "title": "Đừng Làm Trái Tim Anh Đau",
        "artist": "Sơn Tùng M-TP",
        "duration": "4:39",
        "thumbnail": "https://i.ytimg.com/vi/abPmZCZZrFA/hqdefault.jpg",
    },
    {
        "videoId": "FN7ALfpGxiI",
        "title": "Nơi Này Có Anh",
        "artist": "Sơn Tùng M-TP",
        "duration": "4:20",
        "thumbnail": "https://i.ytimg.com/vi/FN7ALfpGxiI/hqdefault.jpg",
    },
    {
        "videoId": "Yw6u6YkTgQ4",
        "title": "Waiting For You",
        "artist": "MONO, Onionn.",
        "duration": "4:25",
        "thumbnail": "https://i.ytimg.com/vi/Yw6u6YkTgQ4/hqdefault.jpg",
    },
    {
        "videoId": "TD7hBpbF83s",
        "title": "Lạ Lùng",
        "artist": "Vũ.",
        "duration": "4:22",
        "thumbnail": "https://i.ytimg.com/vi/TD7hBpbF83s/hqdefault.jpg",
    },
]
#cache da luong
_catalog_cache: Dict[str, dict] = {}
_song_meta_cache: Dict[str, dict] = {}
_stream_cache: Dict[str, dict] = {}
_cache_lock = threading.Lock()
_thread_local = threading.local()
#ham chuyen so giay sang phut:giay, vi zing mp3 duration:279
def format_mmss(seconds: Optional[int]) -> str:
    if not seconds or seconds <= 0:
        return "0:00"
    return f"{int(seconds) // 60}:{int(seconds) % 60:02d}"
#ham chuyen p:s,h:p:s thanh s
def parse_duration_sec(duration_str: str) -> int:
    if not duration_str:
        return 0
    parts = [int(p.strip()) for p in str(duration_str).split(":") if p.strip().isdigit()]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    return 0
#ham chuan hoa chuoi
def normalize_text(text: str) -> str:
    if not text:
        return ""
    lowered = text.lower().replace("đ", "d")
    no_accents = "".join(
        ch for ch in unicodedata.normalize("NFD", lowered) if unicodedata.category(ch) != "Mn"
    )
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", no_accents)).strip()

#lam sach ten bai hat
def clean_title(text: str) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"\(.*?\)|\[.*?\]", "", text)
    head = re.split(
        r"\||official\s*mv|official\s*music\s*video|lyrics?\s*video|ft\.|feat\.",
        cleaned,
        flags=re.IGNORECASE,
    )[0]
    return re.sub(r"\s+", " ", head).strip(" -–—") or text.strip()
#tim kiem de quy theo key
def collect_by_key(node, target_key: str) -> list:
    found = []
    if isinstance(node, dict):
        if target_key in node:
            found.append(node[target_key])
        for val in node.values():
            if isinstance(val, (dict, list)):
                found.extend(collect_by_key(val, target_key))
    elif isinstance(node, list):
        for item in node:
            if isinstance(item, (dict, list)):
                found.extend(collect_by_key(item, target_key))
    return found
#noi van ban
def _join_runs(runs) -> str:
    if not isinstance(runs, list):
        return ""
    return "".join(r.get("text", "") for r in runs if isinstance(r, dict)).strip()
#nang cap dg dan anh thumbnail
def _upgrade_yt_thumb(url: str, video_id: str) -> str:
    if isinstance(url, str) and url.startswith("http"):
        return re.sub(r"=w\d+-h\d+[^&]*", "=w544-h544-l90-rj", url)
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
#cache ram neu chua het TTL
def get_cached_catalog(key: str) -> Optional[List[dict]]:
    with _cache_lock:
        entry = _catalog_cache.get(key)
        if entry and (time.time() - entry["ts"]) < CATALOG_TTL:
            return entry["items"]
    return None
# luu vao ram
def set_cached_catalog(key: str, items: List[dict]):
    if items:
        with _cache_lock:
            _catalog_cache[key] = {"items": items, "ts": time.time()}
# lay ttin link phat
def get_cached_stream(vid: str) -> Optional[dict]:
    with _cache_lock:
        entry = _stream_cache.get(vid)
        if entry and (time.time() - entry["ts"]) < STREAM_TTL:
            return entry["data"]
    return None
#luu
def set_cached_stream(vid: str, data: dict):
    with _cache_lock:
        _stream_cache[vid] = {"data": data, "ts": time.time()}

#khoi tao va uu phien session+cookie
def _get_zing_session() -> requests.Session:
    session = getattr(_thread_local, "zing_session", None)
    now = time.time()
    if session is None or now - getattr(_thread_local, "zing_init_at", 0) > 3600:
        session = requests.Session()
        session.headers.update(
            {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Referer": "https://zingmp3.vn/",
            }
        )
        try:
            session.get("https://zingmp3.vn", timeout=5)
        except requests.RequestException:
            pass
        _thread_local.zing_session = session
        _thread_local.zing_init_at = now
    return session


def zing_get(api_path: str, extra_params: Optional[dict] = None) -> dict:
    session = _get_zing_session()
    params = build_signed_zing_params(api_path, extra_params)
    response = session.get(f"https://zingmp3.vn{api_path}", params=params, timeout=7)
    response.raise_for_status()
    return response.json()

#tra cuu ngc
def lookup_song_meta(vid: str) -> dict:
    with _cache_lock:
        cached = _song_meta_cache.get(vid)
        if cached:
            return dict(cached)

    for song in FALLBACK_SONGS:
        if song["videoId"] == vid:
            return {
                "title": song["title"],
                "artist": song["artist"],
                "durationSec": parse_duration_sec(song.get("duration", "")),
            }

    meta = {"title": "", "artist": "", "durationSec": 0, "zingId": ""}
    if vid.startswith("zm_"):
        zing_id = vid[3:]
        meta["zingId"] = zing_id
        try:
            song = (zing_get("/api/v2/song/get/info", {"id": zing_id}).get("data")) or {}
            if song.get("encodeId"):
                meta.update(
                    {
                        "title": (song.get("title") or "").strip(),
                        "artist": (song.get("artistsNames") or "").strip(),
                        "durationSec": int(song.get("duration") or 0),
                    }
                )
                with _cache_lock:
                    _song_meta_cache[vid] = dict(meta)
        except requests.RequestException:
            pass
        return meta

    if vid.startswith("it_") and vid[3:].isdigit():
        try:
            response = requests.get(
                "https://itunes.apple.com/lookup",
                params={"id": vid[3:], "country": "VN"},
                timeout=6,
            )
            results = response.json().get("results") if response.status_code == 200 else []
            if results:
                meta.update(
                    {
                        "title": (results[0].get("trackName") or "").strip(),
                        "artist": (results[0].get("artistName") or "").strip(),
                        "durationSec": int(round((results[0].get("trackTimeMillis") or 0) / 1000)),
                    }
                )
                with _cache_lock:
                    _song_meta_cache[vid] = dict(meta)
        except (requests.RequestException, ValueError, TypeError):
            pass
        return meta

    try:
        response = requests.get(
            "https://www.youtube.com/oembed",
            params={"url": f"https://www.youtube.com/watch?v={vid}", "format": "json"},
            timeout=6,
        )
        if response.status_code == 200:
            data = response.json()
            meta["title"] = clean_title(data.get("title") or "")
            meta["artist"] = re.sub(
                r"\s*(-\s*Topic|Official)$", "", data.get("author_name") or "", flags=re.I
            ).strip()
            with _cache_lock:
                _song_meta_cache[vid] = dict(meta)
    except (requests.RequestException, ValueError):
        pass
    return meta
_DURATION_RE = re.compile(r"^\d{1,2}:\d{2}(:\d{2})?$")


def _extract_ytm_duration(item: dict) -> str:
    for col in item.get("fixedColumns") or []:
        text_obj = (col.get("musicResponsiveListItemFixedColumnRenderer") or {}).get("text") or {}
        candidate = (text_obj.get("simpleText") or _join_runs(text_obj.get("runs"))).strip()
        if _DURATION_RE.match(candidate):
            return candidate

    for col in item.get("flexColumns") or []:
        text_obj = (col.get("musicResponsiveListItemFlexColumnRenderer") or {}).get("text") or {}
        raw = (text_obj.get("simpleText") or _join_runs(text_obj.get("runs"))).strip()
        for seg in reversed([s.strip() for s in re.split(r"[•·]", raw) if s.strip()]):
            if _DURATION_RE.match(seg):
                return seg

    lt = item.get("lengthText") or {}
    candidate = (lt.get("simpleText") or _join_runs(lt.get("runs"))).strip()
    if _DURATION_RE.match(candidate):
        return candidate

    return ""


def _fetch_duration_via_next(video_id: str) -> str:
    if not video_id or video_id.startswith(("zm_", "it_")):
        return ""
    try:
        resp = requests.post(
            "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
            json={
                "context": WEB_REMIX_CTX,
                "videoId": video_id,
                "playlistId": f"RDAMVM{video_id}",
                "isAudioOnly": True,
            },
            headers=YTM_HEADERS,
            timeout=5,
        )
        if resp.status_code != 200:
            return ""
        matched = ""
        for p in collect_by_key(resp.json(), "playlistPanelVideoRenderer"):
            if not isinstance(p, dict):
                continue
            pid = p.get("videoId") or ""
            lt = p.get("lengthText") or {}
            dur = (lt.get("simpleText") or _join_runs(lt.get("runs"))).strip()
            if pid and _DURATION_RE.match(dur):
                with _cache_lock:
                    prev = _song_meta_cache.get(pid) or {}
                    _song_meta_cache[pid] = {
                        **prev,
                        "durationSec": parse_duration_sec(dur),
                    }
                if pid == video_id:
                    matched = dur
        return matched
    except (requests.RequestException, ValueError):
        return ""

#boc tach chuyen du lieu tho sang diinh dang chuan
def _parse_ytm_responsive_item(item: dict) -> Optional[dict]:
    if not isinstance(item, dict):
        return None

    vid = (item.get("playlistItemData") or {}).get("videoId") or ""
    if not vid:
        for ep in collect_by_key(item, "watchEndpoint"):
            if isinstance(ep, dict) and ep.get("videoId"):
                vid = ep["videoId"]
                break
    if not vid:
        return None

    cols = item.get("flexColumns") or []
    if len(cols) < 2:
        return None

    col0_runs = (((cols[0].get("musicResponsiveListItemFlexColumnRenderer") or {}).get("text") or {}).get("runs"))
    col1_runs = (((cols[1].get("musicResponsiveListItemFlexColumnRenderer") or {}).get("text") or {}).get("runs"))
    title = _join_runs(col0_runs)
    if not title:
        return None

    artist_names = []
    for r in col1_runs or []:
        pt = (
            (((r.get("navigationEndpoint") or {}).get("browseEndpoint") or {})
             .get("browseEndpointContextSupportedConfigs") or {})
            .get("browseEndpointContextMusicConfig") or {}
        ).get("pageType")
        if pt == "MUSIC_PAGE_TYPE_ARTIST" and r.get("text"):
            artist_names.append(r["text"].strip())

    segments = [s.strip() for s in _join_runs(col1_runs).split(" • ") if s.strip()]
    duration = _extract_ytm_duration(item)
    dur_sec = parse_duration_sec(duration)
    if dur_sec <= 0:
        with _cache_lock:
            cached = _song_meta_cache.get(vid) or {}
            if cached.get("durationSec", 0) > 0:
                dur_sec = cached["durationSec"]
                duration = format_mmss(dur_sec)


    artist = ", ".join(artist_names)
    if not artist:
        for seg in segments:
            if not re.match(r"^(bài hát|song|video|đĩa đơn|single|album|ep)$", seg, re.I) and not re.match(
                r"^\d{1,2}:\d{2}(:\d{2})?$", seg
            ):
                artist = seg
                break
    artist = artist or "Nghệ sĩ"

    thumbs = (((item.get("thumbnail") or {}).get("musicThumbnailRenderer") or {}).get("thumbnail") or {}).get("thumbnails") or []
    raw_thumb = thumbs[-1].get("url", "") if thumbs and isinstance(thumbs[-1], dict) else ""

    song = {
        "videoId": vid,
        "title": title,
        "artist": artist,
        "duration": duration,
        "thumbnail": _upgrade_yt_thumb(raw_thumb, vid),
    }
    with _cache_lock:
        prev = _song_meta_cache.get(vid) or {}
        _song_meta_cache[vid] = {
            **prev,
            "title": title,
            "artist": artist,
            "durationSec": dur_sec if dur_sec > 0 else prev.get("durationSec", 0),
        }

    return song
#tu dong dong bo clientversion, visitordata va cau hinh client tu yt-dlp
def sync_ytm_runtime_config(force: bool = False):
    now = time.time()
    if not force and (now - _client_sync_state["ts"]) < CLIENT_SYNC_TTL:
        return

    with _cache_lock:
        if not force and (now - _client_sync_state["ts"]) < CLIENT_SYNC_TTL:
            return
        _client_sync_state["ts"] = now

    try:
        r_sw = requests.get("https://music.youtube.com/sw.js_data", headers=YTM_HEADERS, timeout=6)
        if r_sw.status_code == 200:
            m_ver = re.search(r'"(1\.\d{8}\.\d{2}\.\d{2})"', r_sw.text)
            m_vis = re.search(r'"(Cg[A-Za-z0-9_%-]{20,})"', r_sw.text)
            with _cache_lock:
                if m_ver:
                    WEB_REMIX_CTX["client"]["clientVersion"] = m_ver.group(1)
                if m_vis:
                    _client_sync_state["visitorData"] = unquote(m_vis.group(1))
    except Exception:
        pass

    try:
        r_py = requests.get(YTDLP_BASE_URL, timeout=8)
        if r_py.status_code == 200:
            parsed = []
            for m in re.finditer(r"'([a-z0-9_]+)'\s*:\s*\{([\s\S]*?)\n    \},", r_py.text):
                key, blk = m.group(1), m.group(2)
                if "'REQUIRE_JS_PLAYER': False" not in blk:
                    continue
                if "GVS_PO_TOKEN_POLICY" in blk and "required=True" in blk:
                    continue
                if "'REQUIRE_AUTH': True" in blk:
                    continue
                cname = re.search(r"'clientName'\s*:\s*'([^']+)'", blk)
                cver = re.search(r"'clientVersion'\s*:\s*'([^']+)'", blk)
                cid = re.search(r"'INNERTUBE_CONTEXT_CLIENT_NAME'\s*:\s*(\d+)", blk)
                if not (cname and cver and cid):
                    continue
                ua = re.search(r"'userAgent'\s*:\s*'([^']+)'", blk)
                client_dict = {"clientName": cname.group(1), "clientVersion": cver.group(1)}
                for field in ("deviceMake", "deviceModel", "osName", "osVersion"):
                    fm = re.search(rf"'{field}'\s*:\s*'([^']+)'", blk)
                    if fm:
                        client_dict[field] = fm.group(1)
                parsed.append(
                    {
                        "key": key,
                        "clientId": cid.group(1),
                        "userAgent": ua.group(1) if ua else YTM_HEADERS["User-Agent"],
                        "client": client_dict,
                    }
                )
            if parsed:
                order = {"ios_producer": 0, "visionos": 1}
                parsed.sort(key=lambda x: order.get(x["key"], 9))
                with _cache_lock:
                    _player_clients[:] = parsed[:4]
    except Exception:
        pass
#tim kiem bai hat ttren web
def yt_web_search_songs(query: str, limit: int = 18, exclude_id: str = "") -> List[dict]:
    resp = requests.post(
        "https://www.youtube.com/youtubei/v1/search?prettyPrint=false",
        json={
            "context": {
                "client": {
                    "clientName": "WEB",
                    "clientVersion": "2.20261130.01.00",
                    "hl": "vi",
                    "gl": "VN",
                }
            },
            "query": query.strip(),
        },
        headers={"User-Agent": YTM_HEADERS["User-Agent"], "Content-Type": "application/json"},
        timeout=8,
    )
    resp.raise_for_status()
    songs, seen = [], {exclude_id} if exclude_id else set()
    for vr in collect_by_key(resp.json(), "videoRenderer"):
        if not isinstance(vr, dict):
            continue
        vid = vr.get("videoId")
        if not vid or vid in seen:
            continue
        duration = (vr.get("lengthText") or {}).get("simpleText") or _join_runs((vr.get("lengthText") or {}).get("runs"))
        dur_sec = parse_duration_sec(duration)
        if not duration or dur_sec <= 45 or dur_sec > 900:
            continue
        raw_title = _join_runs((vr.get("title") or {}).get("runs"))
        if not raw_title:
            continue
        owner = _join_runs((vr.get("ownerText") or vr.get("longBylineText") or {}).get("runs"))
        artist = re.sub(r"\s*(-\s*Topic|Official|VEVO)$", "", owner or "", flags=re.I).strip() or "Nghệ sĩ"
        thumbs = (vr.get("thumbnail") or {}).get("thumbnails") or []
        raw_thumb = thumbs[-1].get("url", "") if thumbs else ""
        song = {
            "videoId": vid,
            "title": raw_title,
            "artist": artist,
            "duration": duration,
            "thumbnail": _upgrade_yt_thumb(raw_thumb, vid),
        }
        with _cache_lock:
            _song_meta_cache[vid] = {"title": raw_title, "artist": artist, "durationSec": dur_sec}
        seen.add(vid)
        songs.append(song)
        if len(songs) >= limit:
            break
    return songs
#tim kiem qua app youtube music
def ytm_search_songs(query: str, limit: int = 18) -> List[dict]:
    sync_ytm_runtime_config(False)
    songs, seen = [], set()
    try:
        resp = requests.post(
            "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
            json={"context": WEB_REMIX_CTX, "query": query.strip(), "params": YTM_SONGS_PARAMS},
            headers=YTM_HEADERS,
            timeout=7,
        )
        if resp.status_code == 200:
            for r in collect_by_key(resp.json(), "musicResponsiveListItemRenderer"):
                parsed = _parse_ytm_responsive_item(r)
                if parsed and parsed["videoId"] not in seen:
                    seen.add(parsed["videoId"])
                    songs.append(parsed)
                    if len(songs) >= limit:
                        break
    except Exception:
        pass

    if len(songs) < min(limit, 10):
        try:
            for item in yt_web_search_songs(f"{query.strip()} official audio", limit):
                if item["videoId"] not in seen:
                    seen.add(item["videoId"])
                    songs.append(item)
                    if len(songs) >= limit:
                        break
        except Exception:
            pass
    return songs
#lay dsach bai hat thinh hanh
def ytm_home_songs(limit: int = 20) -> List[dict]:
    songs, by_id = [], {}
    try:
        resp = requests.post(
            "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
            json={"context": WEB_REMIX_CTX, "browseId": "FEmusic_home"},
            headers=YTM_HEADERS,
            timeout=9,
        )
        if resp.status_code == 200:
            for r in collect_by_key(resp.json(), "musicResponsiveListItemRenderer"):
                parsed = _parse_ytm_responsive_item(r)
                if parsed and parsed["videoId"] not in by_id:
                    by_id[parsed["videoId"]] = parsed
                    songs.append(parsed)
    except Exception:
        pass

    need_more = len(songs) < limit
    has_missing = any(not s.get("duration") for s in songs[:limit])
    if need_more or has_missing:
        try:
            for item in ytm_search_songs("nhạc trẻ việt nam hot", limit):
                vid = item.get("videoId")
                if not vid:
                    continue
                existing = by_id.get(vid)
                if existing:
                    if not existing.get("duration") and item.get("duration"):
                        existing["duration"] = item["duration"]
                elif len(songs) < limit:
                    copy_item = dict(item)
                    by_id[vid] = copy_item
                    songs.append(copy_item)
        except Exception:
            pass

    result = songs[:limit]
    missing = [s for s in result if not s.get("duration")]
    if missing:
        def _fill(song: dict):
            vid = song["videoId"]
            with _cache_lock:
                sec = (_song_meta_cache.get(vid) or {}).get("durationSec", 0)
            if sec > 0:
                song["duration"] = format_mmss(sec)
                return
            dur = _fetch_duration_via_next(vid)
            if dur:
                song["duration"] = dur

        with ThreadPoolExecutor(max_workers=5) as ex:
            list(ex.map(_fill, missing))

    return result

#dsach bai hat goi y
def ytm_related_songs(video_id: str, limit: int = 14) -> List[dict]:
    resp = requests.post(
        "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
        json={
            "context": WEB_REMIX_CTX,
            "videoId": video_id,
            "playlistId": f"RDAMVM{video_id}",
            "isAudioOnly": True,
            "enablePersistentPlaylistPanel": True,
        },
        headers=YTM_HEADERS,
        timeout=9,
    )
    resp.raise_for_status()
    related, seen = [], {video_id}
    for p in collect_by_key(resp.json(), "playlistPanelVideoRenderer"):
        vid = p.get("videoId") if isinstance(p, dict) else None
        if not vid or vid in seen:
            continue
        title = _join_runs((p.get("title") or {}).get("runs"))
        if not title:
            continue
        artist = _join_runs((p.get("shortBylineText") or {}).get("runs")) or "Nghệ sĩ"
        lt = p.get("lengthText") or {}
        raw_dur = (lt.get("simpleText") or _join_runs(lt.get("runs"))).strip()
        if _DURATION_RE.match(raw_dur):
            duration = raw_dur
            with _cache_lock:
                prev = _song_meta_cache.get(vid) or {}
                _song_meta_cache[vid] = {**prev, "durationSec": parse_duration_sec(raw_dur)}
        else:
            with _cache_lock:
                sec = (_song_meta_cache.get(vid) or {}).get("durationSec", 0)
            duration = format_mmss(sec) if sec > 0 else ""

        thumbs = (p.get("thumbnail") or {}).get("thumbnails") or []
        raw_thumb = thumbs[-1].get("url", "") if thumbs else ""

        seen.add(vid)
        related.append(
            {
                "videoId": vid,
                "title": title,
                "artist": artist,
                "duration": duration,
                "thumbnail": _upgrade_yt_thumb(raw_thumb, vid),
            }
        )
        if len(related) >= limit:
            break
    return related

def _merge_player_clients(clients: List[dict]) -> List[dict]:
    merged = []
    seen = set()
    for entry in list(clients) + list(_DEFAULT_PLAYER_CLIENTS):
        client_obj = entry.get("client") or {}
        sig = (client_obj.get("clientName"), client_obj.get("clientVersion"))
        if sig in seen:
            continue
        seen.add(sig)
        merged.append(entry)
    return merged

def _try_extract_with_clients(video_id: str) -> Optional[dict]:
    with _cache_lock:
        clients = _merge_player_clients(_player_clients)
        vis = _client_sync_state.get("visitorData") or ""

    visitor_attempts = [vis, ""] if vis else [""]
    reasons = []

    for cur_vis in visitor_attempts:
        for entry in clients:
            cname = (entry.get("client") or {}).get("clientName") or entry.get("key") or "unknown"
            try:
                client_payload = {**entry["client"], "hl": "vi", "gl": "VN"}
                headers = {
                    "User-Agent": entry["userAgent"],
                    "Content-Type": "application/json",
                    "X-YouTube-Client-Name": str(entry["clientId"]),
                    "X-YouTube-Client-Version": entry["client"]["clientVersion"],
                }
                if cur_vis:
                    client_payload["visitorData"] = cur_vis
                    headers["X-Goog-Visitor-Id"] = cur_vis

                resp = requests.post(
                    "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
                    json={
                        "videoId": video_id,
                        "context": {"client": client_payload},
                        "contentCheckOk": True,
                        "racyCheckOk": True,
                    },
                    headers=headers,
                    timeout=7,
                )
                if resp.status_code != 200:
                    reasons.append(f"{cname}:http_{resp.status_code}")
                    continue
                data = resp.json()
                status_obj = data.get("playabilityStatus") or {}
                status = status_obj.get("status")
                if status != "OK":
                    short_reason = (status_obj.get("reason") or status or "NOT_OK").strip()[:60]
                    reasons.append(f"{cname}:{status}({short_reason})")
                    continue
                sd = data.get("streamingData") or {}
                formats = sd.get("adaptiveFormats") or []
                m4a_list = sorted(
                    [f for f in formats if "audio/mp4" in (f.get("mimeType") or "") and f.get("url")],
                    key=lambda x: int(x.get("bitrate") or 0),
                    reverse=True,
                )
                audio_list = sorted(
                    [f for f in formats if (f.get("mimeType") or "").startswith("audio/") and f.get("url")],
                    key=lambda x: int(x.get("bitrate") or 0),
                    reverse=True,
                )
                chosen = m4a_list[0] if m4a_list else (audio_list[0] if audio_list else None)
                hls_master = sd.get("hlsManifestUrl") or ""
                stream_url = (chosen.get("url") if chosen else "") or hls_master
                if not stream_url:
                    reasons.append(f"{cname}:no_url")
                    continue

                mime = (chosen.get("mimeType") or "") if chosen else ""
                ext = "webm" if "webm" in mime.lower() else "m4a"
                return {
                    "streamUrl": stream_url,
                    "hlsUrl": hls_master,
                    "downloadUrl": chosen["url"] if chosen else stream_url,
                    "userAgent": entry["userAgent"],
                    "durationSeconds": int((data.get("videoDetails") or {}).get("lengthSeconds") or 0),
                    "contentLength": int(chosen.get("contentLength") or 0) if chosen else 0,
                    "ext": ext,
                }
            except Exception as exc:
                reasons.append(f"{cname}:err({exc})")
                continue

    if reasons:
        print(f"[ytm_extract_stream] {video_id} failed: {' | '.join(reasons[:6])}")
    return None
def ytm_extract_stream(video_id: str) -> Optional[dict]:
    sync_ytm_runtime_config(False)
    return _try_extract_with_clients(video_id)
#khoi tao va uu phien session+cookie

#tao bo tham so va chu ky bao mat
def build_signed_zing_params(api_path: str, extra_params: Optional[dict] = None) -> dict:
    ctime = str(int(time.time()))
    sign_params = {"ctime": ctime, "version": ZING_VERSION}
    if extra_params:
        for key in ("id", "type", "page", "count"):
            if key in extra_params and extra_params[key] is not None:
                sign_params[key] = str(extra_params[key])

    raw = "".join(f"{k}={sign_params[k]}" for k in sorted(sign_params.keys()))
    h256 = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    sig = hmac.new(
        ZING_SECRET.encode("utf-8"),
        f"{api_path}{h256}".encode("utf-8"),
        hashlib.sha512,
    ).hexdigest()

    return {
        **(extra_params or {}),
        "ctime": ctime,
        "version": ZING_VERSION,
        "sig": sig,
        "apiKey": ZING_API_KEY,
    }

#chuan hoa
def normalize_zing_song(item: dict, require_free: bool = True) -> Optional[dict]:
    if not isinstance(item, dict):
        return None
    encode_id = (item.get("encodeId") or "").strip()
    if not encode_id:
        return None
    is_free = item.get("streamingStatus", 1) == 1
    if require_free and not is_free:
        return None

    vid = f"zm_{encode_id}"
    title = (item.get("title") or "").strip() or "Bài hát"
    artist = (item.get("artistsNames") or "").strip() or "Nghệ sĩ"
    dur_sec = int(item.get("duration") or 0)
    raw_thumb = item.get("thumbnailM") or item.get("thumbnail") or ""
    thumbnail = re.sub(r"w\d+_r1x1", "w600_r1x1", raw_thumb) if raw_thumb else ""

    with _cache_lock:
        _song_meta_cache[vid] = {
            "title": title,
            "artist": artist,
            "durationSec": dur_sec,
            "zingId": encode_id,
        }
    return {
        "videoId": vid,
        "title": title,
        "artist": artist,
        "duration": format_mmss(dur_sec) if dur_sec > 0 else "",
        "thumbnail": thumbnail,
    }
#lay dsach bai hat bang xep hang
def fetch_zing_chart(limit: int = 20) -> List[dict]:
    data = zing_get("/api/v2/page/get/chart-home")
    rt_items = ((data.get("data") or {}).get("RTChart") or {}).get("items") or []
    songs, seen = [], set()
    for item in rt_items:
        parsed = normalize_zing_song(item, require_free=True)
        if parsed and parsed["videoId"] not in seen:
            seen.add(parsed["videoId"])
            songs.append(parsed)
            if len(songs) >= limit:
                break
    return songs
#tim kiem theo tu khoA
def search_zing_songs(query: str, limit: int = 16) -> List[dict]:
    data = zing_get("/api/v2/search/multi", {"q": query})
    raw_songs = (data.get("data") or {}).get("songs") or []
    songs, seen = [], set()
    for item in raw_songs:
        parsed = normalize_zing_song(item, require_free=True)
        if parsed and parsed["videoId"] not in seen:
            seen.add(parsed["videoId"])
            songs.append(parsed)
            if len(songs) >= limit:
                break
    return songs