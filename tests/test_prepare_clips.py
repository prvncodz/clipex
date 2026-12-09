import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "prepare_clips.py"


class PrepareClipsTest(unittest.TestCase):
    def test_precise_gaming_cut_without_audio_and_with_nonsequential_id(self):
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            source = work / "source clip.mp4"
            segments = work / "snapped segments.json"
            subprocess.run([
                "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                "testsrc2=size=160x90:rate=30", "-t", "5", "-c:v", "libx264",
                "-g", "120", "-threads", "1", source,
            ], check=True)
            segments.write_text(json.dumps({
                "content_type": "gaming",
                "segments": [{"id": 7, "start": 1.25, "end": 4.5}],
            }))
            command = [sys.executable, SCRIPT, source, "--segments", segments, "--work-dir", work]
            subprocess.run(command, check=True, capture_output=True)
            clip = work / "clips" / "clip_07.mp4"
            probe = subprocess.check_output([
                "ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "csv=p=0", clip,
            ], text=True)
            self.assertAlmostEqual(float(probe), 3.25, delta=0.04)
            reframe = json.loads((work / "reframe.json").read_text())
            self.assertEqual(reframe["clips"][clip.name]["source_resolution"], "160x90")
            original = clip.read_bytes()
            retry = subprocess.run(command, capture_output=True)
            self.assertNotEqual(retry.returncode, 0)
            self.assertEqual(clip.read_bytes(), original)

    def test_duplicate_ids_fail_before_creating_outputs(self):
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            segments = work / "segments.json"
            segments.write_text(json.dumps({
                "content_type": "gaming",
                "segments": [{"id": 2, "start": 0, "end": 3}, {"start": 3, "end": 6}],
            }))
            result = subprocess.run([
                sys.executable, SCRIPT, work / "unused.mp4", "--segments", segments,
                "--work-dir", work,
            ], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("unique positive integer id", result.stderr)
            self.assertFalse((work / "clips").exists())


if __name__ == "__main__":
    unittest.main()
