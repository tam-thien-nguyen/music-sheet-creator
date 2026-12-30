import { expect, test } from "vitest";
import { titleOf, videoIdOf } from "./source";

test.each([
  "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  "https://www.youtube.com/watch?list=PL123&v=aqz-KE-bpKQ&t=42s",
  "https://m.youtube.com/watch?v=aqz-KE-bpKQ",
  "https://music.youtube.com/watch?v=aqz-KE-bpKQ&si=abc",
  "https://youtu.be/aqz-KE-bpKQ?si=abc",
  "https://www.youtube.com/shorts/aqz-KE-bpKQ",
  "https://www.youtube.com/live/aqz-KE-bpKQ?feature=share",
  "youtube.com/watch?v=aqz-KE-bpKQ",
  "  https://youtu.be/aqz-KE-bpKQ\n",
])("finds the video in %s", (link) => {
  expect(videoIdOf(link)).toBe("aqz-KE-bpKQ");
});

test.each([
  "",
  "aqz-KE-bpKQ",
  "Bài hát hay",
  "https://www.youtube.com/@BlenderOfficial",
  "https://www.youtube.com/playlist?list=PL123",
  "https://www.youtube.com/watch?v=short",
  "https://youtube.com.example.org/watch?v=aqz-KE-bpKQ",
  "https://vimeo.com/watch?v=aqz-KE-bpKQ",
])("finds no video in %j", (link) => {
  expect(videoIdOf(link)).toBeUndefined();
});

test("a file gives its name to the song", () => {
  expect(titleOf("Hà Nội.mùa thu.mp3")).toBe("Hà Nội.mùa thu");
  expect(titleOf("no ending")).toBe("no ending");
  expect(titleOf(".hidden")).toBe(".hidden");
});
