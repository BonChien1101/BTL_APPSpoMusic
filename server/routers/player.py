from fastapi import APIRouter, Query

router = APIRouter(tags=["Player"])


@router.get("/stream/{video_id}")
def get_stream(video_id: str):
    return {"videoId": video_id, "streamUrl": "", "durationSeconds": 240, "ext": "m4a"}


@router.get("/lyrics")
def get_lyrics(track_name: str = Query(""), artist_name: str = Query("")):
    return {"syncedLyrics": "", "plainLyrics": f"Lời bài hát mẫu cho {track_name}"}


@router.get("/translate")
def translate_text(text: str = Query("")):
    return {"translatedText": text}

