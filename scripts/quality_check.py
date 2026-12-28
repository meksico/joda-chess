"""Automated static quality gate for JodaChess Python sources (RULE-QA)."""

from __future__ import annotations

import ast
import json
import re
import sys
import tomllib
from pathlib import Path

MAX_LINE_LENGTH: int = 100
FORBIDDEN_CORE_MODULES: tuple[str, ...] = (
    "fastapi",
    "starlette",
    "uvicorn",
    "jodachess.adapters",
    "jodachess.presentation",
)
SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "Private key block",
        re.compile(r"-----BEGIN " + r"(?:[A-Z ]+)?PRIVATE KEY-----"),
    ),
    (
        "Google API key",
        re.compile(r"AIza" + r"[0-9A-Za-z_-]{35}"),
    ),
)


def _iter_python_files(root: Path) -> list[Path]:
    """Collect all Python files under backend/src, backend/tests, and scripts."""
    targets = [
        root / "backend" / "src",
        root / "backend" / "tests",
        root / "scripts",
    ]
    files: list[Path] = []
    for folder in targets:
        if folder.is_dir():
            files.extend(sorted(folder.rglob("*.py")))
    return files


def _check_line_lengths(path: Path, lines: list[str], root: Path) -> list[str]:
    """Ensure every line stays within PEP-8 <= 100 characters."""
    rel = path.relative_to(root)
    errors: list[str] = []
    for idx, line in enumerate(lines, start=1):
        if len(line) > MAX_LINE_LENGTH:
            errors.append(
                f"{rel}:{idx}: line length {len(line)} exceeds {MAX_LINE_LENGTH}"
            )
    return errors


def _check_annotations(path: Path, tree: ast.AST, root: Path) -> list[str]:
    """Verify 100% parameter and return type annotations on all functions."""
    rel = path.relative_to(root)
    errors: list[str] = []
    for node in ast.walk(tree):
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        if node.returns is None:
            errors.append(f"{rel}:{node.lineno}: '{node.name}' missing return type")
        all_args = list(node.args.posonlyargs) + list(node.args.args) + list(
            node.args.kwonlyargs
        )
        for arg in all_args:
            if arg.arg in {"self", "cls"}:
                continue
            if arg.annotation is None:
                errors.append(
                    f"{rel}:{node.lineno}: '{node.name}' arg '{arg.arg}' missing type"
                )
        if node.args.vararg is not None and node.args.vararg.annotation is None:
            errors.append(
                f"{rel}:{node.lineno}: '{node.name}' *{node.args.vararg.arg} missing type"
            )
        if node.args.kwarg is not None and node.args.kwarg.annotation is None:
            errors.append(
                f"{rel}:{node.lineno}: '{node.name}' **{node.args.kwarg.arg} missing type"
            )
    return errors


def _is_forbidden_import(module_name: str) -> bool:
    """Return True when module_name violates domain/ports hexagonal boundaries."""
    return any(
        module_name == forbidden or module_name.startswith(f"{forbidden}.")
        for forbidden in FORBIDDEN_CORE_MODULES
    )


def _check_hexagonal_boundaries(
    path: Path,
    tree: ast.AST,
    root: Path,
) -> list[str]:
    """Ensure domain/ and ports/ never import framework or outer layer modules."""
    rel = path.relative_to(root)
    rel_posix = rel.as_posix()
    is_core = (
        "/domain/" in f"/{rel_posix}" or "/ports/" in f"/{rel_posix}"
    )
    if not is_core:
        return []

    errors: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if _is_forbidden_import(alias.name):
                    errors.append(
                        f"{rel}:{node.lineno}: forbidden core import '{alias.name}'"
                    )
        elif isinstance(node, ast.ImportFrom) and node.module is not None:
            if _is_forbidden_import(node.module):
                errors.append(
                    f"{rel}:{node.lineno}: forbidden core import '{node.module}'"
                )
    return errors


def _check_secrets(path: Path, content: str, root: Path) -> list[str]:
    """Scan file content for accidentally committed keys or secrets."""
    rel = path.relative_to(root)
    errors: list[str] = []
    for label, pattern in SECRET_PATTERNS:
        if pattern.search(content):
            errors.append(f"{rel}: detected potential {label}")
    return errors


REQUIRED_BOARD_CONSUMERS: tuple[str, ...] = (
    "PlayArenaShell.tsx",
    "LessonCardRunner.tsx",
    "MiniGameArena.tsx",
    "PuzzleArena.tsx",
    "HybridPracticeRunner.tsx",
    "ImbalanceTaggerArena.tsx",
    "WoodpeckerArena.tsx",
    "LessonExamArena.tsx",
    "MistakeVaultView.tsx",
)


def _check_single_chessboard_invariant(root: Path) -> list[str]:
    """Ensure only ChessBoard.tsx renders boards across frontend/src/components (#97)."""
    components_dir = root / "frontend" / "src" / "components"
    if not components_dir.is_dir():
        return []

    forbidden_tokens = ('role="grid"', "PIECE_GLYPHS", "<BoardArrowsOverlay")

    errors: list[str] = []
    for tsx in sorted(components_dir.glob("*.tsx")):
        if tsx.name.endswith(".test.tsx") or tsx.name == "ChessBoard.tsx":
            continue
        text = tsx.read_text(encoding="utf-8")
        for token in forbidden_tokens:
            if token in text:
                rel = tsx.relative_to(root)
                errors.append(
                    f"{rel}: forbidden board token '{token}' outside ChessBoard.tsx (#97)"
                )

    for consumer_name in REQUIRED_BOARD_CONSUMERS:
        consumer_path = components_dir / consumer_name
        if not consumer_path.is_file():
            errors.append(f"Missing expected board consumer component: {consumer_name}")
            continue
        text = consumer_path.read_text(encoding="utf-8")
        if "from './ChessBoard'" not in text and 'from "./ChessBoard"' not in text:
            errors.append(
                f"frontend/src/components/{consumer_name}: must import shared ChessBoard (#97)"
            )
    return errors


REQUIRED_THEME_SCREENS: tuple[str, ...] = (
    "HubView.tsx",
    "SignInView.tsx",
    "PlayArenaShell.tsx",
    "LessonCardRunner.tsx",
    "MiniGameArena.tsx",
    "PuzzleArena.tsx",
    "HybridPracticeRunner.tsx",
    "ImbalanceTaggerArena.tsx",
    "WoodpeckerArena.tsx",
    "LessonExamArena.tsx",
    "MistakeVaultView.tsx",
    "RoadmapView.tsx",
    "ScorecardViewShell.tsx",
    "BadgeCabinetView.tsx",
    "AnnotatedDiaryView.tsx",
    "AdminFeedbackShell.tsx",
)
REQUIRED_ARENA_PRIMARY_CTA_FILES: tuple[str, ...] = (
    "CoachCorner.tsx",
    "LessonCardRunner.tsx",
    "MiniGameArena.tsx",
    "PuzzleArena.tsx",
    "HybridPracticeRunner.tsx",
    "ImbalanceTaggerArena.tsx",
    "WoodpeckerArena.tsx",
    "LessonExamArena.tsx",
    "MistakeVaultView.tsx",
)
HARDCODED_DARK_SHELL_RE: re.Pattern[str] = re.compile(
    r"\bbg-slate-(?:950|900)(?:/[0-9]+)?\b"
)


EDITORIAL_CONTRACT_SCREENS: tuple[str, ...] = (
    "SignInView.tsx",
    "HubView.tsx",
    "RoadmapView.tsx",
    "PlayArenaShell.tsx",
    "LessonCardRunner.tsx",
    "ScorecardViewShell.tsx",
    "MiniGameArena.tsx",
    "PuzzleArena.tsx",
    "HybridPracticeRunner.tsx",
    "ImbalanceTaggerArena.tsx",
    "WoodpeckerArena.tsx",
    "LessonExamArena.tsx",
    "MistakeVaultView.tsx",
    "BadgeCabinetView.tsx",
    "AnnotatedDiaryView.tsx",
    "AdminFeedbackShell.tsx",
)
EDITORIAL_SHELL_FILES: tuple[str, ...] = (
    "EditorialArenaShell.tsx",
    "EditorialPageShell.tsx",
)
EDITORIAL_HEIGHT_TOKENS: tuple[str, ...] = (
    "--ed-topbar-h:",
    "--ed-control-h:",
    "--ed-bottom-bar-h:",
    "--ed-status-bar-h:",
    "--ed-strip-toggle-h:",
)


def _imports_editorial_shell(text: str, shell_name: str) -> bool:
    """Return True when text imports the given shared editorial shell module."""
    return f"from './{shell_name}'" in text or f'from "./{shell_name}"' in text


def _check_global_theme_shell_invariant(root: Path) -> list[str]:
    """Block hardcoded dark slate shells and enforce arena-shell/primary CTAs (#108)."""
    components_dir = root / "frontend" / "src" / "components"
    if not components_dir.is_dir():
        return []

    errors: list[str] = []
    for screen_name in REQUIRED_THEME_SCREENS:
        screen_path = components_dir / screen_name
        if not screen_path.is_file():
            errors.append(f"Missing expected themed screen component: {screen_name}")
            continue
        text = screen_path.read_text(encoding="utf-8")
        has_shell = (
            "arena-shell" in text
            or _imports_editorial_shell(text, "EditorialPageShell")
            or _imports_editorial_shell(text, "EditorialArenaShell")
        )
        if not has_shell:
            errors.append(
                f"frontend/src/components/{screen_name}: must use .arena-shell (#108)"
            )

    for cta_name in REQUIRED_ARENA_PRIMARY_CTA_FILES:
        cta_path = components_dir / cta_name
        if not cta_path.is_file():
            errors.append(f"Missing expected arena CTA component: {cta_name}")
            continue
        text = cta_path.read_text(encoding="utf-8")
        if "arena-btn--primary" not in text:
            errors.append(
                f"frontend/src/components/{cta_name}: must use .arena-btn--primary (#108)"
            )

    scan_targets = [
        p
        for p in sorted(components_dir.glob("*.tsx"))
        if not p.name.endswith(".test.tsx") and p.name != "ChessBoard.tsx"
    ]
    app_tsx = root / "frontend" / "src" / "App.tsx"
    if app_tsx.is_file():
        scan_targets.append(app_tsx)

    for tsx in scan_targets:
        text = tsx.read_text(encoding="utf-8")
        for match in HARDCODED_DARK_SHELL_RE.finditer(text):
            line_no = text.count("\n", 0, match.start()) + 1
            rel = tsx.relative_to(root)
            errors.append(
                f"{rel}:{line_no}: forbidden hardcoded dark shell class '{match.group(0)}' (#108)"
            )
    return errors


REQUIRED_TOPBAR_SCREENS: tuple[str, ...] = (
    "HubView.tsx",
    "PlayArenaShell.tsx",
    "LessonCardRunner.tsx",
    "MiniGameArena.tsx",
    "PuzzleArena.tsx",
    "HybridPracticeRunner.tsx",
    "ImbalanceTaggerArena.tsx",
    "WoodpeckerArena.tsx",
    "LessonExamArena.tsx",
    "MistakeVaultView.tsx",
    "RoadmapView.tsx",
    "ScorecardViewShell.tsx",
    "BadgeCabinetView.tsx",
    "AnnotatedDiaryView.tsx",
    "AdminFeedbackShell.tsx",
)
FORBIDDEN_LEGACY_TOPBAR_TOKENS: tuple[str, ...] = (
    "ArenaHudBar",
    "LearnArenaTopBar",
    "AppPageTopBar",
)
RAW_TOPBAR_CLASS_RE: re.Pattern[str] = re.compile(r'\barena-topbar(?=["\s])')


def _check_single_topbar_invariant(root: Path) -> list[str]:
    """Ensure all 14 authenticated screens use AppTopBar and ban legacy headers (#120)."""
    components_dir = root / "frontend" / "src" / "components"
    if not components_dir.is_dir():
        return []

    errors: list[str] = []
    for screen_name in REQUIRED_TOPBAR_SCREENS:
        screen_path = components_dir / screen_name
        if not screen_path.is_file():
            errors.append(f"Missing expected topbar screen component: {screen_name}")
            continue
        text = screen_path.read_text(encoding="utf-8")
        if "from './AppTopBar'" not in text and 'from "./AppTopBar"' not in text:
            errors.append(
                f"frontend/src/components/{screen_name}: must import shared AppTopBar (#120)"
            )

    for tsx in sorted(components_dir.glob("*.tsx")):
        if tsx.name.endswith(".test.tsx") or tsx.name == "AppTopBar.tsx":
            continue
        text = tsx.read_text(encoding="utf-8")
        rel = tsx.relative_to(root)
        for token in FORBIDDEN_LEGACY_TOPBAR_TOKENS:
            if token in text:
                errors.append(
                    f"{rel}: forbidden legacy topbar symbol '{token}' (#120)"
                )
        for match in RAW_TOPBAR_CLASS_RE.finditer(text):
            line_no = text.count("\n", 0, match.start()) + 1
            errors.append(
                f"{rel}:{line_no}: forbidden raw 'arena-topbar' class outside AppTopBar (#120)"
            )
    return errors


def _check_editorial_contract_invariant(root: Path) -> list[str]:
    """Enforce 16/16 editorial shell adoption and --ed-* tokens (#152, #160, REQ-MLP-014)."""
    components_dir = root / "frontend" / "src" / "components"
    if not components_dir.is_dir():
        return []

    errors: list[str] = []
    missing = sorted(set(REQUIRED_THEME_SCREENS) - set(EDITORIAL_CONTRACT_SCREENS))
    extra = sorted(set(EDITORIAL_CONTRACT_SCREENS) - set(REQUIRED_THEME_SCREENS))
    if missing:
        errors.append(
            "scripts/quality_check.py: EDITORIAL_CONTRACT_SCREENS missing required screens: "
            f"{', '.join(missing)} (#160)"
        )
    if extra:
        errors.append(
            "scripts/quality_check.py: EDITORIAL_CONTRACT_SCREENS has unexpected screens: "
            f"{', '.join(extra)} (#160)"
        )

    for shell_file in EDITORIAL_SHELL_FILES:
        shell_path = components_dir / shell_file
        if not shell_path.is_file():
            errors.append(f"Missing shared editorial shell component: {shell_file} (#152)")
            continue
        shell_text = shell_path.read_text(encoding="utf-8")
        if "arena-shell" not in shell_text or "editorial-shell" not in shell_text:
            errors.append(
                f"frontend/src/components/{shell_file}: must include arena-shell and "
                "editorial-shell (#152)"
            )

    for screen_name in EDITORIAL_CONTRACT_SCREENS:
        screen_path = components_dir / screen_name
        if not screen_path.is_file():
            errors.append(f"Missing editorial contract screen: {screen_name} (#152)")
            continue
        text = screen_path.read_text(encoding="utf-8")
        if screen_name in REQUIRED_BOARD_CONSUMERS:
            if (
                not _imports_editorial_shell(text, "EditorialArenaShell")
                or "<EditorialArenaShell" not in text
            ):
                errors.append(
                    f"frontend/src/components/{screen_name}: board arena must use "
                    "EditorialArenaShell (#152)"
                )
            if _imports_editorial_shell(text, "EditorialBottomNav"):
                errors.append(
                    f"frontend/src/components/{screen_name}: board arena must not import "
                    "EditorialBottomNav (#152)"
                )
        else:
            uses_page = (
                _imports_editorial_shell(text, "EditorialPageShell")
                and "<EditorialPageShell" in text
            )
            uses_arena = (
                _imports_editorial_shell(text, "EditorialArenaShell")
                and "<EditorialArenaShell" in text
            )
            if not (uses_page or uses_arena):
                errors.append(
                    f"frontend/src/components/{screen_name}: must use EditorialPageShell "
                    "or EditorialArenaShell (#152)"
                )

    index_css = root / "frontend" / "src" / "index.css"
    if index_css.is_file():
        css_text = index_css.read_text(encoding="utf-8")
        for token in EDITORIAL_HEIGHT_TOKENS:
            if token not in css_text:
                errors.append(
                    f"frontend/src/index.css: missing editorial height token '{token}' (#152)"
                )
    return errors


ALLOWED_MONOCHROME_SYMBOLS: frozenset[str] = frozenset("★☆✓✕☰♔♕♖♗♘♙♚♛♜♝♞♟✹")


def _is_forbidden_colored_emoji(ch: str) -> bool:
    """Return True when ch is a colored Unicode emoji or VS16 selector (#179, REQ-UX-017)."""
    if ch in ALLOWED_MONOCHROME_SYMBOLS:
        return False
    cp = ord(ch)
    return (
        0x1F000 <= cp <= 0x1FFFF
        or 0x231A <= cp <= 0x23FA
        or 0x2600 <= cp <= 0x27BF
        or 0x2B50 <= cp <= 0x2B55
        or cp == 0xFE0F
    )


def _check_no_colored_emojis_invariant(root: Path) -> list[str]:
    """Block colored Unicode emojis in non-test frontend sources and index.html (#179)."""
    src_dir = root / "frontend" / "src"
    targets: list[Path] = []
    if src_dir.is_dir():
        for ext in ("*.ts", "*.tsx", "*.css"):
            for path in sorted(src_dir.rglob(ext)):
                if path.name.endswith(".test.ts") or path.name.endswith(".test.tsx"):
                    continue
                targets.append(path)
    index_html = root / "frontend" / "index.html"
    if index_html.is_file():
        targets.append(index_html)

    errors: list[str] = []
    for target in targets:
        rel = target.relative_to(root)
        text = target.read_text(encoding="utf-8")
        for line_no, line in enumerate(text.splitlines(), start=1):
            for ch in line:
                if _is_forbidden_colored_emoji(ch):
                    errors.append(
                        f"{rel}:{line_no}: forbidden colored emoji "
                        f"U+{ord(ch):04X} (#179, REQ-UX-017)"
                    )
    return errors


def _check_semver_parity(root: Path) -> list[str]:
    """Verify SemVer single source of truth across pyproject, init, SRS, and .env.example."""
    errors: list[str] = []
    pyproject_path = root / "pyproject.toml"
    init_path = root / "backend" / "src" / "jodachess" / "__init__.py"
    srs_path = root / "SRS.md"
    env_example_path = root / ".env.example"

    pyproject_data = tomllib.loads(pyproject_path.read_text(encoding="utf-8"))
    pyproject_ver = str(pyproject_data["project"]["version"]).strip()

    init_text = init_path.read_text(encoding="utf-8")
    init_match = re.search(r'__version__\s*:\s*str\s*=\s*"([^"]+)"', init_text)
    if init_match is None:
        return ["backend/src/jodachess/__init__.py: missing __version__ literal"]
    init_ver = init_match.group(1).strip()

    srs_text = srs_path.read_text(encoding="utf-8")
    srs_match = re.search(r"\*\*Version:\*\*\s*([0-9]+\.[0-9]+\.[0-9]+)", srs_text)
    if srs_match is None:
        return ["SRS.md: missing **Version:** header"]
    srs_ver = srs_match.group(1).strip()

    env_text = env_example_path.read_text(encoding="utf-8")
    env_match = re.search(r"^APP_VERSION=([0-9]+\.[0-9]+\.[0-9]+)$", env_text, re.M)
    if env_match is None:
        return [".env.example: missing APP_VERSION=<semver>"]
    env_ver = env_match.group(1).strip()

    versions = {
        "pyproject.toml": pyproject_ver,
        "__init__.py": init_ver,
        "SRS.md": srs_ver,
        ".env.example": env_ver,
    }

    pkg_json_path = root / "frontend" / "package.json"
    if pkg_json_path.is_file():
        pkg_data = json.loads(pkg_json_path.read_text(encoding="utf-8"))
        versions["frontend/package.json"] = str(pkg_data.get("version", "")).strip()

    fe_ver_path = root / "frontend" / "src" / "shared" / "version.ts"
    if fe_ver_path.is_file():
        fe_text = fe_ver_path.read_text(encoding="utf-8")
        fe_match = re.search(r"APP_VERSION\s*=\s*['\"]([^'\"]+)['\"]", fe_text)
        if fe_match is None:
            return ["frontend/src/shared/version.ts: missing APP_VERSION literal"]
        versions["frontend/src/shared/version.ts"] = fe_match.group(1).strip()

    if len(set(versions.values())) != 1:
        errors.append(f"SemVer mismatch detected: {versions}")
    return errors


def run_quality_checks(root: Path) -> list[str]:
    """Execute all static quality gates and return a list of violations."""
    errors: list[str] = []
    py_files = _iter_python_files(root)
    if not py_files:
        return ["No Python files found to inspect."]

    for py_file in py_files:
        content = py_file.read_text(encoding="utf-8")
        lines = content.splitlines()
        errors.extend(_check_line_lengths(py_file, lines, root))
        errors.extend(_check_secrets(py_file, content, root))
        try:
            tree = ast.parse(content, filename=str(py_file))
        except SyntaxError as exc:
            rel = py_file.relative_to(root)
            errors.append(f"{rel}:{exc.lineno}: syntax error: {exc.msg}")
            continue
        errors.extend(_check_annotations(py_file, tree, root))
        errors.extend(_check_hexagonal_boundaries(py_file, tree, root))

    errors.extend(_check_single_chessboard_invariant(root))
    errors.extend(_check_global_theme_shell_invariant(root))
    errors.extend(_check_single_topbar_invariant(root))
    errors.extend(_check_editorial_contract_invariant(root))
    errors.extend(_check_no_colored_emojis_invariant(root))
    errors.extend(_check_semver_parity(root))
    return errors


def main() -> int:
    """CLI entrypoint for scripts/quality_check.py."""
    repo_root = Path(__file__).resolve().parent.parent
    py_files = _iter_python_files(repo_root)
    violations = run_quality_checks(repo_root)
    if violations:
        print(f"QUALITY GATE FAILED ({len(violations)} issue(s)):")
        for item in violations:
            print(f"  - {item}")
        return 1
    print(
        f"QUALITY GATE PASSED: {len(py_files)} Python files checked "
        "(AST, PEP-8 <=100, 100% types, hexagonal bounds, single-board, "
        "global-theme, single-topbar, editorial-contract, no-colored-emojis, SemVer, secrets)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
