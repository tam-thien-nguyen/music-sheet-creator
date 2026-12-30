"""Fetches the AI models once, at fixed versions, and checks them. Needs only Python itself.

    python3 services/transcriber/models.py

The folder `models` can be copied to another computer. Nothing is fetched while a song is transcribed.
"""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

HUB = "https://huggingface.co"
FOLDER = Path(__file__).parent / "models"
# Fixed, because an update of the second one once broke the first: https://huggingface.co/m-a-p/SheetSage2/discussions/11
MODELS = {
    "SheetSage2": "fc5537d158e6045d5f45b3410c831fce638ca4c1",
    "MERT-v2-FullSong": "ef3b0e441d17b9f6ecd3b031d8d6d2d8f25fc683",
}
# Pictures, benchmarks and sounds for previews are left out.
WANTED = (".py", ".json", ".txt", ".safetensors")
UNWANTED = ("render_assets/", "benchmarks/", "assets/")


def files_of(model, revision):
    with urllib.request.urlopen(f"{HUB}/api/models/m-a-p/{model}/revision/{revision}?blobs=true") as answer:
        files = json.load(answer)["siblings"]
    return [f for f in files if f["rfilename"].endswith(WANTED) and not f["rfilename"].startswith(UNWANTED)]


def sum_of(path):
    digest = hashlib.sha256()
    with path.open("rb") as file:
        while block := file.read(1 << 20):
            digest.update(block)
    return digest.hexdigest()


def fetch(address, path, size):
    """Goes on where an earlier try stopped."""
    part = path.with_name(path.name + ".part")
    done = part.stat().st_size if part.exists() else 0
    request = urllib.request.Request(address, headers={"Range": f"bytes={done}-"} if done else {})
    with urllib.request.urlopen(request) as answer, part.open("ab" if answer.status == 206 else "wb") as file:
        while block := answer.read(1 << 20):
            file.write(block)
            if size > 1e8:
                print(f"\r{path.name}: {file.tell() / 1e6:.0f} / {size / 1e6:.0f} MB", end="", flush=True)
    if size > 1e8:
        print()
    return part


def main():
    for model, revision in MODELS.items():
        for file in files_of(model, revision):
            name, size, expected = file["rfilename"], file["size"], file.get("lfs", {}).get("sha256")
            path = FOLDER / model / name
            if path.exists() and path.stat().st_size == size:
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            part = fetch(f"{HUB}/m-a-p/{model}/resolve/{revision}/{name}", path, size)
            if part.stat().st_size != size or (expected and sum_of(part) != expected):
                part.unlink()
                sys.exit(f"{model}/{name}: the file arrived broken, please start again")
            part.rename(path)
        print(f"{model}: ready")


if __name__ == "__main__":
    main()
