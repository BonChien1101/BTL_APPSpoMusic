import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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


@app.get("/")
def health_check():
    return {"status": "ok", "service": "SpoMusic API", "version": "1.0.0"}


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)

