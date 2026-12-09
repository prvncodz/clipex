import type { CaptionStyleType } from "../types";
import type { PhraseLimits } from "./captionPages";

type CaptionPreset = {
  phrase: PhraseLimits;
  font: "Montserrat" | "Inter" | "Bangers";
  weight: number;
  size: number;
  uppercase?: boolean;
  accent: string;
  treatment: "chip" | "underline" | "ink";
  panel?: boolean;
  lift: number;
  scaleFrom: number;
};

export const captionPresets: Record<CaptionStyleType, CaptionPreset> = {
  bold: {
    phrase: { words: 4, durationMs: 1550 }, font: "Montserrat", weight: 800, size: 68,
    uppercase: true, accent: "#ffde75", treatment: "chip", lift: 14, scaleFrom: 0.96,
  },
  bounce: {
    phrase: { words: 3, durationMs: 1250 }, font: "Bangers", weight: 400, size: 88,
    uppercase: true, accent: "#ffad86", treatment: "ink", lift: 22, scaleFrom: 0.91,
  },
  clean: {
    phrase: { words: 6, durationMs: 2100 }, font: "Inter", weight: 700, size: 58,
    accent: "#c5f5e7", treatment: "underline", lift: 8, scaleFrom: 1,
  },
  numeral: {
    phrase: { words: 5, durationMs: 1850 }, font: "Montserrat", weight: 800, size: 70,
    accent: "#ffd477", treatment: "ink", lift: 12, scaleFrom: 0.97,
  },
  rise: {
    phrase: { words: 4, durationMs: 1650 }, font: "Montserrat", weight: 800, size: 70,
    accent: "#dacaff", treatment: "ink", lift: 18, scaleFrom: 0.97,
  },
  studio: {
    phrase: { words: 6, durationMs: 2100 }, font: "Inter", weight: 700, size: 57,
    accent: "#ffc28b", treatment: "ink", panel: true, lift: 9, scaleFrom: 0.99,
  },
};

export const podcastNumeralPreset: CaptionPreset = {
  ...captionPresets.numeral,
  size: 64,
  lift: 6,
  scaleFrom: 1,
};
