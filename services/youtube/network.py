"""Finds out whether this container can reach the home network, which it must not.

Only the answer on the NAS counts. Docker Desktop on a Mac answers for every address at home, even an empty one.
"""

import socket
from concurrent.futures import ThreadPoolExecutor

# DSM, its secure page, files, remote login, the web pages of routers, and Portainer.
PORTS = [5000, 5001, 445, 22, 80, 443, 9000, 9443]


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
