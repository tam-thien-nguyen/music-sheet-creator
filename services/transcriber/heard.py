"""Turns what the two models put out into a Transcription, see packages/score/src/types.ts. Knows no model."""

# How far the first note of each mode is above the major key with the same notes.
MODES = {"major": 0, "dorian": 2, "phrygian": 4, "lydian": 5, "mixolydian": 7, "locrian": 11}
MAJOR_KEYS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
# A few sung notes in a song without words are a mistake of the model.
SUNG = 0.1
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def rows(text):
    return [line.split("\t") for line in text.splitlines() if line]


def key_of(name):
    """Paper knows major and minor. Every other mode is written with the major key that has the same notes."""
    tonic, mode = name.split(":")
    if mode == "minor":
        return {"tonic": tonic, "mode": "minor"}
    pitch = STEPS[tonic[0]] + tonic.count("#") - tonic.count("b")
    return {"tonic": MAJOR_KEYS[(pitch - MODES[mode]) % 12], "mode": "major"}


def is_sung(labs):
    """Next to a voice there are drums and guitars, and no left hand of a piano that could be written down."""
    tracks = [track for *_, track in rows(labs.get("melody_full", ""))]
    return tracks.count("0") > SUNG * len(tracks)


def transcription(labs, duration, piano=None):
    """`labs` has the tables of SheetSage2 as text, by name. `piano` has the notes of both hands."""
    result = {
        "engine": "SheetSage2" if piano is None else "SheetSage2 and Transkun",
        "duration": duration,
        "beats": [
            {"time": float(time), "position": int(position), "meter": {"beats": int(beats), "unit": int(unit)}}
            for time, position, beats, unit in rows(labs.get("beat", ""))
        ],
        "keys": [{"time": float(start), "key": key_of(name)} for start, _, name in rows(labs.get("key", ""))],
        "chords": [{"time": float(start), "chord": chord} for start, _, chord in rows(labs.get("chord", ""))],
        "notes": [
            {
                "start": float(start),
                "end": float(end),
                "pitch": int(pitch),
                "source": "instrumental" if int(track) else "vocal",
            }
            for start, end, pitch, track in rows(labs.get("melody_full", ""))
        ],
    }
    if piano is not None:
        result["piano"] = piano
    return result
