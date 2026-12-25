"""
Objects used by both main.py and the routers. They live here so a router can
import them without importing main.py, which would be a circular import.
"""
from typing import List

from fastapi import WebSocket
from slowapi import Limiter
from slowapi.util import get_remote_address

# Counts requests per client IP address, held in memory
limiter = Limiter(key_func=get_remote_address)


class WebSocketManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast_json(self, data: dict):
        stale_connections = []
        for connection in self.active_connections:
            try:
                await connection.send_json(data)
            except Exception:
                stale_connections.append(connection)
        for stale in stale_connections:
            self.disconnect(stale)


manager = WebSocketManager()
