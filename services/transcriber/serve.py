"""Takes a song as WAV, answers later with what was heard in it. Keeps the sound only until then, and writes no file.

    POST /jobs       <- WAV, -> 201 {"id"}
    GET  /jobs/<id>  -> 200 Transcription, 202 while it is not finished, 422 {"error"}
"""

import base64
import hmac
import io
import json
import os
import queue
import re
import secrets
import sys
import threading
import time
import traceback
import wave
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8789
RATE = 44100
# The page takes at most 15 minutes. One second more, because players round differently.
LONGEST = 15 * 60 + 1
HEADERS = 1 << 16
# Every waiting song fills up to 80 MB of memory.
WAITING = 3
# A phone that was asleep still finds its result.
KEPT = 20


class Jobs:
    """Hears one song after the other, because one alone takes all the memory and the whole CPU."""

    def __init__(self, hear):
        self.hear = hear
        self.waiting = queue.Queue(WAITING)
        self.lock = threading.Lock()
        # Status and body by id, the oldest first.
        self.answers = OrderedDict()
        self.secret = secrets.token_bytes(32)

    def add(self, frames):
        """The same song has the same id, so nobody waits for it twice. Raises queue.Full."""
        # The secret keeps others from finding out what was played here.
        job = base64.urlsafe_b64encode(hmac.digest(self.secret, frames, "sha256")[:16]).decode().rstrip("=")
        with self.lock:
            if self.answers.get(job, (422,))[0] != 422:
                self.answers.move_to_end(job)
            else:
                self.waiting.put_nowait((job, frames))
                self.answers[job] = (202, {})
        return job

    def keep(self, job, status, body):
        with self.lock:
            self.answers[job] = (status, body)
            while len(self.answers) > KEPT:
                self.answers.popitem(last=False)

    def answer(self, job):
        with self.lock:
            return self.answers.get(job)

    def work(self):
        """Never ends."""
        while True:
            job, frames = self.waiting.get()
            start = time.monotonic()
            try:
                self.keep(job, 200, self.hear(frames))
                print(f"{len(frames) / 2 / RATE:.0f} s of music, heard in {time.monotonic() - start:.0f} s")
            except Exception:
                traceback.print_exc()
                self.keep(job, 422, {"error": "engine"})
            # Otherwise the sound would stay until the next song.
            del frames


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, key, hear):
        super().__init__(address, Handler)
        self.key = key
        self.jobs = Jobs(hear)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 60

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        if not self.has_key():
            return self.refuse(401, "key")
        if self.path != "/jobs":
            return self.refuse(404, "path")
        if length > LONGEST * RATE * 2 + HEADERS:
            return self.refuse(413, "too-long")
        frames = frames_of(self.rfile.read(length))
        if frames is None:
            return self.answer(400, {"error": "wav"})
        try:
            self.answer(201, {"id": self.server.jobs.add(frames)})
        except queue.Full:
            self.answer(503, {"error": "busy"})

    def do_GET(self):
        path = re.fullmatch(r"/jobs/([\w-]{22})", self.path)
        if not self.has_key():
            return self.refuse(401, "key")
        self.answer(*(path and self.server.jobs.answer(path[1]) or (404, {"error": "path"})))

    def has_key(self):
        given = self.headers.get("Authorization", "")
        return hmac.compare_digest(given.encode(), f"Bearer {self.server.key}".encode())

    def refuse(self, status, code):
        """Does not read what is still coming, so the connection ends."""
        self.close_connection = True
        self.answer(status, {"error": code})

    def answer(self, status, body):
        body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        """Who listens to what stays private."""


def frames_of(body):
    """The sound inside a WAV file, or None when it is not what the page sends."""
    try:
        with wave.open(io.BytesIO(body)) as file:
            if (file.getnchannels(), file.getsampwidth(), file.getframerate()) != (1, 2, RATE):
                return None
            return file.readframes(file.getnframes()) or None
    except (wave.Error, EOFError):
        return None


def main():
    key = os.environ["TRANSCRIBER_KEY"]
    if len(key) < 32:
        sys.exit("TRANSCRIBER_KEY phải dài ít nhất 32 ký tự")
    models = Path("/models")
    if not all((models / name / "model.safetensors").exists() for name in ["SheetSage2", "MERT-v2-FullSong"]):
        sys.exit("Chưa có model. Chạy: python3 services/transcriber/models.py")
    print("Đang nạp AI, khoảng 20 giây…")
    from engine import Engine

    server = Server(("0.0.0.0", PORT), key, Engine(models).hear)
    # The thread that loaded the models has to use them. In another one PyTorch starts a second team of threads, the two
    # get in each other's way, and a song takes half as long again.
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print("Sẵn sàng nghe nhạc")
    server.jobs.work()


if __name__ == "__main__":
    main()
