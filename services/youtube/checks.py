"""Checks that this container is as locked as docs/ARCHITECTURE.md asks for. The answers are for the owner."""

import ctypes
import os
import socket
import sys
from concurrent.futures import ThreadPoolExecutor

# DSM, its secure page, files, remote login, the web pages of routers, and Portainer.
PORTS = [5000, 5001, 445, 22, 80, 443, 9000, 9443]
# From linux/prctl.h. The kernel of the NAS, 4.4, does not list this lock in /proc/self/status yet.
PR_GET_NO_NEW_PRIVS = 39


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
    return found, "đủ các khoá"


def home():
    """Places at home that answered, and what was tried."""
    homes = [address.strip() for address in os.environ["HOME_ADDRESSES"].split(",") if address.strip()]
    hosts = [host for host in [gateway(), *homes] if host]
    answered = {place.rsplit(":", 1)[0] for place in reachable(hosts)}
    return [f"gọi được {host}" for host in hosts if host in answered], f"đã thử {', '.join(hosts)}"


def is_reachable(host, port, seconds=3.0):
    """A refused connection counts too: something at that address answered."""
    try:
        with socket.create_connection((host, port), timeout=seconds):
            return True
    except ConnectionRefusedError:
        return True
    except OSError:
        return False


def reachable(hosts, ports=PORTS, seconds=3.0):
    """All places that answered, such as "192.168.1.1:80"."""
    places = [(host, port) for host in hosts for port in ports]
    with ThreadPoolExecutor(max_workers=32) as pool:
        answers = list(pool.map(lambda place: is_reachable(*place, seconds), places))
    return [f"{host}:{port}" for (host, port), answered in zip(places, answers) if answered]


def gateway(routes="/proc/net/route"):
    """The address under which the container sees the machine that it runs on."""
    with open(routes) as lines:
        for line in lines:
            fields = line.split()
            if len(fields) > 2 and fields[1] == "00000000":
                return socket.inet_ntoa(bytes.fromhex(fields[2])[::-1])
    return None


def passes(name, check):
    """Runs one check and prints the answer. A check that breaks has failed, and the next ones still run."""
    try:
        problems, note = check()
    except Exception as error:
        problems, note = [f"{type(error).__name__}: {error}"], ""
    print(f"{'HỎNG' if problems else 'ĐẠT '}  {name}: {', '.join(problems) or note}")
    return not problems


def is_closed():
    """No door is opened in a container that is not locked."""
    return all([passes("Container bị khoá quyền", locks), passes("Không gọi được mạng trong nhà", home)])


if __name__ == "__main__":
    sys.exit(not is_closed())
