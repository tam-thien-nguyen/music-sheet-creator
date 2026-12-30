# Runs on Intel and on Apple chips. yt-dlp needs Node to solve YouTube's puzzles. There is no ffmpeg, because the browser
# reads the sound itself.
FROM alpine:3.24
RUN apk add --no-cache python3 nodejs \
  && apk add --no-cache --virtual .install py3-pip \
  && pip install --no-cache-dir --break-system-packages "yt-dlp[default]==2026.12.12" \
  && apk del .install
# For the gate, see gate.sh.
RUN apk add --no-cache iptables iptables-legacy
WORKDIR /app
COPY gate.sh checks.py youtube.py serve.py trial.py ./
USER 10001:10001
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
CMD ["python3", "serve.py"]
