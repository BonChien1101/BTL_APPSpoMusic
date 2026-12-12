import re
import unicodedata
import threading

from typing import Optional,Dict,List
from urllib.parse import unquote, urlencode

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

