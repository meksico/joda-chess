"""Tests for GET /api/games/diary (InMemory/Firestore parity) & lazy catalog caching (#84)."""

from __future__ import annotations

import resource
import sys
import time

import pytest
from fastapi.testclient import TestClient

import jodachess.adapters.firestore_storage as fs_mod
import jodachess.adapters.memory_storage as mem_mod
from jodachess.adapters.firestore_storage import FirestoreStorageAdapter
from jodachess.adapters.memory_storage import InMemoryStorageAdapter
from jodachess.adapters.static_catalog import StaticJsonCatalogAdapter
from jodachess.config import Settings
from jodachess.domain.models import GameCreateRequest, Scores5D, SelfReviewPayload
from jodachess.presentation.app import create_app
from jodachess.presentation.dependencies import AppContainer, build_container
from tests.test_firebase_and_firestore import _FakeFirestoreClient


def _build_diary_client(
    storage: InMemoryStorageAdapter | FirestoreStorageAdapter | None = None,
) -> tuple[TestClient, StaticJsonCatalogAdapter]:
    """Create a FastAPI TestClient with an inspectable StaticJsonCatalogAdapter."""
    settings = Settings(
        auth_provider="dev",
        storage_provider="memory",
        coach_provider="deterministic",
    )
    catalog_adapter = StaticJsonCatalogAdapter()
    base = build_container(settings)
    container = AppContainer(
        settings=settings,
        auth=base.auth,
        storage=storage if storage is not None else InMemoryStorageAdapter(),
        coach=base.coach,
        catalog=catalog_adapter,
    )
    app = create_app(settings=settings, container=container)
    return TestClient(app), catalog_adapter


def _seed_diary_dataset(
    storage: InMemoryStorageAdapter | FirestoreStorageAdapter,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Populate identical annotated + unannotated games into storage for parity tests."""
    timestamps = iter(
        [
            "2026-12-01T10:00:00Z",
            "2026-12-02T10:00:00Z",
            "2026-12-03T10:00:00Z",
            "2026-12-04T10:00:00Z",
            "2026-12-05T10:00:00Z",
            "2026-12-06T10:00:00Z",
        ]
    )

    def _next_ts() -> str:
        return next(timestamps)

    monkeypatch.setattr(mem_mod, "utc_now_iso", _next_ts)
    monkeypatch.setattr(fs_mod, "utc_now_iso", _next_ts)

    scores = Scores5D(material=86, tactics=82, calculation=78, king_safety=84, tempo=80)

    # 1. Unannotated game (selfReview=None) -> MUST be excluded from diary
    storage.save_game(
        "uid-diary",
        GameCreateRequest(
            game_id="game-000000000001",
            mode="rapid_training",
            level=4,
            time_control="15+10",
            result="win",
            moves_count=34,
            pgn="1. e4 e5",
            scores_5d=scores,
            self_review=None,
        ),
    )

    # 2. Empty/blank selfReview -> MUST be excluded from diary
    storage.save_game(
        "uid-diary",
        GameCreateRequest(
            game_id="game-000000000002",
            mode="sparring",
            level=2,
            result="draw",
            moves_count=20,
            pgn="1. d4 d5",
            scores_5d=scores,
            self_review=SelfReviewPayload(
                unassisted_notes="   ",
                turning_points=[],
                move12_imbalances=[],
                word_count=0,
                variation_count=0,
                completed_before_engine=False,
            ),
        ),
    )

    # 3. Annotated Sparring game (unqualified: revealed engine early, no Move-12)
    storage.save_game(
        "uid-diary",
        GameCreateRequest(
            game_id="game-000000000003",
            mode="sparring",
            level=3,
            result="loss",
            moves_count=28,
            pgn="1. c4 e5",
            scores_5d=scores,
            highlight_move="14. Nd5",
            turning_point="18. Qxe4??",
            self_review=SelfReviewPayload(
                unassisted_notes="Missed back-rank tactic on move 18.",
                turning_points=["critical_blunder"],
                move12_imbalances=[],
                variation_count=1,
                completed_before_engine=False,
            ),
        ),
    )

    # 4. Qualified Rapid game with Move-12 tags (3+ variations)
    storage.save_game(
        "uid-diary",
        GameCreateRequest(
            game_id="game-000000000004",
            mode="rapid_training",
            level=4,
            time_control="15+10",
            result="win",
            moves_count=38,
            pgn="1. e4 c5 2. Nf3 d6",
            scores_5d=scores,
            highlight_move="21. Nd5!",
            turning_point="19. f4!",
            self_review=SelfReviewPayload(
                unassisted_notes="[Move 12 Check-In Plan] Control d5 outpost before f4 break.",
                turning_points=["endgame_transition", "missed_tactic"],
                move12_imbalances=["minor_pieces", "pawn_structure"],
                variation_count=4,
                completed_before_engine=True,
            ),
        ),
    )

    # 5. Qualified Rapid game with Move-12 tags (200+ words)
    long_notes = " ".join(["plan"] * 205)
    storage.save_game(
        "uid-diary",
        GameCreateRequest(
            game_id="game-000000000005",
            mode="rapid_training",
            level=5,
            time_control="10+5",
            result="win",
            moves_count=42,
            pgn="1. d4 Nf6 2. c4 e6",
            scores_5d=scores,
            highlight_move="26. Rc7!",
            turning_point="24. b5!",
            self_review=SelfReviewPayload(
                unassisted_notes=long_notes,
                turning_points=["opening_deviation"],
                move12_imbalances=["space", "files_squares"],
                variation_count=1,
                completed_before_engine=True,
            ),
        ),
    )

    # 6. Another user's annotated game -> MUST NOT leak into uid-diary
    storage.save_game(
        "uid-other",
        GameCreateRequest(
            game_id="game-000000000006",
            mode="rapid_training",
            level=6,
            time_control="15+10",
            result="win",
            moves_count=44,
            pgn="1. e4 e5",
            scores_5d=scores,
            self_review=SelfReviewPayload(
                unassisted_notes="Other player private notes",
                turning_points=["time_trouble"],
                move12_imbalances=["initiative"],
                variation_count=3,
                completed_before_engine=True,
            ),
        ),
    )


def test_annotated_diary_inmemory_and_firestore_parity_and_pagination(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify exact InMemory/Firestore parity for filtering, KPI counts, and cursor paging."""
    mem_storage = InMemoryStorageAdapter()
    _seed_diary_dataset(mem_storage, monkeypatch)

    fake_fs_client = _FakeFirestoreClient()
    fs_storage = FirestoreStorageAdapter(client=fake_fs_client)
    _seed_diary_dataset(fs_storage, monkeypatch)

    # Page 1 (limit=2) must return newest 2 annotated games (0005, 0004)
    mem_p1 = mem_storage.list_annotated_games("uid-diary", limit=2)
    fs_p1 = fs_storage.list_annotated_games("uid-diary", limit=2)
    assert mem_p1 == fs_p1
    assert mem_p1.total == 3
    assert mem_p1.qualified_count == 2
    assert mem_p1.move12_count == 2
    assert mem_p1.has_more is True
    assert mem_p1.next_cursor is not None
    assert [g.game_id for g in mem_p1.items] == ["game-000000000005", "game-000000000004"]

    # Page 2 using opaque cursor returns remaining game (0003) and ends pagination
    mem_p2 = mem_storage.list_annotated_games("uid-diary", limit=2, cursor=mem_p1.next_cursor)
    fs_p2 = fs_storage.list_annotated_games("uid-diary", limit=2, cursor=fs_p1.next_cursor)
    assert mem_p2 == fs_p2
    assert mem_p2.has_more is False
    assert mem_p2.next_cursor is None
    assert [g.game_id for g in mem_p2.items] == ["game-000000000003"]

    # Mode, imbalance, and qualifiedOnly filters stay identical across both adapters
    mem_rapid = mem_storage.list_annotated_games(
        "uid-diary",
        mode="rapid_training",
        imbalance="pawn_structure",
        qualified_only=True,
    )
    fs_rapid = fs_storage.list_annotated_games(
        "uid-diary",
        mode="rapid_training",
        imbalance="pawn_structure",
        qualified_only=True,
    )
    assert mem_rapid == fs_rapid
    assert mem_rapid.total == 1
    assert mem_rapid.qualified_count == 2
    assert mem_rapid.move12_count == 2
    assert [g.game_id for g in mem_rapid.items] == ["game-000000000004"]


def test_get_api_games_diary_http_route_filters_and_validation() -> None:
    """Verify GET /api/games/diary endpoint, cursor paging, filters, and 422 validation."""
    client, catalog_adapter = _build_diary_client()
    headers = {"Authorization": "Bearer dev:diary-user@jodachess.org"}

    # Empty state returns 200 with zero items and does NOT parse any catalog exercise pools
    empty_res = client.get("/api/games/diary", headers=headers)
    assert empty_res.status_code == 200
    assert empty_res.json() == {
        "items": [],
        "total": 0,
        "qualifiedCount": 0,
        "move12Count": 0,
        "limit": 10,
        "nextCursor": None,
        "hasMore": False,
    }
    assert catalog_adapter.cached_exercise_phases() == ()

    # Save 3 games via POST /api/games (2 annotated, 1 unannotated)
    for idx in range(1, 4):
        payload: dict[str, object] = {
            "mode": "rapid_training" if idx != 2 else "sparring",
            "level": 4,
            "timeControl": "15+10" if idx != 2 else None,
            "result": "win",
            "movesCount": 36,
            "pgn": "1. e4 e5 2. Nf3 Nc6",
            "scores5d": {
                "material": 88,
                "tactics": 84,
                "calculation": 80,
                "kingSafety": 82,
                "tempo": 79,
            },
            "highlightMove": f"12. Bb5 (#{idx})",
            "turningPoint": f"20. d5 (#{idx})",
        }
        if idx in {1, 3}:
            payload["selfReview"] = {
                "unassistedNotes": f"[Move 12 Check-In Plan] Annotated game {idx}",
                "turningPoints": ["endgame_transition"],
                "move12Imbalances": ["pawn_structure"] if idx == 3 else ["space"],
                "variationCount": 3,
                "completedBeforeEngine": True,
            }
        res = client.post("/api/games", headers=headers, json=payload)
        assert res.status_code == 201

    page1 = client.get("/api/games/diary?limit=1", headers=headers)
    assert page1.status_code == 200
    body1 = page1.json()
    assert body1["total"] == 2
    assert body1["qualifiedCount"] == 2
    assert body1["move12Count"] == 2
    assert body1["hasMore"] is True
    assert len(body1["items"]) == 1
    assert body1["items"][0]["selfReview"]["move12Imbalances"] == ["pawn_structure"]

    page2 = client.get(f"/api/games/diary?limit=1&cursor={body1['nextCursor']}", headers=headers)
    assert page2.status_code == 200
    body2 = page2.json()
    assert body2["hasMore"] is False
    assert len(body2["items"]) == 1
    assert body2["items"][0]["selfReview"]["move12Imbalances"] == ["space"]

    # Invalid cursor & invalid imbalance return 422
    assert client.get("/api/games/diary?cursor=not-valid-b64!!", headers=headers).status_code == 422
    assert client.get("/api/games/diary?imbalance=unknown_key", headers=headers).status_code == 422


def _read_process_peak_rss_mib() -> float:
    """Return current process peak RSS in MiB without parent pre-execve ru_maxrss."""
    if sys.platform.startswith("linux"):
        try:
            with open("/proc/self/status", encoding="utf-8") as status_file:
                for line in status_file:
                    if line.startswith("VmHWM:"):
                        return int(line.split()[1]) / 1024.0
        except OSError:
            pass
    rss_raw = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    # Linux reports ru_maxrss in KiB; macOS reports bytes.
    return rss_raw / (1024.0 * 1024.0) if sys.platform == "darwin" else rss_raw / 1024.0


def test_static_catalog_per_phase_lazy_caching_cold_start_and_memory_ceiling() -> None:
    """Verify lazy per-phase/per-tier pool caching, <250ms cold start, and <=512Mi RSS (#84)."""
    cold_runs_ms: list[float] = []
    adapter: StaticJsonCatalogAdapter | None = None
    for _ in range(3):
        t0 = time.perf_counter()
        adapter = StaticJsonCatalogAdapter()
        cold_runs_ms.append((time.perf_counter() - t0) * 1000.0)

    assert adapter is not None
    median_ms = sorted(cold_runs_ms)[1]
    assert median_ms < 250.0, (
        f"Lazy StaticJsonCatalogAdapter cold start {median_ms:.1f}ms exceeds 250ms budget "
        f"(runs={[round(v, 1) for v in cold_runs_ms]})"
    )

    # Immediately after startup: zero exercise or lesson bundles parsed into RAM
    assert adapter.cached_exercise_phases() == ()
    assert adapter.cached_lesson_phases() == ()
    assert adapter.cached_phase6_tiers() == ()
    assert len(adapter.loaded_bundles()) == 16
    assert len(adapter.list_modules()) == 174
    assert len(adapter.list_badges()) == 32
    assert adapter.etag().startswith('"v1-')

    # Accessing a Phase 1 module loads ONLY Phase 1 exercises (and p1/p2 lessons on lesson read)
    p1_exercises = adapter.get_exercises("mg_1_1_1")
    assert len(p1_exercises) >= 1
    assert adapter.cached_exercise_phases() == ("phase_1",)
    assert adapter.cached_phase6_tiers() == ()

    # Accessing a Phase 6 Orange module loads ONLY Orange tier (Blue & Green stay unloaded!)
    orange_exams = adapter.get_exercises("yu_6_1_1")
    assert len(orange_exams) == 12
    assert adapter.cached_phase6_tiers() == ("Orange",)
    assert "phase_6" not in adapter.cached_exercise_phases()

    # Accessing Woodpecker deck loads Phase 5 without touching Phases 2, 3, 4, or 6 Green/Blue
    wp_deck = adapter.list_woodpecker_core_deck()
    assert len(wp_deck) == 700
    assert adapter.cached_exercise_phases() == ("phase_1", "phase_5")

    # HTTP metadata routes must keep exercise pools unloaded
    client, http_adapter = _build_diary_client()
    headers = {"Authorization": "Bearer dev:lazy-cache@jodachess.org"}
    assert client.get("/api/curriculum/phases", headers=headers).status_code == 200
    assert client.get("/api/gamification/summary", headers=headers).status_code == 200
    assert http_adapter.cached_exercise_phases() == ()
    assert http_adapter.cached_lesson_phases() == ()

    # Fetching a single Phase 3 module loads ONLY Phase 3
    mod_res = client.get("/api/curriculum/modules/eg_3_1_1", headers=headers)
    assert mod_res.status_code == 200
    assert http_adapter.cached_exercise_phases() == ("phase_3",)
    assert http_adapter.cached_lesson_phases() == ("phase_3",)

    # Cache eviction clears exercise/lesson pools cleanly and reloads transparently on demand
    http_adapter.clear_phase_caches()
    assert http_adapter.cached_exercise_phases() == ()
    assert http_adapter.cached_lesson_phases() == ()
    assert len(http_adapter.get_exercises("eg_3_1_1")) >= 1

    # Full materialization reuses cached phases and keeps process RSS <= 512 MiB (Cloud Run budget)
    full = adapter.get_catalog()
    assert len(full.exercises) == 2313
    assert len(full.lessons) == 174
    rss_mib = _read_process_peak_rss_mib()
    assert rss_mib <= 512.0, f"Process peak RSS {rss_mib:.1f} MiB exceeds 512 MiB Cloud Run budget"
