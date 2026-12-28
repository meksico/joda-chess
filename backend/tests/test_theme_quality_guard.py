"""Unit tests for the static global theme-shell regression guard (#108)."""

from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType
from unittest.mock import patch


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


def _seed_valid_topbar_fixture(root: Path, module: ModuleType) -> Path:
    """Populate a minimal valid frontend tree passing the single-topbar guard."""
    comp_dir = root / "frontend" / "src" / "components"
    comp_dir.mkdir(parents=True)
    for name in module.REQUIRED_TOPBAR_SCREENS:
        (comp_dir / name).write_text(
            "import { AppTopBar } from './AppTopBar';\n"
            "<AppTopBar leftSlot={null} />\n",
            encoding="utf-8",
        )
    (comp_dir / "AppTopBar.tsx").write_text(
        '<header className="arena-topbar compact-arena-hud" />', encoding="utf-8"
    )
    (comp_dir / "ToastBanner.tsx").write_text(
        '<button className="arena-topbar-pill" />', encoding="utf-8"
    )
    return comp_dir


def test_single_topbar_guard_passes_on_repo() -> None:
    """Repository satisfies single-topbar invariant across all 14 authenticated screens."""
    module = _load_quality_check_module()
    repo_root = Path(__file__).resolve().parent.parent.parent
    assert module._check_single_topbar_invariant(repo_root) == []


def test_single_topbar_guard_flags_missing_import_and_legacy_headers(tmp_path: Path) -> None:
    """Guard flags dropped AppTopBar import, legacy symbols, and raw arena-topbar class."""
    module = _load_quality_check_module()
    comp_dir = _seed_valid_topbar_fixture(tmp_path, module)
    (comp_dir / "RoadmapView.tsx").write_text(
        '<header className="arena-topbar compact-arena-hud" />', encoding="utf-8"
    )
    (comp_dir / "RogueHeader.tsx").write_text(
        "import { LearnArenaTopBar, AppPageTopBar } from './LearnArenaChrome';\n"
        "<ArenaHudBar />\n",
        encoding="utf-8",
    )

    errors: list[str] = module._check_single_topbar_invariant(tmp_path)
    assert any("RoadmapView.tsx" in item and "AppTopBar" in item for item in errors)
    assert any("RoadmapView.tsx" in item and "raw 'arena-topbar'" in item for item in errors)
    assert any("RogueHeader.tsx" in item and "LearnArenaTopBar" in item for item in errors)
    assert any("RogueHeader.tsx" in item and "AppPageTopBar" in item for item in errors)
    assert any("RogueHeader.tsx" in item and "ArenaHudBar" in item for item in errors)
    assert not any("ToastBanner.tsx" in item for item in errors)


def _seed_valid_editorial_fixture(root: Path, module: ModuleType) -> Path:
    """Populate a minimal valid frontend tree passing the editorial contract guard."""
    comp_dir = root / "frontend" / "src" / "components"
    comp_dir.mkdir(parents=True)
    for shell_file in module.EDITORIAL_SHELL_FILES:
        (comp_dir / shell_file).write_text(
            '<main className="arena-shell editorial-shell" />', encoding="utf-8"
        )
    for name in module.EDITORIAL_CONTRACT_SCREENS:
        if name in module.REQUIRED_BOARD_CONSUMERS:
            content = (
                "import { EditorialArenaShell } from './EditorialArenaShell';\n"
                "<EditorialArenaShell />\n"
            )
        else:
            content = (
                "import { EditorialPageShell } from './EditorialPageShell';\n"
                "<EditorialPageShell />\n"
            )
        (comp_dir / name).write_text(content, encoding="utf-8")
    css_path = root / "frontend" / "src" / "index.css"
    css_tokens = "\n".join(f"  {tok} 1px;" for tok in module.EDITORIAL_HEIGHT_TOKENS)
    css_path.write_text(f":root {{\n{css_tokens}\n}}\n", encoding="utf-8")
    return comp_dir


def test_editorial_contract_guard_passes_on_repo() -> None:
    """Repository satisfies shared editorial shell adoption and --ed-* height tokens (#152)."""
    module = _load_quality_check_module()
    repo_root = Path(__file__).resolve().parent.parent.parent
    assert module._check_editorial_contract_invariant(repo_root) == []


def test_editorial_contract_guard_flags_violations(tmp_path: Path) -> None:
    """Guard flags missing shell imports, board bottom nav imports, and missing tokens."""
    module = _load_quality_check_module()
    comp_dir = _seed_valid_editorial_fixture(tmp_path, module)
    (comp_dir / "HubView.tsx").write_text('<main className="arena-shell" />', encoding="utf-8")
    (comp_dir / "PlayArenaShell.tsx").write_text(
        "import { EditorialBottomNav } from './EditorialBottomNav';\n"
        '<main className="arena-shell" />\n',
        encoding="utf-8",
    )
    (tmp_path / "frontend" / "src" / "index.css").write_text(
        ":root { --ed-topbar-h: 52px; }\n", encoding="utf-8"
    )

    errors: list[str] = module._check_editorial_contract_invariant(tmp_path)
    assert any("HubView.tsx" in item and "EditorialPageShell" in item for item in errors)
    assert any("PlayArenaShell.tsx" in item and "EditorialArenaShell" in item for item in errors)
    assert any("PlayArenaShell.tsx" in item and "EditorialBottomNav" in item for item in errors)
    assert any("--ed-control-h:" in item for item in errors)


def test_editorial_contract_guard_enforces_full_screen_parity(tmp_path: Path) -> None:
    """Guard enforces set(EDITORIAL_CONTRACT_SCREENS) == set(REQUIRED_THEME_SCREENS) (#160)."""
    module = _load_quality_check_module()
    _seed_valid_editorial_fixture(tmp_path, module)
    assert set(module.EDITORIAL_CONTRACT_SCREENS) == set(module.REQUIRED_THEME_SCREENS)
    assert len(module.EDITORIAL_CONTRACT_SCREENS) == 16

    reduced = tuple(name for name in module.EDITORIAL_CONTRACT_SCREENS if name != "HubView.tsx")
    with patch.object(module, "EDITORIAL_CONTRACT_SCREENS", reduced):
        missing_errors: list[str] = module._check_editorial_contract_invariant(tmp_path)
    assert any(
        "missing required screens" in item and "HubView.tsx" in item for item in missing_errors
    )

    expanded = (*module.EDITORIAL_CONTRACT_SCREENS, "RogueView.tsx")
    with patch.object(module, "EDITORIAL_CONTRACT_SCREENS", expanded):
        extra_errors: list[str] = module._check_editorial_contract_invariant(tmp_path)
    assert any(
        "unexpected screens" in item and "RogueView.tsx" in item for item in extra_errors
    )


def test_no_colored_emojis_guard_passes_on_repo() -> None:
    """Repository contains zero colored Unicode emojis in production frontend files (#179)."""
    module = _load_quality_check_module()
    repo_root = Path(__file__).resolve().parent.parent.parent
    assert module._check_no_colored_emojis_invariant(repo_root) == []


def test_no_colored_emojis_guard_flags_emojis_and_allows_monochrome_and_tests(
    tmp_path: Path,
) -> None:
    """Guard flags emojis/VS16 in ts/tsx/css/index.html, skips tests and monochrome glyphs."""
    module = _load_quality_check_module()
    comp_dir = tmp_path / "frontend" / "src" / "components"
    comp_dir.mkdir(parents=True)

    (comp_dir / "Bad.tsx").write_text("export const x = '🔥';\n", encoding="utf-8")
    (comp_dir / "Shield.ts").write_text("export const s = '🛡️';\n", encoding="utf-8")
    (comp_dir / "Style.css").write_text("/* ⏱ ⭐ */\n", encoding="utf-8")
    (tmp_path / "frontend" / "index.html").write_text(
        "<title>JodaChess ♟️</title>\n", encoding="utf-8"
    )
    # Allowed monochrome symbols and test files must pass.
    (comp_dir / "Ok.tsx").write_text(
        "export const ok = '★☆✓✕☰♔♕♖♗♘♙♚♛♜♝♞♟✹';\n", encoding="utf-8"
    )
    (comp_dir / "Ok.test.tsx").write_text("export const t = '🔥🛡️⏱⭐';\n", encoding="utf-8")
    (comp_dir / "Ok.test.ts").write_text("export const t = '🔥';\n", encoding="utf-8")

    errors: list[str] = module._check_no_colored_emojis_invariant(tmp_path)
    assert any("Bad.tsx:1:" in item and "U+1F525" in item for item in errors)
    assert any("Shield.ts:1:" in item and "U+1F6E1" in item for item in errors)
    assert any("Shield.ts:1:" in item and "U+FE0F" in item for item in errors)
    assert any("Style.css:1:" in item and "U+23F1" in item for item in errors)
    assert any("Style.css:1:" in item and "U+2B50" in item for item in errors)
    assert any("index.html:1:" in item and "U+FE0F" in item for item in errors)
    assert not any("Ok.tsx" in item for item in errors)
    assert not any("Ok.test." in item for item in errors)
