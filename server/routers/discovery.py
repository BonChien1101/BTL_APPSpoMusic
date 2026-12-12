from fastapi import APIRouter, Query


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

from utils import FALLBACK_SONGS, normalize_text

router = APIRouter(tags=["Discovery"])


@router.get("/home")
def get_home():
    return FALLBACK_SONGS


@router.get("/moods")
def get_mood_songs(genre: str = Query("tat-ca")):
    return FALLBACK_SONGS


@router.get("/search")
def search_songs(q: str = Query("")):
    kw = normalize_text(q)
    if not kw:
        return []
    return [
        s
        for s in FALLBACK_SONGS
        if kw in normalize_text(s["title"]) or kw in normalize_text(s["artist"])
    ]


@router.get("/related/{video_id}")
def get_related(video_id: str):
    return [s for s in FALLBACK_SONGS if s["videoId"] != video_id]

