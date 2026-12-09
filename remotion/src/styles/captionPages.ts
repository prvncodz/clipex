import type { Caption } from "../types";

type CaptionPhrase = {
  words: Caption[];
  startMs: number;
  speechEndMs: number;
};

export type CaptionPage = CaptionPhrase & { endMs: number };
export type PhraseLimits = { words: number; durationMs: number };

const pauseMs = 340;
const tailMs = 170;
const closingMarks = /^[,.;:!?%…।！？。，、；：)\]}”’]+$/u;
const sentenceEnd = /[.!?…।！？。][)\]}”’"']*$/u;

export function buildCaptionPages(captions: Caption[], limits: PhraseLimits): CaptionPage[] {
  const words: Caption[] = [];
  for (const { text, startMs, endMs } of captions) {
    const label = text.trim();
    if (!label) continue;

    const previous = words.at(-1);
    if (previous && closingMarks.test(label) && startMs - previous.endMs <= pauseMs) {
      previous.text += label;
      previous.endMs = Math.max(previous.endMs, endMs);
    } else {
      words.push({ text: label, startMs, endMs: Math.max(startMs, endMs) });
    }
  }

  const phrases: CaptionPhrase[] = [];
  for (const word of words) {
    const phrase = phrases.at(-1);
    const previous = phrase?.words.at(-1);
    if (!phrase || !previous || (word.startMs > phrase.startMs && (
      phrase.words.length >= limits.words ||
      word.endMs - phrase.startMs > limits.durationMs ||
      word.startMs - phrase.speechEndMs > pauseMs ||
      sentenceEnd.test(previous.text)
    ))) {
      phrases.push({ words: [word], startMs: word.startMs, speechEndMs: word.endMs });
    } else {
      phrase.words.push(word);
      phrase.speechEndMs = Math.max(phrase.speechEndMs, word.endMs);
    }
  }

  return phrases.map((phrase, index) => ({
    ...phrase,
    endMs: Math.min(phrase.speechEndMs + tailMs, phrases[index + 1]?.startMs ?? Infinity),
  }));
}
