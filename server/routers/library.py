import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import uuid
from typing import Dict, List, Optional

import requests
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

router = APIRouter(tags=["Library & Account"])

_user_store_cache: Dict[str, dict] = {}
_user_lock = threading.Lock()

class RegisterPayload(BaseModel):
    fullName: str = ""
    username: str
    password: str
    favorites: List[dict] = []
    playlists: List[dict] = []

class LoginPayload(BaseModel):
    username: str
    password: str

class SyncPayload(BaseModel):
    username: str
    token: str
    fullName: Optional[str] = None
    favorites: Optional[List[dict]] = None
    playlists: Optional[List[dict]] = None

def _cloud_user_key(username: str) -> str:
    digest = hmac.new(b"spomusic-cloud-acct-v1", username.encode("utf-8"), hashlib.sha256).digest()
    return str(uuid.UUID(bytes=digest[:16]))

def _hash_password(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()

def _make_auth_token(username: str, pw_hash: str) -> str:
    return hmac.new(pw_hash.encode("utf-8"), f"session:{username}".encode("utf-8"), hashlib.sha256).hexdigest()

def _sanitize_song_list(songs: List[dict], max_len: int = 500) -> List[dict]:
    cleaned = []
    seen = set()
    for s in (songs or [])[:max_len]:
        if not isinstance(s, dict) or not s.get("videoId"):
            continue
        vid = str(s["videoId"]).strip()
        if not vid or vid in seen:
            continue
        seen.add(vid)
        thumb = s.get("remoteThumbnail") or s.get("thumbnail") or ""
        if isinstance(thumb, str) and thumb.startswith("file:"):
            thumb = f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
        cleaned.append(
            {
                "videoId": vid,
                "title": s.get("title") or "Bài hát",
                "artist": s.get("artist") or "Nghệ sĩ",
                "duration": s.get("duration") or "3:45",
                "thumbnail": thumb,
            }
        )
    return cleaned

def _sanitize_playlists(playlists: List[dict]) -> List[dict]:
    cleaned = []
    for pl in (playlists or [])[:100]:
        if not isinstance(pl, dict) or not pl.get("id"):
            continue
        cleaned.append(
            {
                "id": str(pl["id"]),
                "name": str(pl.get("name") or "Playlist").strip() or "Playlist",
                "createdAt": pl.get("createdAt") or "",
                "songs": _sanitize_song_list(pl.get("songs") or [], 300),
            }
        )
    return cleaned

def _load_user_doc(username: str) -> Optional[dict]:
    with _user_lock:
        if username in _user_store_cache:
            return dict(_user_store_cache[username])

    url = f"https://textdb.dev/api/data/{_cloud_user_key(username)}"
    try:
        resp = requests.get(url, timeout=8)
        if resp.status_code == 200 and resp.text.strip():
            doc = json.loads(resp.text)
            if isinstance(doc, dict) and doc.get("username") == username:
                with _user_lock:
                    _user_store_cache[username] = doc
                return dict(doc)
    except Exception:
        pass
    return None

def _save_user_doc(username: str, doc: dict):
    with _user_lock:
        _user_store_cache[username] = dict(doc)

    url = f"https://textdb.dev/api/data/{_cloud_user_key(username)}"
    resp = requests.post(
        url,
        data=json.dumps(doc),
        headers={"Content-Type": "text/plain"},
        timeout=10,
    )
    resp.raise_for_status()

def _format_auth_response(doc: dict) -> dict:
    token = _make_auth_token(doc["username"], doc["pwHash"])
    return {
        "user": {
            "username": doc["username"],
            "fullName": doc.get("fullName") or doc["username"],
            "createdAt": doc.get("createdAt") or "",
            "token": token,
        },
        "favorites": doc.get("favorites") if isinstance(doc.get("favorites"), list) else [],
        "playlists": doc.get("playlists") if isinstance(doc.get("playlists"), list) else [],
    }

@router.post("/auth/register")
def auth_register(body: RegisterPayload):
    clean_user = (body.username or "").strip().lower()
    clean_pass = (body.password or "").strip()
    clean_name = (body.fullName or "").strip() or clean_user

    if len(clean_user) < 3 or not re.match(r"^[a-z0-9_.-]+$", clean_user):
        raise HTTPException(
            status_code=400,
            detail="Tên đăng nhập tối thiểu 3 ký tự (chữ thường, số, dấu gạch dưới).",
        )
    if len(clean_pass) < 4:
        raise HTTPException(status_code=400, detail="Mật khẩu phải từ 4 ký tự trở lên.")

    existing = _load_user_doc(clean_user)
    if existing:
        check_hash = _hash_password(clean_pass, existing.get("salt") or "")
        if hmac.compare_digest(check_hash, existing.get("pwHash") or ""):
            if body.favorites and not existing.get("favorites"):
                existing["favorites"] = _sanitize_song_list(body.favorites)
            if body.playlists and not existing.get("playlists"):
                existing["playlists"] = _sanitize_playlists(body.playlists)
            _save_user_doc(clean_user, existing)
            return _format_auth_response(existing)
        raise HTTPException(status_code=400, detail="Tên đăng nhập đã tồn tại.")

    salt = secrets.token_hex(16)
    pw_hash = _hash_password(clean_pass, salt)
    doc = {
        "username": clean_user,
        "fullName": clean_name,
        "salt": salt,
        "pwHash": pw_hash,
        "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "favorites": _sanitize_song_list(body.favorites),
        "playlists": _sanitize_playlists(body.playlists),
    }
    try:
        _save_user_doc(clean_user, doc)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Không thể lưu tài khoản: {exc}")

    return _format_auth_response(doc)

@router.post("/auth/login")
def auth_login(body: LoginPayload):
    clean_user = (body.username or "").strip().lower()
    clean_pass = (body.password or "").strip()
    if not clean_user or not clean_pass:
        raise HTTPException(status_code=400, detail="Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.")

    doc = _load_user_doc(clean_user)
    if not doc:
        raise HTTPException(status_code=401, detail="Tên đăng nhập hoặc mật khẩu không đúng.")

    check_hash = _hash_password(clean_pass, doc.get("salt") or "")
    if not hmac.compare_digest(check_hash, doc.get("pwHash") or ""):
        raise HTTPException(status_code=401, detail="Tên đăng nhập hoặc mật khẩu không đúng.")

    return _format_auth_response(doc)

@router.get("/user/sync")
def get_user_sync(username: str = Query(...), token: str = Query(...)):
    clean_user = (username or "").strip().lower()
    doc = _load_user_doc(clean_user)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")

    expected = _make_auth_token(clean_user, doc.get("pwHash") or "")
    if not hmac.compare_digest(expected, token or ""):
        raise HTTPException(status_code=401, detail="Phiên đăng nhập không hợp lệ.")

    return _format_auth_response(doc)

@router.put("/user/sync")
def put_user_sync(body: SyncPayload):
    clean_user = (body.username or "").strip().lower()
    doc = _load_user_doc(clean_user)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")

    expected = _make_auth_token(clean_user, doc.get("pwHash") or "")
    if not hmac.compare_digest(expected, body.token or ""):
        raise HTTPException(status_code=401, detail="Phiên đăng nhập không hợp lệ.")

    if body.fullName is not None and body.fullName.strip():
        doc["fullName"] = body.fullName.strip()
    if body.favorites is not None:
        doc["favorites"] = _sanitize_song_list(body.favorites)
    if body.playlists is not None:
        doc["playlists"] = _sanitize_playlists(body.playlists)

    try:
        _save_user_doc(clean_user, doc)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi đồng bộ dữ liệu: {exc}")

    return {"ok": True, **_format_auth_response(doc)}
