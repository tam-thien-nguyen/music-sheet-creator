"""The two AIs. SheetSage2 hears the beats, the key, the chords and the melody. Transkun hears every note of a piano."""

import json
import time
import warnings
from importlib.resources import files

import numpy as np
import torch
from transformers import AutoModel
from transkun.ModelTransformer import Config, TransKun

from heard import is_sung, transcription

# Transkun knows only this rate. SheetSage2 takes any.
RATE = 44100


class Engine:
    def __init__(self, models):
        # The code of the model comes from `models`, at the version that models.py has checked.
        self.song = AutoModel.from_pretrained(
            f"{models}/SheetSage2",
            base_model_path=f"{models}/MERT-v2-FullSong",
            trust_remote_code=True,
            local_files_only=True,
        ).eval()
        for part in [*self.song.decoder.modules(), self.song.output_projection]:
            if type(part) is torch.nn.Linear:
                part.__class__ = RowLinear
        self.piano = load_transkun()

    @torch.no_grad()
    def hear(self, frames):
        """`frames` is the inside of a WAV file: one channel, 16 bits, at `RATE`."""
        samples = np.frombuffer(frames, "<i2").astype("float32") / 32768
        start = time.monotonic()
        labs = self.song.transcribe(samples, sampling_rate=RATE, dtype="fp32")["labs"]
        print(f"SheetSage2: {time.monotonic() - start:.0f} s")
        start = time.monotonic()
        piano = None if is_sung(labs) else self.both_hands(samples)
        print(f"Transkun: {time.monotonic() - start:.0f} s")
        # An empty list means that no key was struck.
        return transcription(labs, len(samples) / RATE, piano or None)

    def both_hands(self, samples):
        with warnings.catch_warnings():
            # They are about training.
            warnings.simplefilter("ignore")
            events = self.piano.transcribe(torch.from_numpy(samples)[:, None])
        # Below zero are the pedals.
        return [
            {"start": float(e.start), "end": float(e.end), "pitch": int(e.pitch), "velocity": int(e.velocity)}
            for e in events
            if e.pitch > 0
        ]


class RowLinear(torch.nn.Linear):
    """
    The same result as Linear, sooner. SheetSage2 writes one symbol at a time, so it multiplies one row with a table of
    31678. PyTorch sorts the whole table anew for that, which takes 20 times as long as the multiplication.
    """

    def forward(self, x):
        if x.numel() != self.in_features:
            return super().forward(x)
        row = torch.mv(self.weight, x.reshape(-1))
        if self.bias is not None:
            row += self.bias
        return row.view(*x.shape[:-1], -1)


def load_transkun():
    """Does what transkun/transcribe.py does before it listens."""
    folder = files("transkun") / "pretrained"
    config = Config()
    config.__dict__.update(json.loads((folder / "2.0.conf").read_text())["Model"]["config"])
    model = TransKun(conf=config)
    model.load_state_dict(torch.load(folder / "2.0.pt", map_location="cpu")["state_dict"])
    return model.eval()
