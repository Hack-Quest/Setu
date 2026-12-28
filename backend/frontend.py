"""Serves the React app from the same address as the API.

It must be built first (frontend-react/dist). Without a build only the API runs.
"""
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

# Pages whose address is also an API route. Browsers get the page, code gets JSON.
SHARED_PATHS = {"/", "/dashboard"}


def _wants_page(accept: str) -> bool:
    return "text/html" in accept


class ReactApp(StaticFiles):
    """Built files, plus index.html for page addresses that only React knows."""

    async def get_response(self, path, scope):
        response = await self._find(path, scope)
        if response.headers.get("content-type", "").startswith("text/html"):
            response.headers["Cache-Control"] = "no-cache"
        return response

    async def _find(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as error:
            accept = dict(scope["headers"]).get(b"accept", b"").decode("latin-1")
            if error.status_code != 404 or not _wants_page(accept):
                raise
            return await super().get_response("index.html", scope)


def mount_frontend(app: FastAPI, react_dir: str = None):
    """Call this after all API routes are added: the mount catches everything else."""
    react = Path(react_dir or os.getenv("REACT_DIST", "frontend-react/dist"))
    index = react / "index.html"

    if not index.is_file():
        print(f"WARNING: no web pages, {index} is missing. Build the React app "
              "(see LOCAL_SETUP.md).", flush=True)
        return

    @app.middleware("http")
    async def shared_pages(request: Request, call_next):
        if (request.method == "GET" and request.url.path in SHARED_PATHS
                and _wants_page(request.headers.get("accept", ""))):
            return FileResponse(index, headers={"Cache-Control": "no-cache"})
        return await call_next(request)

    app.mount("/", ReactApp(directory=react, html=True), name="static")
