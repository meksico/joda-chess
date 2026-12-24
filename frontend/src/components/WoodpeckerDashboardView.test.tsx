import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiPort } from '../ports/apiPort';
import { ANCHORS } from '../shared/anchors';
import { COPY } from '../shared/i18n';
import type { WoodpeckerCyclesListResponse } from '../shared/types';
import { WOODPECKER_WINDOW_SPECS } from '../domain/woodpeckerRunner';
import { WoodpeckerDashboardView } from './WoodpeckerDashboardView';

function buildCyclesResponse(): WoodpeckerCyclesListResponse {
  return {
    cycles: [
      {
        id: 'u1__c2',
        uid: 'u1',
        cycleNumber: 2,
        status: 'in_progress',
        deckSize: 700,
        completedCount: 150,
        correctCount: 129,
        accuracyPct: 86,
        targetWindowHours: 336,
        activeElapsedSec: 1500,
        batchCheckpointsCount: 6,
        bottleneckIds: ['wp_ex_7', 'wp_ex_12'],
        startedAt: '2026-12-06T08:00:00Z',
        updatedAt: '2026-12-08T10:00:00Z',
        processedBatchIds: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'],
        missedExerciseIds: ['wp_ex_7'],
        exerciseTimingsMs: {
          wp_ex_7: 18_400,
          wp_ex_12: 16_900,
          wp_ex_3: 5200,
        },
        blindGuessCount: 1,
        avgSolveTimeSec: 10,
        speedCompressionRatio: 2.4,
        windowDeadlineAt: '2026-12-20T08:00:00Z',
        windowRemainingSec: 180_000,
      },
      {
        id: 'u1__c1',
        uid: 'u1',
        cycleNumber: 1,
        status: 'completed',
        deckSize: 700,
        completedCount: 700,
        correctCount: 560,
        accuracyPct: 80,
        targetWindowHours: 672,
        activeElapsedSec: 16_800,
        batchCheckpointsCount: 18,
        bottleneckIds: ['wp_ex_7'],
        startedAt: '2026-11-10T08:00:00Z',
        completedAt: '2026-12-01T08:00:00Z',
        updatedAt: '2026-12-01T08:00:00Z',
        processedBatchIds: ['c1-b1'],
        missedExerciseIds: ['wp_ex_7'],
        exerciseTimingsMs: { wp_ex_7: 25_000 },
        blindGuessCount: 0,
        avgSolveTimeSec: 24,
        speedCompressionRatio: 1.0,
        windowDeadlineAt: '2026-12-08T08:00:00Z',
        windowRemainingSec: 0,
      },
    ],
    activeCycleNumber: 2,
    latestCompletedCycleNumber: 1,
    recommendedNextCycleNumber: 2,
    totalCycles: 7,
    targetWindows: [...WOODPECKER_WINDOW_SPECS],
    bottleneckQueueIds: ['wp_ex_7', 'wp_ex_12'],
    cycle1BaselineAvgSec: 24,
    bestSpeedCompressionRatio: 2.4,
    singleDaySprintVerified: false,
  };
}

function createMockApi(response: WoodpeckerCyclesListResponse): ApiPort {
  return {
    getWoodpeckerCycles: vi.fn(async () => response),
  } as unknown as ApiPort;
}

describe('WoodpeckerDashboardView (#72, REQ-WP-003, REQ-UX-010)', () => {
  it('renders 7 compression cycles, speed-compression metrics, bottleneck queue, and STRK-06 exemption on Cycle 6', async () => {
    const api = createMockApi(buildCyclesResponse());
    const onSelectCycle = vi.fn();
    const onOpenModule = vi.fn();
    const onBackToBoard = vi.fn();

    render(
      <WoodpeckerDashboardView
        t={COPY.en}
        lang="en"
        selectedCycle={6}
        api={api}
        onSelectCycle={onSelectCycle}
        onOpenModule={onOpenModule}
        onOpenRoadmap={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={onBackToBoard}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.woodpeckerDashboardCycles)).not.toBeNull();
    });

    expect(document.getElementById(ANCHORS.woodpeckerDashboard)).not.toBeNull();
    expect(document.getElementById(ANCHORS.woodpeckerDashboardMetrics)).not.toBeNull();
    expect(document.getElementById(ANCHORS.woodpeckerDashboardBottleneck)).not.toBeNull();
    expect(document.getElementById(ANCHORS.woodpeckerDashboardTransfer)).not.toBeNull();

    // Tier 5.4 Practical Transfer launch cards & Cycle 6/7 gate badge
    expect(screen.getByTestId('woodpecker-transfer-gate-badge')).toHaveTextContent(
      /Requires Cycle 6\/7 >=85%/i,
    );
    fireEvent.click(screen.getByRole('button', { name: /Start 3-Min Segments/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_4_2', 'practice');
    fireEvent.click(screen.getByRole('button', { name: /Start Lv 7 Sparring/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_4_4', 'practice');
    fireEvent.click(screen.getByRole('button', { name: /Open Rapid Audit/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_4_5', 'lesson');
    fireEvent.click(screen.getByRole('button', { name: /Launch Transfer Boss/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_4_6', 'practice');

    // STRK-06 exemption badge visible on Cycle 6
    expect(screen.getByTestId('woodpecker-strk06-badge')).toHaveTextContent(
      /STRK-06 Sprint Exempt/i,
    );
    expect(screen.getByText(/sessionType="woodpecker_sprint"/i)).toBeInTheDocument();

    // Speed-compression KPIs & Bottleneck Queue telemetry counts
    expect(screen.getByText('24.0s')).toBeInTheDocument();
    expect(screen.getAllByText('2.40×').length).toBeGreaterThan(0);
    expect(screen.getByTestId('bottleneck-522-count')).toHaveTextContent(/2/);
    expect(screen.getByTestId('bottleneck-533-count')).toHaveTextContent(/2/);

    // Clicking Cycle 2 triggers deep-link cycle selection
    fireEvent.click(screen.getByRole('button', { name: /Cycle 2/i }));
    expect(onSelectCycle).toHaveBeenCalledWith(2);

    // Launching Cycle 6 opens wp_5_3_2 practice
    fireEvent.click(screen.getByRole('button', { name: /Start Cycle 6/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_3_2', 'practice');

    // Launching WP-5.2.2 and WP-5.3.3 Bottleneck Queues
    fireEvent.click(screen.getByRole('button', { name: /Launch WP-5\.2\.2/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_2_2', 'practice');

    fireEvent.click(screen.getByRole('button', { name: /Launch WP-5\.3\.3/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_3_3', 'practice');

    // Escape closes dashboard back to board (RULE-OVERLAY-DISMISS)
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBackToBoard).toHaveBeenCalledTimes(1);
  });

  it('renders Ukrainian (UK) parity and Cycle 1 Batch A/B/C shortcuts', async () => {
    const api = createMockApi(buildCyclesResponse());
    const onOpenModule = vi.fn();

    render(
      <WoodpeckerDashboardView
        t={COPY.uk}
        lang="uk"
        selectedCycle={1}
        api={api}
        onSelectCycle={vi.fn()}
        onOpenModule={onOpenModule}
        onOpenRoadmap={vi.fn()}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Центр циклів Вудпекера/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /WP-5\.1\.4/i }));
    expect(onOpenModule).toHaveBeenCalledWith('wp_5_1_4', 'practice');
  });

  it('aligns WoodpeckerDashboardView onto arena-shell, AppPageTopBar with Settings, floating hub panes, and theme progress tokens (#106)', async () => {
    const api = createMockApi(buildCyclesResponse());
    const onOpenSettings = vi.fn();

    const { container } = render(
      <WoodpeckerDashboardView
        t={COPY.en}
        lang="en"
        selectedCycle={2}
        api={api}
        onSelectCycle={vi.fn()}
        onOpenModule={vi.fn()}
        onOpenRoadmap={vi.fn()}
        onOpenSettings={onOpenSettings}
        onToggleLang={vi.fn()}
        onBackToBoard={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(document.getElementById(ANCHORS.woodpeckerDashboardCycles)).not.toBeNull();
    });

    expect(document.getElementById(ANCHORS.woodpeckerDashboard)).toHaveClass('arena-shell');
    expect(container.querySelector('header')).toHaveClass('arena-topbar');
    expect(document.getElementById(ANCHORS.woodpeckerDashboardCycles)).toHaveClass(
      'arena-hub-panel',
    );
    expect(document.querySelectorAll('.arena-hub-panel').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: /Resume Cycle 2/i })).toHaveClass(
      'arena-btn--primary',
    );
    expect(container.querySelectorAll('.arena-progress-track').length).toBeGreaterThanOrEqual(14);
    expect(container.querySelectorAll('.arena-progress-fill').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: COPY.en.gamification.openSettingsBtn }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
