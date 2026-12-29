"""Tests for Cloud Run $PORT config, SPA static serving, Dockerfile, and deploy script."""

from __future__ import annotations

import os
import subprocess
import tomllib
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from jodachess.config import Settings
from jodachess.domain.models import LEGACY_IANA_TIMEZONE_ALIASES
from jodachess.presentation.app import (
    _resolve_static_cache_control,
    _resolve_static_media_type,
    create_app,
)

REPO_ROOT: Path = Path(__file__).resolve().parents[2]


def test_settings_honors_cloud_run_port_fallback(tmp_path: Path) -> None:
    """Cloud Run PORT env var is honored when APP_PORT is unset; APP_PORT overrides PORT."""
    missing_env = tmp_path / "missing.env"

    cloud_run_settings = Settings.from_env(
        env={"PORT": "8080", "APP_HOST": "0.0.0.0"},
        dotenv_path=missing_env,
    )
    assert cloud_run_settings.app_port == 8080
    assert cloud_run_settings.app_host == "0.0.0.0"

    override_settings = Settings.from_env(
        env={"PORT": "8080", "APP_PORT": "9090"},
        dotenv_path=missing_env,
    )
    assert override_settings.app_port == 9090

    with pytest.raises(ValueError, match="APP_PORT/PORT"):
        Settings.from_env(env={"PORT": "70000"}, dotenv_path=missing_env)


def test_spa_static_fallback_mime_types_cache_headers_and_api_404(
    tmp_path: Path,
) -> None:
    """FastAPI SPA fallback serves WASM/manifest MIME types, cache headers, and API 404s."""
    static_dir = tmp_path / "dist"
    (static_dir / "assets").mkdir(parents=True)
    (static_dir / "engine").mkdir(parents=True)
    (tmp_path / "secret.txt").write_text("TOP_SECRET", encoding="utf-8")

    (static_dir / "index.html").write_text(
        "<!doctype html><html><body>JodaChess SPA</body></html>",
        encoding="utf-8",
    )
    (static_dir / "manifest.webmanifest").write_text(
        '{"name":"JodaChess","orientation":"any"}',
        encoding="utf-8",
    )
    (static_dir / "assets" / "index-abc123.js").write_text(
        "console.log('joda');",
        encoding="utf-8",
    )
    (static_dir / "engine" / "stockfish-19-lite-single.wasm").write_bytes(
        b"\x00asm\x01\x00\x00\x00"
    )
    epic_tile_dir = static_dir / "epic-tiles" / "forest"
    epic_tile_dir.mkdir(parents=True, exist_ok=True)
    (epic_tile_dir / "phase_1.webp").write_bytes(b"RIFF\x00\x00\x00\x00WEBP")
    roadmap_tile_dir = static_dir / "roadmap-tiles" / "phase_1"
    roadmap_tile_dir.mkdir(parents=True, exist_ok=True)
    (roadmap_tile_dir / "mg_1_1_1.webp").write_bytes(b"RIFF\x00\x00\x00\x00WEBP")

    app = create_app(Settings(static_dir=static_dir, workspace_dir=tmp_path))
    client = TestClient(app)

    root_res = client.get("/")
    assert root_res.status_code == 200
    assert "JodaChess SPA" in root_res.text
    assert root_res.headers["cache-control"] == "no-cache"

    deep_res = client.get("/scorecard/game-123")
    assert deep_res.status_code == 200
    assert "JodaChess SPA" in deep_res.text
    assert deep_res.headers["cache-control"] == "no-cache"

    manifest_res = client.get("/manifest.webmanifest")
    assert manifest_res.status_code == 200
    assert manifest_res.headers["content-type"].startswith("application/manifest+json")
    assert manifest_res.headers["cache-control"] == "no-cache"

    wasm_res = client.get("/engine/stockfish-19-lite-single.wasm")
    assert wasm_res.status_code == 200
    assert wasm_res.headers["content-type"].startswith("application/wasm")
    assert wasm_res.headers["cache-control"] == "public, max-age=86400"

    asset_res = client.get("/assets/index-abc123.js")
    assert asset_res.status_code == 200
    assert asset_res.headers["cache-control"] == "public, max-age=31536000, immutable"

    api_404 = client.get("/api/does-not-exist")
    assert api_404.status_code == 404
    assert api_404.json()["error"] == "NotFoundError"

    assert _resolve_static_media_type(Path("wK.webp")) == "image/webp"
    assert (
        _resolve_static_cache_control("pieces/luxury-satin/wK.webp")
        == "public, max-age=86400"
    )
    epic_res = client.get("/epic-tiles/forest/phase_1.webp")
    assert epic_res.status_code == 200
    assert epic_res.headers["content-type"].startswith("image/webp")
    assert (
        epic_res.headers["cache-control"]
        == "public, max-age=604800, stale-while-revalidate=86400"
    )
    assert (
        _resolve_static_cache_control("epic-tiles/forest/phase_1.webp")
        == "public, max-age=604800, stale-while-revalidate=86400"
    )
    roadmap_res = client.get("/roadmap-tiles/phase_1/mg_1_1_1.webp")
    assert roadmap_res.status_code == 200
    assert roadmap_res.headers["content-type"].startswith("image/webp")
    assert (
        roadmap_res.headers["cache-control"]
        == "public, max-age=604800, stale-while-revalidate=86400"
    )
    assert (
        _resolve_static_cache_control("roadmap-tiles/phase_1/mg_1_1_1.webp")
        == "public, max-age=604800, stale-while-revalidate=86400"
    )
    assert (
        _resolve_static_cache_control("roadmap-tiles/shared/locked.webp")
        == "public, max-age=604800, stale-while-revalidate=86400"
    )

    traversal_res = client.get("/..%2Fsecret.txt")
    assert traversal_res.status_code == 200
    assert "TOP_SECRET" not in traversal_res.text
    assert "JodaChess SPA" in traversal_res.text


def test_dockerfile_and_dockerignore_enforce_cloud_run_and_secret_hygiene() -> None:
    """Dockerfile uses multi-stage build, non-root user, $PORT, and .dockerignore hygiene."""
    dockerfile = (REPO_ROOT / "Dockerfile").read_text(encoding="utf-8")
    dockerignore = (REPO_ROOT / ".dockerignore").read_text(encoding="utf-8")

    assert "AS frontend-builder" in dockerfile
    assert "AS runtime" in dockerfile
    assert "COPY frontend/scripts ./scripts" in dockerfile
    assert "RUN npm ci" in dockerfile
    assert "RUN npm run build" in dockerfile
    assert "COPY --from=frontend-builder /build/frontend/dist /app/static" in dockerfile
    assert "APP_HOST=0.0.0.0" in dockerfile
    assert "PORT=8080" in dockerfile
    assert "STATIC_DIR=/app/static" in dockerfile
    assert "USER appuser" in dockerfile
    assert "HEALTHCHECK" in dockerfile
    assert "/api/health" in dockerfile
    assert 'CMD ["python", "-m", "jodachess"]' in dockerfile

    for required_ignore in (
        ".env",
        ".git",
        ".venv",
        "frontend/node_modules",
        "*.pem",
        "*service-account*.json",
    ):
        assert required_ignore in dockerignore


def test_deploy_script_syntax_and_dry_run_europe_west1_guardrails() -> None:
    """deploy_cloud_run.sh passes bash -n, validates required vars, and prints europe-west1 plan."""
    script_path = REPO_ROOT / "scripts" / "deploy_cloud_run.sh"
    assert script_path.is_file()
    assert os.access(script_path, os.X_OK)

    syntax_check = subprocess.run(
        ["bash", "-n", str(script_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert syntax_check.returncode == 0, syntax_check.stderr

    base_env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin")}
    missing_project = subprocess.run(
        ["bash", str(script_path), "--dry-run"],
        env=base_env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert missing_project.returncode != 0
    assert "GOOGLE_CLOUD_PROJECT" in missing_project.stderr

    missing_firebase_key = subprocess.run(
        ["bash", str(script_path), "--dry-run", "--project", "jodachess-poc"],
        env=base_env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert missing_firebase_key.returncode != 0
    assert "FIREBASE_WEB_API_KEY" in missing_firebase_key.stderr

    dry_run_env = {
        **base_env,
        "GOOGLE_CLOUD_PROJECT": "jodachess-poc",
        "FIREBASE_WEB_API_KEY": "public-web-key-placeholder",
        "FIREBASE_APP_ID": "1:123456:web:abcdef",
        "ADMIN_EMAILS": "owner@example.com,admin2@example.com",
    }
    dry_run = subprocess.run(
        ["bash", str(script_path), "--dry-run"],
        env=dry_run_env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert dry_run.returncode == 0, dry_run.stderr
    out = dry_run.stdout
    assert "gcloud run deploy jodachess-poc" in out
    assert "--region=europe-west1" in out
    assert "--min-instances=0" in out
    assert "--max-instances=3" in out
    assert "--memory=512Mi" in out
    assert "--cpu=1" in out
    assert "--set-secrets=GEMINI_API_KEY=jodachess-gemini-api-key:latest" in out
    unescaped = out.replace("\\", "")
    assert "ADMIN_EMAILS=owner@example.com,admin2@example.com" in unescaped
    assert "--set-env-vars=^|^APP_ENV=production|AUTH_PROVIDER=firebase" in unescaped
    assert "ACTIVE_PLAYABLE_RELEASES=v0.2.0,v0.3.0,v0.4.0" in unescaped


def test_pyproject_package_data_covers_v030_static_catalog_bundles() -> None:
    """Wheel package-data globs cover all v0.3.0 static catalog JSONs and schemas (#66)."""
    pyproject_data = tomllib.loads(
        (REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8")
    )
    pkg_data = pyproject_data["tool"]["setuptools"]["package-data"]["jodachess"]
    assert "catalog/v1/*.json" in pkg_data
    assert "catalog/schemas/*.json" in pkg_data

    pkg_root = REPO_ROOT / "backend" / "src" / "jodachess"
    bundled_files: set[str] = set()
    for pattern in pkg_data:
        for matched in pkg_root.glob(pattern):
            bundled_files.add(matched.relative_to(pkg_root).as_posix())

    expected_v030_bundles = {
        "catalog/v1/phases.json",
        "catalog/v1/modules.json",
        "catalog/v1/badges.json",
        "catalog/v1/lessons_p1_p2.json",
        "catalog/v1/lessons_p3.json",
        "catalog/v1/lessons_p4.json",
        "catalog/v1/lessons_p5.json",
        "catalog/v1/lessons_p6.json",
        "catalog/v1/exercises_p1.json",
        "catalog/v1/exercises_p2.json",
        "catalog/v1/exercises_p3.json",
        "catalog/v1/exercises_p4.json",
        "catalog/v1/exercises_p5.json",
        "catalog/v1/exercises_p6_orange.json",
        "catalog/v1/exercises_p6_blue.json",
        "catalog/v1/exercises_p6_green.json",
    }
    missing = expected_v030_bundles - bundled_files
    assert not missing, f"Missing static catalog wheel assets: {sorted(missing)}"
    schema_assets = [f for f in bundled_files if f.startswith("catalog/schemas/")]
    assert len(schema_assets) >= 11


def test_pyproject_declares_tzdata_and_legacy_alias_targets_resolve() -> None:
    """pyproject.toml bundles tzdata and all alias targets resolve in zoneinfo (#86)."""
    pyproject_data = tomllib.loads(
        (REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8")
    )
    deps = pyproject_data["project"]["dependencies"]
    assert any(str(dep).lower().startswith("tzdata") for dep in deps)

    for canonical_tz in set(LEGACY_IANA_TIMEZONE_ALIASES.values()):
        resolved = ZoneInfo(canonical_tz)
        assert resolved.key == canonical_tz
