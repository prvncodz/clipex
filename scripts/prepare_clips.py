#!/usr/bin/env python3
"""Extract snapped segments and generate their reframe metadata in a fresh directory."""

import argparse
import json
import math
from pathlib import Path
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--segments", required=True, type=Path, help="Snapped segments JSON")
    parser.add_argument("--work-dir", required=True, type=Path, help="Run directory for clips/ and reframe.json")
    parser.add_argument("--zoom", type=float)
    parser.add_argument("--no-cursor-track", action="store_true")
    args = parser.parse_args()

    data = json.loads(args.segments.read_text())
    content_type = data.get("content_type")
    if content_type not in ("gaming", "podcast", "screen", "talking-head"):
        parser.error("Snapped segments must specify a supported content_type")
    segments = data["segments"]
    if not segments:
        parser.error("Snapped segments must contain at least one clip")

    clip_ids = set()
    for index, segment in enumerate(segments, 1):
        clip_id = segment.get("id")
        if clip_id is None:
            clip_id = index
        if type(clip_id) is not int or clip_id < 1 or clip_id in clip_ids:
            parser.error(f"Segment {index} needs a unique positive integer id")
        clip_ids.add(clip_id)
        start, end = segment["start"], segment["end"]
        if not (math.isfinite(start) and math.isfinite(end) and 0 <= start < end):
            parser.error(f"Segment {clip_id} needs a finite, increasing interval")

    clips = args.work_dir / "clips"
    reframe = args.work_dir / "reframe.json"
    if reframe.exists():
        parser.error(f"Reframe already exists at {reframe}. Use a fresh work directory.")
    try:
        clips.mkdir(parents=True)
    except FileExistsError:
        parser.error(f"Clips already exist at {clips}. Use a fresh work directory.")

    scripts = Path(__file__).resolve().parent
    accurate = content_type in ("gaming", "podcast")
    if accurate:
        threads = subprocess.check_output(
            ["node", scripts / "memory_budget.mjs"], text=True
        ).strip()

    for index, segment in enumerate(segments, 1):
        clip_id = segment.get("id")
        if clip_id is None:
            clip_id = index
        start, end = segment["start"], segment["end"]
        command = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error"]
        if accurate:
            command += ["-threads", threads, "-ss", str(start), "-i", args.input,
                        "-t", str(end - start), "-map", "0:v:0", "-map", "0:a:0?",
                        "-c:v", "libx264", "-threads", threads, "-preset", "fast",
                        "-crf", "18", "-c:a", "aac"]
        else:
            command += ["-ss", str(start), "-to", str(end), "-i", args.input, "-c", "copy"]
        subprocess.run([*command, clips / f"clip_{clip_id:02d}.mp4"], check=True)

    command = [sys.executable, scripts / "compute_reframe.py", "--clips-dir", clips,
               "--content-type", content_type, "--output", reframe]
    if args.zoom is not None:
        command += ["--zoom", str(args.zoom)]
    if args.no_cursor_track:
        command.append("--no-cursor-track")
    subprocess.run(command, check=True)


if __name__ == "__main__":
    main()
