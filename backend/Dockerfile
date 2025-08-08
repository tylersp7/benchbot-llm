# backend/Dockerfile
FROM python:3.11-slim

WORKDIR /app

# System deps for pandas, etc.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential libpq-dev && \
    rm -rf /var/lib/apt/lists/*

# Copy deps and install
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy app
COPY . .

# Fly passes PORT; default to 8000 locally
ENV PORT=8000
EXPOSE 8000

# Run uvicorn on the Fly-provided port
CMD ["sh", "-c", "uvicorn benchbot_api:app --host 0.0.0.0 --port ${PORT}"]

