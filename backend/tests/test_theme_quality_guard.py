"""Unit tests for the static global theme-shell regression guard (#108)."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType


def _load_quality_check_module() -> ModuleType:
    """Load scripts/quality_check.py as a module."""
    repo_root = Path(__file__).resolve().parent.parent.parent
    script_path = repo_root / "scripts" / "quality_check.py"
    spec = importlib.util.spec_from_file_location("quality_check", script_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _seed_valid_fixture(root: Path, module: ModuleType) -> Path:
    """Populate a minimal valid frontend tree passing the global theme guard."""
    comp_dir = root / "frontend" / "src" / "components"
    comp_dir.mkdir(parents=True)
    for name in module.REQUIRED_THEME_SCREENS:
        content = '<main className="arena-shell" />'
        if name in module.REQUIRED_ARENA_PRIMARY_CTA_FILES:
            content += '<button className="arena-btn--primary" />'
        (comp_dir / name).write_text(content, encoding="utf-8")
    for name in module.REQUIRED_ARENA_PRIMARY_CTA_FILES:
        path = comp_dir / name
        if not path.is_file():
            path.write_text('<button className="arena-btn--primary" />', encoding="utf-8")
    (root / "frontend" / "src" / "App.tsx").write_text(
        "<div className='arena-shell' />", encoding="utf-8"
    )
    return comp_dir


def test_global_theme_guard_passes_on_repo() -> None:
    """Repository satisfies all arena-shell, primary CTA, and dark-shell rules."""
    module = _load_quality_check_module()
    repo_root = Path(__file__).resolve().parent.parent.parent
    assert module._check_global_theme_shell_invariant(repo_root) == []


def test_global_theme_guard_flags_hardcoded_slate_shells(tmp_path: Path) -> None:
    """Guard rejects bg-slate-900 and bg-slate-950 outside ChessBoard.tsx."""
    module = _load_quality_check_module()
    comp_dir = _seed_valid_fixture(tmp_path, module)
    (comp_dir / "AdminFeedbackShell.tsx").write_text(
        '<main className="arena-shell bg-slate-900"><div className="bg-slate-950/80" /></main>',
        encoding="utf-8",
    )
    # ChessBoard.tsx is explicitly excluded (in-board A/D overlay pill).
    (comp_dir / "ChessBoard.tsx").write_text(
        '<div className="bg-slate-950/95" />', encoding="utf-8"
    )

    errors: list[str] = module._check_global_theme_shell_invariant(tmp_path)
    assert len(errors) == 2
    assert any("bg-slate-900" in item and "AdminFeedbackShell.tsx" in item for item in errors)
    assert any("bg-slate-950/80" in item and "AdminFeedbackShell.tsx" in item for item in errors)


def test_global_theme_guard_flags_missing_arena_shell(tmp_path: Path) -> None:
    """Guard rejects any required screen that drops .arena-shell."""
    module = _load_quality_check_module()
    comp_dir = _seed_valid_fixture(tmp_path, module)
    (comp_dir / "RoadmapView.tsx").write_text('<main className="flex" />', encoding="utf-8")

    errors: list[str] = module._check_global_theme_shell_invariant(tmp_path)
    assert any("RoadmapView.tsx" in item and ".arena-shell" in item for item in errors)


def test_global_theme_guard_flags_missing_primary_cta(tmp_path: Path) -> None:
    """Guard rejects any board arena component that drops .arena-btn--primary."""
    module = _load_quality_check_module()
    comp_dir = _seed_valid_fixture(tmp_path, module)
    (comp_dir / "CoachCorner.tsx").write_text('<button className="arena-btn" />', encoding="utf-8")

    errors: list[str] = module._check_global_theme_shell_invariant(tmp_path)
    assert any("CoachCorner.tsx" in item and ".arena-btn--primary" in item for item in errors)
