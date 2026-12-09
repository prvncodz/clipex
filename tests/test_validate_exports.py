"""Exercise the validator against generated exports and unusual paths."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


def make_media(path, size="1080x1920", audio="sine=frequency=440:sample_rate=48000"):
    subprocess.run([
        "ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"color=size={size}:rate=30",
        "-f", "lavfi", "-i", audio, "-t", "3.3", "-c:v", "libx264",
        "-threads", "1", "-preset", "ultrafast", "-c:a", "aac", path,
    ], check=True)


def probe(script, directory, expected_status, expected_files):
    result = subprocess.run(["bash", script, "--output-dir", directory],
                            capture_output=True, text=True)
    try:
        data = json.loads(result.stdout)
        files = {item["file"]: item["pass"] for item in data.get("files", [])}
        passed = (result.returncode == 0) == expected_status
        passed = passed and data["pass"] is expected_status and files == expected_files
        return {"passed": passed, "exit": result.returncode, "json": data}
    except (ValueError, KeyError, TypeError):
        return {"passed": False, "exit": result.returncode, "stdout": result.stdout}


class ValidateExportsTest(unittest.TestCase):
    def test_generated_media_and_paths(self):
        script = Path(__file__).resolve().parents[1] / "scripts" / "validate.sh"
        with tempfile.TemporaryDirectory(prefix="validator-probe-") as temp:
            root = Path(temp)
            fixture = root / "fixture.mp4"
            make_media(fixture)
            name = "short_01_yt.mp4"
            special = 'short_02_"\\\n_yt.mp4'
            for case in ("valid", "special", "mixed", "wrong-resolution", "silent", "empty"):
                (root / case).mkdir()
            for case, filename in (("valid", name), ("special", special), ("mixed", name)):
                shutil.copyfile(fixture, root / case / filename)
            (root / "mixed" / special).write_text("not an MP4")
            make_media(root / "wrong-resolution" / name, size="720x1280")
            make_media(root / "silent" / name, audio="anullsrc=r=48000:cl=stereo")
            for case, location, status, files in (
                ("valid", root / "valid", True, {name: True}),
                ("special", root / "special", True, {special: True}),
                ("missing", root / 'missing"\\\n', False, {}),
                ("mixed", root / "mixed", False, {name: True, special: False}),
                ("wrong-resolution", root / "wrong-resolution", False, {name: False}),
                ("silent", root / "silent", False, {name: False}),
                ("empty", root / "empty", False, {}),
            ):
                with self.subTest(case=case):
                    outcome = probe(script, location, status, files)
                    self.assertTrue(outcome["passed"], outcome)


if __name__ == "__main__":
    unittest.main()
