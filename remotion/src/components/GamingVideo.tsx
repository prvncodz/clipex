import { AbsoluteFill, OffthreadVideo, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "./Captions";
import { fontFaceCSS } from "../styles/fonts";
import type { Crop, ShortVideoProps } from "../types";

type Source = Pick<ShortVideoProps, "clipSrc" | "sourceWidth" | "sourceHeight">;

function Panel({ clipSrc, sourceWidth, sourceHeight, crop, top, width, height, muted }: Source & {
  crop: Crop; top: number; width: number; height: number; muted: boolean;
}) {
  const scale = Math.max(width / crop.w, height / crop.h);
  return (
    <div style={{ position: "absolute", top, width, height, overflow: "hidden" }}>
      <OffthreadVideo src={clipSrc} muted={muted} style={{
        position: "absolute", width: sourceWidth * scale, height: sourceHeight * scale,
        left: width / 2 - (crop.x + crop.w / 2) * scale,
        top: height / 2 - (crop.y + crop.h / 2) * scale,
      }} />
    </div>
  );
}

type GamingProps = Source & Pick<ShortVideoProps, "captions" | "captionStyle"> & {
  layout: NonNullable<ShortVideoProps["gaming"]>; title: string;
};

export function GamingVideo({ layout, title, captions, captionStyle, ...source }: GamingProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const showTitle = Boolean(title) && frame < fps * 2;
  const seam = layout.facecam ? Math.round(height / 3) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "black", fontFamily: "Arial, sans-serif" }}>
      <style>{fontFaceCSS}</style>
      {layout.facecam && <Panel {...source} crop={layout.facecam} top={0}
        width={width} height={seam} muted />}
      <Panel {...source} crop={layout.gameplay} top={seam}
        width={width} height={height - seam} muted={false} />
      {showTitle ? <div style={{
        position: "absolute", left: "50%", top: seam || height * 0.19,
        transform: "translate(-50%, -50%)", textAlign: "center",
        width: "88%", boxSizing: "border-box", overflowWrap: "anywhere",
        background: "white", borderRadius: 44, padding: "24px 32px",
        fontSize: 64, fontWeight: 700, lineHeight: 1.12, color: "#121212",
      }}>{title}</div> : <Captions captions={captions} style={captionStyle}
        placement={{ kind: "gaming", centerY: seam || height * 0.19 }} />}
    </AbsoluteFill>
  );
}
