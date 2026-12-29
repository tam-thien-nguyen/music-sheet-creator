// Copies the piano sounds and the PDF font out of their packages, so that they stay out of git.
import { cp, mkdir, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const packageDir = (name) => dirname(require.resolve(`${name}/package.json`));
const target = join(import.meta.dirname, "../public/assets");

await mkdir(target, { recursive: true });
const sounds = join(packageDir("@audio-samples/piano-mp3-velocity8"), "audio");
for (const file of await readdir(sounds)) {
  // "D#4v8.mp3" becomes "Ds4.mp3", because # starts a fragment in a URL.
  await cp(join(sounds, file), join(target, file.replace("#", "s").replace("v8", "")));
}
const font = join(packageDir("@expo-google-fonts/noto-serif"), "400Regular/NotoSerif_400Regular.ttf");
await cp(font, join(target, "NotoSerif.ttf"));
