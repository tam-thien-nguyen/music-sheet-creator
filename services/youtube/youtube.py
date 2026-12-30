"""Gets the sound of one YouTube video."""

import glob
import subprocess
import tempfile
from dataclasses import dataclass

# Big Buck Bunny by the Blender Foundation, CC BY 3.0, ten and a half minutes. It will still be there tomorrow.
ALWAYS_THERE = "aqz-KE-bpKQ"
# Two channels at most. The best sound of a film is often a surround format that no browser can read.
SOUND = "bestaudio[ext=m4a][audio_channels<=2]/bestaudio[audio_channels<=2]/bestaudio"
LONGEST = 15 * 60
# Cloudflare gives up after 100 seconds without an answer.
PATIENCE = 80
# yt-dlp ends with this number when a video does not match --break-match-filters.
FILTERED = 101


@dataclass
class Sound:
    title: str
    path: str


class NoSound(Exception):
    """`code` is for the page, see ApiError in apps/worker/src/protocol.ts. `details` is for the owner."""

    def __init__(self, code, details=""):
        super().__init__(f"{code}: {details}")
        self.code = code


def download(video, folder, *options):
    """`video` is the code of eleven letters. The file is written into `folder`."""
    command = ["yt-dlp", "--js-runtimes", "node", "--no-playlist", "--no-progress", "--fixup", "never"]
    command += ["--format", SOUND, "--break-match-filters", f"duration <= {LONGEST}", "--max-filesize", "100M"]
    command += ["--cache-dir", f"{tempfile.gettempdir()}/yt-dlp", "--output", f"{folder}/sound.%(ext)s"]
    command += ["--print", "after_move:title", *options, "--", f"https://www.youtube.com/watch?v={video}"]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=PATIENCE)
    except subprocess.TimeoutExpired:
        raise NoSound("download", f"quá {PATIENCE} giây chưa xong") from None
    if result.returncode == FILTERED:
        raise NoSound("too-long")
    files = glob.glob(f"{folder}/sound.*")
    if result.returncode != 0 or not files:
        lines = result.stderr.strip().splitlines()
        # YouTube turns a whole home away for a while when it asks too often. The video itself is fine.
        blocked = "HTTP Error 429" in result.stderr or "not a bot" in result.stderr
        raise NoSound("blocked" if blocked else "download", f"mã thoát {result.returncode}, {' '.join(lines[-3:])}")
    return Sound(result.stdout.strip(), files[0])


def works():
    """Whether this machine still gets sound from YouTube. Asks for the first 10 kB only."""
    with tempfile.TemporaryDirectory() as folder:
        try:
            download(ALWAYS_THERE, folder, "--test")
        except NoSound as problem:
            print(f"Thử YouTube: {problem}")
            # The block is for the whole home, so another machine could not help. The page tells the reason.
            return problem.code == "blocked"
    return True
