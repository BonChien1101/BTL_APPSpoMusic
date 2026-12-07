from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["Library & Account"])


class AuthPayload(BaseModel):
    username: str
    password: str
    fullName: str = ""


@router.post("/auth/register")
def auth_register(body: AuthPayload):
    return {
        "user": {"username": body.username, "fullName": body.fullName or body.username, "token": "dev-token"},
        "favorites": [],
        "playlists": [],
    }


@router.post("/auth/login")
def auth_login(body: AuthPayload):
    return {
        "user": {"username": body.username, "fullName": body.username, "token": "dev-token"},
        "favorites": [],
        "playlists": [],
    }

