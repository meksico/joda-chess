import { describe, expect, it } from 'vitest';
import { buildRouteUrl, parseRoute } from './routes';

describe('routes registry (RULE-ROUTING / RULE-DEEP-LINK)', () => {
  it('parses and builds canonical routes cleanly', () => {
    expect(parseRoute('/', '')).toEqual({
      route: { name: 'hub' },
      canonicalUrl: '/hub',
    });

    expect(parseRoute('/hub', '')).toEqual({
      route: { name: 'hub' },
      canonicalUrl: '/hub',
    });

    expect(parseRoute('/hub', '?settings=open')).toEqual({
      route: { name: 'hub', settings: 'open' },
      canonicalUrl: '/hub?settings=open',
    });

    expect(parseRoute('/', '?settings=open')).toEqual({
      route: { name: 'hub', settings: 'open' },
      canonicalUrl: '/hub?settings=open',
    });

    expect(parseRoute('/signin', '?filter=confusing')).toEqual({
      route: { name: 'signin' },
      canonicalUrl: '/signin',
    });

    expect(parseRoute('/play', '?mode=sparring&level=3')).toEqual({
      route: { name: 'play', mode: 'sparring', level: 3 },
      canonicalUrl: '/play?mode=sparring&level=3',
    });

    // Legacy POC ?mode=etude silently redirects to Phase 1 Roadmap (#119)
    expect(parseRoute('/play', '?mode=etude&id=etude-3')).toEqual({
      route: { name: 'roadmap', phase: 'phase_1' },
      canonicalUrl: '/roadmap?phase=phase_1',
    });
    expect(parseRoute('/play', '?mode=etude&id=etude-1&settings=open')).toEqual({
      route: { name: 'roadmap', phase: 'phase_1', settings: 'open' },
      canonicalUrl: '/roadmap?phase=phase_1&settings=open',
    });

    expect(parseRoute('/scorecard/game-42', '')).toEqual({
      route: { name: 'scorecard', gameId: 'game-42' },
      canonicalUrl: '/scorecard/game-42',
    });

    expect(parseRoute('/scorecard/game-42', '?tab=review')).toEqual({
      route: { name: 'scorecard', gameId: 'game-42', tab: 'review' },
      canonicalUrl: '/scorecard/game-42?tab=review',
    });

    expect(parseRoute('/scorecard/game-42', '?tab=radar')).toEqual({
      route: { name: 'scorecard', gameId: 'game-42', tab: 'radar' },
      canonicalUrl: '/scorecard/game-42?tab=radar',
    });

    expect(parseRoute('/scorecard/game-42', '?tab=invalid&mode=etude&phase=phase_2')).toEqual({
      route: { name: 'scorecard', gameId: 'game-42' },
      canonicalUrl: '/scorecard/game-42',
    });

    expect(parseRoute('/admin/feedback', '?filter=confusing')).toEqual({
      route: { name: 'admin', filter: 'confusing' },
      canonicalUrl: '/admin/feedback?filter=confusing',
    });

    expect(
      parseRoute('/admin/feedback', '?filter=all&fromDate=2026-12-01&limit=10'),
    ).toEqual({
      route: { name: 'admin', filter: 'all', fromDate: '2026-12-01', limit: 10 },
      canonicalUrl: '/admin/feedback?filter=all&fromDate=2026-12-01&limit=10',
    });

    // Invalid fromDate / default limit / out-of-range limit sanitize cleanly
    expect(
      parseRoute('/admin/feedback', '?filter=pulse&fromDate=2026-02-31&limit=25'),
    ).toEqual({
      route: { name: 'admin', filter: 'pulse' },
      canonicalUrl: '/admin/feedback?filter=pulse',
    });
    expect(parseRoute('/admin/feedback', '?filter=all&limit=500')).toEqual({
      route: { name: 'admin', filter: 'all' },
      canonicalUrl: '/admin/feedback?filter=all',
    });

    expect(parseRoute('/roadmap', '')).toEqual({
      route: { name: 'roadmap', phase: 'phase_1' },
      canonicalUrl: '/roadmap?phase=phase_1',
    });

    expect(parseRoute('/roadmap', '?phase=phase_3')).toEqual({
      route: { name: 'roadmap', phase: 'phase_3' },
      canonicalUrl: '/roadmap?phase=phase_3',
    });

    expect(parseRoute('/roadmap', '?phase=phase_99')).toEqual({
      route: { name: 'roadmap', phase: 'phase_1' },
      canonicalUrl: '/roadmap?phase=phase_1',
    });

    expect(parseRoute('/learn/mg_1_1_1', '')).toEqual({
      route: { name: 'learn', moduleId: 'mg_1_1_1', tab: 'lesson' },
      canonicalUrl: '/learn/mg_1_1_1?tab=lesson',
    });

    expect(parseRoute('/learn/st_2_1_1', '?tab=practice')).toEqual({
      route: { name: 'learn', moduleId: 'st_2_1_1', tab: 'practice' },
      canonicalUrl: '/learn/st_2_1_1?tab=practice',
    });

    expect(parseRoute('/mistake-vault', '')).toEqual({
      route: { name: 'mistakeVault' },
      canonicalUrl: '/mistake-vault',
    });

    expect(parseRoute('/mistake-vault', '?moduleId=st_2_4_6&tab=practice&phase=phase_2')).toEqual({
      route: { name: 'mistakeVault', moduleId: 'st_2_4_6' },
      canonicalUrl: '/mistake-vault?moduleId=st_2_4_6',
    });

    expect(parseRoute('/profile/badges', '')).toEqual({
      route: { name: 'badges', family: 'ALL', rank: 'ALL' },
      canonicalUrl: '/profile/badges',
    });

    expect(
      parseRoute('/profile/badges', '?family=STREAK_CADENCE&rank=GOLD&phase=phase_2'),
    ).toEqual({
      route: { name: 'badges', family: 'STREAK_CADENCE', rank: 'GOLD' },
      canonicalUrl: '/profile/badges?family=STREAK_CADENCE&rank=GOLD',
    });

    expect(parseRoute('/profile/badges', '?family=BOGUS&rank=UNKNOWN')).toEqual({
      route: { name: 'badges', family: 'ALL', rank: 'ALL' },
      canonicalUrl: '/profile/badges',
    });

    // Universal ?settings=open parity across all 8 authenticated routes (#119)
    expect(parseRoute('/scorecard/game-42', '?tab=review&settings=open')).toEqual({
      route: { name: 'scorecard', gameId: 'game-42', tab: 'review', settings: 'open' },
      canonicalUrl: '/scorecard/game-42?tab=review&settings=open',
    });
    expect(parseRoute('/admin/feedback', '?filter=all&settings=open')).toEqual({
      route: { name: 'admin', filter: 'all', settings: 'open' },
      canonicalUrl: '/admin/feedback?filter=all&settings=open',
    });
    expect(parseRoute('/roadmap', '?phase=phase_2&settings=open')).toEqual({
      route: { name: 'roadmap', phase: 'phase_2', settings: 'open' },
      canonicalUrl: '/roadmap?phase=phase_2&settings=open',
    });
    expect(parseRoute('/learn/mg_1_1_1', '?tab=practice&settings=open')).toEqual({
      route: { name: 'learn', moduleId: 'mg_1_1_1', tab: 'practice', settings: 'open' },
      canonicalUrl: '/learn/mg_1_1_1?tab=practice&settings=open',
    });
    expect(parseRoute('/mistake-vault', '?moduleId=st_2_1_1&settings=open')).toEqual({
      route: { name: 'mistakeVault', moduleId: 'st_2_1_1', settings: 'open' },
      canonicalUrl: '/mistake-vault?moduleId=st_2_1_1&settings=open',
    });
    expect(parseRoute('/profile/badges', '?family=PHASE_GATE&settings=open')).toEqual({
      route: { name: 'badges', family: 'PHASE_GATE', rank: 'ALL', settings: 'open' },
      canonicalUrl: '/profile/badges?family=PHASE_GATE&settings=open',
    });
    expect(parseRoute('/profile/diary', '?mode=rapid_training&settings=open')).toEqual({
      route: { name: 'diary', mode: 'rapid_training', settings: 'open' },
      canonicalUrl: '/profile/diary?mode=rapid_training&settings=open',
    });

    expect(parseRoute('/play', '?mode=sparring&level=1&settings=open')).toEqual({
      route: { name: 'play', mode: 'sparring', level: 1, settings: 'open' },
      canonicalUrl: '/play?mode=sparring&level=1&settings=open',
    });

    // Rapid Training routes (handles both literal '+' decoded as space and '%2B')
    expect(parseRoute('/play', '?mode=rapid_training&tc=15+10&level=4')).toEqual({
      route: { name: 'play', mode: 'rapid_training', tc: '15+10', level: 4 },
      canonicalUrl: '/play?mode=rapid_training&tc=15%2B10&level=4',
    });

    expect(parseRoute('/play', '?mode=rapid_training&tc=10%2B5&level=8&settings=open')).toEqual({
      route: { name: 'play', mode: 'rapid_training', tc: '10+5', level: 8, settings: 'open' },
      canonicalUrl: '/play?mode=rapid_training&tc=10%2B5&level=8&settings=open',
    });

    // Invalid Rapid tc/level sanitize cleanly to defaults (15+10, Lv4)
    expect(parseRoute('/play', '?mode=rapid_training&tc=3+0&level=99')).toEqual({
      route: { name: 'play', mode: 'rapid_training', tc: '15+10', level: 4 },
      canonicalUrl: '/play?mode=rapid_training&tc=15%2B10&level=4',
    });

    // IM-4.4.5 Move-12 Rapid Check-In query parameter (?checkin=move12)
    expect(parseRoute('/play', '?mode=rapid_training&tc=15+10&level=4&checkin=move12')).toEqual({
      route: { name: 'play', mode: 'rapid_training', tc: '15+10', level: 4, checkin: 'move12' },
      canonicalUrl: '/play?mode=rapid_training&tc=15%2B10&level=4&checkin=move12',
    });

    // Invalid ?checkin values sanitize cleanly and never leak onto non-rapid modes
    expect(parseRoute('/play', '?mode=rapid_training&tc=10+5&level=6&checkin=bogus')).toEqual({
      route: { name: 'play', mode: 'rapid_training', tc: '10+5', level: 6 },
      canonicalUrl: '/play?mode=rapid_training&tc=10%2B5&level=6',
    });
    expect(parseRoute('/play', '?mode=sparring&level=2&checkin=move12')).toEqual({
      route: { name: 'play', mode: 'sparring', level: 2 },
      canonicalUrl: '/play?mode=sparring&level=2',
    });

    // Legacy /woodpecker silently canonicalizes to unified Phase 5 Roadmap (#115, REQ-UX-011)
    expect(parseRoute('/woodpecker', '')).toEqual({
      route: { name: 'roadmap', phase: 'phase_5' },
      canonicalUrl: '/roadmap?phase=phase_5',
    });
    expect(parseRoute('/woodpecker', '?cycle=6')).toEqual({
      route: { name: 'roadmap', phase: 'phase_5', cycle: 6 },
      canonicalUrl: '/roadmap?phase=phase_5&cycle=6',
    });
    expect(parseRoute('/woodpecker', '?cycle=7&settings=open&phase=phase_5&filter=all')).toEqual({
      route: { name: 'roadmap', phase: 'phase_5', cycle: 7, settings: 'open' },
      canonicalUrl: '/roadmap?phase=phase_5&cycle=7&settings=open',
    });
    expect(parseRoute('/woodpecker', '?cycle=99')).toEqual({
      route: { name: 'roadmap', phase: 'phase_5' },
      canonicalUrl: '/roadmap?phase=phase_5',
    });
    expect(parseRoute('/woodpecker', '?cycle=0')).toEqual({
      route: { name: 'roadmap', phase: 'phase_5' },
      canonicalUrl: '/roadmap?phase=phase_5',
    });

    // Direct Phase 5 Roadmap cycle deep-link & strict view-scoped stripping on other phases
    expect(parseRoute('/roadmap', '?phase=phase_5&cycle=6')).toEqual({
      route: { name: 'roadmap', phase: 'phase_5', cycle: 6 },
      canonicalUrl: '/roadmap?phase=phase_5&cycle=6',
    });
    expect(parseRoute('/roadmap', '?phase=phase_2&cycle=6')).toEqual({
      route: { name: 'roadmap', phase: 'phase_2' },
      canonicalUrl: '/roadmap?phase=phase_2',
    });
    expect(buildRouteUrl({ name: 'roadmap', phase: 'phase_2', cycle: 6 })).toBe(
      '/roadmap?phase=phase_2',
    );
  });

  it('keeps query parameters strictly view-scoped', () => {
    const adminUrl = buildRouteUrl({ name: 'admin', filter: 'pulse' });
    expect(adminUrl).toBe('/admin/feedback?filter=pulse');
    expect(adminUrl).not.toContain('mode=');
    expect(adminUrl).not.toContain('tc=');
    expect(adminUrl).not.toContain('id=');

    const playParsed = parseRoute(
      '/play',
      '?mode=sparring&level=2&tc=15+10&filter=confusing&fromDate=2026-12-01&limit=10&phase=phase_2&tab=practice',
    );
    expect(playParsed.canonicalUrl).toBe('/play?mode=sparring&level=2');
    expect(playParsed.canonicalUrl).not.toContain('tc=');
    expect(playParsed.canonicalUrl).not.toContain('filter=');
    expect(playParsed.canonicalUrl).not.toContain('fromDate=');
    expect(playParsed.canonicalUrl).not.toContain('limit=');
    expect(playParsed.canonicalUrl).not.toContain('phase=');
    expect(playParsed.canonicalUrl).not.toContain('tab=');

    const hubParsed = parseRoute('/hub', '?mode=sparring&phase=phase_2');
    expect(hubParsed.canonicalUrl).toBe('/hub');

    const roadmapParsed = parseRoute('/roadmap', '?phase=phase_2&mode=etude&tab=practice');
    expect(roadmapParsed.canonicalUrl).toBe('/roadmap?phase=phase_2');

    const learnParsed = parseRoute('/learn/mg_1_1_1', '?tab=lesson&phase=phase_3&filter=all');
    expect(learnParsed.canonicalUrl).toBe('/learn/mg_1_1_1?tab=lesson');
  });

  it('recovers safely with notices on missing gameId, missing moduleId, or unknown paths, and silently redirects legacy etudes', () => {
    const legacyEtude = parseRoute('/play', '?mode=etude&id=etude-99');
    expect(legacyEtude.notice).toBeUndefined();
    expect(legacyEtude.canonicalUrl).toBe('/roadmap?phase=phase_1');

    const missingGame = parseRoute('/scorecard/', '');
    expect(missingGame.notice).toBe('missingGame');
    expect(missingGame.canonicalUrl).toBe('/play?mode=sparring&level=1');

    const missingModule = parseRoute('/learn/', '');
    expect(missingModule.notice).toBe('missingModule');
    expect(missingModule.canonicalUrl).toBe('/roadmap?phase=phase_1');

    const unknown = parseRoute('/does/not/exist', '');
    expect(unknown.notice).toBe('unknownRoute');
    expect(unknown.canonicalUrl).toBe('/hub');
  });
});
