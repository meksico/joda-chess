"""Slice the Phase 1 roadmap illustration sheet into 28 transparent WebP assets."""

from __future__ import annotations

import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

SOURCE_RELATIVE_PATH: Path = Path(
    "docs/MLP/mini-game-illustrations/roadmap-mini-game-assets.png"
)
OUTPUT_RELATIVE_ROOT: Path = Path("frontend/public/roadmap-tiles")

TILE_WIDTH: int = 184
TILE_HEIGHT: int = 144
TILE_SOLID_BOT_Y: int = 138
TILE_INTERIOR_PROBE: tuple[int, int] = (92, 95)

STAR_WIDTH: int = 148
STAR_HEIGHT: int = 82
STAR_BOT_Y: int = 78
STAR_INTERIOR_PROBE: tuple[int, int] = (74, 62)

# (module_id, crop_w, crop_h, crop_x, crop_y, pad_x, pad_y)
PHASE_1_TILE_SPECS: tuple[tuple[str, int, int, int, int, int, int], ...] = (
    ("mg_1_1_1", 178, 142, 45, 13, 4, 0),
    ("mg_1_1_2", 180, 121, 259, 33, 2, 21),
    ("mg_1_1_3", 180, 124, 474, 31, 2, 18),
    ("mg_1_1_4", 179, 132, 690, 22, 3, 10),
    ("mg_1_1_5", 180, 128, 905, 27, 2, 14),
    ("mg_1_1_6", 180, 123, 1120, 31, 2, 19),
    ("mg_1_2_1", 177, 130, 45, 181, 4, 11),
    ("mg_1_2_2", 180, 128, 259, 183, 2, 13),
    ("mg_1_2_3", 180, 114, 474, 197, 2, 27),
    ("mg_1_2_4", 179, 114, 690, 197, 4, 27),
    ("mg_1_2_5", 179, 131, 905, 180, 3, 10),
    ("mg_1_2_6", 180, 123, 1120, 188, 2, 18),
    ("mg_1_3_1", 178, 112, 45, 356, 4, 29),
    ("mg_1_3_2", 180, 120, 259, 348, 2, 21),
    ("mg_1_3_3", 179, 120, 475, 348, 4, 21),
    ("mg_1_3_4", 179, 121, 690, 347, 4, 20),
    ("mg_1_3_5", 179, 112, 905, 356, 4, 29),
    ("mg_1_3_6", 180, 135, 1120, 333, 2, 6),
    ("mg_1_4_1", 161, 109, 53, 501, 12, 32),
    ("mg_1_4_2", 161, 109, 268, 501, 12, 32),
    ("mg_1_4_3", 168, 107, 480, 503, 8, 35),
    ("mg_1_4_4", 169, 117, 694, 493, 8, 25),
    ("mg_1_4_5", 162, 109, 913, 501, 12, 32),
    ("mg_1_4_6", 172, 121, 1124, 489, 6, 20),
)

LOCKED_CROP: tuple[int, int, int, int] = (128, 79, 285, 643)
LOCKED_SCALE: tuple[int, int] = (172, 106)
LOCKED_PAD: tuple[int, int] = (6, 35)

# (filename, crop_w, crop_h, crop_x, crop_y, pad_x, pad_y)
STAR_SPECS: tuple[tuple[str, int, int, int, int, int, int], ...] = (
    ("stars_1.webp", 64, 78, 532, 643, 42, 1),
    ("stars_2.webp", 98, 73, 730, 648, 25, 6),
    ("stars_3.webp", 143, 77, 923, 644, 2, 2),
)


@dataclass(frozen=True)
class SpriteJob:
    """Single ffmpeg crop/pad/encode specification and verification expectations."""

    out_path: Path
    vf: str
    width: int
    height: int
    interior_probe: tuple[int, int]
    clean_bottom_rows: tuple[int, ...] = ()


def _find_ffmpeg() -> str:
    """Locate ffmpeg executable on PATH or under ~/.local/bin."""
    found = shutil.which("ffmpeg")
    if found is not None:
        return found
    fallback = Path.home() / ".local" / "bin" / "ffmpeg"
    if fallback.is_file():
        return str(fallback)
    raise FileNotFoundError("ffmpeg executable not found on PATH or ~/.local/bin/ffmpeg")


def _encode_sprite(
    ffmpeg_bin: str,
    src_path: Path,
    out_path: Path,
    vf: str,
    pix_fmt: str,
) -> None:
    """Crop, pad onto transparent RGBA canvas, and encode one WebP sprite."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-i",
        str(src_path),
        "-vf",
        vf,
        "-c:v",
        "libwebp",
        "-lossless",
        "0",
        "-quality",
        "88",
        "-compression_level",
        "6",
        "-pix_fmt",
        pix_fmt,
        str(out_path),
    ]
    subprocess.run(cmd, check=True)


def _alpha_at(raw_rgba: bytes, width: int, x: int, y: int) -> int:
    """Read alpha byte at (x, y) from a tightly packed RGBA buffer."""
    return raw_rgba[(y * width + x) * 4 + 3]


def _verify_webp(ffmpeg_bin: str, job: SpriteJob) -> str | None:
    """Return error string if WebP magic header, dimensions, alpha, or crop fail."""
    data = job.out_path.read_bytes()
    if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        return f"{job.out_path.name}: invalid RIFF/WEBP header"

    cmd = [
        ffmpeg_bin,
        "-v",
        "error",
        "-i",
        str(job.out_path),
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    expected_len = job.width * job.height * 4
    if len(raw) != expected_len:
        return f"{job.out_path.name}: decoded size {len(raw)} != {expected_len}"

    corners = (
        (1, 1),
        (job.width - 2, 1),
        (1, job.height - 2),
        (job.width - 2, job.height - 2),
    )
    for cx, cy in corners:
        corner_a = _alpha_at(raw, job.width, cx, cy)
        if corner_a != 0:
            return (
                f"{job.out_path.name}: exterior corner ({cx}, {cy}) "
                f"alpha {corner_a} != 0"
            )

    px, py = job.interior_probe
    interior_a = _alpha_at(raw, job.width, px, py)
    if interior_a != 255:
        return (
            f"{job.out_path.name}: interior probe ({px}, {py}) "
            f"alpha {interior_a} != 255"
        )

    for row_y in job.clean_bottom_rows:
        row_max_a = max(_alpha_at(raw, job.width, x, row_y) for x in range(job.width))
        if row_max_a != 0:
            return (
                f"{job.out_path.name}: bottom row y={row_y} max alpha "
                f"{row_max_a} != 0 (caption bleed)"
            )
    return None


def _build_jobs(out_root: Path) -> list[SpriteJob]:
    """Assemble all 28 slicing jobs (24 Phase 1 tiles + locked + 3 star badges)."""
    phase1_dir = out_root / "phase_1"
    shared_dir = out_root / "shared"
    jobs: list[SpriteJob] = []

    for module_id, cw, ch, cx, cy, px, py in PHASE_1_TILE_SPECS:
        vf = (
            f"format=rgba,crop={cw}:{ch}:{cx}:{cy},"
            f"pad={TILE_WIDTH}:{TILE_HEIGHT}:{px}:{py}:color=0x00000000"
        )
        clean_rows = (141, 142, 143) if module_id == "mg_1_4_6" else (142, 143)
        jobs.append(
            SpriteJob(
                out_path=phase1_dir / f"{module_id}.webp",
                vf=vf,
                width=TILE_WIDTH,
                height=TILE_HEIGHT,
                interior_probe=TILE_INTERIOR_PROBE,
                clean_bottom_rows=clean_rows,
            )
        )

    lcw, lch, lcx, lcy = LOCKED_CROP
    lsw, lsh = LOCKED_SCALE
    lpx, lpy = LOCKED_PAD
    locked_vf = (
        f"format=rgba,crop={lcw}:{lch}:{lcx}:{lcy},"
        f"scale={lsw}:{lsh}:flags=lanczos,"
        f"pad={TILE_WIDTH}:{TILE_HEIGHT}:{lpx}:{lpy}:color=0x00000000"
    )
    jobs.append(
        SpriteJob(
            out_path=shared_dir / "locked.webp",
            vf=locked_vf,
            width=TILE_WIDTH,
            height=TILE_HEIGHT,
            interior_probe=TILE_INTERIOR_PROBE,
            clean_bottom_rows=(142, 143),
        )
    )

    for filename, cw, ch, cx, cy, px, py in STAR_SPECS:
        vf = (
            f"format=rgba,crop={cw}:{ch}:{cx}:{cy},"
            f"pad={STAR_WIDTH}:{STAR_HEIGHT}:{px}:{py}:color=0x00000000"
        )
        jobs.append(
            SpriteJob(
                out_path=shared_dir / filename,
                vf=vf,
                width=STAR_WIDTH,
                height=STAR_HEIGHT,
                interior_probe=STAR_INTERIOR_PROBE,
            )
        )

    return jobs


def slice_roadmap_tiles(repo_root: Path) -> tuple[int, int]:
    """Generate and verify all 28 roadmap WebP assets; return (file_count, total_bytes)."""
    ffmpeg_bin = _find_ffmpeg()
    src_path = repo_root / SOURCE_RELATIVE_PATH
    if not src_path.is_file():
        raise FileNotFoundError(f"Missing source sheet: {src_path}")

    out_root = repo_root / OUTPUT_RELATIVE_ROOT
    jobs = _build_jobs(out_root)
    pix_fmt = "yuva420p"
    file_count = 0
    total_bytes = 0

    for idx, job in enumerate(jobs):
        _encode_sprite(ffmpeg_bin, src_path, job.out_path, job.vf, pix_fmt)
        err = _verify_webp(ffmpeg_bin, job)
        if err is not None and idx == 0 and pix_fmt == "yuva420p":
            pix_fmt = "bgra"
            _encode_sprite(ffmpeg_bin, src_path, job.out_path, job.vf, pix_fmt)
            err = _verify_webp(ffmpeg_bin, job)
        if err is not None:
            raise ValueError(err)

        file_count += 1
        total_bytes += job.out_path.stat().st_size

    return file_count, total_bytes


def main() -> int:
    """CLI entrypoint for slicing all 28 Phase 1 roadmap tile and star WebP assets."""
    repo_root = Path(__file__).resolve().parent.parent
    count, total_bytes = slice_roadmap_tiles(repo_root)
    size_kb = total_bytes / 1024.0
    print(
        f"ROADMAP TILES VERIFIED: {count}/28 WebP assets "
        f"({TILE_WIDTH}x{TILE_HEIGHT} tiles, {STAR_WIDTH}x{STAR_HEIGHT} stars) "
        f"· {size_kb:.1f} KB total"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
