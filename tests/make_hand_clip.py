#!/usr/bin/env python3
"""Build tests/fixtures/hand.y4m from the CC0 hand photograph.

Chromium's --use-file-for-fake-video-capture flag plays a Y4M file as the
webcam. The still is mirrored and placed beside itself so two open hands
sit apart on a white field: the Stag seal.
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

    # 1600x900 keeps both hands large, with a clear gap so the tracker
    # does not merge them. The right copy is flipped and slightly smaller.
    filt = (
        "[1:v]scale=666:500,split=2[L][R0];"
        "[R0]hflip,scale=620:466[R];"
        "[0:v][L]overlay=x=48:y=200:format=auto[tmp];"
        "[tmp][R]overlay=x=W-w-48:y=217:format=auto"
    )
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=white:s=1600x900:r=30:d=1.2",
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
    data = OUT.read_bytes()
    head, _, rest = data.partition(b"\n")
    if b"C420mpeg" in head:
        head = head.replace(b"C420mpeg", b"C420jpeg")
        OUT.write_bytes(head + b"\n" + rest)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
