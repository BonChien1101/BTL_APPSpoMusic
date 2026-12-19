from fastapi import APIRouter, Query
from typing import List
from utils import (
    FALLBACK_SONGS,
    MOOD_QUERIES,
    clean_title,
    fetch_zing_chart,
    get_cached_catalog,
    lookup_song_meta,
    normalize_text,
    search_zing_songs,
    set_cached_catalog,
    ytm_home_songs,
    ytm_related_songs,
    ytm_search_songs,
)

router = APIRouter(tags=["Discovery"])
#gop dsach nhac tu youmusic va zing
def _dedup_songs(primary: List[dict], secondary: List[dict], limit: int = 20) -> List[dict]:
    merged: List[dict] = []
    seen_ids = set()
    seen_sigs = set()

    for item in [*primary, *secondary]:
        vid = item.get("videoId")
        if not vid or vid in seen_ids:
            continue
        sig = (
            f"{normalize_text(clean_title(item.get('title', '')))}"
            f"|{normalize_text((item.get('artist') or '').split(',')[0]).replace(' ', '')}"
        )
        if sig in seen_sigs:
            continue
        seen_ids.add(vid)
        seen_sigs.add(sig)
        merged.append(item)
        if len(merged) >= limit:
            break
    return merged
#lay dsach nhac trang chu cache->youtubemusic->bu zing
@router.get("/home")
def get_home():
    cached = get_cached_catalog("home_feed")
    if cached:
        return cached

    ytm_items: List[dict] = []
    zing_items: List[dict] = []

    try:
        ytm_items = ytm_home_songs(20)
    except Exception:
        pass

    if len(ytm_items) < 16:
        try:
            zing_items = fetch_zing_chart(20)
        except Exception:
            pass

    merged = _dedup_songs(ytm_items, zing_items, 20)
    if merged:
        set_cached_catalog("home_feed", merged)
        return merged

    return FALLBACK_SONGS

#lay dsach nahc theo the loai
@router.get("/moods")
def get_mood_songs(genre: str = Query("tat-ca")):
    key = (genre or "tat-ca").strip().lower()
    if key == "tat-ca" or key not in MOOD_QUERIES:
        return get_home()

    cache_key = f"mood_{key}"
    cached = get_cached_catalog(cache_key)
    if cached:
        return cached

    query_str = MOOD_QUERIES[key]
    ytm_items: List[dict] = []
    zing_items: List[dict] = []

    try:
        ytm_items = ytm_search_songs(query_str, 18)
    except Exception:
        pass

    if len(ytm_items) < 14 and key != "us-uk":
        try:
            zing_items = search_zing_songs(query_str, 16)
        except Exception:
            pass

    merged = _dedup_songs(ytm_items, zing_items, 18)
    if merged:
        set_cached_catalog(cache_key, merged)
        return merged

    return FALLBACK_SONGS

#tim kiem
@router.get("/search")
def search_songs(q: str = Query("")):
    keyword = q.strip()
    if not keyword:
        return []

    ytm_results: List[dict] = []
    zing_results: List[dict] = []

    try:
        ytm_results = ytm_search_songs(keyword, 18)
    except Exception:
        pass

    if len(ytm_results) < 12:
        try:
            zing_results = search_zing_songs(keyword, 15)
        except Exception:
            pass

    return _dedup_songs(ytm_results, zing_results, 18)

#lay dsach bai hat goi y cho bai dang nghe
@router.get("/related/{video_id}")
def get_related(video_id: str):
    vid = video_id.strip()
    if not vid:
        return []

    yt_id = vid
    if vid.startswith(("zm_", "it_")):
        meta = lookup_song_meta(vid)
        q = f"{clean_title(meta.get('title', ''))} {meta.get('artist', '')}".strip()
        if q:
            try:
                found = ytm_search_songs(q, 3)
                if found:
                    yt_id = found[0]["videoId"]
            except Exception:
                pass

    if not yt_id.startswith(("zm_", "it_")):
        try:
            related = ytm_related_songs(yt_id, 14)
            if related:
                return [item for item in related if item.get("videoId") != vid]
        except Exception:
            pass

    meta = lookup_song_meta(vid)
    main_artist = (meta.get("artist") or "").split(",")[0].strip()
    if main_artist:
        try:
            return [s for s in search_zing_songs(main_artist, 12) if s.get("videoId") != vid]
        except Exception:
            pass

    return []

