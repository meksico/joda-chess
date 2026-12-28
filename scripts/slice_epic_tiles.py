"""Slice 9 transparent 1728x2304 RGBA epic-tile sheets into 54 WebP crests."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

SOURCE_THEME_MAP: dict[str, str] = {
    "Gemini_Generated_Image_47f0d9b58938c3f7.png": "sand",
    "Gemini_Generated_Image_83a20bee9e5c062d.png": "monochrome",
    "Gemini_Generated_Image_b0120c2148b4dec7.png": "lavender",
    "Gemini_Generated_Image_b2b9bac21ef54819.png": "forest",
    "Gemini_Generated_Image_b39dba12a3531d54.png": "nordic",
    "Gemini_Generated_Image_bec61e1916c2aef9.png": "walnut",
    "Gemini_Generated_Image_d2ded8f7698c2e04.png": "berry",
    "Gemini_Generated_Image_d681c678b5b4f1f3.png": "ochre",
    "Gemini_Generated_Image_dc13c551c30f0efe.png": "obsidian",
}

CROP_WIDTH: int = 472
CROP_HEIGHT: int = 422

PHASE_CROPS: tuple[tuple[int, int, int], ...] = (
    (1, 86, 322),
    (2, 628, 322),
    (3, 1170, 322),
    (4, 86, 1299),
    (5, 628, 1299),
    (6, 1170, 1299),
)


def _find_ffmpeg() -> str:
    """Locate ffmpeg executable on PATH or under ~/.local/bin."""
    found = shutil.which("ffmpeg")
    if found is not None:
        return found
    fallback = Path.home() / ".local" / "bin" / "ffmpeg"
    if fallback.is_file():
        return str(fallback)
    raise FileNotFoundError("ffmpeg executable not found on PATH or ~/.local/bin/ffmpeg")


def _encode_crest(
    ffmpeg_bin: str,
    src_path: Path,
    out_path: Path,
    crop_x: int,
    crop_y: int,
    pix_fmt: str,
) -> None:
    """Crop one epic crest and encode it as a transparent WebP sprite."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-i",
        str(src_path),
        "-vf",
        f"crop={CROP_WIDTH}:{CROP_HEIGHT}:{crop_x}:{crop_y}",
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


def _alpha_at(raw_rgba: bytes, x: int, y: int) -> int:
    """Read alpha byte at (x, y) from a 472x422 raw RGBA buffer."""
    return raw_rgba[(y * CROP_WIDTH + x) * 4 + 3]


def _verify_webp(ffmpeg_bin: str, webp_path: Path) -> str | None:
    """Return error string if WebP magic header, dimensions, or alpha fail."""
    data = webp_path.read_bytes()
    if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        return f"{webp_path.name}: invalid RIFF/WEBP header"

    cmd = [
        ffmpeg_bin,
        "-v",
        "error",
        "-i",
        str(webp_path),
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
    ]
    raw = subprocess.check_output(cmd)
    expected_len = CROP_WIDTH * CROP_HEIGHT * 4
    if len(raw) != expected_len:
        return f"{webp_path.name}: decoded size {len(raw)} != {expected_len}"

    top_left = _alpha_at(raw, 2, 2)
    top_right = _alpha_at(raw, CROP_WIDTH - 3, 2)
    bottom_center = _alpha_at(raw, CROP_WIDTH // 2, CROP_HEIGHT - 7)
    if top_left != 0 or top_right != 0:
        return (
            f"{webp_path.name}: exterior corners not transparent "
            f"(tl={top_left}, tr={top_right})"
        )
    if bottom_center != 255:
        return f"{webp_path.name}: lower crest center alpha {bottom_center} != 255"
    return None


def slice_all_themes(repo_root: Path) -> tuple[int, int]:
    """Generate and verify all 54 WebP crests; return (file_count, total_bytes)."""
    ffmpeg_bin = _find_ffmpeg()
    src_dir = repo_root / "docs" / "MLP" / "epic-tiles"
    out_root = repo_root / "frontend" / "public" / "epic-tiles"

    pix_fmt = "yuva420p"
    file_count = 0
    total_bytes = 0

    for idx, (filename, theme) in enumerate(SOURCE_THEME_MAP.items()):
        src_path = src_dir / filename
        if not src_path.is_file():
            raise FileNotFoundError(f"Missing source sheet: {src_path}")

        for phase_order, crop_x, crop_y in PHASE_CROPS:
            out_path = out_root / theme / f"phase_{phase_order}.webp"
            _encode_crest(ffmpeg_bin, src_path, out_path, crop_x, crop_y, pix_fmt)
            err = _verify_webp(ffmpeg_bin, out_path)
            if err is not None and idx == 0 and phase_order == 1 and pix_fmt == "yuva420p":
                pix_fmt = "bgra"
                _encode_crest(ffmpeg_bin, src_path, out_path, crop_x, crop_y, pix_fmt)
                err = _verify_webp(ffmpeg_bin, out_path)
            if err is not None:
                raise ValueError(f"{theme}/{err}")

            file_count += 1
            total_bytes += out_path.stat().st_size

    return file_count, total_bytes


def main() -> int:
    """CLI entrypoint for slicing all 9 epic-tile theme sheets."""
    repo_root = Path(__file__).resolve().parent.parent
    count, total_bytes = slice_all_themes(repo_root)
    size_kb = total_bytes / 1024.0
    print(
        f"EPIC TILES VERIFIED: {count}/54 WebP crests "
        f"({CROP_WIDTH}x{CROP_HEIGHT} RGBA) · {size_kb:.1f} KB total"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
