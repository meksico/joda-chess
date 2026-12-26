import type { AdminFilter, PhaseId } from '../shared/routes';
import type {
  AdminFeedbackData,
  AdminFeedbackQueryOptions,
  AnnotatedDiaryQueryOptions,
  AnnotatedDiaryResponse,
  CoachCommentRequest,
  CoachCommentResponse,
  CurriculumModuleDetailResponse,
  CurriculumPhasesResponse,
  CurriculumSessionCreateRequest,
  CurriculumSessionResponse,
  ExamSessionDeleteResponse,
  ExamSessionResponse,
  ExamSessionUpsertRequest,
  FeedbackPulseRequest,
  FeedbackPulseResponse,
  FeedbackReactionRequest,
  FeedbackReactionResponse,
  GameCreateRequest,
  GameCreateResponse,
  GameSessionCreateRequest,
  GameSessionResponse,
  GameSummary,
  GamificationSummaryResponse,
  MistakeVaultResponse,
  UserProfilePatchRequest,
  UserSession,
  WoodpeckerBatchCreateRequest,
  WoodpeckerBatchResponse,
  WoodpeckerCyclesListResponse,
} from '../shared/types';

export class AuthUnauthorizedError extends Error {
  readonly status = 401;

  constructor(message = 'Authentication required. Please sign in with Google.') {
    super(message);
    this.name = 'AuthUnauthorizedError';
  }
}

export class AuthForbiddenError extends Error {
  readonly status = 403;

  constructor(message = 'Your account does not have access to JodaChess.') {
    super(message);
    this.name = 'AuthForbiddenError';
  }
}

export class AdminForbiddenError extends Error {
  readonly status = 403;

  constructor(message = 'Admin privileges required to inspect feedback.') {
    super(message);
    this.name = 'AdminForbiddenError';
  }
}

export class CurriculumGateLockedError extends Error {
  readonly status = 403;

  constructor(message = 'This curriculum module is locked until prior gates are cleared.') {
    super(message);
    this.name = 'CurriculumGateLockedError';
  }
}

export interface ExamCooldownDetails {
  moduleId?: string;
  moduleCode?: string;
  cooldownUntil?: string | null;
  cooldownRemainingSec?: number;
  cooldownRemainingDays?: number;
  resetBlockModuleIds?: string[];
}

export class ExamCooldownActiveError extends Error {
  readonly status = 403;
  readonly code = 'EXAM_COOLDOWN_ACTIVE';
  readonly details: ExamCooldownDetails;

  constructor(
    message = 'This Mastery Exam is currently in cooldown.',
    details: ExamCooldownDetails = {},
  ) {
    super(message);
    this.name = 'ExamCooldownActiveError';
    this.details = details;
  }
}

export interface ApiPort {
  getMe(): Promise<UserSession>;
  patchMe(payload: UserProfilePatchRequest): Promise<UserSession>;
  getGamificationSummary(): Promise<GamificationSummaryResponse>;
  createGameSession?(payload?: GameSessionCreateRequest): Promise<GameSessionResponse>;
  saveGame(payload: GameCreateRequest): Promise<GameCreateResponse>;
  getGame(gameId: string): Promise<GameSummary | null>;
  listGames?(): Promise<GameSummary[]>;
  getAnnotatedDiary?(options?: AnnotatedDiaryQueryOptions): Promise<AnnotatedDiaryResponse>;
  getAdminFeedback(
    filter: AdminFilter,
    options?: AdminFeedbackQueryOptions,
  ): Promise<AdminFeedbackData>;
  requestCoachComment(payload: CoachCommentRequest): Promise<CoachCommentResponse>;
  submitFeedbackReaction(payload: FeedbackReactionRequest): Promise<FeedbackReactionResponse>;
  submitFeedbackPulse(payload: FeedbackPulseRequest): Promise<FeedbackPulseResponse>;
  getCurriculumPhases(phaseId?: PhaseId): Promise<CurriculumPhasesResponse>;
  getCurriculumModule(moduleId: string): Promise<CurriculumModuleDetailResponse | null>;
  getMistakeVault(options?: {
    limit?: number;
    moduleId?: string;
  }): Promise<MistakeVaultResponse>;
  submitCurriculumSession(
    payload: CurriculumSessionCreateRequest,
  ): Promise<CurriculumSessionResponse>;
  getWoodpeckerCycles?(): Promise<WoodpeckerCyclesListResponse>;
  submitWoodpeckerBatch?(
    cycleNumber: number,
    payload: WoodpeckerBatchCreateRequest,
  ): Promise<WoodpeckerBatchResponse>;
  getExamSession?(moduleId: string): Promise<ExamSessionResponse>;
  putExamSession?(
    moduleId: string,
    payload: ExamSessionUpsertRequest,
  ): Promise<ExamSessionResponse>;
  deleteExamSession?(moduleId: string): Promise<ExamSessionDeleteResponse>;
}
