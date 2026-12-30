"""Keeps the tunnel to the Worker open as long as YouTube gives out sound here.

While it is closed, Cloudflare asks the other machine at home, if one is on.
"""

import os
import subprocess
import threading
import time

COMMAND = ["cloudflared", "tunnel", "--config", "/app/tunnel.yml", "--metrics", "127.0.0.1:20241", "--no-autoupdate", "run"]
# Seconds. YouTube blocks a home that asks too often, so there is no check without a reason.
TICK = 5
BROKEN = 60
BETWEEN = 30
TRUSTED = 10 * 60
CLOSED = 15 * 60
TRIES = 3


class Tunnel:
    """`works` asks YouTube for something that is always there."""

    def __init__(self, token, works, command=COMMAND, sleep=time.sleep):
        self.environment = {**os.environ, "TUNNEL_TOKEN": token}
        self.works = works
        self.command = command
        self.sleep = sleep
        self.failed = threading.Event()

    def doubt(self):
        """A video did not come. The reason may be the video, or this machine."""
        self.failed.set()

    def run(self):
        """Never ends."""
        while True:
            self.open_once()

    def open_once(self):
        cloudflared = subprocess.Popen(self.command, env=self.environment)
        try:
            is_fine = self.watch(cloudflared)
        finally:
            # Lets a sound that is on its way arrive first.
            cloudflared.terminate()
            cloudflared.wait()
        if is_fine:
            print("Đường hầm bị đứt, thử lại sau một phút")
            self.sleep(BROKEN)
            return
        print("Không lấy được tiếng từ YouTube, nên đóng đường hầm")
        while not self.works():
            self.sleep(CLOSED)
        print("YouTube chạy lại, nên mở đường hầm")

    def watch(self, cloudflared):
        """Returns False when YouTube fails here, and True when cloudflared stopped by itself."""
        trusted_until = 0
        while cloudflared.poll() is None:
            if not self.failed.wait(TICK):
                continue
            self.failed.clear()
            if time.monotonic() < trusted_until:
                continue
            if not self.is_working():
                return False
            trusted_until = time.monotonic() + TRUSTED
        return True

    def is_working(self):
        for attempt in range(TRIES):
            if attempt:
                self.sleep(BETWEEN)
            if self.works():
                return True
        return False
