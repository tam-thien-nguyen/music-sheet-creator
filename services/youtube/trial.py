"""One run on the NAS that tells whether the design works there. Prints for the owner, then stops."""

import ctypes
import glob
import os
import platform
import subprocess
import sys
import tempfile
import time

from network import gateway, reachable

# Two channels at most. The best sound of a film is often a surround format that no browser can read.
SOUND = "bestaudio[ext=m4a][audio_channels<=2]/bestaudio[audio_channels<=2]/bestaudio"
# Big Buck Bunny by the Blender Foundation, CC BY 3.0, ten and a half minutes.
VIDEO = "aqz-KE-bpKQ"
# From linux/prctl.h. The kernel of the NAS, 4.4, does not list this lock in /proc/self/status yet.
PR_GET_NO_NEW_PRIVS = 39
# DSM rebuilds its firewall about six seconds after a container has started. Rules must still be there after that.
SETTLED = 15


def locks():
    """What the container could do that it should not."""
    found = []
    if os.getuid() == 0:
        found.append("đang chạy bằng quyền root")
    with open("/proc/self/status") as lines:
        rights = dict(line.split(":", 1) for line in lines)
    if int(rights["CapEff"], 16) or int(rights["CapBnd"], 16):
        found.append("còn quyền hệ thống")
    if ctypes.CDLL(None).prctl(PR_GET_NO_NEW_PRIVS, 0, 0, 0, 0) != 1:
        found.append("có thể xin thêm quyền")
    if os.path.exists("/var/run/docker.sock"):
        found.append("thấy docker.sock")
    if not os.statvfs("/").f_flag & os.ST_RDONLY:
        found.append("ghi được vào ổ đĩa của container")
    # The gate closes the way home for IPv4 only.
    if os.path.exists("/proc/net/if_inet6"):
        with open("/proc/net/if_inet6") as lines:
            if any(line.split()[-1] != "lo" for line in lines):
                found.append("có địa chỉ IPv6")
    return found


def node():
    """Problems, and the version of Node when it starts on this kernel."""
    result = subprocess.run(["node", "--print", "process.version"], capture_output=True, text=True, timeout=30)
    if result.returncode != 0:
        return [f"mã thoát {result.returncode}", *result.stderr.strip().splitlines()[-3:]], ""
    return [], result.stdout.strip()


def download(video, folder):
    """The sound of a video as YouTube has it."""
    command = ["yt-dlp", "--js-runtimes", "node", "--no-playlist", "--no-progress", "--fixup", "never"]
    command += ["--format", SOUND, "--cache-dir", f"{folder}/cache"]
    command += ["--output", f"{folder}/sound.%(ext)s", "--", f"https://www.youtube.com/watch?v={video}"]
    return subprocess.run(command, capture_output=True, text=True, timeout=300)


def home():
    """Places at home that answered, and what was tried."""
    homes = [address.strip() for address in os.environ["HOME_ADDRESSES"].split(",") if address.strip()]
    hosts = [host for host in [gateway(), *homes] if host]
    answered = {place.rsplit(":", 1)[0] for place in reachable(hosts)}
    return [f"gọi được {host}" for host in hosts if host in answered], f"đã thử {', '.join(hosts)}"


def home_later(start):
    """The same once the firewall of the NAS has settled."""
    time.sleep(max(0, start + SETTLED - time.monotonic()))
    return home()


def sound():
    """Problems, and the size of the sound and how long it took."""
    with tempfile.TemporaryDirectory() as folder:
        start = time.monotonic()
        result = download(VIDEO, folder)
        seconds = time.monotonic() - start
        files = glob.glob(f"{folder}/sound.*")
        if result.returncode != 0 or not files:
            return [f"mã thoát {result.returncode}", *result.stderr.strip().splitlines()[-5:]], ""
        return [], f"{os.path.getsize(files[0]) / 1e6:.1f} MB, {seconds:.0f} giây"


def passes(name, check):
    """Runs one check and prints the answer. A check that breaks has failed, and the next ones still run."""
    try:
        problems, note = check()
    except Exception as error:
        problems, note = [f"{type(error).__name__}: {error}"], ""
    print(f"{'HỎNG' if problems else 'ĐẠT '}  {name}: {', '.join(problems) or note}")
    return not problems


def main():
    start = time.monotonic()
    print(f"Nhân Linux {platform.release()}, chip {platform.machine()}, Python {platform.python_version()}")
    answers = [
        passes("1. Container bị khoá quyền", lambda: (locks(), "đủ các khoá")),
        passes("2. Không gọi được mạng trong nhà", home),
        passes("3. Node chạy được", node),
        passes("4. Lấy được tiếng từ YouTube", sound),
        passes(f"5. Sau {SETTLED} giây vẫn không gọi được mạng trong nhà", lambda: home_later(start)),
    ]
    sys.exit(0 if all(answers) else 1)


if __name__ == "__main__":
    main()
