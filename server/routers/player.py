import re
from typing import List, Optional

from urllib.parse import quote
import requests
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from utils import (
    WEB_REMIX_CTX,
    YTM_HEADERS,
    clean_title,
    collect_by_key,
    get_cached_stream,
    lookup_song_meta,
    normalize_text,
    parse_duration_sec,
    set_cached_stream,
    yt_web_search_songs,
    ytm_extract_stream,
    ytm_search_songs,
    zing_get,
)

router = APIRouter(tags=["Player"])

def _find_matching_zing_id(title: str, artist: str, target_sec: int) -> str:
    base_title = clean_title(title)
    main_artist = (artist or "").split(",")[0].split("&")[0].strip()
    query = f"{base_title} {main_artist}".strip()
    if not query:
        return ""

    req_title = normalize_text(base_title)
    req_artist = normalize_text(main_artist).replace(" ", "")

    try:
        candidates = ((zing_get("/api/v2/search/multi", {"q": query}).get("data")) or {}).get("songs") or []
    except Exception:
        return ""

    best_id, best_score = "", -1
    for item in candidates:
        if not isinstance(item, dict) or not item.get("encodeId"):
            continue
        c_title = normalize_text(clean_title(item.get("title") or ""))
        c_artist = normalize_text(item.get("artistsNames") or "").replace(" ", "")
        c_dur = int(item.get("duration") or 0)
        if not c_title or c_title != req_title:
            continue
        if req_artist and c_artist and req_artist not in c_artist and c_artist not in req_artist:
            continue
        if target_sec > 0 and c_dur > 0 and abs(c_dur - target_sec) > 25:
            continue
        score = 100 + (30 if item.get("streamingStatus", 1) == 1 else 0)
        if score > best_score:
            best_score = score
            best_id = item["encodeId"]

    return best_id

def _get_zing_lyrics(zing_id: str) -> dict:
    if not zing_id:
        return {"syncedLyrics": "", "plainLyrics": ""}
    try:
        data = (zing_get("/api/v2/lyric/get/lyric", {"id": zing_id}).get("data")) or {}
        lrc_file = data.get("file")
        if isinstance(lrc_file, str) and lrc_file.startswith("http"):
            resp = requests.get(lrc_file, timeout=7)
            if resp.status_code == 200 and resp.text.strip():
                lrc_text = resp.content.decode("utf-8", errors="replace").strip()
                plain_lines = []
                for row in lrc_text.splitlines():
                    cleaned = re.sub(r"\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]", "", row).strip()
                    if cleaned and not re.match(r"^\[(ar|ti|al|by|offset|length):", row, re.I):
                        plain_lines.append(cleaned)
                return {"syncedLyrics": lrc_text, "plainLyrics": "\n".join(plain_lines)}

        sentences = data.get("sentences")
        if isinstance(sentences, list) and sentences:
            lrc_lines, plain_lines = [], []
            for s in sentences:
                words = s.get("words") if isinstance(s, dict) else None
                if not words:
                    continue
                ms = int(words[0].get("startTime") or 0)
                text = " ".join((w.get("data") or "").strip() for w in words if w.get("data")).strip()
                if not text:
                    continue
                mins, secs, cs = (ms // 1000) // 60, (ms // 1000) % 60, (ms % 1000) // 10
                lrc_lines.append(f"[{mins:02d}:{secs:02d}.{cs:02d}] {text}")
                plain_lines.append(text)
            if lrc_lines:
                return {"syncedLyrics": "\n".join(lrc_lines), "plainLyrics": "\n".join(plain_lines)}
    except Exception:
        pass
    return {"syncedLyrics": "", "plainLyrics": ""}

def _get_ytm_lyrics(video_id: str) -> dict:
    if not video_id or video_id.startswith(("zm_", "it_")):
        return {"syncedLyrics": "", "plainLyrics": ""}
    try:
        rn = requests.post(
            "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
            json={"context": WEB_REMIX_CTX, "videoId": video_id, "isAudioOnly": True},
            headers=YTM_HEADERS,
            timeout=7,
        )
        if rn.status_code != 200:
            return {"syncedLyrics": "", "plainLyrics": ""}
        browse_ids = [
            b for b in collect_by_key(rn.json(), "browseId") if isinstance(b, str) and b.startswith("MPLYt")
        ]
        if not browse_ids:
            return {"syncedLyrics": "", "plainLyrics": ""}

        rb = requests.post(
            "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
            json={"context": WEB_REMIX_CTX, "browseId": browse_ids[0]},
            headers=YTM_HEADERS,
            timeout=7,
        )
        if rb.status_code != 200:
            return {"syncedLyrics": "", "plainLyrics": ""}
        body = rb.json()

        timed = collect_by_key(body, "timedLyricsData")
        if timed and isinstance(timed[0], list):
            lrc_lines, plain_lines = [], []
            for row in timed[0]:
                text = (row.get("lyricLine") or "").strip()
                ms = int(((row.get("cueRange") or {}).get("startTimeMilliseconds")) or 0)
                mins, secs, cs = (ms // 60000), (ms % 60000) // 1000, (ms % 1000) // 10
                lrc_lines.append(f"[{mins:02d}:{secs:02d}.{cs:02d}] {text}")
                if text:
                    plain_lines.append(text)
            if lrc_lines:
                return {"syncedLyrics": "\n".join(lrc_lines), "plainLyrics": "\n".join(plain_lines)}

        for desc in collect_by_key(body, "description"):
            runs = desc.get("runs") if isinstance(desc, dict) else None
            if isinstance(runs, list):
                txt = "".join(r.get("text", "") for r in runs if isinstance(r, dict)).strip()
                if len(txt) > 30:
                    return {"syncedLyrics": "", "plainLyrics": txt}
    except Exception:
        pass
    return {"syncedLyrics": "", "plainLyrics": ""}

def _score_lrclib(record: dict, title_norms: List[str], artist_norm: str, target_sec: int) -> int:
    rec_title = normalize_text(record.get("trackName") or "")
    rec_artist = normalize_text(record.get("artistName") or "")
    if not rec_title:
        return -1

    title_score = 0
    for t_norm in title_norms:
        if rec_title == t_norm:
            title_score = max(title_score, 100)
        elif t_norm and (t_norm in rec_title or rec_title in t_norm):
            title_score = max(title_score, 72)
    if title_score == 0:
        return -1

    if artist_norm:
        a_compact = artist_norm.replace(" ", "")
        r_compact = rec_artist.replace(" ", "")
        if not r_compact or (a_compact not in r_compact and r_compact not in a_compact):
            return -1

    rec_sec = int(round(float(record.get("duration") or 0)))
    diff = abs(rec_sec - target_sec) if (rec_sec > 0 and target_sec > 0) else 5
    if target_sec > 0 and rec_sec > 0 and diff > 14:
        return -1

    return title_score + (50 if record.get("syncedLyrics") else 0) - diff

@router.get("/stream/{video_id}")
def get_stream(video_id: str, force_refresh: bool = False):
    vid = video_id.strip()
    if not vid:
        raise HTTPException(status_code=400, detail="Thiếu video_id")

    if not force_refresh:
        cached = get_cached_stream(vid)
        if cached:
            return cached

    yt_id = vid
    meta = lookup_song_meta(vid)
    if vid.startswith(("zm_", "it_")):
        q = f"{clean_title(meta.get('title', ''))} {meta.get('artist', '')}".strip()
        if q:
            try:
                found = ytm_search_songs(q, 3)
                if found:
                    yt_id = found[0]["videoId"]
            except Exception:
                pass

    if not yt_id.startswith(("zm_", "it_")):
        stream_data = ytm_extract_stream(yt_id)
        if stream_data and stream_data.get("streamUrl"):
            result = {"videoId": vid, **stream_data}
            set_cached_stream(vid, result)
            return result

    zing_id = meta.get("zingId") or (vid[3:] if vid.startswith("zm_") else "")
    if not zing_id and meta.get("title"):
        zing_id = _find_matching_zing_id(meta["title"], meta.get("artist", ""), meta.get("durationSec", 0))

    if zing_id:
        try:
            z_data = (zing_get("/api/v2/song/get/streaming", {"id": zing_id}).get("data")) or {}
            url_128 = z_data.get("128") or ""
            if isinstance(url_128, str) and url_128.startswith("http"):
                result = {
                    "videoId": vid,
                    "streamUrl": url_128,
                    "durationSeconds": int(meta.get("durationSec") or 0),
                    "contentLength": 0,
                    "ext": "mp3",
                }
                set_cached_stream(vid, result)
                return result
        except Exception:
            pass

    raise HTTPException(status_code=404, detail="Không tìm thấy luồng phát chính thức cho bài hát này")

@router.get("/resolve-yt")
def resolve_youtube_track(q: str = Query(...), exclude: str = Query("")):
    keyword = q.strip()
    if not keyword:
        raise HTTPException(status_code=400, detail="Thiếu từ khóa")
    try:
        items = yt_web_search_songs(f"{keyword} audio", limit=5, exclude_id=exclude.strip())
        if items:
            return {"videoId": items[0]["videoId"], "song": items[0]}
    except Exception:
        pass
    try:
        items = ytm_search_songs(keyword, 5)
        for it in items:
            vid = it.get("videoId") or ""
            if vid and vid != exclude.strip() and not vid.startswith(("zm_", "it_")):
                return {"videoId": vid, "song": it}
    except Exception:
        pass
    raise HTTPException(status_code=404, detail="Không tìm thấy mã bài hát tương ứng")

@router.get("/audio/{video_id}")
def proxy_audio_stream(
    video_id: str,
    request: Request,
    download: int = Query(0),
    name: str = Query(""),
):
    info = get_stream(video_id)
    client_range = (request.headers.get("range") or "").strip()

    def _open_upstream(stream_info: dict):
        target_url = stream_info.get("downloadUrl") or stream_info["streamUrl"]
        total_len = int(stream_info.get("contentLength") or 0)
        up_headers = {
            "User-Agent": stream_info.get("userAgent") or (
                "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) "
                "AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"
            )
        }

        if client_range.startswith("bytes="):
            m = re.match(r"^bytes=(\d+)-(\d*)$", client_range)
            if m and not m.group(2) and total_len > 0 and "googlevideo.com" in target_url:
                start_b = int(m.group(1))
                if start_b < total_len:
                    up_headers["Range"] = f"bytes={start_b}-{total_len - 1}"
                else:
                    up_headers["Range"] = client_range
            else:
                up_headers["Range"] = client_range
        elif total_len > 0 and "googlevideo.com" in target_url:
            up_headers["Range"] = f"bytes=0-{total_len - 1}"

        return requests.get(target_url, headers=up_headers, stream=True, timeout=(8, 30))

    upstream = _open_upstream(info)
    if upstream.status_code in (401, 403, 410):
        upstream.close()
        info = get_stream(video_id, force_refresh=True)
        upstream = _open_upstream(info)

    if upstream.status_code >= 400:
        status = upstream.status_code
        upstream.close()
        raise HTTPException(status_code=502, detail=f"Không thể kết nối luồng âm thanh (HTTP {status})")

    ext = info.get("ext") or "m4a"
    fallback_mime = "audio/mpeg" if ext == "mp3" else ("audio/webm" if ext == "webm" else "audio/mp4")
    media_type = upstream.headers.get("Content-Type") or fallback_mime
    if "octet-stream" in media_type:
        media_type = fallback_mime

    resp_headers = {
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
    }
    if upstream.headers.get("Content-Length"):
        resp_headers["Content-Length"] = upstream.headers["Content-Length"]
    if client_range and upstream.headers.get("Content-Range"):
        resp_headers["Content-Range"] = upstream.headers["Content-Range"]

    if download:
        clean_name = re.sub(r'[\\/:*?"<>|]+', "", (name or video_id).strip()) or video_id
        encoded_name = quote(f"{clean_name}.{ext}")
        resp_headers["Content-Disposition"] = f"attachment; filename=\"spomusic.{ext}\"; filename*=UTF-8''{encoded_name}"

    out_status = 206 if (client_range and upstream.status_code == 206) else 200

    def _iter_chunks():
        try:
            for chunk in upstream.iter_content(chunk_size=65536):
                if chunk:
                    yield chunk
        finally:
            upstream.close()

    return StreamingResponse(_iter_chunks(), status_code=out_status, media_type=media_type, headers=resp_headers)

@router.get("/lyrics")
def get_lyrics(
    track_name: str = Query(...),
    artist_name: str = Query(""),
    video_id: str = Query(""),
    duration: str = Query(""),
):
    clean_vid = video_id.strip()
    target_sec = parse_duration_sec(duration)

    yt_lyrics = _get_ytm_lyrics(clean_vid)
    if yt_lyrics.get("syncedLyrics"):
        return yt_lyrics

    zing_id = clean_vid[3:] if clean_vid.startswith("zm_") else _find_matching_zing_id(track_name, artist_name, target_sec)
    z_lyrics = _get_zing_lyrics(zing_id) if zing_id else {"syncedLyrics": "", "plainLyrics": ""}
    if z_lyrics.get("syncedLyrics"):
        return z_lyrics

    base_title = clean_title(track_name)
    main_artist = clean_title(artist_name.split(",")[0] if artist_name else "")
    title_norms = [normalize_text(base_title)]
    artist_norm = normalize_text(main_artist)

    best_item: Optional[dict] = None
    best_score = -1
    for params in (
        {"track_name": base_title, "artist_name": main_artist},
        {"q": f"{base_title} {main_artist}".strip()},
    ):
        try:
            resp = requests.get(
                "https://lrclib.net/api/search",
                params=params,
                headers={"User-Agent": "SpoMusic/1.2"},
                timeout=8,
            )
            if resp.status_code != 200:
                continue
            for item in resp.json() or []:
                if isinstance(item, dict):
                    sc = _score_lrclib(item, title_norms, artist_norm, target_sec)
                    if sc > best_score:
                        best_score, best_item = sc, item
        except Exception:
            continue

    if best_item and best_score >= 65:
        return {
            "syncedLyrics": best_item.get("syncedLyrics") or "",
            "plainLyrics": (
                best_item.get("plainLyrics")
                or yt_lyrics.get("plainLyrics")
                or z_lyrics.get("plainLyrics")
                or ""
            ),
        }

    return z_lyrics if z_lyrics.get("plainLyrics") else yt_lyrics

@router.get("/translate")
def translate_text(text: str = Query(...)):
    content = text.strip()
    if not content:
        return {"translatedText": ""}

    try:
        resp = requests.get(
            "https://translate.googleapis.com/translate_a/single",
            params={"client": "gtx", "sl": "auto", "tl": "vi", "dt": "t", "q": content},
            timeout=10,
        )
        resp.raise_for_status()
        data = resp.json()
        chunks = [
            str(seg[0])
            for seg in (data[0] if isinstance(data, list) and data and isinstance(data[0], list) else [])
            if isinstance(seg, list) and seg and seg[0]
        ]
        return {"translatedText": "".join(chunks)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi dịch văn bản: {exc}")
