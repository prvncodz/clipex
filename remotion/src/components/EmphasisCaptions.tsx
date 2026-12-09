import { Easing, interpolate } from "remotion";

export function NumeralWord({ text, age, duration }: {
  text: string;
  age: number;
  duration: number;
}) {
  const progress = interpolate(age, [0, duration], [0, 1], {
    easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const rolling = age >= 0 && progress < 1;

  return Array.from(text, (char, index) => {
    if (!/^[0-9]$/.test(char)) return char;
    const offset = (index % 2 + 2) * (1 - progress);
    const step = Math.floor(offset);
    const digit = Number(char) + step;
    return (
      <span key={index} style={{ display: "inline-block", position: "relative" }}>
        <span style={{ visibility: rolling ? "hidden" : "visible" }}>{char}</span>
        {rolling && <span style={{ position: "absolute", inset: 0, clipPath: "inset(0.07em 0 0.065em)" }}>
          <span style={{ position: "absolute", inset: 0, transform: "translateY(" + (step - offset) * 100 + "%)" }}>
            {digit % 10}
          </span>
          <span style={{ position: "absolute", inset: 0, transform: "translateY(" + (step + 1 - offset) * 100 + "%)" }}>
            {(digit + 1) % 10}
          </span>
        </span>}
      </span>
    );
  });
}

export function RisingWord({ text, age }: { text: string; age: number }) {
  return Array.from(text, (char, index) => (
    <span key={index} style={{
      display: "inline-block",
      transform: "translateY(" + (age < 0 ? 0 : interpolate(age - index * 7, [0, 125], [0.22, 0], {
        easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp",
      })) + "em)",
    }}>{char}</span>
  ));
}
