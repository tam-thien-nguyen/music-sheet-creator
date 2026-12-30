import io
import json
import threading
import unittest
import wave
from http.client import HTTPConnection
from unittest.mock import patch

import serve
from heard import is_sung, transcription

KEY = "k" * 32
SECOND = b"\1\0" * serve.RATE


class Heard(unittest.TestCase):
    def test_the_tables_become_a_transcription(self):
        labs = {
            "beat": "0.5\t3\t3\t4\n1.0\t1\t3\t4\n",
            "key": "0.5\t9.0\tEb:minor\n9.0\t12.0\tD:dorian\n",
            "chord": "0.5\t1.0\tN\n1.0\t3.0\tEb:min7/b3\n",
            "melody_full": "0.5\t0.9\t62\t0\n1.0\t1.9\t75\t1\n",
        }
        self.assertEqual(
            transcription(labs, 12.5),
            {
                "engine": "SheetSage2",
                "duration": 12.5,
                "beats": [
                    {"time": 0.5, "position": 3, "meter": {"beats": 3, "unit": 4}},
                    {"time": 1.0, "position": 1, "meter": {"beats": 3, "unit": 4}},
                ],
                "keys": [
                    {"time": 0.5, "key": {"tonic": "Eb", "mode": "minor"}},
                    {"time": 9.0, "key": {"tonic": "C", "mode": "major"}},
                ],
                "chords": [{"time": 0.5, "chord": "N"}, {"time": 1.0, "chord": "Eb:min7/b3"}],
                "notes": [
                    {"start": 0.5, "end": 0.9, "pitch": 62, "source": "vocal"},
                    {"start": 1.0, "end": 1.9, "pitch": 75, "source": "instrumental"},
                ],
            },
        )

    def test_every_mode_gets_the_major_key_with_the_same_notes(self):
        modes = ["C:major", "D:dorian", "E:phrygian", "F:lydian", "G:mixolydian", "B:locrian"]
        heard = transcription({"key": "".join(f"0\t1\t{mode}\n" for mode in modes)}, 1)
        self.assertEqual([entry["key"] for entry in heard["keys"]], [{"tonic": "C", "mode": "major"}] * 6)

    def test_silence_has_no_tables(self):
        self.assertEqual(transcription({}, 3)["beats"], [])

    def test_both_hands_are_only_there_for_a_piano(self):
        note = {"start": 0.0, "end": 1.0, "pitch": 40, "velocity": 64}
        self.assertEqual(transcription({}, 3, [note])["piano"], [note])
        self.assertNotIn("piano", transcription({}, 3))


class WhoPlays(unittest.TestCase):
    def tune(self, sung, played):
        notes = [(i, 60 + i % 12, 0 if i < sung else 1) for i in range(sung + played)]
        return {"melody_full": "".join(f"{i}\t{i + 0.5}\t{pitch}\t{track}\n" for i, pitch, track in notes)}

    def test_a_voice_is_told_from_a_mistake(self):
        self.assertTrue(is_sung(self.tune(30, 70)))
        self.assertFalse(is_sung(self.tune(3, 97)))
        self.assertFalse(is_sung({}))


def wav(frames=SECOND, channels=1, rate=serve.RATE):
    file = io.BytesIO()
    with wave.open(file, "wb") as out:
        out.setnchannels(channels)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(frames)
    return file.getvalue()


class Serve(unittest.TestCase):
    def setUp(self):
        quiet = patch("builtins.print")
        quiet.start()
        self.addCleanup(quiet.stop)
        self.heard = []
        self.go_on = threading.Event()
        self.go_on.set()
        self.server = serve.Server(("127.0.0.1", 0), KEY, self.hear)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        threading.Thread(target=self.server.jobs.work, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.addCleanup(self.go_on.set)

    def hear(self, frames):
        """Stands in for the AIs."""
        self.go_on.wait(5)
        self.heard.append(len(frames))
        if frames == b"\0\0":
            raise ValueError("broken")
        return {"engine": "test"}

    def ask(self, method, path, body=None, key=KEY):
        connection = HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        self.addCleanup(connection.close)
        connection.request(method, path, body, {"Authorization": f"Bearer {key}"})
        response = connection.getresponse()
        return response.status, json.loads(response.read())

    def answer_of(self, job):
        for _ in range(500):
            status, body = self.ask("GET", f"/jobs/{job}")
            if status != 202:
                return status, body
            threading.Event().wait(0.01)
        self.fail("never finished")

    def test_the_answer_waits_until_it_is_asked_for(self):
        self.go_on.clear()
        status, body = self.ask("POST", "/jobs", wav())
        self.assertEqual(status, 201)
        self.assertEqual(self.ask("GET", f"/jobs/{body['id']}")[0], 202)
        self.go_on.set()
        self.assertEqual(self.answer_of(body["id"]), (200, {"engine": "test"}))
        # Somebody whose connection broke can ask again.
        self.assertEqual(self.answer_of(body["id"]), (200, {"engine": "test"}))
        self.assertEqual(self.heard, [len(SECOND)])

    def test_a_song_that_breaks_the_ai_does_not_stop_the_next_one(self):
        with patch("traceback.print_exc"):
            broken = self.ask("POST", "/jobs", wav(b"\0\0"))[1]["id"]
            self.assertEqual(self.answer_of(broken), (422, {"error": "engine"}))
        good = self.ask("POST", "/jobs", wav())[1]["id"]
        self.assertEqual(self.answer_of(good)[0], 200)

    def test_too_many_songs_are_turned_away(self):
        self.go_on.clear()
        songs = [wav(SECOND * (i + 1)) for i in range(serve.WAITING + 2)]
        self.assertEqual([self.ask("POST", "/jobs", song)[0] for song in songs][-1], 503)
        # The one that was turned away can come back.
        self.go_on.set()
        for _ in range(500):
            status, body = self.ask("POST", "/jobs", songs[-1])
            if status == 201:
                break
            threading.Event().wait(0.01)
        self.assertEqual(self.answer_of(body["id"])[0], 200)

    def test_the_same_song_is_heard_once(self):
        self.go_on.clear()
        first = self.ask("POST", "/jobs", wav())[1]["id"]
        self.assertEqual(self.ask("POST", "/jobs", wav())[1]["id"], first)
        self.go_on.set()
        self.answer_of(first)
        self.assertEqual(self.ask("POST", "/jobs", wav())[1]["id"], first)
        self.assertNotEqual(self.ask("POST", "/jobs", wav(SECOND * 2))[1]["id"], first)
        self.assertEqual(self.heard.count(len(SECOND)), 1)

    def test_a_song_that_broke_the_ai_is_tried_again(self):
        with patch("traceback.print_exc"):
            for _ in range(2):
                self.assertEqual(self.answer_of(self.ask("POST", "/jobs", wav(b"\0\0"))[1]["id"])[0], 422)
        self.assertEqual(self.heard, [2, 2])

    def test_only_what_the_page_sends_is_heard(self):
        for body in [b"", b"no music", wav(b""), wav(channels=2), wav(rate=48000), wav()[:20]]:
            self.assertEqual(self.ask("POST", "/jobs", body)[0], 400)
        self.assertEqual(self.ask("POST", "/other", wav())[0], 404)
        self.assertEqual(self.ask("GET", "/jobs/" + "x" * 22)[0], 404)
        self.assertEqual(self.heard, [])

    def test_without_the_key_nothing_is_heard(self):
        for key in ["", "wrong", KEY[:-1]]:
            self.assertEqual(self.ask("POST", "/jobs", wav(), key)[0], 401)
            self.assertEqual(self.ask("GET", "/jobs/" + "x" * 22, key=key)[0], 401)
        self.assertEqual(self.heard, [])

    def test_a_song_that_is_too_long_is_not_even_read(self):
        with patch.object(serve, "LONGEST", 1), patch.object(serve, "HEADERS", 0):
            self.assertEqual(self.ask("POST", "/jobs", wav())[0], 413)


if __name__ == "__main__":
    unittest.main()
