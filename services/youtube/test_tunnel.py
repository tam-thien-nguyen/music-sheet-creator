import subprocess
import sys
import threading
import unittest
from unittest.mock import patch

import tunnel

FOREVER = [sys.executable, "-c", "import time; time.sleep(60)"]


class TunnelTest(unittest.TestCase):
    def setUp(self):
        self.pauses = []
        self.asked = 0
        silence = patch("builtins.print")
        silence.start()
        self.addCleanup(silence.stop)

    def tunnel(self, *answers, command=FOREVER):
        """The answers of YouTube come in this order. One more question than answers is an error."""
        left = list(answers)

        def works():
            self.asked += 1
            return left.pop(0)

        return tunnel.Tunnel("token", works, command, self.pauses.append)

    def start(self, tested):
        """Opens the tunnel in another thread, and tells when cloudflared runs."""
        started = threading.Event()
        processes = []
        real = subprocess.Popen

        def popen(*args, **more):
            processes.append(real(*args, **more))
            started.set()
            return processes[-1]

        patcher = patch.object(tunnel.subprocess, "Popen", popen)
        patcher.start()
        self.addCleanup(patcher.stop)
        thread = threading.Thread(target=tested.open_once, daemon=True)
        thread.start()
        self.assertTrue(started.wait(5))
        self.addCleanup(lambda: processes[0].poll() is None and processes[0].kill())
        return thread, processes[0]

    def test_a_broken_video_leaves_the_tunnel_open(self):
        tested = self.tunnel(False, True)
        thread, cloudflared = self.start(tested)
        tested.doubt()
        thread.join(1)
        self.assertIsNone(cloudflared.poll())
        self.assertEqual((self.asked, self.pauses), (2, [tunnel.BETWEEN]))
        # More broken videos right after that do not trouble YouTube again.
        tested.doubt()
        thread.join(1)
        self.assertEqual((self.asked, cloudflared.poll()), (2, None))

    def test_the_tunnel_closes_when_youtube_fails_and_comes_back_with_it(self):
        tested = self.tunnel(False, False, False, False, False, True)
        thread, cloudflared = self.start(tested)
        tested.doubt()
        thread.join(10)
        self.assertFalse(thread.is_alive())
        self.assertIsNotNone(cloudflared.poll())
        self.assertEqual(self.pauses, [tunnel.BETWEEN] * 2 + [tunnel.CLOSED] * 2)

    def test_a_tunnel_that_breaks_asks_youtube_nothing(self):
        with patch.object(tunnel, "TICK", 0.05):
            self.tunnel(command=[sys.executable, "-c", ""]).open_once()
        self.assertEqual((self.asked, self.pauses), (0, [tunnel.BROKEN]))

    def test_only_cloudflared_gets_the_token(self):
        code = "import os, sys; sys.exit(os.environ.get('TUNNEL_TOKEN') != 'token')"
        with patch.object(tunnel, "TICK", 0.05):
            thread, cloudflared = self.start(self.tunnel(command=[sys.executable, "-c", code]))
            thread.join(5)
        self.assertEqual(cloudflared.returncode, 0)
        self.assertNotIn("TUNNEL_TOKEN", tunnel.os.environ)


if __name__ == "__main__":
    unittest.main()
