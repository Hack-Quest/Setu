# 1. Build the React app
FROM node:22-slim AS web
WORKDIR /web
COPY frontend-react/package.json frontend-react/package-lock.json ./
RUN npm ci
COPY frontend-react/ ./
# "/" = call the API on the same address that served the page
RUN VITE_API_BASE_URL=/ npm run build

# 2. The backend, which also serves the built app
FROM python:3.11-slim
WORKDIR /app

# PYTHONPATH finds the app's folders; PYTHONUNBUFFERED shows logs as they happen
ENV PYTHONPATH=/app \
    PYTHONUNBUFFERED=1

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Only what the running app needs
COPY ai_processing/ ./ai_processing/
COPY backend/ ./backend/
COPY database/ ./database/
COPY notifications/ ./notifications/
COPY --from=web /web/dist ./frontend-react/dist

# Don't run as root
RUN useradd --system --no-create-home setu
USER setu

EXPOSE 8080

# Hosts such as Render choose the port through $PORT
CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
