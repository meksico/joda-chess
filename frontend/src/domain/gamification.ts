import type { BadgeFamilyFilter, BadgeRankFilter } from '../shared/routes';
import type { UIconName } from '../shared/uicons';
import type {
  AchievementSummaryItem,
  GamificationSummaryResponse,
  Lang,
  UserSettings,
} from '../shared/types';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  timezone: 'UTC',
  restDays: [6],
  dailyGoalMin: 20,
  fatigueCapMin: 90,
};

export const COMMON_IANA_TIMEZONES: readonly string[] = [
  'UTC',
  'Europe/Kyiv',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Warsaw',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
] as const;

export const LEGACY_IANA_TIMEZONE_ALIASES: Readonly<Record<string, string>> = {
  // Europe
  'Europe/Kiev': 'Europe/Kyiv',
  'Europe/Uzhgorod': 'Europe/Kyiv',
  'Europe/Zaporozhye': 'Europe/Kyiv',
  'Europe/Tiraspol': 'Europe/Chisinau',
  'Europe/Nicosia': 'Asia/Nicosia',
  'Europe/Belfast': 'Europe/London',
  GB: 'Europe/London',
  'GB-Eire': 'Europe/London',
  Eire: 'Europe/Dublin',
  Portugal: 'Europe/Lisbon',
  Poland: 'Europe/Warsaw',
  Iceland: 'Atlantic/Reykjavik',
  Turkey: 'Europe/Istanbul',
  'Asia/Istanbul': 'Europe/Istanbul',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Atlantic/Jan_Mayen': 'Arctic/Longyearbyen',
  // Asia
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Dacca': 'Asia/Dhaka',
  'Asia/Thimbu': 'Asia/Thimphu',
  'Asia/Ashkhabad': 'Asia/Ashgabat',
  'Asia/Chungking': 'Asia/Shanghai',
  'Asia/Chongqing': 'Asia/Shanghai',
  'Asia/Harbin': 'Asia/Shanghai',
  PRC: 'Asia/Shanghai',
  'Asia/Kashgar': 'Asia/Urumqi',
  'Asia/Macao': 'Asia/Macau',
  'Asia/Tel_Aviv': 'Asia/Jerusalem',
  Israel: 'Asia/Jerusalem',
  'Asia/Ujung_Pandang': 'Asia/Makassar',
  'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
  'Asia/Choibalsan': 'Asia/Ulaanbaatar',
  Hongkong: 'Asia/Hong_Kong',
  Japan: 'Asia/Tokyo',
  ROK: 'Asia/Seoul',
  ROC: 'Asia/Taipei',
  Singapore: 'Asia/Singapore',
  Iran: 'Asia/Tehran',
  // Americas
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Rosario': 'America/Argentina/Cordoba',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Fort_Wayne': 'America/Indiana/Indianapolis',
  'US/East-Indiana': 'America/Indiana/Indianapolis',
  'America/Knox_IN': 'America/Indiana/Knox',
  'US/Indiana-Starke': 'America/Indiana/Knox',
  'America/Louisville': 'America/Kentucky/Louisville',
  'America/Montreal': 'America/Toronto',
  'America/Nipigon': 'America/Toronto',
  'America/Thunder_Bay': 'America/Toronto',
  'Canada/Eastern': 'America/Toronto',
  'America/Pangnirtung': 'America/Iqaluit',
  'America/Rainy_River': 'America/Winnipeg',
  'Canada/Central': 'America/Winnipeg',
  'America/Santa_Isabel': 'America/Tijuana',
  'America/Ensenada': 'America/Tijuana',
  'Mexico/BajaNorte': 'America/Tijuana',
  'America/Shiprock': 'America/Denver',
  'US/Mountain': 'America/Denver',
  'America/Yellowknife': 'America/Edmonton',
  'Canada/Mountain': 'America/Edmonton',
  'America/Porto_Acre': 'America/Rio_Branco',
  'Brazil/Acre': 'America/Rio_Branco',
  'America/Virgin': 'America/Puerto_Rico',
  'America/Atka': 'America/Adak',
  'America/Coral_Harbour': 'America/Atikokan',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Pacific': 'America/Los_Angeles',
  'US/Alaska': 'America/Anchorage',
  'US/Hawaii': 'Pacific/Honolulu',
  'Pacific/Johnston': 'Pacific/Honolulu',
  'US/Arizona': 'America/Phoenix',
  'US/Michigan': 'America/Detroit',
  'US/Samoa': 'Pacific/Pago_Pago',
  'Pacific/Samoa': 'Pacific/Pago_Pago',
  'Canada/Pacific': 'America/Vancouver',
  'Canada/Atlantic': 'America/Halifax',
  'Canada/Newfoundland': 'America/St_Johns',
  'Canada/Saskatchewan': 'America/Regina',
  'Canada/Yukon': 'America/Whitehorse',
  'Mexico/General': 'America/Mexico_City',
  'Mexico/BajaSur': 'America/Mazatlan',
  'Brazil/East': 'America/Sao_Paulo',
  'Brazil/West': 'America/Manaus',
  'Brazil/DeNoronha': 'America/Noronha',
  'Chile/Continental': 'America/Santiago',
  'Chile/EasterIsland': 'Pacific/Easter',
  Cuba: 'America/Havana',
  Jamaica: 'America/Jamaica',
  // Africa / Australia / Pacific / UTC
  'Africa/Asmera': 'Africa/Asmara',
  'Africa/Timbuktu': 'Africa/Bamako',
  Egypt: 'Africa/Cairo',
  Libya: 'Africa/Tripoli',
  'Australia/ACT': 'Australia/Sydney',
  'Australia/Canberra': 'Australia/Sydney',
  'Australia/NSW': 'Australia/Sydney',
  'Australia/LHI': 'Australia/Lord_Howe',
  'Australia/North': 'Australia/Darwin',
  'Australia/Queensland': 'Australia/Brisbane',
  'Australia/South': 'Australia/Adelaide',
  'Australia/Tasmania': 'Australia/Hobart',
  'Australia/Currie': 'Australia/Hobart',
  'Australia/Victoria': 'Australia/Melbourne',
  'Australia/West': 'Australia/Perth',
  'Australia/Yancowinna': 'Australia/Broken_Hill',
  NZ: 'Pacific/Auckland',
  'NZ-CHAT': 'Pacific/Chatham',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Yap': 'Pacific/Chuuk',
  'Etc/UTC': 'UTC',
  'Etc/UCT': 'UTC',
  'Etc/Universal': 'UTC',
  'Etc/Zulu': 'UTC',
  UCT: 'UTC',
  Universal: 'UTC',
  Zulu: 'UTC',
  GMT: 'UTC',
  'Etc/GMT': 'UTC',
  'Etc/GMT+0': 'UTC',
  'Etc/GMT-0': 'UTC',
  'Etc/GMT0': 'UTC',
  Greenwich: 'UTC',
};

export function normalizeIanaTimezone(timezone?: string | null): string | null {
  const cleaned = timezone?.trim();
  if (!cleaned) {
    return null;
  }
  return LEGACY_IANA_TIMEZONE_ALIASES[cleaned] ?? cleaned;
}

export const BADGE_UICON_MAP: Readonly<Record<string, UIconName>> = {
  shield_bronze: 'shield',
  tactics_silver: 'two-swords',
  pawn_silver: 'chess-pawn',
  compass_gold: 'compass-alt',
  rook_gold: 'chess-rook',
  bolt_gold: 'bolt',
  lightning_master: 'thunderstorm',
  crown_master: 'crown',
  scale_bronze: 'scale',
  eye_bronze: 'eye',
  brain_silver: 'brain',
  castle_silver: 'castle',
  metronome_silver: 'stopwatch',
  star_gold: 'star',
  target_gold: 'bullseye-arrow',
  gem_master: 'gem',
  clock_bronze: 'clock',
  notebook_silver: 'notebook',
  broom_silver: 'broom',
  phoenix_gold: 'flame',
  trophy_silver: 'trophy',
  book_gold: 'books',
  map_bronze: 'map',
  medal_master: 'medal',
  flame_bronze: 'fire-flame-simple',
  flame_silver: 'fire-flame-curved',
  shield_silver: 'shield-check',
  calendar_gold: 'calendar',
  iron_master: 'shield-alt',
  balance_silver: 'balance-scale-left',
  infinity_master: 'infinity',
  leaf_bronze: 'leaf',
};

export function getBadgeIconName(iconKey: string): UIconName {
  return BADGE_UICON_MAP[iconKey] ?? 'medal';
}

export function detectBrowserTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return normalizeIanaTimezone(tz);
  } catch {
    return null;
  }
}

export function buildTimezoneOptions(
  currentTimezone?: string | null,
  browserTimezone?: string | null,
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const push = (tz?: string | null) => {
    const normalized = normalizeIanaTimezone(tz);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      ordered.push(normalized);
    }
  };
  push(currentTimezone);
  push(browserTimezone);
  for (const tz of COMMON_IANA_TIMEZONES) {
    push(tz);
  }
  return ordered;
}

export interface RestDayToggleResult {
  nextDays: number[];
  error: 'min' | 'max' | null;
}

export function toggleRestDaySelection(
  currentDays: readonly number[],
  dayIndex: number,
): RestDayToggleResult {
  if (dayIndex < 0 || dayIndex > 6 || !Number.isInteger(dayIndex)) {
    return { nextDays: [...currentDays].sort((a, b) => a - b), error: null };
  }
  const exists = currentDays.includes(dayIndex);
  if (exists) {
    if (currentDays.length <= 1) {
      return { nextDays: [...currentDays].sort((a, b) => a - b), error: 'min' };
    }
    return {
      nextDays: currentDays.filter((d) => d !== dayIndex).sort((a, b) => a - b),
      error: null,
    };
  }
  if (currentDays.length >= 2) {
    return { nextDays: [...currentDays].sort((a, b) => a - b), error: 'max' };
  }
  return {
    nextDays: [...currentDays, dayIndex].sort((a, b) => a - b),
    error: null,
  };
}

export function filterAchievements(
  achievements: readonly AchievementSummaryItem[],
  family: BadgeFamilyFilter,
  rank: BadgeRankFilter,
): AchievementSummaryItem[] {
  return achievements.filter((item) => {
    if (family !== 'ALL' && item.family !== family) {
      return false;
    }
    if (rank !== 'ALL' && item.tierRank !== rank) {
      return false;
    }
    return true;
  });
}

export function computeBadgeProgressPct(item: AchievementSummaryItem): number {
  if (item.unlocked) {
    return 100;
  }
  if (item.targetThreshold <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((item.progressValue / item.targetThreshold) * 100)));
}

export function formatBadgeMetric(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function isTodayQualified(summary: GamificationSummaryResponse | null): boolean {
  if (!summary) {
    return false;
  }
  if (summary.streak.lastQualifiedLocalDate === summary.logicalDate) {
    return true;
  }
  const todayBucket = summary.streak.dailyBuckets?.[summary.logicalDate];
  return Boolean(todayBucket?.qualified);
}

export function getLocalizedRestDaySummary(
  restDays: readonly number[],
  dayNames: readonly string[],
): string {
  return [...restDays]
    .sort((a, b) => a - b)
    .map((idx) => dayNames[idx] ?? String(idx))
    .join(', ');
}

export function getBadgeLocalizedTitle(
  badge: { title: { en: string; uk: string } },
  lang: Lang,
): string {
  return badge.title[lang] || badge.title.en;
}

const EDITORIAL_BADGE_DESCRIPTIONS: Readonly<Record<string, { en: string; uk: string }>> = {
  'ACH-PH-01': {
    en: 'Master the final Phase 1 Zero-Hang Gauntlet three times in a row.',
    uk: 'Пройдіть фінальний випробувальний гаунтлет Етапу 1 тричі поспіль.',
  },
  'ACH-PH-02': {
    en: 'Pass the Phase 2 Unlabeled Tactics Mix with 80%+ and zero hints.',
    uk: 'Складіть фінальний тактичний мікс Етапу 2 з точністю 80%+ без підказок.',
  },
  'ACH-PH-03': {
    en: 'Pass the K+P vs. K Two-Way Sparring Gauntlet with 80%+ accuracy.',
    uk: 'Пройдіть двосторонній гаунтлет К+П проти К із точністю 80%+.',
  },
  'ACH-PH-04': {
    en: 'Pass the Phase 4 Synthesis Boss (80%+) and complete 10 Move-12 Rapid audits.',
    uk: 'Пройдіть фінальний іспит Етапу 4 (80%+) та 10 оцінок на 12-му ході рапіду.',
  },
  'ACH-PH-05': {
    en: 'Complete the 6-round streak (3 Lucena wins + 3 Philidor draws) vs Lv6–8.',
    uk: 'Пройдіть 6 раундів поспіль (3 Луцени + 3 Філідори) проти Lv6–8.',
  },
  'ACH-PH-06': {
    en: 'Pass the Cycle 1 Completion & Accuracy Baseline Gate (700-puzzle bank).',
    uk: 'Пройдіть рубіж завершення Циклу 1 (повний банк 700 задач).',
  },
  'ACH-PH-07': {
    en: 'Pass Single-Day Cycle 6/7 (85%+) and the 26/30 Practical Transfer Boss.',
    uk: 'Пройдіть Цикл 6/7 за день (85%+) та фінальний бос переносу (26/30).',
  },
  'ACH-PH-08': {
    en: 'Master all 54 Yusupov modules, the Grand Graduation Exam (18/24+), and 10 annotated Rapid games.',
    uk: 'Опануйте 54 модулі Юсупова, фінальний іспит (18/24+) і 10 коментованих рапідів.',
  },
};

const PAREN_DEV_ID_RE =
  /\s*\((?:(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+|(?:ACH|STRK)-[A-Z0-9-]+)\)/g;
const BARE_DEV_ID_RE =
  /\b(?:(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+|(?:ACH|STRK)-[A-Z0-9-]+)\b/g;

export function formatEditorialBadgeDescription(
  badge: Pick<AchievementSummaryItem, 'badgeId' | 'description'>,
  lang: Lang,
): string {
  const override = EDITORIAL_BADGE_DESCRIPTIONS[badge.badgeId];
  if (override) {
    return override[lang] || override.en;
  }
  const raw = badge.description[lang] || badge.description.en;
  return raw
    .replace(PAREN_DEV_ID_RE, '')
    .replace(BARE_DEV_ID_RE, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

const DEMO_CATALOG_BADGES: readonly Omit<
  AchievementSummaryItem,
  'progressValue' | 'unlocked' | 'unlockedAt'
>[] = [
  {
    badgeId: 'ACH-PH-01',
    family: 'PHASE_GATE',
    tierRank: 'BRONZE',
    order: 1,
    title: { en: 'Zero-Hang Graduate', uk: 'Випускник без зівків' },
    description: {
      en: 'Master MG-1.4.6 three times in a row to complete Phase 1.',
      uk: 'Пройдіть MG-1.4.6 тричі поспіль, щоб завершити Етап 1.',
    },
    criteriaCode: 'phase_1_exit_gate',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'shield_bronze',
  },
  {
    badgeId: 'ACH-PH-02',
    family: 'PHASE_GATE',
    tierRank: 'SILVER',
    order: 2,
    title: { en: 'Steps Tactician', uk: 'Тактик Методу Кроків' },
    description: {
      en: 'Pass ST-2.4.6 Unlabeled Step 3B Mix with 80%+ and zero hints.',
      uk: 'Складіть мікс ST-2.4.6 з точністю 80%+ без підказок.',
    },
    criteriaCode: 'phase_2_exit_gate',
    targetThreshold: 80,
    playableInRelease: 'v0.2.0',
    iconKey: 'tactics_silver',
  },
  {
    badgeId: 'ACH-PH-03',
    family: 'PHASE_GATE',
    tierRank: 'SILVER',
    order: 3,
    title: { en: 'Pawn Endgame Architect', uk: 'Архітектор пішакового ендшпілю' },
    description: {
      en: 'Pass EG-3.2.6 K+P vs. K Two-Way Sparring Gauntlet (>=80% accuracy).',
      uk: 'Пройдіть EG-3.2.6 гаунтлет К+П проти К із точністю >=80%.',
    },
    criteriaCode: 'phase_3_tier_2_gate',
    targetThreshold: 1,
    playableInRelease: 'v0.3.0',
    iconKey: 'pawn_silver',
  },
  {
    badgeId: 'ACH-PH-04',
    family: 'PHASE_GATE',
    tierRank: 'GOLD',
    order: 4,
    title: { en: 'Imbalance Strategist', uk: 'Стратег дисбалансів' },
    description: {
      en: 'Pass IM-4.4.6 Synthesis Boss (>=80%) and 10 Move-12 Rapid audits (IM-4.4.5).',
      uk: 'Пройдіть іспит IM-4.4.6 (>=80%) та 10 оцінок на 12-му ході рапіду (IM-4.4.5).',
    },
    criteriaCode: 'phase_4_exit_gate',
    targetThreshold: 10,
    playableInRelease: 'v0.3.0',
    iconKey: 'compass_gold',
  },
  {
    badgeId: 'ACH-PH-05',
    family: 'PHASE_GATE',
    tierRank: 'GOLD',
    order: 5,
    title: { en: 'Lucena & Philidor Master', uk: 'Майстер Луцени й Філідора' },
    description: {
      en: 'Complete EG-3.3.6 6-round streak (3 Lucena wins + 3 Philidor draws) vs Lv6–8.',
      uk: 'Пройдіть 6 раундів EG-3.3.6 поспіль (3 Луцени + 3 Філідори) проти Lv6–8.',
    },
    criteriaCode: 'phase_3_exit_gate',
    targetThreshold: 6,
    playableInRelease: 'v0.3.0',
    iconKey: 'rook_gold',
  },
  {
    badgeId: 'ACH-PH-06',
    family: 'PHASE_GATE',
    tierRank: 'GOLD',
    order: 6,
    title: { en: 'Woodpecker Initiated', uk: 'Ініціація Вудпекера' },
    description: {
      en: 'Pass WP-5.1.6 Cycle 1 Completion & Accuracy Baseline Gate (700-puzzle bank).',
      uk: 'Пройдіть рубіж WP-5.1.6 завершення Циклу 1 (повний банк 700 задач).',
    },
    criteriaCode: 'phase_5_cycle_1',
    targetThreshold: 1,
    playableInRelease: 'v0.4.0',
    iconKey: 'bolt_gold',
  },
  {
    badgeId: 'ACH-PH-07',
    family: 'PHASE_GATE',
    tierRank: 'MASTER',
    order: 7,
    title: { en: 'Single-Day Woodpecker Sprint', uk: 'Одноденний спринт Вудпекера' },
    description: {
      en: 'Pass WP-5.3.6 Single-Day Cycle 6/7 (>=85%) + WP-5.4.6 26/30 Transfer Boss.',
      uk: 'Пройдіть WP-5.3.6 Цикл 6/7 за день (>=85%) та бос переносу WP-5.4.6 (26/30).',
    },
    criteriaCode: 'phase_5_sprint_gate',
    targetThreshold: 85,
    playableInRelease: 'v0.4.0',
    iconKey: 'lightning_master',
  },
  {
    badgeId: 'ACH-PH-08',
    family: 'PHASE_GATE',
    tierRank: 'MASTER',
    order: 8,
    title: { en: 'Mastery School Laureate', uk: 'Лауреат школи майстерності' },
    description: {
      en: 'Master all 54 Yusupov modules + YU-6.3.18 (>=18/24) & 10 annotated Rapid games.',
      uk: 'Опануйте 54 модулі Юсупова + YU-6.3.18 (>=18/24) і 10 коментованих рапідів.',
    },
    criteriaCode: 'phase_6_exit_gate',
    targetThreshold: 54,
    playableInRelease: 'v0.4.0',
    iconKey: 'crown_master',
  },
  {
    badgeId: 'ACH-CG-01',
    family: 'COGNITIVE_SKILL',
    tierRank: 'BRONZE',
    order: 9,
    title: { en: 'Material Guardian', uk: 'Охоронець матеріалу' },
    description: {
      en: 'Achieve 80+ Material Discipline across 3 recorded games.',
      uk: 'Досягніть 80+ дисципліни матеріалу у 3 збережених партіях.',
    },
    criteriaCode: 'skill_material_80',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'scale_bronze',
  },
  {
    badgeId: 'ACH-CG-02',
    family: 'COGNITIVE_SKILL',
    tierRank: 'BRONZE',
    order: 10,
    title: { en: 'Eagle Tactical Vision', uk: 'Орлине тактичне бачення' },
    description: {
      en: 'Achieve 80+ Tactical Vision across 3 recorded games.',
      uk: 'Досягніть 80+ тактичного бачення у 3 збережених партіях.',
    },
    criteriaCode: 'skill_tactics_80',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'eye_bronze',
  },
  {
    badgeId: 'ACH-CG-03',
    family: 'COGNITIVE_SKILL',
    tierRank: 'SILVER',
    order: 11,
    title: { en: 'Deep Calculator', uk: 'Глибокий калькулятор' },
    description: {
      en: 'Achieve 80+ Calculation Depth across 3 recorded games.',
      uk: 'Досягніть 80+ глибини розрахунку у 3 збережених партіях.',
    },
    criteriaCode: 'skill_calculation_80',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'brain_silver',
  },
  {
    badgeId: 'ACH-CG-04',
    family: 'COGNITIVE_SKILL',
    tierRank: 'SILVER',
    order: 12,
    title: { en: 'Fortress Defender', uk: 'Захисник фортеці' },
    description: {
      en: 'Achieve 80+ King Safety & Defense across 3 recorded games.',
      uk: 'Досягніть 80+ безпеки короля у 3 збережених партіях.',
    },
    criteriaCode: 'skill_king_safety_80',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'castle_silver',
  },
  {
    badgeId: 'ACH-CG-05',
    family: 'COGNITIVE_SKILL',
    tierRank: 'SILVER',
    order: 13,
    title: { en: 'Tempo Conductor', uk: 'Диригент темпу' },
    description: {
      en: 'Achieve 80+ Tempo & Initiative across 3 recorded games.',
      uk: 'Досягніть 80+ темпу та ініціативи у 3 збережених партіях.',
    },
    criteriaCode: 'skill_tempo_80',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'metronome_silver',
  },
  {
    badgeId: 'ACH-CG-06',
    family: 'COGNITIVE_SKILL',
    tierRank: 'GOLD',
    order: 14,
    title: { en: 'Complete 5D Player', uk: 'Гармонійний 5D-гравець' },
    description: {
      en: 'Score 75+ simultaneously on all five 5D dimensions in one game.',
      uk: "Наберіть 75+ одночасно за всіма п'ятьма 5D-метриками в одній партії.",
    },
    criteriaCode: 'skill_all_5d_75',
    targetThreshold: 75,
    playableInRelease: 'v0.2.0',
    iconKey: 'star_gold',
  },
  {
    badgeId: 'ACH-CG-07',
    family: 'COGNITIVE_SKILL',
    tierRank: 'GOLD',
    order: 15,
    title: { en: 'Laser Focus: 20 Clean Solves', uk: 'Лазерний фокус: 20 задач поспіль' },
    description: {
      en: 'Solve 20 calibrated puzzles in a row with zero blunders.',
      uk: "Розв'яжіть 20 каліброваних задач поспіль без жодного зівка.",
    },
    criteriaCode: 'zero_hang_puzzle_streak',
    targetThreshold: 20,
    playableInRelease: 'v0.2.0',
    iconKey: 'target_gold',
  },
  {
    badgeId: 'ACH-CG-08',
    family: 'COGNITIVE_SKILL',
    tierRank: 'MASTER',
    order: 16,
    title: { en: 'Flawless Rapid Masterpiece', uk: 'Бездоганна рапід-партія' },
    description: {
      en: 'Win a 30+ move Rapid game with 95+ Material Discipline.',
      uk: 'Виграйте рапід-партію на 30+ ходів із дисципліною матеріалу 95+.',
    },
    criteriaCode: 'flawless_rapid_game',
    targetThreshold: 95,
    playableInRelease: 'v0.2.0',
    iconKey: 'gem_master',
  },
  {
    badgeId: 'ACH-PR-01',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'BRONZE',
    order: 17,
    title: { en: 'First Serious Rapid', uk: 'Перший серйозний рапід' },
    description: {
      en: 'Complete your first full 30+ move Rapid training game.',
      uk: 'Завершіть першу повну тренувальну рапід-партію на 30+ ходів.',
    },
    criteriaCode: 'rapid_games_count',
    targetThreshold: 1,
    playableInRelease: 'v0.2.0',
    iconKey: 'clock_bronze',
  },
  {
    badgeId: 'ACH-PR-02',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'SILVER',
    order: 18,
    title: { en: 'Independent Analyst', uk: 'Незалежний аналітик' },
    description: {
      en: 'Submit an unassisted self-review (200+ words or 3+ lines) before engine.',
      uk: 'Напишіть самостійний розбір (200+ слів або 3+ варіанти) до рушія.',
    },
    criteriaCode: 'unassisted_self_review',
    targetThreshold: 1,
    playableInRelease: 'v0.2.0',
    iconKey: 'notebook_silver',
  },
  {
    badgeId: 'ACH-PR-03',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'SILVER',
    order: 19,
    title: { en: 'Mistake Vault Cleaner', uk: 'Очищувач сховища помилок' },
    description: {
      en: 'Graduate 10 missed puzzles out of your Mistake Vault.',
      uk: 'Закрийте та виведіть 10 помилкових задач зі Сховища помилок.',
    },
    criteriaCode: 'mistake_vault_graduated',
    targetThreshold: 10,
    playableInRelease: 'v0.2.0',
    iconKey: 'broom_silver',
  },
  {
    badgeId: 'ACH-PR-04',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'GOLD',
    order: 20,
    title: { en: 'Rebound Week Champion', uk: 'Чемпіон тижня відновлення' },
    description: {
      en: 'Complete 5 qualified days during Rebound Week to restore peak streak.',
      uk: 'Виконайте 5 залікових днів у Тиждень відновлення та поверніть серію.',
    },
    criteriaCode: 'rebound_week_restored',
    targetThreshold: 1,
    playableInRelease: 'v0.2.0',
    iconKey: 'phoenix_gold',
  },
  {
    badgeId: 'ACH-PR-05',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'SILVER',
    order: 21,
    title: { en: 'Rapid Grinder', uk: 'Рапід-марафонець' },
    description: {
      en: 'Complete 10 full Rapid training games without early resignation.',
      uk: 'Завершіть 10 повних рапід-партій без ранньої здачі.',
    },
    criteriaCode: 'rapid_games_10',
    targetThreshold: 10,
    playableInRelease: 'v0.2.0',
    iconKey: 'trophy_silver',
  },
  {
    badgeId: 'ACH-PR-06',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'GOLD',
    order: 22,
    title: { en: 'Dedicated Scholar', uk: 'Наполегливий учень' },
    description: {
      en: 'Master 25 curriculum modules with at least 2 stars each.',
      uk: 'Опануйте 25 навчальних модулів щонайменше на 2 зірки кожен.',
    },
    criteriaCode: 'modules_mastered_25',
    targetThreshold: 25,
    playableInRelease: 'v0.2.0',
    iconKey: 'book_gold',
  },
  {
    badgeId: 'ACH-PR-07',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'BRONZE',
    order: 23,
    title: { en: 'Multi-Phase Explorer', uk: 'Дослідник етапів' },
    description: {
      en: 'Complete training sessions across at least 2 distinct curriculum phases.',
      uk: 'Завершіть тренувальні сесії щонайменше у 2 різних етапах.',
    },
    criteriaCode: 'distinct_phases_touched',
    targetThreshold: 2,
    playableInRelease: 'v0.2.0',
    iconKey: 'map_bronze',
  },
  {
    badgeId: 'ACH-PR-08',
    family: 'CONTINUITY_PROCESS',
    tierRank: 'MASTER',
    order: 24,
    title: { en: 'Centurion of Tactics', uk: 'Центуріон тактики' },
    description: {
      en: 'Solve 100 calibrated curriculum puzzles with 70%+ accuracy.',
      uk: "Розв'яжіть 100 каліброваних задач курсу з точністю 70%+.",
    },
    criteriaCode: 'calibrated_puzzles_100',
    targetThreshold: 100,
    playableInRelease: 'v0.2.0',
    iconKey: 'medal_master',
  },
  {
    badgeId: 'ACH-ST-01',
    family: 'STREAK_CADENCE',
    tierRank: 'BRONZE',
    order: 25,
    title: { en: '3-Day Training Spark', uk: 'Іскра 3 днів поспіль' },
    description: {
      en: 'Qualify 3 consecutive days (1+ module or 10+ puzzles at 70%+).',
      uk: 'Зарахуйте 3 дні поспіль (1+ модуль або 10+ задач із 70%+).',
    },
    criteriaCode: 'daily_streak_3',
    targetThreshold: 3,
    playableInRelease: 'v0.2.0',
    iconKey: 'flame_bronze',
  },
  {
    badgeId: 'ACH-ST-02',
    family: 'STREAK_CADENCE',
    tierRank: 'BRONZE',
    order: 26,
    title: { en: '7-Day Steady Flame', uk: "Стійке полум'я 7 днів" },
    description: {
      en: 'Maintain a 7-day qualified streak and earn your first Shield.',
      uk: 'Утримайте 7-денну серію та отримайте перший Щит серії.',
    },
    criteriaCode: 'daily_streak_7',
    targetThreshold: 7,
    playableInRelease: 'v0.2.0',
    iconKey: 'flame_silver',
  },
  {
    badgeId: 'ACH-ST-03',
    family: 'STREAK_CADENCE',
    tierRank: 'SILVER',
    order: 27,
    title: { en: '14-Day Shield Bearer', uk: '14-денний щитоносець' },
    description: {
      en: 'Sustain a 14-day qualified training streak.',
      uk: 'Підтримуйте залікову серію тренувань 14 днів поспіль.',
    },
    criteriaCode: 'daily_streak_14',
    targetThreshold: 14,
    playableInRelease: 'v0.2.0',
    iconKey: 'shield_silver',
  },
  {
    badgeId: 'ACH-ST-04',
    family: 'STREAK_CADENCE',
    tierRank: 'GOLD',
    order: 28,
    title: { en: '30-Day Chess Habit', uk: '30-денна шахова звичка' },
    description: {
      en: 'Reach a 30-day qualified streak milestone floor.',
      uk: 'Досягніть рубежу 30-денної залікової серії тренувань.',
    },
    criteriaCode: 'daily_streak_30',
    targetThreshold: 30,
    playableInRelease: 'v0.2.0',
    iconKey: 'calendar_gold',
  },
  {
    badgeId: 'ACH-ST-05',
    family: 'STREAK_CADENCE',
    tierRank: 'MASTER',
    order: 29,
    title: { en: '60-Day Iron Discipline', uk: '60-денна залізна дисципліна' },
    description: {
      en: 'Reach the 60-day qualified streak milestone floor.',
      uk: 'Досягніть рубежу 60-денної залікової серії тренувань.',
    },
    criteriaCode: 'daily_streak_60',
    targetThreshold: 60,
    playableInRelease: 'v0.2.0',
    iconKey: 'iron_master',
  },
  {
    badgeId: 'ACH-ST-06',
    family: 'STREAK_CADENCE',
    tierRank: 'SILVER',
    order: 30,
    title: { en: '50/30/20 Rhythm Keeper', uk: 'Хранитель ритму 50/30/20' },
    description: {
      en: 'Hold the balanced 50/30/20 weekly loop for 4 consecutive weeks.',
      uk: 'Утримуйте збалансований тижневий ритм 50/30/20 чотири тижні поспіль.',
    },
    criteriaCode: 'weekly_cadence_4',
    targetThreshold: 4,
    playableInRelease: 'v0.2.0',
    iconKey: 'balance_silver',
  },
  {
    badgeId: 'ACH-ST-07',
    family: 'STREAK_CADENCE',
    tierRank: 'MASTER',
    order: 31,
    title: { en: 'Quarterly Cadence Master', uk: 'Майстер квартального ритму' },
    description: {
      en: 'Hold the balanced 50/30/20 weekly loop for 12 consecutive weeks.',
      uk: 'Утримуйте тижневий ритм 50/30/20 дванадцять тижнів поспіль.',
    },
    criteriaCode: 'weekly_cadence_12',
    targetThreshold: 12,
    playableInRelease: 'v0.2.0',
    iconKey: 'infinity_master',
  },
  {
    badgeId: 'ACH-ST-08',
    family: 'STREAK_CADENCE',
    tierRank: 'BRONZE',
    order: 32,
    title: { en: 'Healthy Rest & Recovery', uk: 'Здоровий відпочинок і відновлення' },
    description: {
      en: 'Configure your timezone and weekly rest day to train sustainably.',
      uk: 'Налаштуйте часовий пояс та вихідний день для сталого навчання.',
    },
    criteriaCode: 'healthy_rest_configured',
    targetThreshold: 1,
    playableInRelease: 'v0.2.0',
    iconKey: 'leaf_bronze',
  },
];

export function buildDemoGamificationSummary(
  settings: UserSettings = DEFAULT_USER_SETTINGS,
  unlockedIds: readonly string[] = [],
): GamificationSummaryResponse {
  const todayIso = new Date().toISOString().slice(0, 10);
  const unlockedSet = new Set(unlockedIds);
  const achievements: AchievementSummaryItem[] = DEMO_CATALOG_BADGES.map((badge) => {
    const unlocked = unlockedSet.has(badge.badgeId);
    return {
      ...badge,
      progressValue: unlocked ? badge.targetThreshold : 0,
      unlocked,
      unlockedAt: unlocked ? `${todayIso}T09:00:00Z` : null,
    };
  });
  return {
    uid: 'dev-local-player',
    logicalDate: todayIso,
    timezone: settings.timezone,
    restDays: [...settings.restDays],
    dailyGoalMin: settings.dailyGoalMin,
    fatigueCapMin: settings.fatigueCapMin,
    streak: {
      uid: 'dev-local-player',
      currentDailyStreak: 0,
      longestDailyStreak: 0,
      totalActiveDays: 0,
      streakShieldsAvailable: 0,
      shieldsConsumedInRun: 0,
      shieldEarnedDates: [],
      pausedPeakStreak: 0,
      reboundWeekActive: false,
      reboundQualifiedDays: 0,
      reboundWindowStartDate: null,
      reboundRestoredCount: 0,
      lastQualifiedLocalDate: null,
      lastEvaluatedLocalDate: todayIso,
      weeklyCadenceStreak: 0,
      lastCadenceIsoWeek: null,
      weeklyLoopRatio: {
        curriculumPct: 0,
        rapidPct: 0,
        reviewPct: 0,
        balanced: false,
        phase1GraceActive: true,
        totalActiveMinutes7d: 0,
      },
      dailyActiveMinutesToday: 0,
      fatigueWarningActive: false,
      fatigueCapReachedToday: false,
      distinctPhasesTouched: [],
      zeroHangPuzzleStreak: 0,
      bestZeroHangPuzzleStreak: 0,
      totalCalibratedPuzzlesSolved: 0,
      totalCalibratedPuzzlesCorrect: 0,
      validRapidGamesCount: 0,
      validSelfReviewsCount: 0,
      dailyBuckets: {},
      updatedAt: `${todayIso}T09:00:00Z`,
    },
    achievements,
    unlockedCount: unlockedSet.size,
    totalBadges: achievements.length,
  };
}
