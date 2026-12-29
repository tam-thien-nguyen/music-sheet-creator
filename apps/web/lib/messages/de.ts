import type { Messages } from ".";

export const de: Messages = {
  language: "Sprache",
  hero: {
    version: "Vorschau",
    content: "Beispiele",
    title: "Vom Lied zu Klaviernoten",
    subtitle: "Lies die Noten, hör jeden Ton und lade dann das PDF zum Üben.",
    open: "Beispiele ansehen",
    note: "Diese Version zeigt Beispiele. YouTube-Links und Musikdateien kommen später.",
  },
  sheet: {
    heading: { first: "Noten sehen und hören.", second: "Fehler hörst du sofort." },
    hint: "Wähl eine Note, um ab dort zu hören.",
    label: (title) => `Noten von ${title}`,
  },
  samples: {
    label: "Beispiel",
    tabs: { song: "Lied", solo: "Klavier solo" },
    names: {
      song: { title: "Nehmt Abschied, Brüder", composer: "Schottisches Volkslied" },
      solo: { title: "Kanon in D-Dur", composer: "Johann Pachelbel" },
    },
  },
  formats: {
    label: "Art der Noten",
    tabs: { lead: "Melodie und Akkorde", piano: "Beide Hände" },
  },
  player: {
    play: "Anhören",
    pause: "Pause",
    loading: "Lädt…",
    position: "Position im Stück",
    positionOf: (now, end) => `${now} von ${end}`,
  },
  pdf: {
    download: "PDF laden",
    making: "Erstelle…",
  },
  errors: {
    sound: "Der Klavierklang wurde nicht geladen. Prüf deine Verbindung und versuch es noch einmal.",
    pdf: "Das PDF konnte nicht erstellt werden. Versuch es bitte noch einmal.",
  },
  credits: { sound: "Klavierklang", by: "von", license: "Lizenz" },
};
