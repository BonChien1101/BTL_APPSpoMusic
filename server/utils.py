import re
import unicodedata
from typing import Optional

# Danh sách bài hát mẫu ban đầu phục vụ dựng khung giao diện
FALLBACK_SONGS = [
    {
        "videoId": "abPmZCZZrFA",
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


def format_mmss(seconds: Optional[int]) -> str:
    if not seconds or seconds <= 0:
        return "0:00"
    return f"{int(seconds) // 60}:{int(seconds) % 60:02d}"


def normalize_text(text: str) -> str:
    if not text:
        return ""
    lowered = text.lower().replace("đ", "d")
    no_accents = "".join(
        ch for ch in unicodedata.normalize("NFD", lowered) if unicodedata.category(ch) != "Mn"
    )
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", no_accents)).strip()

