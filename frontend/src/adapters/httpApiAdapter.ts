import {
  AdminForbiddenError,
  AuthForbiddenError,
  AuthUnauthorizedError,
  CurriculumGateLockedError,
  ExamCooldownActiveError,
  type ApiPort,
  type ExamCooldownDetails,
} from '../ports/apiPort';
import type { AuthPort } from '../ports/authPort';
import { defaultAuthAdapter } from './firebaseAuthAdapter';
import {
  buildDemoGamificationSummary,
  DEFAULT_USER_SETTINGS,
  normalizeIanaTimezone,
} from '../domain/gamification';
import {
  buildOfflineExamSessionResponse,
  upsertOfflineExamSession,
} from '../domain/lessonExam';
import { isPersistedSelfReviewQualified } from '../domain/selfReview';
import {
  applyOfflineWoodpeckerBatch,
  buildOfflineWoodpeckerList,
} from '../domain/woodpeckerRunner';
import type { AdminFilter, PhaseId } from '../shared/routes';
import type {
  AdminFeedbackData,
  AdminFeedbackQueryOptions,
  AdminGameTranscript,
  AnnotatedDiaryQueryOptions,
  AnnotatedDiaryResponse,
  CoachCommentRequest,
  CoachCommentResponse,
  CurriculumExerciseItem,
  CurriculumModuleDetailResponse,
  CurriculumPhasesResponse,
  CurriculumPhaseSummary,
  CurriculumSessionCreateRequest,
  CurriculumSessionResponse,
  ExamSessionDeleteResponse,
  ExamSessionResponse,
  ExamSessionUpsertRequest,
  FeedbackEventItem,
  FeedbackPulseRequest,
  FeedbackPulseResponse,
  FeedbackReaction,
  FeedbackReactionRequest,
  FeedbackReactionResponse,
  GameCreateRequest,
  GameCreateResponse,
  GameSessionCreateRequest,
  GameSessionResponse,
  GameSummary,
  GamificationSummaryResponse,
  Lang,
  LessonBlock,
  MistakeVaultResponse,
  Persona,
  PulseDistribution,
  PulseRating,
  ReactionCounts,
  UserExamSession,
  UserProfilePatchRequest,
  UserSession,
  UserSettings,
  WoodpeckerBatchCreateRequest,
  WoodpeckerBatchResponse,
  WoodpeckerCycleRecord,
  WoodpeckerCyclesListResponse,
} from '../shared/types';

const DEMO_GAME: GameSummary = {
  gameId: 'demo-game',
  mode: 'sparring',
  etudeId: null,
  level: 1,
  scores5d: {
    material: 84,
    tactics: 76,
    calculation: 64,
    kingSafety: 80,
    tempo: 72,
  },
  highlightMove: '12. Nc4xe5 (+5)',
  turningPoint: '15. Qd1-d4 (Rescued Queen from g7 pin)',
};

const DEMO_FEEDBACK_EVENTS: AdminFeedbackData['events'] = [
  {
    eventId: 'evt-1',
    kind: 'reaction',
    gameId: 'demo-game',
    userEmail: 'tester@jodachess.local',
    moveSan: 'Nc4xe5',
    fen: '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1',
    label: 'Helpful',
    reaction: 'helpful',
    note: 'Free 5-point Rook on e5 — clean capture!',
    lang: 'en',
    persona: 'academy',
  },
  {
    eventId: 'evt-2',
    kind: 'reaction',
    gameId: 'demo-game',
    userEmail: 'tester@jodachess.local',
    moveSan: 'Qd2xd5',
    fen: '6k1/5ppp/2p1p3/3r4/6b1/4N3/3Q1PPP/6K1 w - - 0 1',
    label: 'Confusing',
    reaction: 'confusing',
    note: 'Хотілося чіткішу стрілку на захист c6/e6.',
    lang: 'uk',
    persona: 'hustler',
  },
  {
    eventId: 'evt-3',
    kind: 'pulse',
    gameId: 'demo-game',
    userEmail: 'tester@jodachess.local',
    moveSan: 'Game End',
    fen: '—',
    label: 'Just right',
    pulseRating: 'just_right',
    note: 'Danger halos helped me avoid losing my rook.',
    lang: 'en',
    persona: 'academy',
  },
];

const DEMO_ADMIN_GAMES: AdminGameTranscript[] = [
  {
    gameId: 'demo-game',
    uid: 'dev-local-player',
    userEmail: 'tester@jodachess.local',
    mode: 'sparring',
    etudeId: null,
    level: 1,
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6',
    scores5d: DEMO_GAME.scores5d,
    highlightMove: DEMO_GAME.highlightMove,
    turningPoint: DEMO_GAME.turningPoint,
    savedAt: '2026-11-30T12:00:00Z',
    reactionCount: 2,
    confusingCount: 1,
    pulseRating: 'just_right',
    pulseNote: 'Danger halos helped me avoid losing my rook.',
  },
];

interface BackendFeedbackEventDto {
  eventId: string;
  uid?: string;
  userEmail?: string | null;
  gameId?: string;
  fen: string;
  moveSan: string;
  persona: Persona;
  lang: Lang;
  coachText?: string;
  reaction: FeedbackReaction;
  createdAt?: string;
}

interface BackendPulseRecordDto {
  pulseId: string;
  uid?: string;
  userEmail?: string | null;
  gameId?: string;
  rating: PulseRating;
  note: string;
  createdAt?: string;
}

interface BackendAdminFeedbackDto {
  kpis: AdminFeedbackData['kpis'];
  reactionCounts?: ReactionCounts;
  pulseDistribution?: PulseDistribution;
  events: BackendFeedbackEventDto[];
  pulses?: BackendPulseRecordDto[];
  games?: AdminGameTranscript[];
  nextCursor?: string | null;
  limit?: number;
  fromDate?: string | null;
}

const REACTION_LABEL_MAP: Record<FeedbackReaction, string> = {
  helpful: 'Helpful',
  simpler: 'Simpler',
  arrows: 'Show arrows',
  harder: 'Harder',
  confusing: 'Confusing',
};

const PULSE_LABEL_MAP: Record<BackendPulseRecordDto['rating'], string> = {
  too_easy: 'Too easy',
  just_right: 'Just right',
  brain_fried: 'Brain fried',
};

function buildOfflineCoachFallback(payload: CoachCommentRequest): CoachCommentResponse {
  const { lang, persona, trigger, moveSan, tacticalFacts } = payload;
  const candidate = tacticalFacts.bestMoveSan ?? tacticalFacts.bestMove;
  const hangingText = tacticalFacts.hangingSquares.join(', ');

  let text = '';
  let simplerText = '';

  if (lang === 'uk') {
    if (trigger === 'blunder') {
      text =
        persona === 'academy'
          ? `Увага на хід ${moveSan} (${tacticalFacts.cpDelta} сп). Натисніть «Назад» і перевірте захисників.`
          : `Ой, після ${moveSan} матеріал під загрозою! Тисни «Назад» і прикрий фігуру.`;
      simplerText = `Обережно після ${moveSan}: поверніть хід і захистіть фігури.`;
    } else if (trigger === 'missed') {
      text =
        persona === 'academy'
          ? `Хід ${moveSan} безпечний, але поруч була сильніша тактика.`
          : `Спокійний хід ${moveSan}, але ти пропустив гострий удар!`;
      simplerText = `Після ${moveSan} зверніть увагу на сильнішу тактичну можливість.`;
    } else if (trigger === 'brilliant') {
      text =
        persona === 'academy'
          ? `Блискуче виконання ${moveSan}! Ви чисто знайшли активну тактику.`
          : `Оце рівень! Хід ${moveSan} б'є точно в ціль.`;
      simplerText = `Чудовий хід ${moveSan}! Ви здобули перевагу.`;
    } else if (trigger === 'hint') {
      text =
        persona === 'academy'
          ? 'Подивіться на зелену стрілку й порахуйте нападників проти захисників.'
          : 'Глянь на стрілку підказки та перевір, хто сильніший на цьому полі.';
      simplerText = 'Слідкуйте за стрілкою та рахуйте захисників.';
    } else if (trigger === 'simpler') {
      text = `Просто про ${moveSan}: захищайте свої фігури й забирайте незахищені.`;
      simplerText = `Щодо ${moveSan}: бережіть фігури і бийте беззахисні цілі.`;
    } else if (trigger === 'why') {
      text =
        persona === 'academy'
          ? `Хід ${moveSan} активізує фігури та створює тиск на ключові поля.`
          : `Хід ${moveSan} не випадковий — він тисне на слабке місце!`;
      simplerText = `${moveSan} посилює позицію та атакує слабкі поля.`;
    } else {
      text =
        persona === 'academy'
          ? `Я зіграв ${moveSan}. Перевірте захист фігур на дошці перед відповіддю.`
          : `Тримай ${moveSan}. Порахуй захисників перед наступним кроком!`;
      simplerText = `Хід ${moveSan}: спершу знайдіть незахищені фігури.`;
    }

    if (hangingText) {
      text = `${text} Під боєм без захисту: ${hangingText}.`;
    } else if (candidate) {
      text = `${text} Сильний хід: ${candidate}.`;
    }
  } else {
    if (trigger === 'blunder') {
      text =
        persona === 'academy'
          ? `Pause on ${moveSan} (${tacticalFacts.cpDelta} cp). Use Rewind and count defenders.`
          : `Whoa, ${moveSan} left material hanging! Hit Rewind before I grab it.`;
      simplerText = `Careful after ${moveSan}: take it back and guard your piece.`;
    } else if (trigger === 'missed') {
      text =
        persona === 'academy'
          ? `${moveSan} is safe, though a sharper tactical move was available.`
          : `Safe move ${moveSan}, champ, though you walked past a stronger strike.`;
      simplerText = `${moveSan} is safe, but a stronger capture was waiting.`;
    } else if (trigger === 'brilliant') {
      text =
        persona === 'academy'
          ? `Clean calculation on ${moveSan}! You spotted the tactical motif immediately.`
          : `Now we're talking! ${moveSan} is pure street-smart chess.`;
      simplerText = `Great move ${moveSan}! You gained a clean advantage.`;
    } else if (trigger === 'hint') {
      text =
        persona === 'academy'
          ? 'Follow the highlighted arrow and compare attackers against defenders first.'
          : 'Psst—follow the arrow on the board and check who outnumbers whom.';
      simplerText = 'Follow the green arrow and count attackers vs defenders.';
    } else if (trigger === 'simpler') {
      text = `Plain idea for ${moveSan}: keep your pieces guarded and attack loose targets.`;
      simplerText = `On ${moveSan}: protect your pieces and take free targets.`;
    } else if (trigger === 'why') {
      text =
        persona === 'academy'
          ? `Move ${moveSan} improves piece activity and puts pressure on key squares.`
          : `${moveSan} grabs space and eyes an unguarded target.`;
      simplerText = `${moveSan} boosts piece activity and targets weak squares.`;
    } else {
      text =
        persona === 'academy'
          ? `I played ${moveSan}. Check which squares changed protection before responding.`
          : `Alright, ${moveSan} hits the felt. Count your guards before swinging!`;
      simplerText = `I played ${moveSan}. Look for undefended pieces first.`;
    }

    if (hangingText) {
      text = `${text} Undefended target(s): ${hangingText}.`;
    } else if (candidate) {
      text = `${text} Strongest candidate: ${candidate}.`;
    }
  }

  return {
    text,
    simplerText,
    mode: 'fallback',
    arrows: tacticalFacts.arrows,
    latencyMs: 0,
    triggered: true,
    skipReason: null,
    fallbackReason: 'offline_client',
  };
}
export class HttpApiAdapter implements ApiPort {
  private readonly devEmail: string;
  private readonly auth?: AuthPort;
  private readonly localGames = new Map<string, GameSummary>();
  private readonly localWoodpeckerCycles = new Map<number, WoodpeckerCycleRecord>();
  private readonly localExamSessions = new Map<string, UserExamSession>();
  private localSettings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  private localSettingsConfigured = false;
  private localPreferredLang: Lang = 'en';
  private localPreferredPersona: Persona = 'academy';

  constructor(devEmail = 'player@jodachess.local', auth?: AuthPort) {
    this.devEmail = devEmail;
    this.auth = auth;
  }

  private async buildHeaders(forceRefresh = false): Promise<HeadersInit> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.auth) {
      const token = await this.auth.getAccessToken(forceRefresh);
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      } else if (this.auth.provider === 'dev') {
        headers.Authorization = `Bearer dev:${this.devEmail}`;
      }
      return headers;
    }
    headers.Authorization = `Bearer dev:${this.devEmail}`;
    return headers;
  }

  private async authorizedFetch(input: string, init: RequestInit = {}): Promise<Response> {
    const firstHeaders = await this.buildHeaders(false);
    const firstResponse = await fetch(input, {
      ...init,
      headers: { ...firstHeaders, ...(init.headers ?? {}) },
    });
    if (firstResponse.status === 401 && this.auth?.provider === 'firebase') {
      const refreshedHeaders = await this.buildHeaders(true);
      return fetch(input, {
        ...init,
        headers: { ...refreshedHeaders, ...(init.headers ?? {}) },
      });
    }
    return firstResponse;
  }

  async getMe(): Promise<UserSession> {
    const isFirebaseMode = this.auth?.provider === 'firebase';
    try {
      const response = await this.authorizedFetch('/api/me');
      if (response.ok) {
        return (await response.json()) as UserSession;
      }
      if (response.status === 401) {
        throw new AuthUnauthorizedError();
      }
      if (response.status === 403) {
        let detail = 'Your account does not have access to JodaChess.';
        try {
          const body = (await response.json()) as { detail?: string };
          if (body.detail) {
            detail = body.detail;
          }
        } catch {
          // Use default detail
        }
        throw new AuthForbiddenError(detail);
      }
      if (isFirebaseMode) {
        throw new Error(`Profile request failed (${response.status})`);
      }
    } catch (err) {
      if (
        err instanceof AuthUnauthorizedError ||
        err instanceof AuthForbiddenError ||
        isFirebaseMode
      ) {
        throw err;
      }
      // Offline preview fallback below (dev mode only)
    }
    return {
      uid: 'dev-local-player',
      email: this.devEmail,
      displayName: 'Local Tester',
      isAdmin: true,
      preferredLang: this.localPreferredLang,
      preferredPersona: this.localPreferredPersona,
      settings: { ...this.localSettings },
    };
  }

  async patchMe(payload: UserProfilePatchRequest): Promise<UserSession> {
    const isFirebaseMode = this.auth?.provider === 'firebase';
    const normalizedTimezone =
      payload.settings?.timezone !== undefined
        ? (normalizeIanaTimezone(payload.settings.timezone) ?? payload.settings.timezone)
        : undefined;
    const outboundPayload: UserProfilePatchRequest = payload.settings
      ? {
          ...payload,
          settings: {
            ...payload.settings,
            ...(normalizedTimezone !== undefined ? { timezone: normalizedTimezone } : {}),
          },
        }
      : payload;

    let response: Response;
    try {
      response = await this.authorizedFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(outboundPayload),
      });
    } catch (err) {
      if (
        err instanceof AuthUnauthorizedError ||
        err instanceof AuthForbiddenError ||
        isFirebaseMode
      ) {
        throw err;
      }
      // Offline preview fallback (dev mode only when backend is unreachable)
      if (outboundPayload.preferredLang) {
        this.localPreferredLang = outboundPayload.preferredLang;
      }
      if (outboundPayload.preferredPersona) {
        this.localPreferredPersona = outboundPayload.preferredPersona;
      }
      if (outboundPayload.settings) {
        this.localSettings = {
          timezone: outboundPayload.settings.timezone ?? this.localSettings.timezone,
          restDays: outboundPayload.settings.restDays ?? this.localSettings.restDays,
          dailyGoalMin: outboundPayload.settings.dailyGoalMin ?? this.localSettings.dailyGoalMin,
          fatigueCapMin: outboundPayload.settings.fatigueCapMin ?? this.localSettings.fatigueCapMin,
        };
        if (
          outboundPayload.settings.timezone !== undefined ||
          outboundPayload.settings.restDays !== undefined
        ) {
          this.localSettingsConfigured = true;
        }
      }
      return {
        uid: 'dev-local-player',
        email: this.devEmail,
        displayName: 'Local Tester',
        isAdmin: true,
        preferredLang: this.localPreferredLang,
        preferredPersona: this.localPreferredPersona,
        settings: { ...this.localSettings },
      };
    }

    if (response.ok) {
      const updated = (await response.json()) as UserSession;
      if (updated.preferredLang) {
        this.localPreferredLang = updated.preferredLang;
      }
      if (updated.preferredPersona) {
        this.localPreferredPersona = updated.preferredPersona;
      }
      if (updated.settings) {
        this.localSettings = { ...updated.settings };
        this.localSettingsConfigured = true;
      }
      return updated;
    }
    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 403) {
      throw new AuthForbiddenError();
    }
    let detail = `Profile update failed (${response.status})`;
    try {
      const body = (await response.json()) as {
        detail?: string | Array<{ msg?: string }>;
      };
      if (typeof body.detail === 'string' && body.detail.trim()) {
        detail = body.detail.trim();
      } else if (Array.isArray(body.detail) && body.detail.length > 0) {
        const messages = body.detail
          .map((item) => item?.msg?.replace(/^Value error,\s*/i, '').trim())
          .filter((msg): msg is string => Boolean(msg));
        if (messages.length > 0) {
          detail = messages.join('; ');
        }
      }
    } catch {
      // Keep default detail
    }
    throw new Error(detail);
  }

  async getGamificationSummary(): Promise<GamificationSummaryResponse> {
    try {
      const response = await this.authorizedFetch('/api/gamification/summary');
      if (response.ok) {
        return (await response.json()) as GamificationSummaryResponse;
      }
      if (response.status === 401) {
        throw new AuthUnauthorizedError();
      }
      throw new Error(`Gamification summary request failed (${response.status})`);
    } catch (err) {
      if (err instanceof AuthUnauthorizedError) {
        throw err;
      }
      // Offline preview fallback (32 catalog badges + local settings)
      return buildDemoGamificationSummary(
        this.localSettings,
        this.localSettingsConfigured ? ['ACH-ST-08'] : [],
      );
    }
  }

  async createGameSession(
    payload: GameSessionCreateRequest = {},
  ): Promise<GameSessionResponse> {
    try {
      const response = await this.authorizedFetch('/api/games/session', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        return (await response.json()) as GameSessionResponse;
      }
      if (response.status === 401) {
        throw new AuthUnauthorizedError();
      }
    } catch (err) {
      if (err instanceof AuthUnauthorizedError) {
        throw err;
      }
      // Offline preview fallback below
    }

    const hex12 = Array.from({ length: 12 }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join('');
    return {
      gameId: `game-${hex12}`,
      uid: 'dev-local-player',
      mode: payload.mode ?? 'sparring',
      moduleId: payload.moduleId ?? null,
      etudeId: payload.etudeId ?? null,
      level: payload.level ?? 1,
      timeControl: payload.timeControl ?? null,
      issuedAt: new Date().toISOString(),
    };
  }

  async saveGame(payload: GameCreateRequest): Promise<GameCreateResponse> {
    if (payload.gameId !== 'demo-game') {
      try {
        const response = await this.authorizedFetch('/api/games', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (response.ok) {
          const created = (await response.json()) as GameCreateResponse;
          this.localGames.set(created.gameId, {
            gameId: created.gameId,
            mode: payload.mode,
            moduleId: payload.moduleId ?? null,
            etudeId: payload.etudeId,
            level: payload.level,
            timeControl: payload.timeControl ?? null,
            result: payload.result ?? null,
            movesCount: payload.movesCount ?? 0,
            resignedAtMove: payload.resignedAtMove ?? null,
            minClockRemainingSec: payload.minClockRemainingSec ?? null,
            voidDisconnect: payload.voidDisconnect ?? false,
            pgn: payload.pgn,
            scores5d: payload.scores5d,
            selfReview: payload.selfReview ?? null,
            highlightMove: payload.highlightMove,
            turningPoint: payload.turningPoint,
            savedAt: created.savedAt,
          });
          return created;
        }
      } catch {
        // Offline preview fallback below
      }
    }

    const fallbackHex = Array.from({ length: 12 }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join('');
    const fallbackId = payload.gameId ?? `game-${fallbackHex}`;
    const savedAt = new Date().toISOString();
    this.localGames.set(fallbackId, {
      gameId: fallbackId,
      mode: payload.mode,
      moduleId: payload.moduleId ?? null,
      etudeId: payload.etudeId,
      level: payload.level,
      timeControl: payload.timeControl ?? null,
      result: payload.result ?? null,
      movesCount: payload.movesCount ?? 0,
      resignedAtMove: payload.resignedAtMove ?? null,
      minClockRemainingSec: payload.minClockRemainingSec ?? null,
      voidDisconnect: payload.voidDisconnect ?? false,
      pgn: payload.pgn,
      scores5d: payload.scores5d,
      selfReview: payload.selfReview ?? null,
      highlightMove: payload.highlightMove,
      turningPoint: payload.turningPoint,
      savedAt,
    });
    return { gameId: fallbackId, savedAt };
  }

  async getGame(gameId: string): Promise<GameSummary | null> {
    if (gameId === 'demo-game') {
      return this.localGames.get('demo-game') ?? DEMO_GAME;
    }
    try {
      const response = await this.authorizedFetch(`/api/games/${encodeURIComponent(gameId)}`);
      if (response.ok) {
        return (await response.json()) as GameSummary;
      }
      if (response.status === 404) {
        return this.localGames.get(gameId) ?? null;
      }
    } catch {
      return this.localGames.get(gameId) ?? null;
    }
    return this.localGames.get(gameId) ?? null;
  }

  async listGames(): Promise<GameSummary[]> {
    try {
      const response = await this.authorizedFetch('/api/games');
      if (response.ok) {
        const parsed = (await response.json()) as unknown;
        return Array.isArray(parsed) ? (parsed as GameSummary[]) : [];
      }
      if (response.status === 401) {
        throw new AuthUnauthorizedError();
      }
      if (response.status === 403) {
        throw new AuthForbiddenError();
      }
    } catch (err) {
      if (err instanceof AuthUnauthorizedError || err instanceof AuthForbiddenError) {
        throw err;
      }
      // Offline preview fallback below
    }
    return Array.from(this.localGames.values()).sort((a, b) =>
      (b.savedAt ?? '').localeCompare(a.savedAt ?? ''),
    );
  }

  async getAnnotatedDiary(
    options?: AnnotatedDiaryQueryOptions,
  ): Promise<AnnotatedDiaryResponse> {
    const params = new URLSearchParams();
    if (options?.limit !== undefined) {
      params.set('limit', String(options.limit));
    }
    if (options?.cursor) {
      params.set('cursor', options.cursor);
    }
    if (options?.mode && options.mode !== 'all') {
      params.set('mode', options.mode);
    }
    if (options?.imbalance) {
      params.set('imbalance', options.imbalance);
    }
    if (options?.qualifiedOnly) {
      params.set('qualifiedOnly', 'true');
    }
    const qs = params.toString();
    const url = qs ? `/api/games/diary?${qs}` : '/api/games/diary';
    try {
      const response = await this.authorizedFetch(url);
      if (response.ok) {
        return (await response.json()) as AnnotatedDiaryResponse;
      }
      if (response.status === 401) {
        throw new AuthUnauthorizedError();
      }
      if (response.status === 403) {
        throw new AuthForbiddenError();
      }
    } catch (err) {
      if (err instanceof AuthUnauthorizedError || err instanceof AuthForbiddenError) {
        throw err;
      }
      // Offline preview fallback below
    }

    const limit = Math.min(50, Math.max(1, options?.limit ?? 10));
    const annotated = Array.from(this.localGames.values())
      .filter((game) => {
        const sr = game.selfReview;
        if (!sr) {
          return false;
        }
        return (
          sr.unassistedNotes.trim().length > 0 ||
          sr.wordCount > 0 ||
          sr.variationCount > 0 ||
          sr.turningPoints.length > 0 ||
          sr.move12Imbalances.length > 0
        );
      })
      .sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));

    const qualifiedCount = annotated.filter((g) => isPersistedSelfReviewQualified(g.selfReview))
      .length;
    const move12Count = annotated.filter(
      (g) =>
        Boolean(g.selfReview?.completedBeforeEngine) &&
        (g.selfReview?.move12Imbalances.some((tag) => tag.trim().length > 0) ?? false),
    ).length;

    const filtered = annotated.filter((game) => {
      if (options?.mode && options.mode !== 'all' && game.mode !== options.mode) {
        return false;
      }
      if (options?.qualifiedOnly && !isPersistedSelfReviewQualified(game.selfReview)) {
        return false;
      }
      if (options?.imbalance) {
        const tags = (game.selfReview?.move12Imbalances ?? []).map((item) =>
          item.trim().toLowerCase(),
        );
        if (!tags.includes(options.imbalance)) {
          return false;
        }
      }
      return true;
    });

    const pageItems = filtered.slice(0, limit);
    return {
      items: pageItems,
      total: filtered.length,
      qualifiedCount,
      move12Count,
      limit,
      nextCursor: null,
      hasMore: filtered.length > limit,
    };
  }

  async getAdminFeedback(
    filter: AdminFilter,
    options?: AdminFeedbackQueryOptions,
  ): Promise<AdminFeedbackData> {
    const params = new URLSearchParams();
    params.set('filter', filter);
    if (options?.limit !== undefined) {
      params.set('limit', String(options.limit));
    }
    if (options?.cursor) {
      params.set('cursor', options.cursor);
    }
    if (options?.fromDate) {
      params.set('fromDate', options.fromDate);
    }

    let response: Response;
    try {
      response = await this.authorizedFetch(`/api/admin/feedback?${params.toString()}`);
    } catch {
      // Offline static preview fallback (network unreachable only)
      return this.buildDemoAdminFeedback(filter, options);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 403) {
      throw new AdminForbiddenError();
    }
    if (!response.ok) {
      throw new Error(`Admin feedback request failed (${response.status})`);
    }

    const raw = (await response.json()) as BackendAdminFeedbackDto;
    const mappedEvents: FeedbackEventItem[] = (raw.events ?? []).map((evt) => ({
      eventId: evt.eventId,
      kind: 'reaction',
      gameId: evt.gameId,
      userEmail: evt.userEmail,
      moveSan: evt.moveSan,
      fen: evt.fen,
      label: REACTION_LABEL_MAP[evt.reaction] ?? evt.reaction,
      reaction: evt.reaction,
      note: evt.coachText,
      lang: evt.lang,
      persona: evt.persona,
      createdAt: evt.createdAt,
    }));
    const mappedPulses: FeedbackEventItem[] = (raw.pulses ?? []).map((pulse) => ({
      eventId: pulse.pulseId,
      kind: 'pulse',
      gameId: pulse.gameId,
      userEmail: pulse.userEmail,
      moveSan: 'Game End',
      fen: '—',
      label: PULSE_LABEL_MAP[pulse.rating] ?? pulse.rating,
      pulseRating: pulse.rating,
      note: pulse.note || undefined,
      lang: 'en',
      persona: 'academy',
      createdAt: pulse.createdAt,
    }));

    const combinedEvents =
      filter === 'pulse'
        ? mappedPulses
        : [...mappedEvents, ...mappedPulses].sort((a, b) =>
            (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
          );

    const reactionCounts: ReactionCounts = raw.reactionCounts ?? {
      helpful: 0,
      simpler: 0,
      arrows: 0,
      harder: 0,
      confusing: raw.kpis.confusingCount ?? 0,
    };
    const pulseDistribution: PulseDistribution = raw.pulseDistribution ?? {
      tooEasy: 0,
      justRight: raw.kpis.justRightCount ?? 0,
      brainFried: 0,
    };

    return {
      kpis: {
        ...raw.kpis,
        totalGames: raw.kpis.totalGames ?? (raw.games?.length ?? 0),
      },
      reactionCounts,
      pulseDistribution,
      events: combinedEvents,
      games: raw.games ?? [],
      nextCursor: raw.nextCursor ?? null,
      limit: raw.limit ?? options?.limit ?? 25,
      fromDate: raw.fromDate ?? null,
    };
  }

  private buildDemoAdminFeedback(
    filter: AdminFilter,
    options?: AdminFeedbackQueryOptions,
  ): AdminFeedbackData {
    const resolvedLimit = options?.limit ?? 25;
    const filteredEvents = DEMO_FEEDBACK_EVENTS.filter((item) => {
      if (filter === 'confusing') {
        return item.reaction === 'confusing' || item.label === 'Confusing';
      }
      if (filter === 'pulse') {
        return item.kind === 'pulse';
      }
      return true;
    }).slice(0, resolvedLimit);

    return {
      kpis: {
        totalEvents: DEMO_FEEDBACK_EVENTS.length,
        helpfulRate: 0.5,
        justRightCount: 1,
        confusingCount: 1,
        totalGames: DEMO_ADMIN_GAMES.length,
      },
      reactionCounts: {
        helpful: 1,
        simpler: 0,
        arrows: 0,
        harder: 0,
        confusing: 1,
      },
      pulseDistribution: {
        tooEasy: 0,
        justRight: 1,
        brainFried: 0,
      },
      events: filteredEvents,
      games: DEMO_ADMIN_GAMES,
      nextCursor: null,
      limit: resolvedLimit,
      fromDate: options?.fromDate ?? null,
    };
  }

  async requestCoachComment(payload: CoachCommentRequest): Promise<CoachCommentResponse> {
    try {
      const response = await this.authorizedFetch('/api/coach/comment', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        return (await response.json()) as CoachCommentResponse;
      }
    } catch {
      // Offline fallback below
    }
    return buildOfflineCoachFallback(payload);
  }

  async submitFeedbackReaction(
    payload: FeedbackReactionRequest,
  ): Promise<FeedbackReactionResponse> {
    const response = await this.authorizedFetch('/api/feedback/reaction', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Feedback reaction request failed (${response.status})`);
    }
    return (await response.json()) as FeedbackReactionResponse;
  }

  async submitFeedbackPulse(
    payload: FeedbackPulseRequest,
  ): Promise<FeedbackPulseResponse> {
    const response = await this.authorizedFetch('/api/feedback/pulse', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Feedback pulse request failed (${response.status})`);
    }
    return (await response.json()) as FeedbackPulseResponse;
  }

  async getCurriculumPhases(phaseId?: PhaseId): Promise<CurriculumPhasesResponse> {
    const query = phaseId ? `?phaseId=${encodeURIComponent(phaseId)}` : '';
    let response: Response;
    try {
      response = await this.authorizedFetch(`/api/curriculum/phases${query}`);
    } catch {
      return buildDemoCurriculumPhases(phaseId);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (!response.ok) {
      throw new Error(`Curriculum phases request failed (${response.status})`);
    }
    return (await response.json()) as CurriculumPhasesResponse;
  }

  async getCurriculumModule(moduleId: string): Promise<CurriculumModuleDetailResponse | null> {
    let response: Response;
    try {
      response = await this.authorizedFetch(
        `/api/curriculum/modules/${encodeURIComponent(moduleId)}`,
      );
    } catch {
      return buildDemoCurriculumModule(moduleId);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Curriculum module request failed (${response.status})`);
    }
    return (await response.json()) as CurriculumModuleDetailResponse;
  }

  async getMistakeVault(options?: {
    limit?: number;
    moduleId?: string;
  }): Promise<MistakeVaultResponse> {
    const params = new URLSearchParams();
    if (options?.limit !== undefined) {
      params.set('limit', String(options.limit));
    }
    if (options?.moduleId) {
      params.set('moduleId', options.moduleId);
    }
    const query = params.toString() ? `?${params.toString()}` : '';
    let response: Response;
    try {
      response = await this.authorizedFetch(`/api/curriculum/mistake-vault${query}`);
    } catch {
      return buildDemoMistakeVaultResponse(options?.limit ?? 25, options?.moduleId);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (!response.ok) {
      throw new Error(`Mistake vault request failed (${response.status})`);
    }
    return (await response.json()) as MistakeVaultResponse;
  }

  async submitCurriculumSession(
    payload: CurriculumSessionCreateRequest,
  ): Promise<CurriculumSessionResponse> {
    let response: Response;
    try {
      response = await this.authorizedFetch('/api/curriculum/sessions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      return buildDemoCurriculumSessionResponse(payload);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 403) {
      let detail = 'This curriculum module is locked until prior gates are cleared.';
      let code: string | undefined;
      let details: ExamCooldownDetails | undefined;
      try {
        const body = (await response.json()) as {
          detail?: string;
          code?: string;
          details?: ExamCooldownDetails;
        };
        if (body.detail) {
          detail = body.detail;
        }
        code = body.code;
        details = body.details;
      } catch {
        // Keep default detail
      }
      if (code === 'EXAM_COOLDOWN_ACTIVE') {
        throw new ExamCooldownActiveError(detail, details ?? {});
      }
      throw new CurriculumGateLockedError(detail);
    }
    if (!response.ok) {
      throw new Error(`Curriculum session request failed (${response.status})`);
    }
    return (await response.json()) as CurriculumSessionResponse;
  }

  async getWoodpeckerCycles(): Promise<WoodpeckerCyclesListResponse> {
    let response: Response;
    try {
      response = await this.authorizedFetch('/api/woodpecker/cycles');
    } catch {
      return buildOfflineWoodpeckerList(this.localWoodpeckerCycles);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (!response.ok) {
      throw new Error(`Woodpecker cycles request failed (${response.status})`);
    }
    return (await response.json()) as WoodpeckerCyclesListResponse;
  }

  async submitWoodpeckerBatch(
    cycleNumber: number,
    payload: WoodpeckerBatchCreateRequest,
  ): Promise<WoodpeckerBatchResponse> {
    let response: Response;
    try {
      response = await this.authorizedFetch(`/api/woodpecker/cycles/${cycleNumber}/batch`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      return applyOfflineWoodpeckerBatch(this.localWoodpeckerCycles, cycleNumber, payload);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (!response.ok) {
      let detail = `Woodpecker batch checkpoint failed (${response.status})`;
      try {
        const body = (await response.json()) as { detail?: string };
        if (typeof body.detail === 'string' && body.detail.trim()) {
          detail = body.detail;
        }
      } catch {
        // Keep default detail
      }
      throw new Error(detail);
    }
    return (await response.json()) as WoodpeckerBatchResponse;
  }

  async getExamSession(moduleId: string): Promise<ExamSessionResponse> {
    let response: Response;
    try {
      response = await this.authorizedFetch(
        `/api/curriculum/exams/${encodeURIComponent(moduleId)}/session`,
      );
    } catch {
      return buildOfflineExamSessionResponse(moduleId, this.localExamSessions);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 403) {
      let detail = 'This curriculum module is locked until prior gates are cleared.';
      try {
        const body = (await response.json()) as { detail?: string };
        if (body.detail) {
          detail = body.detail;
        }
      } catch {
        // Keep default detail
      }
      throw new CurriculumGateLockedError(detail);
    }
    if (!response.ok) {
      throw new Error(`Exam session fetch failed (${response.status})`);
    }
    return (await response.json()) as ExamSessionResponse;
  }

  async putExamSession(
    moduleId: string,
    payload: ExamSessionUpsertRequest,
  ): Promise<ExamSessionResponse> {
    let response: Response;
    try {
      response = await this.authorizedFetch(
        `/api/curriculum/exams/${encodeURIComponent(moduleId)}/session`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        },
      );
    } catch {
      return upsertOfflineExamSession(moduleId, payload, this.localExamSessions);
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 403) {
      let detail = 'This curriculum module is locked until prior gates are cleared.';
      let code: string | undefined;
      let details: ExamCooldownDetails | undefined;
      try {
        const body = (await response.json()) as {
          detail?: string;
          code?: string;
          details?: ExamCooldownDetails;
        };
        if (body.detail) {
          detail = body.detail;
        }
        code = body.code;
        details = body.details;
      } catch {
        // Keep default detail
      }
      if (code === 'EXAM_COOLDOWN_ACTIVE') {
        throw new ExamCooldownActiveError(detail, details ?? {});
      }
      throw new CurriculumGateLockedError(detail);
    }
    if (!response.ok) {
      throw new Error(`Exam session checkpoint failed (${response.status})`);
    }
    return (await response.json()) as ExamSessionResponse;
  }

  async deleteExamSession(moduleId: string): Promise<ExamSessionDeleteResponse> {
    let response: Response;
    try {
      response = await this.authorizedFetch(
        `/api/curriculum/exams/${encodeURIComponent(moduleId)}/session`,
        {
          method: 'DELETE',
        },
      );
    } catch {
      const deleted = this.localExamSessions.delete(moduleId);
      return { moduleId, deleted };
    }

    if (response.status === 401) {
      throw new AuthUnauthorizedError();
    }
    if (response.status === 403) {
      let detail = 'This curriculum module is locked until prior gates are cleared.';
      try {
        const body = (await response.json()) as { detail?: string };
        if (body.detail) {
          detail = body.detail;
        }
      } catch {
        // Keep default detail
      }
      throw new CurriculumGateLockedError(detail);
    }
    if (!response.ok) {
      throw new Error(`Exam session delete failed (${response.status})`);
    }
    return (await response.json()) as ExamSessionDeleteResponse;
  }
}

const DEFAULT_STAR_RUBRIC = { oneStarMin: 60, twoStarMin: 75, threeStarMin: 90 } as const;

const DEMO_CURRICULUM_PHASES: readonly CurriculumPhaseSummary[] = [
  {
    phase: {
      phaseId: 'phase_1',
      order: 1,
      pedagogySystem: 'MINIGAMES',
      title: { en: 'Phase 1: Mini-Games', uk: 'Етап 1: Міні-ігри' },
      summary: {
        en: 'Eliminate board blindness with stripped boards, basic mates, and safe play.',
        uk: 'Усуньте сліпоту на дошці через міні-ігри, базові мати та безпечну гру.',
      },
      targetEloBand: { min: 0, max: 800 },
      playableInRelease: 'v0.2.0',
      unlockGate: { ruleType: 'none', starRubric: DEFAULT_STAR_RUBRIC },
    },
    unlocked: true,
    totalModules: 4,
    playableModules: 4,
    masteredModules: 0,
    earnedStars: 0,
    maxStars: 12,
    modules: [
      {
        module: {
          moduleId: 'mg_1_1_1',
          code: 'MG-1.1.1',
          phaseId: 'phase_1',
          tierCode: '1.1',
          order: 1,
          title: { en: 'Pawn Breakthrough', uk: 'Прорив пішаків' },
          objective: {
            en: 'Promote a pawn safely while guarding every advance.',
            uk: 'Проведіть пішака у ферзі, контролюючи безпеку кожного ходу.',
          },
          subTier: 'Intro',
          playableInRelease: 'v0.2.0',
          primaryMode: 'SANDBOX_DRILL',
          isDiagnosticMix: false,
          hintsEnabled: true,
          sessionDrawCount: 1,
          poolSize: 1,
          skillWeights: { material: 0.35, tactics: 0.2, calculation: 0.15, kingSafety: 0.1, tempo: 0.2 },
          exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: DEFAULT_STAR_RUBRIC },
        },
        progress: {
          uid: 'dev-local-player',
          moduleId: 'mg_1_1_1',
          phaseId: 'phase_1',
          status: 'unlocked',
          bestScore100: 0,
          stars: 0,
          currentStreak: 0,
          bestStreak: 0,
          attemptsCount: 0,
          updatedAt: '',
        },
      },
      {
        module: {
          moduleId: 'mg_1_2_1',
          code: 'MG-1.2.1',
          phaseId: 'phase_1',
          tierCode: '1.2',
          order: 7,
          title: { en: 'Safe Captures', uk: 'Безпечні взяття' },
          objective: {
            en: 'Capture undefended pieces without dropping material.',
            uk: 'Забирайте незахищені фігури без втрати матеріалу.',
          },
          subTier: 'Core',
          playableInRelease: 'v0.2.0',
          primaryMode: 'SANDBOX_DRILL',
          isDiagnosticMix: false,
          hintsEnabled: true,
          sessionDrawCount: 1,
          poolSize: 1,
          skillWeights: { material: 0.4, tactics: 0.25, calculation: 0.15, kingSafety: 0.1, tempo: 0.1 },
          exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: DEFAULT_STAR_RUBRIC },
        },
        progress: {
          uid: 'dev-local-player',
          moduleId: 'mg_1_2_1',
          phaseId: 'phase_1',
          status: 'locked',
          bestScore100: 0,
          stars: 0,
          currentStreak: 0,
          bestStreak: 0,
          attemptsCount: 0,
          updatedAt: '',
        },
      },
      {
        module: {
          moduleId: 'mg_1_3_1',
          code: 'MG-1.3.1',
          phaseId: 'phase_1',
          tierCode: '1.3',
          order: 13,
          title: { en: 'Ladder Checkmate', uk: 'Лінійний мат' },
          objective: {
            en: 'Coordinate two Rooks to drive the enemy King to the edge.',
            uk: 'Координуйте дві тури, щоб загнати короля на край дошки.',
          },
          subTier: 'Mastery',
          playableInRelease: 'v0.2.0',
          primaryMode: 'SANDBOX_DRILL',
          isDiagnosticMix: false,
          hintsEnabled: true,
          sessionDrawCount: 1,
          poolSize: 1,
          skillWeights: { material: 0.2, tactics: 0.25, calculation: 0.25, kingSafety: 0.1, tempo: 0.2 },
          exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: DEFAULT_STAR_RUBRIC },
        },
        progress: {
          uid: 'dev-local-player',
          moduleId: 'mg_1_3_1',
          phaseId: 'phase_1',
          status: 'locked',
          bestScore100: 0,
          stars: 0,
          currentStreak: 0,
          bestStreak: 0,
          attemptsCount: 0,
          updatedAt: '',
        },
      },
      {
        module: {
          moduleId: 'mg_1_4_6',
          code: 'MG-1.4.6',
          phaseId: 'phase_1',
          tierCode: '1.4',
          order: 24,
          title: { en: 'Phase 1 Gate: Zero-Hang Sparring', uk: 'Ворота етапу 1: гра без зівків' },
          objective: {
            en: 'Win three consecutive games without hanging pieces.',
            uk: 'Виграйте три партії поспіль без зівків фігур.',
          },
          subTier: 'Gate',
          playableInRelease: 'v0.2.0',
          primaryMode: 'SANDBOX_DRILL',
          isDiagnosticMix: false,
          hintsEnabled: true,
          sessionDrawCount: 1,
          poolSize: 1,
          skillWeights: { material: 0.3, tactics: 0.25, calculation: 0.15, kingSafety: 0.2, tempo: 0.1 },
          exitGate: {
            ruleType: 'consecutive_clears',
            consecutiveClears: 3,
            minScore100: 60,
            starRubric: DEFAULT_STAR_RUBRIC,
          },
        },
        progress: {
          uid: 'dev-local-player',
          moduleId: 'mg_1_4_6',
          phaseId: 'phase_1',
          status: 'locked',
          bestScore100: 0,
          stars: 0,
          currentStreak: 0,
          bestStreak: 0,
          attemptsCount: 0,
          updatedAt: '',
        },
      },
    ],
  },
  {
    phase: {
      phaseId: 'phase_2',
      order: 2,
      pedagogySystem: 'STEPS',
      title: { en: 'Phase 2: Steps Method', uk: 'Етап 2: Метод Кроків' },
      summary: {
        en: 'Master 1–3 move tactical motifs via guided pools and unlabeled diagnostic mixes.',
        uk: 'Опануйте 1–3-ходові тактичні мотиви у керованих та діагностичних міксах.',
      },
      targetEloBand: { min: 800, max: 1200 },
      playableInRelease: 'v0.2.0',
      unlockGate: {
        ruleType: 'consecutive_clears',
        requiredModuleId: 'mg_1_4_6',
        consecutiveClears: 3,
        starRubric: DEFAULT_STAR_RUBRIC,
      },
    },
    unlocked: false,
    totalModules: 1,
    playableModules: 1,
    masteredModules: 0,
    earnedStars: 0,
    maxStars: 3,
    modules: [
      {
        module: {
          moduleId: 'st_2_1_1',
          code: 'ST-2.1.1',
          phaseId: 'phase_2',
          tierCode: '2.1',
          order: 1,
          title: { en: 'Double Attack & Forks', uk: 'Подвійний удар та вилки' },
          objective: {
            en: 'Spot two undefended or high-value targets in one move.',
            uk: 'Знаходьте дві незахищені або цінні цілі одним ходом.',
          },
          subTier: 'Intro',
          playableInRelease: 'v0.2.0',
          primaryMode: 'PUZZLE_GUIDED',
          isDiagnosticMix: false,
          hintsEnabled: true,
          sessionDrawCount: 4,
          poolSize: 4,
          skillWeights: { material: 0.2, tactics: 0.4, calculation: 0.2, kingSafety: 0.1, tempo: 0.1 },
          exitGate: { ruleType: 'min_score', minScore100: 60, starRubric: DEFAULT_STAR_RUBRIC },
        },
        progress: {
          uid: 'dev-local-player',
          moduleId: 'st_2_1_1',
          phaseId: 'phase_2',
          status: 'locked',
          bestScore100: 0,
          stars: 0,
          currentStreak: 0,
          bestStreak: 0,
          attemptsCount: 0,
          updatedAt: '',
        },
      },
    ],
  },
  {
    phase: {
      phaseId: 'phase_3',
      order: 3,
      pedagogySystem: 'ENDGAMES',
      title: { en: 'Phase 3: Endgames', uk: 'Етап 3: Ендшпілі' },
      summary: {
        en: 'Convert winning endgames, opposition, Lucena, and Philidor cleanly (v0.3.0).',
        uk: 'Впевнено реалізуйте ендшпілі, опозицію, Луцену та Філідора (v0.3.0).',
      },
      targetEloBand: { min: 1150, max: 1350 },
      playableInRelease: 'v0.3.0',
      unlockGate: {
        ruleType: 'diagnostic_accuracy',
        requiredModuleId: 'st_2_4_6',
        minAccuracyPct: 80,
        maxHintsAllowed: 0,
        starRubric: DEFAULT_STAR_RUBRIC,
      },
    },
    unlocked: false,
    totalModules: 0,
    playableModules: 0,
    masteredModules: 0,
    earnedStars: 0,
    maxStars: 0,
    modules: [],
  },
  {
    phase: {
      phaseId: 'phase_4',
      order: 4,
      pedagogySystem: 'IMBALANCES',
      title: { en: 'Phase 4: Imbalances', uk: 'Етап 4: Дисбаланси' },
      summary: {
        en: 'Build concrete middlegame plans using the 7 imbalances framework and Move-12 Rapid audits.',
        uk: 'Будуйте конкретні плани в міттельшпілі за 7 дисбалансами та оцінкою на 12-му ході.',
      },
      targetEloBand: { min: 1300, max: 1550 },
      playableInRelease: 'v0.3.0',
      unlockGate: {
        ruleType: 'diagnostic_accuracy',
        requiredModuleId: 'eg_3_4_6',
        minAccuracyPct: 80,
        maxHintsAllowed: 0,
        starRubric: DEFAULT_STAR_RUBRIC,
      },
    },
    unlocked: false,
    totalModules: 0,
    playableModules: 0,
    masteredModules: 0,
    earnedStars: 0,
    maxStars: 0,
    modules: [],
  },
  {
    phase: {
      phaseId: 'phase_5',
      order: 5,
      pedagogySystem: 'WOODPECKER',
      title: { en: 'Phase 5: Woodpecker', uk: 'Етап 5: Метод Вудпекера' },
      summary: {
        en: 'Automate tactical intuition across 7 compressed calculation cycles and Rapid transfer (v0.4.0).',
        uk: 'Автоматизуйте тактичну інтуїцію за 7 стислих циклів і перенос у рапід (v0.4.0).',
      },
      targetEloBand: { min: 1500, max: 1750 },
      playableInRelease: 'v0.4.0',
      unlockGate: {
        ruleType: 'diagnostic_accuracy',
        requiredModuleId: 'im_4_4_6',
        minAccuracyPct: 80,
        maxHintsAllowed: 0,
        starRubric: DEFAULT_STAR_RUBRIC,
      },
    },
    unlocked: false,
    totalModules: 0,
    playableModules: 0,
    masteredModules: 0,
    earnedStars: 0,
    maxStars: 0,
    modules: [],
  },
  {
    phase: {
      phaseId: 'phase_6',
      order: 6,
      pedagogySystem: 'YUSUPOV',
      title: { en: 'Phase 6: Mastery School Exams', uk: 'Етап 6: Іспити школи майстерності' },
      summary: {
        en: 'Deep calculation, prophylaxis, and 24-point exam mastery across 54 Yusupov modules (v0.4.0).',
        uk: 'Глибокий розрахунок, профілактика та 24-бальні іспити на 54 модулях Юсупова (v0.4.0).',
      },
      targetEloBand: { min: 1700, max: 2200 },
      playableInRelease: 'v0.4.0',
      unlockGate: {
        ruleType: 'woodpecker_sprint',
        requiredModuleId: 'wp_5_4_6',
        minAccuracyPct: 85,
        maxHintsAllowed: 0,
        starRubric: DEFAULT_STAR_RUBRIC,
      },
    },
    unlocked: false,
    totalModules: 0,
    playableModules: 0,
    masteredModules: 0,
    earnedStars: 0,
    maxStars: 0,
    modules: [],
  },
];

const DEMO_LESSONS_BY_MODULE: Readonly<Record<string, LessonBlock[]>> = {
  mg_1_1_1: [
    {
      lessonId: 'les_mg_1_1_1_a',
      moduleId: 'mg_1_1_1',
      phaseId: 'phase_1',
      order: 1,
      contentType: 'CONCEPT_CARD',
      title: { en: 'Pawn Breakthrough', uk: 'Прорив пішаків' },
      bodyMarkdown: {
        en: '**Goal:** Promote a pawn safely while guarding every advance.\n\nBefore every move, verify that your target square is safe and scan for undefended opponent pieces.',
        uk: '**Мета:** Проведіть пішака у ферзі, контролюючи безпеку кожного ходу.\n\nПеред кожним ходом перевіряйте безпеку поля призначення та шукайте незахищені фігури суперника.',
      },
      boardState: {
        initialFen: '4k3/ppp5/8/8/8/8/PPP5/4K3 w - - 0 1',
        pgnLine: '',
        highlights: ['b2', 'b4'],
        arrows: [{ from: 'b2', to: 'b4', color: 'green' }],
      },
      microCheck: {
        prompt: {
          en: 'Play the key starter move from b2 to b4.',
          uk: 'Зіграйте ключовий навчальний хід із b2 на b4.',
        },
        validUciMoves: ['b2b4'],
        successNote: {
          en: 'Exact move! You are ready to launch the drill.',
          uk: 'Точний хід! Можна переходити до практичної вправи.',
        },
        hintNote: {
          en: 'Follow the green arrow from b2 to b4.',
          uk: 'Слідуйте зеленій стрілці з b2 на b4.',
        },
      },
    },
  ],
};

const DEMO_EXERCISES_BY_MODULE: Readonly<Record<string, CurriculumExerciseItem[]>> = {
  mg_1_1_1: [
    {
      exerciseId: 'ex_mg_1_1_1_01',
      moduleId: 'mg_1_1_1',
      phaseId: 'phase_1',
      mode: 'SANDBOX_DRILL',
      fen: '4k3/ppp5/8/8/8/8/PPP5/4K3 w - - 0 1',
      playerColor: 'w',
      themeTags: ['standard_8x8', 'promotion'],
      ratingBand: 512,
      prompt: {
        en: 'Promote a pawn safely while guarding every advance.',
        uk: 'Проведіть пішака у ферзі, контролюючи безпеку кожного ходу.',
      },
      sandboxConfig: {
        engineType: 'standard_8x8',
        boardDimensions: { files: 8, ranks: 8 },
        botLevel: 1,
        winCondition: 'promotion',
        parMoves: 10,
        maxMovesLimit: 24,
        boardMask: [],
        gemSquares: [],
        mineSquares: [],
        scriptedOpponentMoves: [],
      },
    },
  ],
  st_2_1_1: [
    {
      exerciseId: 'ex_st_2_1_1_001',
      moduleId: 'st_2_1_1',
      phaseId: 'phase_2',
      mode: 'PUZZLE_GUIDED',
      source: 'jodachess_original',
      sourcePuzzleId: null,
      fen: '6k1/5ppp/8/4r3/2N5/8/5PPP/6K1 w - - 0 1',
      playerColor: 'w',
      themeTags: ['hangingPiece'],
      ratingBand: 760,
      prompt: {
        en: 'Capture the undefended black rook.',
        uk: 'Заберіть незахищену чорну туру.',
      },
      hintText: {
        en: 'Check what your knight on c4 attacks.',
        uk: 'Перевірте, на що нападає ваш кінь із c4.',
      },
      timeLimitSec: 60,
      solutionTree: {
        uciMoves: ['c4e5'],
        altWinningMoves: [],
        maxPoints: 10,
        remedialModuleId: null,
      },
    },
  ],
};

function buildDemoMistakeVaultResponse(
  limit: number,
  moduleId?: string,
): MistakeVaultResponse {
  const demoEx = DEMO_EXERCISES_BY_MODULE.st_2_1_1?.[0] ?? null;
  if (!demoEx || (moduleId && moduleId !== 'st_2_1_1')) {
    return { total: 0, limit, items: [] };
  }
  return {
    total: 1,
    limit,
    items: [
      {
        state: {
          uid: 'dev-local-player',
          exerciseId: demoEx.exerciseId,
          moduleId: 'st_2_1_1',
          attemptsCount: 1,
          solvedCount: 0,
          blunderCount: 1,
          avgSolveTimeMs: 18500,
          streakCount: 0,
          inMistakeVault: true,
          lastAttemptAt: '2026-12-06T08:00:00Z',
          nextReviewAt: '2026-12-07T08:00:00Z',
        },
        exercise: demoEx,
        moduleTitle: {
          en: 'Double Attack & Forks',
          uk: 'Подвійний удар та вилки',
        },
      },
    ],
  };
}

function buildDemoCurriculumSessionResponse(
  payload: CurriculumSessionCreateRequest,
): CurriculumSessionResponse {
  const solvedCount = payload.attempts.filter((a) => a.solved && !a.timedOut).length;
  const accuracyPct =
    payload.attempts.length > 0
      ? Math.round((10000 * solvedCount) / payload.attempts.length) / 100
      : 0;
  const itemScores = payload.attempts.map((attempt) => {
    if (!attempt.solved || attempt.timedOut) {
      return 0;
    }
    let raw = 100 - 15 * attempt.mistakesCount - 10 * attempt.hintsUsed;
    if (attempt.blundered) {
      raw -= 10;
    }
    if (
      attempt.parMoves !== null &&
      attempt.parMoves !== undefined &&
      attempt.movesPlayed !== null &&
      attempt.movesPlayed !== undefined &&
      attempt.movesPlayed > attempt.parMoves
    ) {
      raw -= Math.min(25, 5 * (attempt.movesPlayed - attempt.parMoves));
    }
    return Math.max(35, Math.min(100, raw));
  });
  const score100 =
    itemScores.length > 0
      ? Math.round(itemScores.reduce((acc, s) => acc + s, 0) / itemScores.length)
      : 0;
  const stars = score100 >= 90 ? 3 : score100 >= 75 ? 2 : score100 >= 60 ? 1 : 0;
  const passedGate = stars >= 1;
  const nowIso = new Date().toISOString();

  return {
    sessionId: payload.sessionId,
    moduleId: payload.moduleId,
    phaseId: 'phase_1',
    idempotentReplay: false,
    score100,
    stars,
    accuracyPct,
    passedGate,
    gateReason: passedGate
      ? 'Exit gate mastered (offline preview).'
      : `Score ${score100} below required minimum (60).`,
    progress: {
      uid: 'dev-local-player',
      moduleId: payload.moduleId,
      phaseId: 'phase_1',
      status: passedGate ? 'mastered' : 'in_progress',
      bestScore100: score100,
      stars,
      currentStreak: passedGate ? 1 : 0,
      bestStreak: passedGate ? 1 : 0,
      attemptsCount: 1,
      lastSessionId: payload.sessionId,
      completedAt: passedGate ? nowIso : null,
      updatedAt: nowIso,
    },
    unlockedModuleIds: [],
    unlockedPhaseIds: [],
    mistakeVaultUpdated: [],
    remedialModuleIds: [],
    recordedAt: nowIso,
  };
}

function buildDemoCurriculumPhases(phaseId?: PhaseId): CurriculumPhasesResponse {
  const phases = phaseId
    ? DEMO_CURRICULUM_PHASES.filter((item) => item.phase.phaseId === phaseId)
    : [...DEMO_CURRICULUM_PHASES];
  return {
    schemaVersion: 'v1',
    catalogRevision: 'offline-demo',
    etag: '"v1-offline-demo"',
    activeReleases: ['v0.2.0', 'v0.3.0'],
    phases,
  };
}

function buildDemoCurriculumModule(moduleId: string): CurriculumModuleDetailResponse | null {
  for (const phaseSummary of DEMO_CURRICULUM_PHASES) {
    const entry = phaseSummary.modules.find((item) => item.module.moduleId === moduleId);
    if (entry) {
      return {
        catalogRevision: 'offline-demo',
        phase: phaseSummary.phase,
        module: entry.module,
        progress: entry.progress,
        lessons: DEMO_LESSONS_BY_MODULE[moduleId] ?? [],
        exercises: DEMO_EXERCISES_BY_MODULE[moduleId] ?? [],
        mistakeVaultExerciseIds: [],
      };
    }
  }
  return null;
}

export const defaultApiAdapter = new HttpApiAdapter('player@jodachess.local', defaultAuthAdapter);
