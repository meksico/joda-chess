"""FastAPI application factory, exception handlers, and HTTP routes."""

from __future__ import annotations

import logging
import traceback
from pathlib import Path
from typing import Annotated

from fastapi import (
    Body,
    Depends,
    FastAPI,
    Header,
    Path as FastApiPath,
    Query,
    Request,
    status,
)
from fastapi.responses import FileResponse, JSONResponse, Response

from jodachess.config import Settings
from jodachess.diagnostics import (
    build_health_response,
    configure_logging,
    utc_now_iso,
)
from jodachess.domain.achievement_engine import (
    HEALTHY_REST_BADGE_ID,
    PHASE_4_BADGE_ID,
    PHASE_4_EXIT_MODULE_ID,
    PHASE_6_ANNOTATED_GAMES_REQUIRED,
    PHASE_6_GRAND_GRAD_MIN_SCORE_100,
    PHASE_6_GRAND_GRAD_MODULE_ID,
    count_graduated_vault_exercises,
    evaluate_curriculum_session_achievements,
    evaluate_game_achievements,
    evaluate_profile_settings_achievements,
)
from jodachess.domain.catalog_schemas import YusupovColorTier
from jodachess.domain.curriculum_catalog import (
    WOODPECKER_BOTTLENECK_MODULE_IDS,
    CurriculumCatalog,
    CurriculumModuleDetailResponse,
    CurriculumPhasesResponse,
    MistakeVaultItem,
    MistakeVaultResponse,
)
from jodachess.domain.exceptions import (
    AdapterConfigurationError,
    AuthError,
    ForbiddenError,
    InvalidQueryError,
    NotFoundError,
)
from jodachess.domain.feedback_analytics import (
    DEFAULT_ADMIN_FEEDBACK_LIMIT,
    MAX_ADMIN_FEEDBACK_LIMIT,
)
from jodachess.domain.game_diary import (
    DEFAULT_DIARY_LIMIT,
    MAX_DIARY_LIMIT,
)
from jodachess.domain.models import (
    APP_VERSION,
    AdminFeedbackFilter,
    AdminFeedbackResponse,
    AnnotatedDiaryResponse,
    AuthConfigResponse,
    CoachCommentRequest,
    CoachCommentResponse,
    CurriculumSessionCreateRequest,
    CurriculumSessionResponse,
    DiaryModeFilter,
    ErrorResponse,
    ExamSessionDeleteResponse,
    ExamSessionResponse,
    ExamSessionUpsertRequest,
    FeedbackPulseRequest,
    FeedbackPulseResponse,
    FeedbackReactionRequest,
    FeedbackReactionResponse,
    FirebaseWebConfig,
    GameCreateRequest,
    GameCreateResponse,
    GameRecord,
    GameSessionCreateRequest,
    GameSessionResponse,
    HealthResponse,
    UserProfile,
    UserProfilePatchRequest,
    WoodpeckerBatchCreateRequest,
    WoodpeckerBatchResponse,
    WoodpeckerCyclesListResponse,
)
from jodachess.domain.progression_gate import (
    PHASE_5_SINGLE_DAY_GATE_MODULE_ID,
    PHASE_5_TRANSFER_BOSS_MODULE_ID,
    build_curriculum_phases_response,
    build_exam_session_response,
    draw_module_exercises,
    find_vault_lookup_candidates,
    plan_curriculum_session,
    plan_exam_session_upsert,
    resolve_effective_module_progress,
    validate_exam_module,
)
from jodachess.domain.streak_engine import (
    GamificationSummaryResponse,
    apply_curriculum_session_to_streak,
    apply_game_to_streak,
    build_gamification_summary,
    parse_utc_iso,
)
from jodachess.domain.woodpecker_engine import (
    build_woodpecker_cycles_list_response,
    is_single_day_sprint_verified,
    plan_woodpecker_batch,
    resolve_bottleneck_priority_ids,
    validate_cycle_number,
)
from jodachess.presentation.dependencies import AppContainer, build_container


def _extract_bearer(authorization: str | None) -> str | None:
    """Extract bearer token string from Authorization header when present."""
    if authorization is None:
        return None
    stripped = authorization.strip()
    if not stripped:
        return None
    scheme, _, token = stripped.partition(" ")
    if scheme.lower() == "bearer" and token.strip():
        return token.strip()
    return stripped


def _error_json_response(
    status_code: int,
    error_name: str,
    detail: str,
    tb: str | None = None,
    *,
    code: str | None = None,
    details: dict[str, object] | None = None,
) -> JSONResponse:
    """Build a standardized ErrorResponse JSON payload."""
    payload = ErrorResponse(
        error=error_name,
        detail=detail,
        timestamp=utc_now_iso(),
        traceback=tb,
        code=code,
        details=details,
    )
    return JSONResponse(
        status_code=status_code,
        content=payload.model_dump(by_alias=True),
    )


def _get_container(request: Request) -> AppContainer:
    """Retrieve the AppContainer stored on FastAPI application state."""
    container: AppContainer = request.app.state.container
    return container


def _get_metadata_catalog(container: AppContainer) -> CurriculumCatalog:
    """Fetch lightweight metadata catalog without loading heavy exercise bundles (#84)."""
    meta_fn = getattr(container.catalog, "get_metadata_catalog", None)
    if callable(meta_fn):
        result: CurriculumCatalog = meta_fn()
        return result
    return container.catalog.get_catalog()


def _get_phase_catalog(
    container: AppContainer,
    phase_id: str,
    *,
    color_tier: YusupovColorTier | None = None,
) -> CurriculumCatalog:
    """Fetch a phase-scoped catalog view using per-phase lazy exercise caching (#84)."""
    phase_fn = getattr(container.catalog, "get_phase_catalog", None)
    if callable(phase_fn):
        result: CurriculumCatalog = phase_fn(phase_id, color_tier=color_tier)
        return result
    return container.catalog.get_catalog()


def _verify_auth_user(
    container: Annotated[AppContainer, Depends(_get_container)],
    authorization: Annotated[str | None, Header()] = None,
    x_dev_email: Annotated[str | None, Header()] = None,
) -> UserProfile:
    """Verify caller credentials via AuthPort with zero storage reads or writes."""
    token = _extract_bearer(authorization)
    return container.auth.verify_token(token=token, dev_email=x_dev_email)


def _merge_verified_over_stored(
    stored: UserProfile,
    verified: UserProfile,
) -> UserProfile:
    """Overlay live server-derived identity/RBAC onto a stored UserProfile."""
    return stored.model_copy(
        update={
            "email": verified.email,
            "display_name": verified.display_name,
            "is_admin": verified.is_admin,
            "role": verified.role,
        }
    )


def _get_current_user(
    verified: Annotated[UserProfile, Depends(_verify_auth_user)],
    container: Annotated[AppContainer, Depends(_get_container)],
) -> UserProfile:
    """Hydrate caller profile; write users/{uid} only on first sign-in (REQ-USER-002)."""
    existing = container.storage.get_user(verified.uid)
    if existing is None:
        return container.storage.upsert_user(verified)
    return _merge_verified_over_stored(existing, verified)


def _get_user_for_write(
    verified: Annotated[UserProfile, Depends(_verify_auth_user)],
    container: Annotated[AppContainer, Depends(_get_container)],
) -> UserProfile:
    """Ensure users/{uid} exists before write mutations without rewriting existing docs."""
    existing = container.storage.get_user(verified.uid)
    if existing is None:
        return container.storage.upsert_user(verified)
    return _merge_verified_over_stored(existing, verified)


def _get_user_readonly(
    verified: Annotated[UserProfile, Depends(_verify_auth_user)],
    container: Annotated[AppContainer, Depends(_get_container)],
) -> UserProfile:
    """Hydrate caller profile & settings with zero storage writes (REQ-USER-002)."""
    existing = container.storage.get_user(verified.uid)
    if existing is None:
        return verified
    return _merge_verified_over_stored(existing, verified)


def _register_exception_handlers(
    app: FastAPI,
    settings: Settings,
    logger: logging.Logger,
) -> None:
    """Register domain and unhandled traceback exception handlers."""

    @app.exception_handler(AuthError)
    async def handle_auth_error(
        request: Request,
        exc: AuthError,
    ) -> JSONResponse:
        logger.warning("Auth error on %s: %s", request.url.path, exc)
        return _error_json_response(
            status.HTTP_401_UNAUTHORIZED,
            "AuthError",
            str(exc),
        )

    @app.exception_handler(ForbiddenError)
    async def handle_forbidden_error(
        request: Request,
        exc: ForbiddenError,
    ) -> JSONResponse:
        logger.warning("Forbidden on %s: %s", request.url.path, exc)
        return _error_json_response(
            status.HTTP_403_FORBIDDEN,
            "ForbiddenError",
            str(exc),
            code=exc.code,
            details=exc.details,
        )

    @app.exception_handler(NotFoundError)
    async def handle_not_found_error(
        request: Request,
        exc: NotFoundError,
    ) -> JSONResponse:
        logger.info("Not found on %s: %s", request.url.path, exc)
        return _error_json_response(
            status.HTTP_404_NOT_FOUND,
            "NotFoundError",
            str(exc),
            code=exc.code,
            details=exc.details,
        )

    @app.exception_handler(InvalidQueryError)
    async def handle_invalid_query_error(
        request: Request,
        exc: InvalidQueryError,
    ) -> JSONResponse:
        logger.info("Invalid query on %s: %s", request.url.path, exc)
        return _error_json_response(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "InvalidQueryError",
            str(exc),
            code=exc.code,
            details=exc.details,
        )

    @app.exception_handler(AdapterConfigurationError)
    async def handle_adapter_error(
        request: Request,
        exc: AdapterConfigurationError,
    ) -> JSONResponse:
        logger.error("Adapter configuration error on %s: %s", request.url.path, exc)
        return _error_json_response(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "AdapterConfigurationError",
            str(exc),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        tb_text = traceback.format_exc()
        logger.error(
            "Unhandled exception on %s:\n%s",
            request.url.path,
            tb_text,
        )
        exposed_tb = None if settings.app_env == "production" else tb_text
        return _error_json_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            type(exc).__name__,
            str(exc) or "Internal server error",
            tb=exposed_tb,
        )


def _register_api_routes(app: FastAPI) -> None:
    """Register versioned REST API endpoints under /api/*."""

    @app.get(
        "/api/health",
        response_model=HealthResponse,
        response_model_by_alias=True,
        tags=["diagnostics"],
    )
    def get_health(
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> HealthResponse:
        """Expose runtime environment, adapters, and dependency diagnostics."""
        return build_health_response(container.settings)

    @app.get(
        "/api/auth/config",
        response_model=AuthConfigResponse,
        response_model_by_alias=True,
        tags=["auth"],
    )
    def get_auth_config(
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> AuthConfigResponse:
        """Expose public runtime auth mode and Firebase web config for SPA sign-in."""
        settings = container.settings
        if settings.auth_provider != "firebase":
            return AuthConfigResponse(auth_provider="dev", firebase_config=None)

        project_id = settings.resolved_firebase_project_id
        firebase_config: FirebaseWebConfig | None = None
        if settings.firebase_web_api_key and project_id:
            firebase_config = FirebaseWebConfig(
                api_key=settings.firebase_web_api_key,
                auth_domain=settings.resolved_firebase_auth_domain,
                project_id=project_id,
                app_id=settings.firebase_app_id or None,
            )
        return AuthConfigResponse(
            auth_provider="firebase",
            firebase_config=firebase_config,
        )

    @app.get(
        "/api/me",
        response_model=UserProfile,
        response_model_by_alias=True,
        tags=["auth"],
    )
    def get_me(
        user: Annotated[UserProfile, Depends(_get_current_user)],
    ) -> UserProfile:
        """Return the authenticated player's profile and preferences (0 writes if existing)."""
        return user

    @app.patch(
        "/api/me",
        response_model=UserProfile,
        response_model_by_alias=True,
        tags=["auth"],
    )
    def patch_me(
        payload: UserProfilePatchRequest,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> UserProfile:
        """Persist validated user preference, active module, and settings mutations."""
        updated_user = container.storage.update_user_profile(user, payload)
        settings_updated = payload.settings is not None and (
            payload.settings.timezone is not None
            or payload.settings.rest_days is not None
        )
        if settings_updated:
            catalog = _get_metadata_catalog(container)
            existing_rest_badge = container.storage.get_achievement(
                updated_user.uid,
                HEALTHY_REST_BADGE_ID,
            )
            ach_result = evaluate_profile_settings_achievements(
                user_profile=updated_user,
                catalog=catalog,
                existing_healthy_rest=existing_rest_badge,
                settings_configured=True,
                now_iso=utc_now_iso(),
            )
            if ach_result.writes:
                container.storage.upsert_achievements(ach_result.writes)
        return updated_user

    @app.post(
        "/api/coach/comment",
        response_model=CoachCommentResponse,
        response_model_by_alias=True,
        tags=["coach"],
    )
    def post_coach_comment(
        payload: CoachCommentRequest,
        _: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> CoachCommentResponse:
        """Generate grounded AI Coach commentary from tactical facts."""
        return container.coach.generate_commentary(payload)

    @app.post(
        "/api/games/session",
        response_model=GameSessionResponse,
        response_model_by_alias=True,
        status_code=status.HTTP_201_CREATED,
        tags=["games"],
    )
    def post_game_session(
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
        payload: Annotated[GameSessionCreateRequest | None, Body()] = None,
    ) -> GameSessionResponse:
        """Issue a server-side gameId prior to play for verified feedback/pulse linkage."""
        session_req = payload if payload is not None else GameSessionCreateRequest()
        return container.storage.issue_game_session(user.uid, session_req)

    @app.post(
        "/api/games",
        response_model=GameCreateResponse,
        response_model_by_alias=True,
        status_code=status.HTTP_201_CREATED,
        tags=["games"],
    )
    def post_game(
        payload: GameCreateRequest,
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> GameCreateResponse:
        """Persist a completed game, 5D scorecard, streak updates, and badge unlocks."""
        existing_game = (
            container.storage.get_game(payload.game_id)
            if payload.game_id is not None
            else None
        )
        record = container.storage.save_game(user.uid, payload)
        now_iso = utc_now_iso()
        stored_streak = container.storage.get_streak_state(user.uid)
        updated_streak, streak_delta = apply_game_to_streak(
            stored_streak,
            user,
            game=record,
            duration_sec=payload.duration_sec,
            now_utc=parse_utc_iso(now_iso),
        )
        container.storage.upsert_streak_state(updated_streak)

        is_duplicate_game = existing_game is not None or any(
            item.game_id == record.game_id
            for item in (
                stored_streak.recent_game_results
                if stored_streak is not None
                else ()
            )
        )
        prev_had_move12 = (
            existing_game is not None
            and existing_game.self_review is not None
            and existing_game.self_review.completed_before_engine
            and any(tag.strip() for tag in existing_game.self_review.move12_imbalances)
        )
        review_newly_attached = (not prev_had_move12) and (record.self_review is not None)
        phase4_exit_mastered = False
        if (
            record.self_review is not None
            and record.self_review.completed_before_engine
            and any(tag.strip() for tag in record.self_review.move12_imbalances)
        ):
            p4_prog = container.storage.get_module_progress(
                user.uid,
                PHASE_4_EXIT_MODULE_ID,
            )
            phase4_exit_mastered = p4_prog is not None and p4_prog.status == "mastered"

        catalog = _get_metadata_catalog(container)
        stored_achievements = container.storage.list_achievements(user.uid)
        phase6_exit_ready = False
        if (
            updated_streak.valid_self_reviews_count >= PHASE_6_ANNOTATED_GAMES_REQUIRED
            and not any(
                item.badge_id == "ACH-PH-08" and item.unlocked
                for item in stored_achievements
            )
        ):
            p6_progress = container.storage.list_module_progress(
                user.uid,
                phase_id="phase_6",
            )
            grand_prog = next(
                (
                    item
                    for item in p6_progress
                    if item.module_id == PHASE_6_GRAND_GRAD_MODULE_ID
                ),
                None,
            )
            mastered_p6 = sum(1 for item in p6_progress if item.status == "mastered")
            phase6_exit_ready = (
                mastered_p6 >= 54
                and grand_prog is not None
                and grand_prog.status == "mastered"
                and grand_prog.best_score_100 >= PHASE_6_GRAND_GRAD_MIN_SCORE_100
            )

        ach_result = evaluate_game_achievements(
            user_profile=user,
            catalog=catalog,
            game=record,
            streak_state=updated_streak,
            streak_delta=streak_delta,
            stored_achievements=stored_achievements,
            now_iso=now_iso,
            is_duplicate_game=is_duplicate_game,
            review_newly_attached=review_newly_attached,
            phase4_exit_mastered=phase4_exit_mastered,
            phase6_exit_ready=phase6_exit_ready,
        )
        if ach_result.writes:
            container.storage.upsert_achievements(ach_result.writes)

        unlocked_phase_ids: list[str] = []
        if phase4_exit_mastered and any(
            badge.badge_id == PHASE_4_BADGE_ID for badge in ach_result.newly_unlocked
        ):
            unlocked_phase_ids.append("phase_5")

        return GameCreateResponse(
            game_id=record.game_id,
            saved_at=record.saved_at,
            streak_delta=streak_delta,
            newly_unlocked_badges=list(ach_result.newly_unlocked),
            unlocked_phase_ids=unlocked_phase_ids,
        )

    @app.get(
        "/api/games",
        response_model=list[GameRecord],
        response_model_by_alias=True,
        tags=["games"],
    )
    def list_games(
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> list[GameRecord]:
        """List completed games saved by the authenticated player (newest first)."""
        return container.storage.list_games(user.uid)

    @app.get(
        "/api/games/diary",
        response_model=AnnotatedDiaryResponse,
        response_model_by_alias=True,
        tags=["games"],
    )
    def get_annotated_diary(
        response: Response,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
        limit: Annotated[
            int,
            Query(ge=1, le=MAX_DIARY_LIMIT),
        ] = DEFAULT_DIARY_LIMIT,
        cursor: Annotated[str | None, Query()] = None,
        mode: Annotated[DiaryModeFilter, Query()] = "all",
        imbalance: Annotated[str | None, Query()] = None,
        qualified_only: Annotated[bool, Query(alias="qualifiedOnly")] = False,
    ) -> AnnotatedDiaryResponse:
        """List paginated games with completed selfReview ordered newest first (#84)."""
        result = container.storage.list_annotated_games(
            user.uid,
            limit=limit,
            cursor=cursor,
            mode=mode,
            imbalance=imbalance,
            qualified_only=qualified_only,
        )
        response.headers["Cache-Control"] = "private, no-cache"
        return result

    @app.get(
        "/api/games/{game_id}",
        response_model=GameRecord,
        response_model_by_alias=True,
        tags=["games"],
    )
    def get_game(
        game_id: str,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> GameRecord:
        """Retrieve a saved game record for deep-linked scorecard views."""
        record = container.storage.get_game(game_id)
        if record is None:
            raise NotFoundError(f"Game '{game_id}' was not found.")
        if record.uid != user.uid and not user.is_admin:
            raise ForbiddenError("You do not have permission to view this game.")
        return record

    @app.post(
        "/api/feedback/reaction",
        response_model=FeedbackReactionResponse,
        response_model_by_alias=True,
        status_code=status.HTTP_201_CREATED,
        tags=["feedback"],
    )
    def post_feedback_reaction(
        payload: FeedbackReactionRequest,
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> FeedbackReactionResponse:
        """Record an in-move coach reaction chip tap with FEN context."""
        event = container.storage.log_feedback_event(user.uid, payload)
        return FeedbackReactionResponse(event_id=event.event_id)

    @app.post(
        "/api/feedback/pulse",
        response_model=FeedbackPulseResponse,
        response_model_by_alias=True,
        status_code=status.HTTP_201_CREATED,
        tags=["feedback"],
    )
    def post_feedback_pulse(
        payload: FeedbackPulseRequest,
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> FeedbackPulseResponse:
        """Record a post-game 5-second difficulty pulse."""
        pulse = container.storage.log_pulse(user.uid, payload)
        return FeedbackPulseResponse(pulse_id=pulse.pulse_id)

    @app.get(
        "/api/admin/feedback",
        response_model=AdminFeedbackResponse,
        response_model_by_alias=True,
        tags=["admin"],
    )
    def get_admin_feedback(
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
        filter_mode: Annotated[
            AdminFeedbackFilter,
            Query(alias="filter"),
        ] = "all",
        limit: Annotated[
            int,
            Query(ge=1, le=MAX_ADMIN_FEEDBACK_LIMIT),
        ] = DEFAULT_ADMIN_FEEDBACK_LIMIT,
        cursor: Annotated[str | None, Query()] = None,
        from_date: Annotated[str | None, Query(alias="fromDate")] = None,
    ) -> AdminFeedbackResponse:
        """Return pre-aggregated KPIs and bounded, cursor-paginated events for admins."""
        if not user.is_admin:
            raise ForbiddenError("Admin privileges required to inspect feedback.")
        return container.storage.list_admin_feedback(
            filter_mode=filter_mode,
            limit=limit,
            cursor=cursor,
            from_date=from_date,
        )

    @app.get(
        "/api/curriculum/phases",
        response_model=CurriculumPhasesResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def get_curriculum_phases(
        response: Response,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
        phase_id: Annotated[str | None, Query(alias="phaseId")] = None,
    ) -> CurriculumPhasesResponse:
        """Return static curriculum phases/modules hydrated with user progress (0 catalog reads)."""
        catalog = _get_metadata_catalog(container)
        stored_progress = container.storage.list_module_progress(user.uid)
        p4_mastered = any(
            item.module_id == PHASE_4_EXIT_MODULE_ID and item.status == "mastered"
            for item in stored_progress
        )
        ph04_record = (
            container.storage.get_achievement(user.uid, PHASE_4_BADGE_ID)
            if p4_mastered
            else None
        )
        p5_single_day_mastered = any(
            item.module_id == PHASE_5_SINGLE_DAY_GATE_MODULE_ID and item.status == "mastered"
            for item in stored_progress
        )
        needs_wp_cycles_check = (
            not p5_single_day_mastered
            and phase_id in {None, "phase_5", "phase_6"}
            and any(item.phase_id == "phase_5" for item in stored_progress)
        )
        wp_single_day_verified = (
            is_single_day_sprint_verified(
                container.storage.list_woodpecker_cycles(user.uid)
            )
            if needs_wp_cycles_check
            else p5_single_day_mastered
        )
        result = build_curriculum_phases_response(
            user.uid,
            catalog,
            stored_progress,
            phase_id_filter=phase_id,
            active_releases=container.settings.active_playable_releases,
            stored_achievements=[ph04_record] if ph04_record is not None else [],
            woodpecker_single_day_verified=wp_single_day_verified,
            now_iso=utc_now_iso(),
        )
        response.headers["X-Catalog-ETag"] = catalog.etag
        response.headers["Cache-Control"] = "private, no-cache"
        return result

    @app.get(
        "/api/curriculum/modules/{module_id}",
        response_model=CurriculumModuleDetailResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def get_curriculum_module(
        module_id: str,
        response: Response,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
        draw_count: Annotated[
            int | None,
            Query(alias="drawCount", ge=1, le=100),
        ] = None,
    ) -> CurriculumModuleDetailResponse:
        """Return module metadata, bilingual lessons, drawn exercises, and user progress."""
        meta_catalog = _get_metadata_catalog(container)
        module = meta_catalog.modules_by_id.get(module_id)
        if module is None:
            raise NotFoundError(f"Curriculum module '{module_id}' was not found.")
        tier: YusupovColorTier | None = (
            module.sub_tier  # type: ignore[assignment]
            if module.phase_id == "phase_6" and module.sub_tier in {"Orange", "Blue", "Green"}
            else None
        )
        catalog = _get_phase_catalog(container, module.phase_id, color_tier=tier)
        phase = catalog.phases_by_id[module.phase_id]
        stored_progress = container.storage.list_module_progress(user.uid)
        progress_by_module = {item.module_id: item for item in stored_progress}
        p4_prog = progress_by_module.get(PHASE_4_EXIT_MODULE_ID)
        ph04_record = (
            container.storage.get_achievement(user.uid, PHASE_4_BADGE_ID)
            if (
                module.phase_id == "phase_5"
                and p4_prog is not None
                and p4_prog.status == "mastered"
            )
            else None
        )
        achievements_by_id = (
            {PHASE_4_BADGE_ID: ph04_record} if ph04_record is not None else {}
        )
        stored_cycles = None
        if (
            module.module_id in WOODPECKER_BOTTLENECK_MODULE_IDS
            or module.module_id
            in {
                PHASE_5_SINGLE_DAY_GATE_MODULE_ID,
                "wp_5_4_1",
                PHASE_5_TRANSFER_BOSS_MODULE_ID,
            }
            or module.phase_id == "phase_6"
        ):
            stored_cycles = container.storage.list_woodpecker_cycles(user.uid)
        wp_single_day_verified = (
            is_single_day_sprint_verified(stored_cycles)
            if stored_cycles is not None
            else False
        )
        effective_progress = resolve_effective_module_progress(
            user.uid,
            module,
            catalog,
            progress_by_module,
            achievements_by_id=achievements_by_id,
            woodpecker_single_day_verified=wp_single_day_verified,
            now_iso=utc_now_iso(),
        )
        vault_states = container.storage.list_mistake_vault(
            user.uid,
            limit=max(10, draw_count or module.session_draw_count),
            module_id=module_id,
        )
        priority_ids: list[str] = []
        if module.module_id in WOODPECKER_BOTTLENECK_MODULE_IDS and stored_cycles is not None:
            priority_ids = resolve_bottleneck_priority_ids(
                stored_cycles,
                module_id=module.module_id,
            )
        drawn_exercises, vault_ids = draw_module_exercises(
            module,
            catalog,
            vault_states,
            draw_count=draw_count,
            priority_exercise_ids=priority_ids,
        )
        response.headers["X-Catalog-ETag"] = catalog.etag
        response.headers["Cache-Control"] = "private, no-cache"
        return CurriculumModuleDetailResponse(
            catalog_revision=catalog.catalog_revision,
            phase=phase,
            module=module,
            progress=effective_progress,
            lessons=list(catalog.lessons_by_module.get(module_id, ())),
            exercises=drawn_exercises,
            mistake_vault_exercise_ids=vault_ids,
        )

    @app.get(
        "/api/curriculum/mistake-vault",
        response_model=MistakeVaultResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def get_mistake_vault(
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
        limit: Annotated[int, Query(ge=1, le=100)] = 25,
        module_id: Annotated[str | None, Query(alias="moduleId")] = None,
    ) -> MistakeVaultResponse:
        """Return the player's active Mistake Vault re-drill queue enriched from catalog."""
        states = container.storage.list_mistake_vault(
            user.uid,
            limit=limit,
            module_id=module_id,
        )
        items: list[MistakeVaultItem] = []
        for state in states:
            exercise = container.catalog.get_exercise(state.exercise_id)
            mod = container.catalog.get_module(state.module_id)
            items.append(
                MistakeVaultItem(
                    state=state,
                    exercise=exercise,
                    module_title=mod.title if mod is not None else None,
                )
            )
        return MistakeVaultResponse(total=len(items), limit=limit, items=items)

    @app.post(
        "/api/curriculum/sessions",
        response_model=CurriculumSessionResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def post_curriculum_session(
        payload: CurriculumSessionCreateRequest,
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> CurriculumSessionResponse:
        """Idempotently score a curriculum session and update progress & Mistake Vault."""
        meta_catalog = _get_metadata_catalog(container)
        target_mod = meta_catalog.modules_by_id.get(payload.module_id)
        if target_mod is not None:
            tier: YusupovColorTier | None = (
                target_mod.sub_tier  # type: ignore[assignment]
                if (
                    target_mod.phase_id == "phase_6"
                    and target_mod.sub_tier in {"Orange", "Blue", "Green"}
                )
                else None
            )
            catalog = _get_phase_catalog(container, target_mod.phase_id, color_tier=tier)
        else:
            catalog = meta_catalog
        stored_progress = container.storage.list_module_progress(user.uid)
        is_replay = any(
            item.module_id == payload.module_id
            and item.last_session_id == payload.session_id
            for item in stored_progress
        )
        existing_vault = (
            []
            if is_replay
            else container.storage.list_mistake_vault(
                user.uid,
                limit=100,
                module_id=payload.module_id,
            )
        )
        if not is_replay:
            loaded_ids = {item.exercise_id for item in existing_vault}
            for ex_id in find_vault_lookup_candidates(
                payload.attempts,
                catalog,
                loaded_ids,
            ):
                historical = container.storage.get_exercise_state(user.uid, ex_id)
                if historical is not None:
                    existing_vault.append(historical)
        now_iso = utc_now_iso()
        stored_achievements = (
            []
            if is_replay
            else container.storage.list_achievements(user.uid)
        )
        stored_streak = (
            None
            if is_replay
            else container.storage.get_streak_state(user.uid)
        )
        target_mod = catalog.modules_by_id.get(payload.module_id)
        p5_single_day_mastered = any(
            item.module_id == PHASE_5_SINGLE_DAY_GATE_MODULE_ID and item.status == "mastered"
            for item in stored_progress
        )
        needs_wp_cycles = (
            not is_replay
            and not p5_single_day_mastered
            and target_mod is not None
            and target_mod.phase_id in {"phase_5", "phase_6"}
        )
        wp_single_day_verified = (
            is_single_day_sprint_verified(
                container.storage.list_woodpecker_cycles(user.uid)
            )
            if needs_wp_cycles
            else p5_single_day_mastered
        )
        annotated_rapid_games_count = (
            stored_streak.valid_self_reviews_count
            if stored_streak is not None
            else 0
        )
        plan = plan_curriculum_session(
            uid=user.uid,
            request=payload,
            catalog=catalog,
            stored_progress=stored_progress,
            existing_vault_states=existing_vault,
            now_iso=now_iso,
            active_releases=container.settings.active_playable_releases,
            stored_achievements=stored_achievements,
            woodpecker_single_day_verified=wp_single_day_verified,
            annotated_rapid_games_count=annotated_rapid_games_count,
        )
        for progress_doc in plan.progress_writes:
            container.storage.upsert_module_progress(progress_doc)
        for exercise_doc in plan.exercise_writes:
            container.storage.upsert_exercise_state(exercise_doc)
        if (
            not plan.response.idempotent_replay
            and target_mod is not None
            and target_mod.exit_gate.rule_type == "exam_points"
        ):
            container.storage.delete_exam_session(user.uid, target_mod.module_id)
        if (
            not plan.response.idempotent_replay
            and plan.metrics is not None
            and plan.decision is not None
        ):
            module = catalog.modules_by_id[payload.module_id]
            updated_streak, streak_delta = apply_curriculum_session_to_streak(
                stored_streak,
                user,
                module=module,
                request=payload,
                metrics=plan.metrics,
                decision=plan.decision,
                now_utc=parse_utc_iso(now_iso),
            )
            container.storage.upsert_streak_state(updated_streak)
            merged_progress_by_id = {
                item.module_id: item for item in stored_progress
            }
            for item in plan.progress_writes:
                merged_progress_by_id[item.module_id] = item
            graduated_vault_count = count_graduated_vault_exercises(
                existing_vault,
                plan.exercise_writes,
            )
            ach_result = evaluate_curriculum_session_achievements(
                user_profile=user,
                catalog=catalog,
                module=module,
                request=payload,
                metrics=plan.metrics,
                decision=plan.decision,
                all_progress=list(merged_progress_by_id.values()),
                graduated_vault_count=graduated_vault_count,
                streak_state=updated_streak,
                streak_delta=streak_delta,
                stored_achievements=stored_achievements,
                now_iso=now_iso,
                woodpecker_single_day_verified=wp_single_day_verified,
            )
            if ach_result.writes:
                container.storage.upsert_achievements(ach_result.writes)
            return plan.response.model_copy(
                update={
                    "streak_delta": streak_delta,
                    "newly_unlocked_badges": list(ach_result.newly_unlocked),
                }
            )
        return plan.response

    @app.get(
        "/api/curriculum/exams/{moduleId}/session",
        response_model=ExamSessionResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def get_curriculum_exam_session(
        module_id: Annotated[str, FastApiPath(alias="moduleId")],
        response: Response,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> ExamSessionResponse:
        """Fetch resumable Phase 6 LESSON_EXAM checkpoint & cooldown status (0 writes)."""
        catalog = _get_metadata_catalog(container)
        module = validate_exam_module(
            catalog,
            module_id,
            active_releases=container.settings.active_playable_releases,
        )
        now_iso = utc_now_iso()
        stored_progress = container.storage.list_module_progress(user.uid)
        progress_by_module = {item.module_id: item for item in stored_progress}
        p5_single_day_mastered = any(
            item.module_id == PHASE_5_SINGLE_DAY_GATE_MODULE_ID and item.status == "mastered"
            for item in stored_progress
        )
        stored_target = progress_by_module.get(module.module_id)
        needs_wp_check = (
            not p5_single_day_mastered
            and (stored_target is None or stored_target.status == "locked")
        )
        wp_single_day_verified = (
            is_single_day_sprint_verified(
                container.storage.list_woodpecker_cycles(user.uid)
            )
            if needs_wp_check
            else p5_single_day_mastered
        )
        effective_progress = resolve_effective_module_progress(
            user.uid,
            module,
            catalog,
            progress_by_module,
            woodpecker_single_day_verified=wp_single_day_verified,
            now_iso=now_iso,
        )
        existing_session = container.storage.get_exam_session(user.uid, module.module_id)
        response.headers["Cache-Control"] = "private, no-cache"
        return build_exam_session_response(
            module=module,
            effective_progress=effective_progress,
            existing_session=existing_session,
            now_iso=now_iso,
        )

    @app.put(
        "/api/curriculum/exams/{moduleId}/session",
        response_model=ExamSessionResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def put_curriculum_exam_session(
        module_id: Annotated[str, FastApiPath(alias="moduleId")],
        payload: ExamSessionUpsertRequest,
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> ExamSessionResponse:
        """Persist resumable LESSON_EXAM checkpoint; rejects locked/active cooldown (403)."""
        catalog = _get_metadata_catalog(container)
        module = validate_exam_module(
            catalog,
            module_id,
            active_releases=container.settings.active_playable_releases,
        )
        now_iso = utc_now_iso()
        stored_progress = container.storage.list_module_progress(user.uid)
        progress_by_module = {item.module_id: item for item in stored_progress}
        p5_single_day_mastered = any(
            item.module_id == PHASE_5_SINGLE_DAY_GATE_MODULE_ID and item.status == "mastered"
            for item in stored_progress
        )
        stored_target = progress_by_module.get(module.module_id)
        needs_wp_check = (
            not p5_single_day_mastered
            and (stored_target is None or stored_target.status == "locked")
        )
        wp_single_day_verified = (
            is_single_day_sprint_verified(
                container.storage.list_woodpecker_cycles(user.uid)
            )
            if needs_wp_check
            else p5_single_day_mastered
        )
        existing_session = container.storage.get_exam_session(user.uid, module.module_id)
        updated_session, result = plan_exam_session_upsert(
            uid=user.uid,
            module_id=module.module_id,
            request=payload,
            catalog=catalog,
            stored_progress=stored_progress,
            existing_session=existing_session,
            now_iso=now_iso,
            active_releases=container.settings.active_playable_releases,
            woodpecker_single_day_verified=wp_single_day_verified,
        )
        saved = container.storage.upsert_exam_session(updated_session)
        return result.model_copy(update={"session": saved, "exists": True})

    @app.delete(
        "/api/curriculum/exams/{moduleId}/session",
        response_model=ExamSessionDeleteResponse,
        response_model_by_alias=True,
        tags=["curriculum"],
    )
    def delete_curriculum_exam_session(
        module_id: Annotated[str, FastApiPath(alias="moduleId")],
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> ExamSessionDeleteResponse:
        """Delete a saved resumable Phase 6 LESSON_EXAM checkpoint."""
        catalog = _get_metadata_catalog(container)
        module = validate_exam_module(
            catalog,
            module_id,
            active_releases=container.settings.active_playable_releases,
        )
        deleted = container.storage.delete_exam_session(user.uid, module.module_id)
        return ExamSessionDeleteResponse(module_id=module.module_id, deleted=deleted)

    @app.get(
        "/api/gamification/summary",
        response_model=GamificationSummaryResponse,
        response_model_by_alias=True,
        tags=["gamification"],
    )
    def get_gamification_summary(
        response: Response,
        user: Annotated[UserProfile, Depends(_get_user_readonly)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> GamificationSummaryResponse:
        """Return projected user_streak_states + merged 32 catalog badges (0 writes)."""
        catalog = _get_metadata_catalog(container)
        stored_streak = container.storage.get_streak_state(user.uid)
        stored_achievements = container.storage.list_achievements(user.uid)
        summary = build_gamification_summary(
            user,
            stored_streak,
            stored_achievements,
            catalog,
            now_utc=parse_utc_iso(utc_now_iso()),
        )
        response.headers["X-Catalog-ETag"] = catalog.etag
        response.headers["Cache-Control"] = "private, no-cache"
        return summary

    @app.get(
        "/api/woodpecker/cycles",
        response_model=WoodpeckerCyclesListResponse,
        response_model_by_alias=True,
        tags=["woodpecker"],
    )
    def get_woodpecker_cycles(
        response: Response,
        user: Annotated[UserProfile, Depends(_verify_auth_user)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> WoodpeckerCyclesListResponse:
        """Return projected Woodpecker Cycles 1-7 history newest-first (0 writes)."""
        stored_cycles = container.storage.list_woodpecker_cycles(user.uid)
        result = build_woodpecker_cycles_list_response(
            stored_cycles,
            now_utc=parse_utc_iso(utc_now_iso()),
        )
        response.headers["Cache-Control"] = "private, no-cache"
        return result

    @app.post(
        "/api/woodpecker/cycles/{cycleNumber}/batch",
        response_model=WoodpeckerBatchResponse,
        response_model_by_alias=True,
        tags=["woodpecker"],
    )
    def post_woodpecker_cycle_batch(
        cycle_number: Annotated[int, FastApiPath(alias="cycleNumber")],
        payload: WoodpeckerBatchCreateRequest,
        user: Annotated[UserProfile, Depends(_get_user_for_write)],
        container: Annotated[AppContainer, Depends(_get_container)],
    ) -> WoodpeckerBatchResponse:
        """Idempotently persist a batched Woodpecker checkpoint (<=2 writes/batch)."""
        validated_cycle = validate_cycle_number(cycle_number)
        existing_cycle = container.storage.get_woodpecker_cycle(user.uid, validated_cycle)
        cycle1_cycle = (
            container.storage.get_woodpecker_cycle(user.uid, 1)
            if validated_cycle > 1
            else None
        )
        plan = plan_woodpecker_batch(
            uid=user.uid,
            cycle_number=validated_cycle,
            request=payload,
            existing_cycle=existing_cycle,
            cycle1_cycle=cycle1_cycle,
            now_iso=utc_now_iso(),
        )
        if plan.should_write:
            container.storage.upsert_woodpecker_cycle(plan.cycle)
        return plan.response


def _resolve_static_media_type(path: Path) -> str | None:
    """Return explicit MIME types for PWA/WASM/WebP assets across minimal Linux images."""
    suffix = path.suffix.lower()
    if suffix == ".wasm":
        return "application/wasm"
    if suffix == ".webmanifest":
        return "application/manifest+json"
    if suffix == ".webp":
        return "image/webp"
    return None


def _resolve_static_cache_control(relative_posix: str) -> str:
    """Choose immutable caching for hashed Vite assets and no-cache for HTML/manifest."""
    if relative_posix.startswith("assets/"):
        return "public, max-age=31536000, immutable"
    if relative_posix.startswith(("epic-tiles/", "roadmap-tiles/")):
        return "public, max-age=604800, stale-while-revalidate=86400"
    if relative_posix.startswith(("engine/", "pieces/")):
        return "public, max-age=86400"
    if relative_posix in {"", "index.html", "manifest.webmanifest"}:
        return "no-cache"
    return "public, max-age=3600"


def _register_spa_fallback(app: FastAPI, static_dir: Path | None) -> None:
    """Serve built SPA static assets and non-API route fallback to index.html."""
    if static_dir is None:
        return
    resolved_root = static_dir.resolve()
    index_file = resolved_root / "index.html"
    if not index_file.is_file():
        return

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> Response:
        """Serve matching static asset or fall back to SPA index.html."""
        if full_path == "api" or full_path.startswith("api/"):
            return _error_json_response(
                status.HTTP_404_NOT_FOUND,
                "NotFoundError",
                f"API route '/{full_path}' not found.",
            )
        candidate = (resolved_root / full_path).resolve()
        if full_path and candidate.is_relative_to(resolved_root) and candidate.is_file():
            rel_posix = candidate.relative_to(resolved_root).as_posix()
            return FileResponse(
                candidate,
                media_type=_resolve_static_media_type(candidate),
                headers={"Cache-Control": _resolve_static_cache_control(rel_posix)},
            )
        return FileResponse(
            index_file,
            media_type="text/html; charset=utf-8",
            headers={"Cache-Control": "no-cache"},
        )


def create_app(
    settings: Settings | None = None,
    container: AppContainer | None = None,
) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = (
        container.settings
        if container is not None
        else (settings if settings is not None else Settings.from_env())
    )
    logger = configure_logging()
    resolved_container = (
        container if container is not None else build_container(resolved_settings)
    )

    app = FastAPI(
        title="JodaChess API",
        version=APP_VERSION,
        description="Neuro-Symbolic Open-Mind AI Chess Coach backend",
    )
    app.state.container = resolved_container

    _register_exception_handlers(app, resolved_settings, logger)
    _register_api_routes(app)
    _register_spa_fallback(app, resolved_settings.static_dir)

    logger.info(
        "Initialized JodaChess v%s (auth=%s, storage=%s, coach=%s)",
        APP_VERSION,
        resolved_settings.auth_provider,
        resolved_settings.storage_provider,
        resolved_settings.coach_provider,
    )
    return app
