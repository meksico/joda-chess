"""Build a seam-cleaned lossless WebP alpha mask tile for RoadmapTopoBackdrop."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

SOURCE_WIDTH: int = 1125
SOURCE_HEIGHT: int = 2000

CROP_X: int = 260
CROP_Y: int = 265
TILE_WIDTH: int = 562
TILE_HEIGHT: int = 500

# Compass rose center in source coords is (562, 500) -> tile coords (302, 235).
COMPASS_Y_MIN: int = 162
COMPASS_Y_MAX: int = 309
COMPASS_X_MIN: int = 229
COMPASS_X_MAX: int = 375

ALPHA_NOISE_FLOOR: int = 2
ALPHA_SCALE: float = 2.0
MAX_OUTPUT_BYTES: int = 80 * 1024
MAX_SEAM_MEAN_ALPHA: float = 20.0


def _find_ffmpeg() -> str:
    """Locate ffmpeg executable on PATH or under ~/.local/bin."""
    found = shutil.which("ffmpeg")
    if found is not None:
        return found
    fallback = Path.home() / ".local" / "bin" / "ffmpeg"
    if fallback.is_file():
        return str(fallback)
    raise FileNotFoundError("ffmpeg executable not found on PATH or ~/.local/bin/ffmpeg")


def _decode_rgba(ffmpeg_bin: str, image_path: Path) -> bytes:
    """Decode an image file into raw tightly packed RGBA bytes."""
    cmd = [
        ffmpeg_bin,
        "-v",
        "error",
        "-i",
        str(image_path),
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
    ]
    return subprocess.check_output(cmd)


def _extract_cleaned_alpha(raw_rgba: bytes) -> list[list[int]]:
    """Extract 562x500 alpha matrix, smooth wrap edges, and remove internal seams."""
    expected_len = SOURCE_WIDTH * SOURCE_HEIGHT * 4
    if len(raw_rgba) != expected_len:
        raise ValueError(f"Expected {expected_len} RGBA bytes, got {len(raw_rgba)}")

    def src_alpha(sx: int, sy: int) -> int:
        return raw_rgba[(sy * SOURCE_WIDTH + sx) * 4 + 3]

    alpha: list[list[int]] = [
        [src_alpha(CROP_X + cx, CROP_Y + cy) for cx in range(TILE_WIDTH)]
        for cy in range(TILE_HEIGHT)
    ]

    # Smooth 1px outer wrap edges before cleaning internal seams so cx=301..303 at cy=0
    # does not inherit the baked vertical seam line from (562, CROP_Y + TILE_HEIGHT).
    wrap_x = CROP_X + TILE_WIDTH
    for cy in range(TILE_HEIGHT):
        alpha[cy][0] = round((alpha[cy][0] + src_alpha(wrap_x, CROP_Y + cy)) / 2)

    wrap_y = CROP_Y + TILE_HEIGHT
    for cx in range(TILE_WIDTH):
        alpha[0][cx] = round((alpha[0][cx] + src_alpha(CROP_X + cx, wrap_y)) / 2)

    # Clean baked vertical seam columns (source x=561..563 -> tile cx=301..303).
    for cy in range(TILE_HEIGHT):
        if COMPASS_Y_MIN <= cy <= COMPASS_Y_MAX:
            continue
        left_a = alpha[cy][300]
        right_a = alpha[cy][304]
        alpha[cy][301] = round((3 * left_a + right_a) / 4)
        alpha[cy][302] = round((left_a + right_a) / 2)
        alpha[cy][303] = round((left_a + 3 * right_a) / 4)

    # Clean baked horizontal seam rows (source y=499..500 -> tile cy=234..235).
    for cx in range(TILE_WIDTH):
        if COMPASS_X_MIN <= cx <= COMPASS_X_MAX:
            continue
        top_a = alpha[233][cx]
        bot_a = alpha[236][cx]
        alpha[234][cx] = round((2 * top_a + bot_a) / 3)
        alpha[235][cx] = round((top_a + 2 * bot_a) / 3)

    return alpha


def _build_mask_rgba(alpha: list[list[int]]) -> bytes:
    """Normalize alpha and flatten RGB to white for CSS mask-mode: alpha."""
    buf = bytearray(TILE_WIDTH * TILE_HEIGHT * 4)
    idx = 0
    for cy in range(TILE_HEIGHT):
        row = alpha[cy]
        for cx in range(TILE_WIDTH):
            raw_a = row[cx]
            norm_a = 0 if raw_a <= ALPHA_NOISE_FLOOR else min(255, round(raw_a * ALPHA_SCALE))
            buf[idx] = 255
            buf[idx + 1] = 255
            buf[idx + 2] = 255
            buf[idx + 3] = norm_a
            idx += 4
    return bytes(buf)


def _encode_lossless_webp(ffmpeg_bin: str, rgba_bytes: bytes, out_path: Path) -> None:
    """Encode raw 562x500 RGBA bytes as a lossless WebP image."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        f"{TILE_WIDTH}x{TILE_HEIGHT}",
        "-i",
        "pipe:0",
        "-c:v",
        "libwebp",
        "-lossless",
        "1",
        "-quality",
        "100",
        "-compression_level",
        "6",
        "-pix_fmt",
        "bgra",
        str(out_path),
    ]
    subprocess.run(cmd, input=rgba_bytes, check=True)


def _verify_webp(ffmpeg_bin: str, webp_path: Path) -> tuple[int, float, float]:
    """Validate RIFF/WEBP header, decoded size, byte cap, and cleaned seam averages."""
    data = webp_path.read_bytes()
    if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError(f"{webp_path.name}: invalid RIFF/WEBP header")
    if len(data) > MAX_OUTPUT_BYTES:
        raise ValueError(
            f"{webp_path.name}: file size {len(data)} exceeds {MAX_OUTPUT_BYTES} bytes"
        )

    raw = _decode_rgba(ffmpeg_bin, webp_path)
    expected_len = TILE_WIDTH * TILE_HEIGHT * 4
    if len(raw) != expected_len:
        raise ValueError(f"{webp_path.name}: decoded size {len(raw)} != {expected_len}")

    def dec_alpha(cx: int, cy: int) -> int:
        return raw[(cy * TILE_WIDTH + cx) * 4 + 3]

    vert_samples = [
        dec_alpha(302, cy)
        for cy in range(TILE_HEIGHT)
        if not (COMPASS_Y_MIN <= cy <= COMPASS_Y_MAX)
    ]
    horiz_samples = [
        dec_alpha(cx, 234)
        for cx in range(TILE_WIDTH)
        if not (COMPASS_X_MIN <= cx <= COMPASS_X_MAX)
    ]
    vert_mean = sum(vert_samples) / len(vert_samples)
    horiz_mean = sum(horiz_samples) / len(horiz_samples)

    if vert_mean >= MAX_SEAM_MEAN_ALPHA:
        raise ValueError(f"Vertical seam mean alpha {vert_mean:.2f} >= {MAX_SEAM_MEAN_ALPHA}")
    if horiz_mean >= MAX_SEAM_MEAN_ALPHA:
        raise ValueError(f"Horizontal seam mean alpha {horiz_mean:.2f} >= {MAX_SEAM_MEAN_ALPHA}")

    return len(data), vert_mean, horiz_mean


def build_roadmap_topo_tile(repo_root: Path) -> tuple[int, float, float]:
    """Build and verify frontend/src/assets/roadmap-topo-tile.webp."""
    ffmpeg_bin = _find_ffmpeg()
    src_path = repo_root / "docs" / "MLP" / "roadmap-topo-source.png"
    out_path = repo_root / "frontend" / "src" / "assets" / "roadmap-topo-tile.webp"
    if not src_path.is_file():
        raise FileNotFoundError(f"Missing source PNG: {src_path}")

    raw_src = _decode_rgba(ffmpeg_bin, src_path)
    alpha = _extract_cleaned_alpha(raw_src)
    mask_rgba = _build_mask_rgba(alpha)
    _encode_lossless_webp(ffmpeg_bin, mask_rgba, out_path)
    return _verify_webp(ffmpeg_bin, out_path)


def main() -> int:
    """CLI entrypoint for building the roadmap topographic WebP alpha mask tile."""
    repo_root = Path(__file__).resolve().parent.parent
    size_bytes, vert_mean, horiz_mean = build_roadmap_topo_tile(repo_root)
    print(
        f"ROADMAP TOPO TILE VERIFIED: {TILE_WIDTH}x{TILE_HEIGHT} lossless WebP "
        f"({size_bytes / 1024:.1f} KB) · seam alpha mean v={vert_mean:.2f}, h={horiz_mean:.2f}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
