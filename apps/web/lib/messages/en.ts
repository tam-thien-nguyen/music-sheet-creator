import type { Messages } from ".";

export const en: Messages = {
  language: "Language",
  hero: {
    version: "Preview",
    content: "Samples",
    title: "From a song to piano sheet music",
    subtitle: "Read the sheet, hear every note, then save the PDF for practice.",
    open: "See the samples",
    note: "This version comes with sample songs. YouTube links and music files will follow.",
  },
  sheet: {
    heading: { first: "See and hear the sheet.", second: "Your ears find the mistakes." },
    hint: "Pick a note to listen from there.",
    label: (title) => `Sheet music of ${title}`,
  },
  samples: {
    label: "Sample",
    tabs: { song: "Song", solo: "Piano solo" },
    names: {
      song: { title: "Auld Lang Syne", composer: "Scottish folk song" },
      solo: { title: "Canon in D major", composer: "Johann Pachelbel" },
    },
  },
  formats: {
    label: "Kind of sheet",
    tabs: { lead: "Melody and chords", piano: "Both hands" },
  },
  player: {
    play: "Listen",
    pause: "Pause",
    loading: "Loading…",
    position: "Position in the song",
    positionOf: (now, end) => `${now} of ${end}`,
  },
  pdf: {
    download: "Save PDF",
    making: "Saving…",
  },
  errors: {
    sound: "The piano sound did not load. Check your connection and try again.",
    pdf: "The PDF could not be made. Please try again.",
  },
  credits: { sound: "Piano sound", by: "by", license: "license" },
};
