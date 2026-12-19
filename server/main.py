import os
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from routers.discovery import router as discovery_router
from routers.library import router as library_router
from routers.player import router as player_router

app = FastAPI(title="SpoMusic API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(discovery_router)
app.include_router(player_router)
app.include_router(library_router)


WEB_DIR = Path(__file__).resolve().parent / "web"

if (WEB_DIR / "_expo").is_dir():
    app.mount("/_expo", StaticFiles(directory=str(WEB_DIR / "_expo")), name="expo_static")
if (WEB_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(WEB_DIR / "assets")), name="expo_assets")


@app.get("/")
def health_check():
    return {"status": "ok", "service": "SpoMusic API", "version": "1.0.0","webApp": "/app"}


@app.get("/app", include_in_schema=False)
@app.get("/app/", include_in_schema=False)
def serve_web_app():
    index_file = WEB_DIR / "index.html"
    if not index_file.is_file():
        raise HTTPException(status_code=404, detail="Bản giao diện Web chưa được khởi tạo")
    return FileResponse(str(index_file), media_type="text/html")


@app.get("/manifest.json", include_in_schema=False)
def serve_pwa_manifest():
    target = WEB_DIR / "manifest.json"
    if not target.is_file():
        raise HTTPException(status_code=404)
    return FileResponse(str(target), media_type="application/manifest+json")


@app.get("/apple-touch-icon.png", include_in_schema=False)
@app.get("/icon.png", include_in_schema=False)
def serve_app_icon():
    target = WEB_DIR / "icon.png"
    if not target.is_file():
        raise HTTPException(status_code=404)
    return FileResponse(str(target), media_type="image/png")


@app.get("/favicon.ico", include_in_schema=False)
def serve_favicon():
    for candidate in (WEB_DIR / "favicon.ico", WEB_DIR / "icon.png"):
        if candidate.is_file():
            return FileResponse(str(candidate))
    raise HTTPException(status_code=404)

if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)

