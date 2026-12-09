import { Fragment, useMemo } from "react";
import { Easing, interpolate, interpolateColors, useCurrentFrame, useVideoConfig } from "remotion";
import type { Caption, CaptionStyleType } from "../types";
import { buildCaptionPages } from "../styles/captionPages";
import { captionPresets, podcastNumeralPreset } from "../styles/captionPresets";
import { podcastVideoHeight, podcastVideoTop } from "../styles/podcastLayout";
import { NumeralWord, RisingWord } from "./EmphasisCaptions";

type CaptionPlacement = { kind: "full" } | { kind: "podcast" } | { kind: "gaming"; centerY: number };

interface CaptionsProps {
  captions: Caption[];
  style: CaptionStyleType;
  placement: CaptionPlacement;
}

const paper = "#fffaf4";
const bounceColors = ["#ffad86", "#8ff5e5", "#e4bbff", "#ffe485"];
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeOut = Easing.out(Easing.cubic);
const easeIn = Easing.in(Easing.quad);
const numberLabel = /^[\p{Sc}+\-−]?[0-9][0-9.,:/\p{Sc}%+\-−\s]*[!?;…)]*$/u;
const riseLabel = /^[A-Za-z’'-]{6,11}[.!?,]?$/u;

function textWidthInEm(text: string) {
  return Array.from(text).reduce((width, character) => {
    if (/[MW@%]/u.test(character)) return width + 1.05;
    if (/[iIl1.,'’!:|\s]/u.test(character)) return width + 0.38;
    if (/[A-Z0-9]/u.test(character)) return width + 0.77;
    if (/[a-z]/u.test(character)) return width + 0.64;
    return width + 1;
  }, 0);
}

function fitFontSize(labels: string[], width: number, preferred: number) {
  const advances = labels.map(textWidthInEm);
  const textWidth = advances.reduce((sum, advance) => sum + advance, 0);
  const space = 0.35;
  let lineWidth = textWidth + (advances.length - 1) * space;
  let firstLine = 0;

  for (const [index, advance] of advances.slice(0, -1).entries()) {
    firstLine += advance;
    const left = firstLine + index * space;
    const right = textWidth - firstLine + (advances.length - index - 2) * space;
    lineWidth = Math.min(lineWidth, Math.max(left, right));
  }

  return Math.min(preferred, Math.max(35, width / (lineWidth + 0.9)));
}

export function Captions({ captions, style, placement }: CaptionsProps) {
  const { fps, height, width } = useVideoConfig();
  const now = useCurrentFrame() * 1000 / fps;
  const podcastNumeral = placement.kind === "podcast" && style === "numeral";
  const preset = podcastNumeral ? podcastNumeralPreset : captionPresets[style] ?? captionPresets.bold;
  const pages = useMemo(() => buildCaptionPages(captions, preset.phrase), [captions, preset]);
  const pageIndex = pages.findIndex(page => page.startMs <= now && now < page.endMs);
  if (pageIndex === -1) return null;

  const page = pages[pageIndex];
  const duration = page.endMs - page.startMs;
  const entrance = interpolate(now - page.startMs, [0, Math.min(145, duration * 0.45)], [0, 1], {
    easing: style === "bounce" ? Easing.out(Easing.back(1.5)) : easeOut, ...clamp,
  });
  const tail = Math.min(105, Math.max(0, page.endMs - page.speechEndMs));
  const exit = tail > 0 ? interpolate(now, [page.endMs - tail, page.endMs], [0, 1], {
    easing: easeIn, ...clamp,
  }) : 0;
  const emphasis = style === "numeral" ? page.words.find(word =>
    word.text.length <= 18 && numberLabel.test(word.text)
  ) : style === "rise" ? page.words.filter(word => riseLabel.test(word.text))
    .reduce<Caption | undefined>((best, word) => !best || word.text.length > best.text.length ? word : best, undefined)
    : undefined;
  const accent = style === "bounce" ? bounceColors[pageIndex % bounceColors.length] : preset.accent;
  const gaming = placement.kind === "gaming";
  const bottom = placement.kind === "podcast" ? height - podcastVideoTop - podcastVideoHeight + 56 : 350;
  const size = gaming ? Math.min(58, preset.size) : preset.size;
  const labels = page.words.map(word => preset.uppercase ? word.text.toUpperCase() : word.text);
  const fontSize = fitFontSize(labels, width * 0.835, size);

  return (
    <div style={{
      position: "absolute", left: "7%", right: "9.5%",
      ...(gaming ? { top: placement.centerY, transform: "translateY(-50%)" } : { bottom }),
      display: "flex", justifyContent: "center", pointerEvents: "none",
    }}>
      <div style={{
        position: "relative", isolation: "isolate", maxWidth: "100%", boxSizing: "border-box",
        padding: "0.17em 0.36em 0.21em", borderRadius: 22,
        fontFamily: preset.font + ", sans-serif", fontWeight: preset.weight,
        fontSize, lineHeight: 1.22, letterSpacing: "-0.025em", fontVariantNumeric: "tabular-nums",
        textAlign: "center", textWrap: "balance", overflowWrap: "anywhere", whiteSpace: "normal",
        color: paper, opacity: (0.86 + 0.14 * Math.min(entrance, 1)) * (1 - exit),
        transform: "translateY(" + (preset.lift * (1 - entrance) + 5 * exit) + "px) scale(" +
          (preset.scaleFrom + (1 - preset.scaleFrom) * entrance) + ")",
        ...(preset.panel ? {
          background: "linear-gradient(160deg, rgba(34,27,24,0.96), rgba(16,13,13,0.94))",
          boxShadow: "inset 0 0 0 1px rgba(255,231,211,0.2), 0 8px 28px rgba(0,0,0,0.28)",
        } : undefined),
      }} dir="auto">
        {!preset.panel && !podcastNumeral && <span aria-hidden="true" style={{
          position: "absolute", inset: "-42% -11%", zIndex: -1,
          background: "radial-gradient(ellipse at center, rgba(8,7,12,0.71) 0%, rgba(8,7,12,0.42) 42%, transparent 71%)",
        }} />}
        {page.words.map((word, index) => {
          const age = now - word.startMs;
          const nextWord = page.words[index + 1];
          const release = Math.min(word.endMs + 80, nextWord?.startMs ?? page.endMs);
          const riseTime = Math.min(88, Math.max(32, (release - word.startMs) * 0.36));
          const gain = age < 0 ? 0 : interpolate(age + 20, [0, riseTime], [0, 1], { easing: easeOut, ...clamp })
            * interpolate(now, [release, release + 78], [1, 0], { easing: easeIn, ...clamp });
          const chip = preset.treatment === "chip" || (style === "numeral" && word === emphasis && !podcastNumeral);
          const underline = preset.treatment === "underline";
          const label = labels[index];
          const rollTime = Math.min(250, Math.max(100, (word.endMs - word.startMs) * 0.7));

          return (
            <Fragment key={index}>
              {index > 0 && " "}
              <span style={{
                display: "inline-block", maxWidth: "100%", position: "relative", isolation: "isolate",
                color: interpolateColors(gain, [0, 1], [paper, accent]),
                WebkitTextStroke: preset.panel ? undefined :
                  podcastNumeral ? "0.065em rgba(8,7,12,0.92)" : "0.085em rgba(8,7,12,0.74)",
                paintOrder: "stroke fill",
                textShadow: preset.panel ? undefined : "0 0.07em 0.2em rgba(0,0,0,0.65)",
              }}>
                {(chip || underline) && gain > 0 && <span aria-hidden="true" style={{
                  position: "absolute", zIndex: -1, opacity: gain,
                  ...(chip ? {
                    inset: "0.07em -0.10em 0.065em", borderRadius: "0.19em",
                    background: "#291d16",
                    boxShadow: "inset 0 0 0 0.018em rgba(255,215,126,0.68)",
                  } : {
                    background: accent,
                    inset: "auto 0 -0.035em", height: "0.063em", borderRadius: "1em",
                    transform: "scaleX(" + gain + ")", transformOrigin: "left center",
                  }),
                }} />}
                {word === emphasis && style === "numeral" ?
                  <NumeralWord text={label} age={age} duration={rollTime} /> :
                  word === emphasis && style === "rise" ?
                    <RisingWord text={label} age={age} /> : label}
              </span>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
