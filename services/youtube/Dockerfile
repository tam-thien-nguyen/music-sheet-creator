# Runs on Intel and on Apple chips. yt-dlp needs Node to solve YouTube's puzzles. There is no ffmpeg, because the browser
# reads the sound itself.
FROM cloudflare/cloudflared:2026.12.2 AS cloudflared
FROM alpine:3.24
RUN apk add --no-cache python3 nodejs \
  && apk add --no-cache --virtual .install py3-pip \
  && pip install --no-cache-dir --break-system-packages "yt-dlp[default]==2026.12.12" \
  && apk del .install
# For the gate, see gate.sh.
RUN apk add --no-cache iptables iptables-legacy
# For the tunnel, see tunnel.py.
COPY --from=cloudflared /usr/local/bin/cloudflared /usr/local/bin/
WORKDIR /app
COPY gate.sh tunnel.yml checks.py youtube.py tunnel.py serve.py trial.py ./
USER 10001:10001
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
CMD ["python3", "serve.py"]
