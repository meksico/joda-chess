import { afterEach, describe, expect, it, vi } from 'vitest';
import { UICON_NAMES } from '../shared/uicons';
import {
  BADGE_UICON_MAP,
  buildDemoGamificationSummary,
  buildTimezoneOptions,
  computeBadgeProgressPct,
  detectBrowserTimezone,
  filterAchievements,
  formatEditorialBadgeDescription,
  getBadgeIconName,
  normalizeIanaTimezone,
  toggleRestDaySelection,
} from './gamification';

const EDITORIAL_DEV_ID_RE =
  /\b(?:MG|ST|EG|IM|WP|YU)-\d+\.\d+\.\d+\b|\b(?:ACH|STRK)-[A-Z0-9-]+\b/;

describe('gamification domain helpers (#46)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('builds a complete 32-badge offline catalog across all 4 families and 4 tier ranks', () => {
    const summary = buildDemoGamificationSummary();
    expect(summary.totalBadges).toBe(32);
    expect(summary.achievements).toHaveLength(32);

    expect(filterAchievements(summary.achievements, 'PHASE_GATE', 'ALL')).toHaveLength(8);
    expect(filterAchievements(summary.achievements, 'COGNITIVE_SKILL', 'ALL')).toHaveLength(8);
    expect(filterAchievements(summary.achievements, 'CONTINUITY_PROCESS', 'ALL')).toHaveLength(8);
    expect(filterAchievements(summary.achievements, 'STREAK_CADENCE', 'ALL')).toHaveLength(8);

    const bronzeCount = filterAchievements(summary.achievements, 'ALL', 'BRONZE').length;
    const silverCount = filterAchievements(summary.achievements, 'ALL', 'SILVER').length;
    const goldCount = filterAchievements(summary.achievements, 'ALL', 'GOLD').length;
    const masterCount = filterAchievements(summary.achievements, 'ALL', 'MASTER').length;
    expect(bronzeCount + silverCount + goldCount + masterCount).toBe(32);

    for (const badge of summary.achievements) {
      expect(badge.title.en.trim().length).toBeGreaterThan(0);
      expect(badge.title.uk.trim().length).toBeGreaterThan(0);
      expect(badge.description.en.trim().length).toBeGreaterThan(0);
      expect(badge.description.uk.trim().length).toBeGreaterThan(0);
    }
  });

  it('enforces 1-2 unique sorted weekly rest days', () => {
    // Cannot remove the only rest day
    expect(toggleRestDaySelection([6], 6)).toEqual({ nextDays: [6], error: 'min' });

    // Adding a second rest day succeeds and stays sorted
    expect(toggleRestDaySelection([6], 2)).toEqual({ nextDays: [2, 6], error: null });

    // Cannot add a third rest day
    expect(toggleRestDaySelection([2, 6], 0)).toEqual({ nextDays: [2, 6], error: 'max' });

    // Removing one when 2 are selected succeeds
    expect(toggleRestDaySelection([2, 6], 6)).toEqual({ nextDays: [2], error: null });
  });

  it('builds deduplicated timezone options prioritizing current and browser timezones', () => {
    const options = buildTimezoneOptions('Pacific/Auckland', 'Europe/Kyiv');
    expect(options[0]).toBe('Pacific/Auckland');
    expect(options[1]).toBe('Europe/Kyiv');
    expect(new Set(options).size).toBe(options.length);
  });

  it('normalizes legacy IANA aliases like Europe/Kiev to Europe/Kyiv without duplicates (#86)', () => {
    expect(normalizeIanaTimezone(' Europe/Kiev ')).toBe('Europe/Kyiv');
    expect(normalizeIanaTimezone('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(normalizeIanaTimezone('   ')).toBeNull();

    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      locale: 'en-US',
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: 'Europe/Kiev',
    });
    expect(detectBrowserTimezone()).toBe('Europe/Kyiv');

    const options = buildTimezoneOptions('Europe/Kiev', 'Europe/Kiev');
    expect(options[0]).toBe('Europe/Kyiv');
    expect(options).not.toContain('Europe/Kiev');
    expect(options.filter((tz) => tz === 'Europe/Kyiv')).toHaveLength(1);
  });

  it('computes clamped badge progress percentages', () => {
    const summary = buildDemoGamificationSummary(undefined, ['ACH-ST-08']);
    const unlockedBadge = summary.achievements.find((b) => b.badgeId === 'ACH-ST-08')!;
    const partialBadge = {
      ...summary.achievements[0],
      progressValue: 2,
      targetThreshold: 3,
      unlocked: false,
    };
    expect(computeBadgeProgressPct(unlockedBadge)).toBe(100);
    expect(computeBadgeProgressPct(partialBadge)).toBe(67);
  });

  it('sanitizes dev IDs from all 32 badge descriptions in EN and UK (#159)', () => {
    const summary = buildDemoGamificationSummary();
    for (const badge of summary.achievements) {
      const en = formatEditorialBadgeDescription(badge, 'en');
      const uk = formatEditorialBadgeDescription(badge, 'uk');
      expect(en.length, `${badge.badgeId} en`).toBeGreaterThan(0);
      expect(uk.length, `${badge.badgeId} uk`).toBeGreaterThan(0);
      expect(en, `${badge.badgeId} en`).not.toMatch(EDITORIAL_DEV_ID_RE);
      expect(uk, `${badge.badgeId} uk`).not.toMatch(EDITORIAL_DEV_ID_RE);
    }

    const fallbackSanitized = formatEditorialBadgeDescription(
      {
        badgeId: 'CUSTOM-TEST',
        description: {
          en: 'Finish MG-1.4.6 and earn credit (STRK-08).',
          uk: 'Пройдіть YU-6.3.18 без підказок (ACH-PH-08).',
        },
      },
      'en',
    );
    expect(fallbackSanitized).toBe('Finish and earn credit.');
  });

  it('maps all 32 badge iconKeys to distinct valid UIcons with zero emojis (#179)', () => {
    const summary = buildDemoGamificationSummary();
    const validSet = new Set<string>(UICON_NAMES);
    const emojiRe = /(?:[\u{1F000}-\u{1FFFF}\u{231A}-\u{23FA}\u{2600}-\u{27BF}\u{2B50}-\u{2B55}]|\uFE0F)/u;
    const mappedNames = new Set<string>();

    expect(Object.keys(BADGE_UICON_MAP)).toHaveLength(32);
    for (const badge of summary.achievements) {
      const iconName = getBadgeIconName(badge.iconKey);
      expect(validSet.has(iconName), `${badge.iconKey} -> ${iconName}`).toBe(true);
      expect(iconName).not.toMatch(emojiRe);
      mappedNames.add(iconName);
    }
    expect(mappedNames.size).toBe(32);
    expect(getBadgeIconName('unknown_key_fallback')).toBe('medal');
  });
});
