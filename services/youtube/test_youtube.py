import json
import subprocess
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch
from urllib.parse import unquote

import serve
import youtube

KEY = "k" * 32
VIDEO = "aqz-KE-bpKQ"


def yt_dlp(code=0, title="", error="", file=None):
    """Stands in for yt-dlp: ends with `code` and leaves `file` in the folder that was asked for."""

    def run(command, **_):
        if file:
            Path(command[command.index("--output") + 1].replace("%(ext)s", file)).write_bytes(b"sound")
        return subprocess.CompletedProcess(command, code, title, error)

    return patch.object(youtube.subprocess, "run", run)


class Download(unittest.TestCase):
    def code_of(self, fake):
        with fake, tempfile.TemporaryDirectory() as folder, self.assertRaises(youtube.NoSound) as caught:
            youtube.download(VIDEO, folder)
        return caught.exception.code

    def test_a_long_video_is_told_apart_from_a_broken_one(self):
        self.assertEqual(self.code_of(yt_dlp(code=101)), "too-long")
        self.assertEqual(self.code_of(yt_dlp(code=1, error="ERROR: Private video")), "download")

    def test_a_block_is_told_apart_from_a_broken_video(self):
        for error in ["WARNING: HTTP Error 429: Too Many Requests", "ERROR: Sign in to confirm you’re not a bot."]:
            self.assertEqual(self.code_of(yt_dlp(code=1, error=error)), "blocked")

    def test_success_without_a_file_is_a_failure(self):
        self.assertEqual(self.code_of(yt_dlp(code=0, title="Too big")), "download")

    def test_a_video_that_takes_too_long_to_come(self):
        late = patch.object(youtube.subprocess, "run", side_effect=subprocess.TimeoutExpired("yt-dlp", 80))
        self.assertEqual(self.code_of(late), "download")


class Works(unittest.TestCase):
    def test_a_block_is_no_reason_to_ask_another_machine_at_the_same_home(self):
        with patch("builtins.print"):
            for answer, expected in [
                (yt_dlp(title="Big Buck Bunny", file="m4a"), True),
                (yt_dlp(code=1, error="WARNING: HTTP Error 429: Too Many Requests"), True),
                (yt_dlp(code=1, error="ERROR: Unable to extract player"), False),
            ]:
                with answer:
                    self.assertIs(youtube.works(), expected)


class Serve(unittest.TestCase):
    def setUp(self):
        self.doubts = []
        self.server = serve.Server(("127.0.0.1", 0), KEY, lambda: self.doubts.append("doubt"))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def get(self, path, key=KEY):
        connection = HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        self.addCleanup(connection.close)
        connection.request("GET", path, headers={"Authorization": f"Bearer {key}"} if key is not None else {})
        response = connection.getresponse()
        return response, response.read()

    def test_the_sound_comes_with_its_title(self):
        with yt_dlp(title="Hà Nội mùa thu\n", file="m4a"):
            response, body = self.get(f"/sound/{VIDEO}")
        self.assertEqual((response.status, body), (200, b"sound"))
        self.assertEqual(response.headers["Content-Type"], "audio/mp4")
        self.assertEqual(unquote(response.headers["X-Title"]), "Hà Nội mùa thu")

    def test_without_the_key_nothing_is_downloaded(self):
        with patch.object(serve, "download") as download:
            for key in [None, "", "wrong", KEY[:-1], "é"]:
                self.assertEqual(self.get(f"/sound/{VIDEO}", key)[0].status, 401)
        download.assert_not_called()

    def test_only_the_code_of_a_video_gets_through(self):
        with patch.object(serve, "download") as download:
            for path in ["/", "/sound/", "/sound/short", f"/sound/{VIDEO}x", "/sound/--exec=id12", f"/sound/{VIDEO}?x=1"]:
                self.assertEqual(self.get(path)[0].status, 404, path)
            self.assertEqual(self.get("/sound/http://192.168.1.1/")[0].status, 404)
        download.assert_not_called()

    def test_the_reason_is_a_code(self):
        with yt_dlp(code=101), patch("builtins.print"):
            response, body = self.get(f"/sound/{VIDEO}")
        self.assertEqual((response.status, json.loads(body)), (422, {"error": "too-long"}))

    def test_only_a_video_that_did_not_come_makes_this_machine_suspicious(self):
        for fake in [yt_dlp(code=101), yt_dlp(code=1, error="HTTP Error 429"), yt_dlp(title="Song", file="m4a")]:
            with fake, patch("builtins.print"):
                self.get(f"/sound/{VIDEO}")
        self.assertEqual(self.doubts, [])
        with yt_dlp(code=1, error="ERROR: Private video"), patch("builtins.print"):
            self.get(f"/sound/{VIDEO}")
        self.assertEqual(self.doubts, ["doubt"])


if __name__ == "__main__":
    unittest.main()
