#!/usr/bin/env python3
"""
Clean-room commercial-safe FFmpeg seamless loop & 3x2 QA contact-sheet builder
for dynamic CG videos (Mode 3 of pixel-live2d-local-rig).

Features:
- Strips unwanted AI audio tracks (-an)
- Supports 'xfade' (invisible tail-to-head crossfade for one-way motion like petals/rain/blink)
  and 'pingpong' (forward + trimmed reverse for water/breathing glow)
- Supports 'vp9' (.webm, recommended for RPG Maker MZ / RPG Paper Maker / HTML5) and 'h264' (.mp4)
- Optional 3x2 contact sheet extraction for automated visual QA (zero camera drift / zero face drift)
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path


def probe_duration(src: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(src),
    ]
    out = subprocess.check_output(cmd, text=True).strip()
    return float(out)


def build_loop(
    src: Path,
    dst: Path,
    mode: str,
    xfade_s: float,
    codec: str,
    crf: int,
) -> float:
    dur = probe_duration(src)
    if mode == "xfade":
        fade = min(xfade_s, max(0.2, dur * 0.25))
        offset = max(0.1, dur - 2.0 * fade)
        fc = (
            f"[0:v]split=2[v1][v2];"
            f"[v1]trim=start={fade:.3f}:end={dur:.3f},setpts=PTS-STARTPTS[main];"
            f"[v2]trim=start=0:end={fade:.3f},setpts=PTS-STARTPTS[head];"
            f"[main][head]xfade=transition=fade:duration={fade:.3f}:offset={offset:.3f},"
            f"format=yuv420p[out]"
        )
    elif mode == "pingpong":
        fc = (
            "[0:v]split=2[f][r];"
            "[r]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[rev];"
            "[f][rev]concat=n=2:v=1:a=0,format=yuv420p[out]"
        )
    else:
        raise ValueError(f"Unsupported mode: {mode}")

    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        str(src),
        "-filter_complex",
        fc,
        "-map",
        "[out]",
        "-an",
    ]
    if codec == "vp9":
        cmd += ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", str(crf), "-row-mt", "1"]
    elif codec == "h264":
        cmd += ["-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-movflags", "+faststart"]
    else:
        raise ValueError(f"Unsupported codec: {codec}")

    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd.append(str(dst))
    subprocess.run(cmd, check=True)
    return probe_duration(dst)


def make_contact_sheet(video: Path, sheet_path: Path, tile_w: int = 480) -> None:
    dur = probe_duration(video)
    fps = 6.0 / max(dur, 0.1)
    sheet_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        str(video),
        "-vf",
        f"fps={fps:.4f},scale={tile_w}:-2:flags=neighbor,tile=3x2",
        "-frames:v",
        "1",
        str(sheet_path),
    ]
    subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build silent seamless loop CG video & 3x2 QA sheet.")
    parser.add_argument("--input", required=True, help="Input video file path")
    parser.add_argument("--output", required=True, help="Output video path (.webm or .mp4)")
    parser.add_argument("--mode", choices=["xfade", "pingpong"], default="xfade", help="Loop mode")
    parser.add_argument("--xfade", type=float, default=1.2, help="Crossfade duration in seconds (xfade mode)")
    parser.add_argument("--codec", choices=["vp9", "h264"], default="vp9", help="Output video codec (vp9=.webm recommended for games)")
    parser.add_argument("--crf", type=int, default=26, help="Quality CRF (lower = higher quality)")
    parser.add_argument("--contact-sheet", default="", help="Optional path to save 3x2 QA contact sheet PNG")
    args = parser.parse_args()

    src = Path(args.input)
    dst = Path(args.output)
    out_dur = build_loop(src, dst, args.mode, args.xfade, args.codec, args.crf)

    report = {
        "input": str(src.resolve()),
        "output": str(dst.resolve()),
        "mode": args.mode,
        "codec": args.codec,
        "audioStripped": True,
        "outputDurationSec": round(out_dur, 3),
        "outputSizeBytes": dst.stat().st_size,
    }
    if args.contact_sheet:
        sheet = Path(args.contact_sheet)
        make_contact_sheet(dst, sheet)
        report["contactSheet"] = str(sheet.resolve())

    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
