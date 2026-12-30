"""Answers GET /sound/<video> with the sound of a YouTube video. Keeps nothing."""

import hmac
import json
import os
import re
import shutil
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import quote

from checks import is_closed
from tunnel import Tunnel
from youtube import NoSound, download, works

PORT = 8788
TYPES = {".m4a": "audio/mp4", ".webm": "audio/webm"}
# Every download fills some of the memory that holds /tmp.
AT_ONCE = 2


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, key, doubt=lambda: None):
        """`doubt` hears of every video that did not come."""
        super().__init__(address, Handler)
        self.key = key
        self.doubt = doubt
        self.slots = threading.BoundedSemaphore(AT_ONCE)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 60

    def do_GET(self):
        given = self.headers.get("Authorization", "")
        if not hmac.compare_digest(given.encode(), f"Bearer {self.server.key}".encode()):
            return self.refuse(401, "key")
        # Only a code gets through, never an address, so nobody can point yt-dlp at another place.
        video = re.fullmatch(r"/sound/([A-Za-z0-9_-]{11})", self.path)
        if not video:
            return self.refuse(404, "path")
        with self.server.slots, tempfile.TemporaryDirectory() as folder:
            try:
                sound = download(video[1], folder)
            except NoSound as problem:
                print(f"{video[1]}: {problem}")
                if problem.code == "download":
                    self.server.doubt()
                return self.refuse(422, problem.code)
            self.send(sound)

    def send(self, sound):
        with open(sound.path, "rb") as file:
            self.send_response(200)
            self.send_header("Content-Type", TYPES.get(os.path.splitext(sound.path)[1], "application/octet-stream"))
            self.send_header("Content-Length", str(os.path.getsize(sound.path)))
            # Headers know only Latin letters.
            self.send_header("X-Title", quote(sound.title))
            self.end_headers()
            try:
                shutil.copyfileobj(file, self.wfile)
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                self.close_connection = True

    def refuse(self, status, code):
        body = json.dumps({"error": code}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        """Who listens to what stays private."""


def main():
    # yt-dlp runs code that comes from YouTube, so it does not find these in its environment.
    key = os.environ.pop("YOUTUBE_KEY")
    token = os.environ.pop("YOUTUBE_TUNNEL", "")
    if len(key) < 32:
        sys.exit("YOUTUBE_KEY phải dài ít nhất 32 ký tự")
    if not is_closed():
        sys.exit(1)
    tunnel = Tunnel(token, works) if token else None
    # Without LISTEN only cloudflared, in the same container, can ask.
    address = os.environ.get("LISTEN", "127.0.0.1"), PORT
    server = Server(address, key, tunnel.doubt) if tunnel else Server(address, key)
    print("Sẵn sàng nhận link YouTube")
    if tunnel:
        threading.Thread(target=tunnel.run, daemon=True).start()
    server.serve_forever()


if __name__ == "__main__":
    main()
