#!/usr/bin/env node
/**
 * Bundle-once-render-many orchestrator for Clipex.
 *
 * Bundles the Remotion project once and renders each approved segment
 * in sequential frame ranges sized to the available RAM.
 *
 * Usage:
 *   node render.mjs \
 *     --segments /tmp/clipex/approved_segments.json \
 *     --reframe /tmp/clipex/reframe.json \
 *     --captions /tmp/clipex/transcript.json \
 *     --style bold \
 *     --clips-dir /tmp/clipex/clips/ \
 *     --output-dir /tmp/clipex/render/
 *
 * IMPORTANT: Uses selectComposition() before renderMedia() to resolve
 * calculateMetadata (dynamic duration per segment).
 */
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { memoryBudget } from "../scripts/memory_budget.mjs";
import path from "path";
import fs from "fs";
import http from "http";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, "");
    parsed[key] = args[i + 1];
  }
  return parsed;
}

async function renderSegment({ composition, serveUrl, inputProps, clipPath, outputPath }) {
  const budget = memoryBudget();
  let chunkFrames = Math.max(1, Math.floor(composition.fps * budget.chunkSeconds));
  let { threads, cacheMiB } = budget;
  const workDir = fs.mkdtempSync(path.join(path.dirname(outputPath), ".render-"));
  const parts = [];

  console.log(JSON.stringify({ action: "render_budget", ...budget, chunkFrames }));

  async function renderRange(start, end) {
    const filename = `frames-${start}.mp4`;
    try {
      await renderMedia({
        composition,
        serveUrl,
        inputProps,
        codec: "h264",
        crf: 18,
        outputLocation: path.join(workDir, filename),
        frameRange: [start, end],
        muted: true,
        concurrency: threads,
        offthreadVideoThreads: threads,
        offthreadVideoCacheSizeInBytes: cacheMiB * 1024 ** 2,
        disallowParallelEncoding: threads <= 2,
        ffmpegOverride: ({ args }) => [
          "-filter_threads", String(threads),
          "-threads:v", String(threads),
          ...args.slice(0, -1),
          "-threads:v", String(threads),
          args.at(-1),
        ],
      });
      parts.push(filename);
      console.log(JSON.stringify({ action: "render_chunk", start, end, status: "complete" }));
    } catch (error) {
      const memoryFailure = /out of memory|cannot allocate memory|bad_alloc|sigkill|oom|target closed|page crashed/i.test(String(error));
      if (!memoryFailure || (end === start && threads === 1 && cacheMiB === 32)) throw error;
      threads = 1;
      cacheMiB = 32;
      chunkFrames = Math.min(chunkFrames, Math.ceil((end - start + 1) / 2));
      console.log(JSON.stringify({ action: "render_chunk", start, end, status: "retrying", error: error.message }));
      const middle = Math.floor((start + end) / 2);
      await renderRange(start, middle);
      if (middle < end) await renderRange(middle + 1, end);
    }
  }

  try {
    for (let start = 0; start < composition.durationInFrames;) {
      const end = Math.min(start + chunkFrames, composition.durationInFrames) - 1;
      await renderRange(start, end);
      start = end + 1;
    }

    const manifest = path.join(workDir, "frames.ffconcat");
    fs.writeFileSync(manifest, parts.map((part) => `file '${part}'\n`).join(""));
    const joined = path.join(workDir, "joined.mp4");
    // Use one continuous audio track so AAC padding cannot introduce gaps at joins.
    execFileSync("ffmpeg", [
      "-nostdin", "-v", "error",
      "-f", "concat", "-safe", "1", "-i", manifest,
      "-threads", "1", "-i", clipPath,
      "-map", "0:v:0", "-map", "1:a:0?", "-c:v", "copy",
      "-c:a", "aac", "-b:a", "192k", "-threads:a", "1",
      "-t", String(composition.durationInFrames / composition.fps),
      "-movflags", "+faststart", joined,
    ], { stdio: "inherit" });
    fs.renameSync(joined, outputPath);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs();

  const segmentsPath = args.segments;
  const reframePath = args.reframe;
  const captionsPath = args.captions;
  const clipsDir = args["clips-dir"];
  const outputDir = args["output-dir"] || "/tmp/clipex/render/";

  if (!segmentsPath || !reframePath || !captionsPath || !clipsDir) {
    console.error(JSON.stringify({
      error: "Missing required arguments",
      usage: "node render.mjs --segments FILE --reframe FILE --captions FILE --clips-dir DIR [--style bold|bounce|clean|numeral|rise|studio] [--output-dir DIR]",
    }));
    process.exit(1);
  }

  // Load data files
  const segmentsData = JSON.parse(fs.readFileSync(segmentsPath, "utf-8"));
  const reframeData = JSON.parse(fs.readFileSync(reframePath, "utf-8"));
  const transcriptData = JSON.parse(fs.readFileSync(captionsPath, "utf-8"));

  const segments = segmentsData.segments;
  const allCaptions = transcriptData.captions;

  // Ensure output directory exists
  fs.mkdirSync(outputDir, { recursive: true });

  // Start a local HTTP server to serve clip files.
  // Remotion's renderer proxy only supports http/https URLs, not file://.
  const clipServer = http.createServer((req, res) => {
    const filePath = path.join(clipsDir, decodeURIComponent(req.url.slice(1)));
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "video/mp4" });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => clipServer.listen(0, "127.0.0.1", resolve));
  const clipServerPort = clipServer.address().port;
  const clipBaseUrl = `http://127.0.0.1:${clipServerPort}`;
  console.log(JSON.stringify({ action: "clip_server", port: clipServerPort, url: clipBaseUrl }));

  console.log(JSON.stringify({ action: "bundle", status: "starting" }));
  const startBundle = Date.now();

  // Bundle once
  const serveUrl = await bundle({
    entryPoint: path.resolve(__dirname, "src/index.ts"),
    publicDir: path.resolve(__dirname, "public"),
  });

  const bundleTime = ((Date.now() - startBundle) / 1000).toFixed(1);
  console.log(JSON.stringify({ action: "bundle", status: "complete", time_sec: bundleTime }));

  const results = [];

  try {
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const segId = seg.id ?? (i + 1);
      const clipName = `clip_${String(segId).padStart(2, "0")}.mp4`;
      const clipPath = path.resolve(clipsDir, clipName);
      const outputPath = path.resolve(outputDir, `short_${String(segId).padStart(2, "0")}.mp4`);

      if (!fs.existsSync(clipPath)) {
        console.error(JSON.stringify({ error: `Clip not found: ${clipPath}` }));
        results.push({ segment: segId, output: outputPath, status: "failed" });
        continue;
      }

      // Get reframe data for this clip
      const reframe = reframeData.clips?.[clipName] || {};
      const isGaming = segmentsData.content_type === "gaming";
      const isPodcast = (seg.content_type || segmentsData.content_type) === "podcast";
      if (!isGaming && !reframe.crop) {
        console.error(JSON.stringify({
          warning: `No reframe data for ${clipName}, using default 9:16 center crop for 1920x1080`,
        }));
      }
      const crop = reframe.crop || { x: 0, y: 0, w: 607, h: 1080 };
      const cropKeyframes = reframe.crop_keyframes || [];

      // Get source resolution from reframe data
      const [srcW, srcH] = (reframe.source_resolution || "1920x1080")
        .split("x")
        .map(Number);

      if (isGaming) {
        const validCrop = (r) => r && [r.x, r.y, r.w, r.h].every(Number.isFinite)
          && r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0
          && r.x + r.w <= srcW && r.y + r.h <= srcH;
        if (!reframe.source_resolution || !validCrop(seg.gaming?.gameplay)
            || (seg.gaming.facecam !== null && !validCrop(seg.gaming.facecam))) {
          throw new Error(`Invalid gaming crop or source resolution for ${clipName}`);
        }
      }

      // Extract captions for this segment's time range (in milliseconds)
      const segStartMs = seg.start * 1000;
      const segEndMs = seg.end * 1000;
      const segCaptions = allCaptions
        .filter((c) => c.startMs >= segStartMs && c.endMs <= segEndMs)
        .map((c) => ({
          text: c.text,
          startMs: c.startMs - segStartMs, // Offset to clip-local time
          endMs: c.endMs - segStartMs,
        }));

      const durationInSeconds = seg.end - seg.start;

      const inputProps = {
        ...(isGaming && { gaming: seg.gaming }),
        podcast: isPodcast,
        clipSrc: `${clipBaseUrl}/${clipName}`,
        sourceWidth: srcW,
        sourceHeight: srcH,
        crop,
        cropKeyframes,
        captions: segCaptions,
        captionStyle: args.style || seg.style || segmentsData.style || (isPodcast ? "numeral" : "bold"),
        hookLine1: seg.hook_line1 || "",
        hookLine2: seg.hook_line2 || "",
        durationInSeconds,
      };

      console.log(JSON.stringify({
        action: "render",
        segment: i + 1,
        total: segments.length,
        duration: `${durationInSeconds.toFixed(1)}s`,
        status: "starting",
      }));

      // Retry once on failure before skipping this segment
      let rendered = false;
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const startRender = Date.now();

          // selectComposition resolves calculateMetadata for dynamic duration
          const composition = await selectComposition({
            serveUrl,
            id: "ShortVideo",
            inputProps,
          });

          await renderSegment({ composition, serveUrl, inputProps, clipPath, outputPath });

          const renderTime = ((Date.now() - startRender) / 1000).toFixed(1);
          const fileSizeMB = (fs.statSync(outputPath).size / 1024 / 1024).toFixed(1);

          const result = {
            action: "render",
            segment: i + 1,
            output: outputPath,
            duration: `${durationInSeconds.toFixed(1)}s`,
            render_time_sec: renderTime,
            file_size_mb: fileSizeMB,
            status: "complete",
          };

          results.push(result);
          console.log(JSON.stringify(result));
          rendered = true;
          break;
        } catch (renderErr) {
          if (attempt < maxAttempts) {
            console.log(JSON.stringify({
              action: "render",
              segment: i + 1,
              status: "retrying",
              attempt,
              error: renderErr.message,
            }));
          } else {
            console.error(JSON.stringify({
              action: "render",
              segment: i + 1,
              status: "failed",
              error: renderErr.message,
            }));
          }
        }
      }

      if (!rendered) {
        results.push({
          action: "render",
          segment: i + 1,
          output: outputPath,
          status: "failed",
        });
      }
    }
  } finally {
    clipServer.close();
  }

  // Final summary
  console.log(JSON.stringify({
    action: "render_complete",
    segments_rendered: results.filter(({ status }) => status === "complete").length,
    total_segments: segments.length,
    output_dir: outputDir,
    results,
  }));
  if (results.some(({ status }) => status === "failed")) process.exitCode = 1;
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message, stack: err.stack }));
  process.exit(1);
});
