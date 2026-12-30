"""One run that tells whether the design works on this machine. Prints for the owner, then stops."""

import os
import platform
import subprocess
import sys
import tempfile
import time

from checks import home, locks, passes
from youtube import download

# Big Buck Bunny by the Blender Foundation, CC BY 3.0, ten and a half minutes.
VIDEO = "aqz-KE-bpKQ"
# DSM rebuilds its firewall about six seconds after a container has started. Rules must still be there after that.
SETTLED = 15


def node():
    """Problems, and the version of Node when it starts on this kernel."""
    result = subprocess.run(["node", "--print", "process.version"], capture_output=True, text=True, timeout=30)
    if result.returncode != 0:
        return [f"mã thoát {result.returncode}", *result.stderr.strip().splitlines()[-3:]], ""
    return [], result.stdout.strip()


def sound():
    """The size of the sound and how long it took."""
    with tempfile.TemporaryDirectory() as folder:
        start = time.monotonic()
        size = os.path.getsize(download(VIDEO, folder).path)
        return [], f"{size / 1e6:.1f} MB, {time.monotonic() - start:.0f} giây"


def home_later(start):
    """The same once the firewall of the NAS has settled."""
    time.sleep(max(0, start + SETTLED - time.monotonic()))
    return home()


def main():
    start = time.monotonic()
    print(f"Nhân Linux {platform.release()}, chip {platform.machine()}, Python {platform.python_version()}")
    answers = [
        passes("1. Container bị khoá quyền", locks),
        passes("2. Không gọi được mạng trong nhà", home),
        passes("3. Node chạy được", node),
        passes("4. Lấy được tiếng từ YouTube", sound),
        passes(f"5. Sau {SETTLED} giây vẫn không gọi được mạng trong nhà", lambda: home_later(start)),
    ]
    sys.exit(0 if all(answers) else 1)


if __name__ == "__main__":
    main()
