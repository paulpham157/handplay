#!/usr/bin/env python3
"""Build tests/fixtures/hand.y4m from the CC0 hand photograph.

Chromium's --use-file-for-fake-video-capture flag plays a Y4M (or MJPEG)
file as the webcam. The still is cropped and slid left-to-right so the
index fingertip travels quickly enough to count as a slice.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "tests" / "fixtures" / "linke-hand.jpg"
OUT = ROOT / "tests" / "fixtures" / "hand.y4m"


def main() -> None:
    if not SRC.exists():
        sys.exit(f"missing hand photo: {SRC}")
    script_mtime = Path(__file__).stat().st_mtime
    if (
        OUT.exists()
        and OUT.stat().st_mtime >= SRC.stat().st_mtime
        and OUT.stat().st_mtime >= script_mtime
    ):
        print(f"up to date {OUT}")
        return

    # 960x720 keeps the hand large. Two quick swipes per 0.7s, so a slow
    # detector still samples the fingertip while it is moving fast.
    filt = (
        "[1:v]scale=-1:500[h];"
        "[0:v][h]overlay="
        "x='16+210*if(lt(mod(t\\,0.7),0.16),mod(t\\,0.7)/0.16,"
        "if(lt(mod(t\\,0.7),0.32),1-(mod(t\\,0.7)-0.16)/0.16,0))':"
        "y=110"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "color=c=white:s=960x720:r=30:d=2",
        "-i",
        str(SRC),
        "-filter_complex",
        filt,
        "-pix_fmt",
        "yuv420p",
        "-f",
        "yuv4mpegpipe",
        str(OUT),
    ]
    subprocess.check_call(cmd)
    # Chromium's Y4M reader is happiest with the jpeg colorspace tag.
    data = OUT.read_bytes()
    head, _, rest = data.partition(b"\n")
    if b"C420mpeg" in head:
        head = head.replace(b"C420mpeg", b"C420jpeg")
        OUT.write_bytes(head + b"\n" + rest)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
