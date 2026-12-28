import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';

function setViewport(width: number, height: number) {
  act(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: width,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: height,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

describe('JodaChess PWA Shell', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/play?mode=sparring&level=1');
    setViewport(844, 390);
  });

  it('renders PlayArena on portrait viewports without PortraitGuard and preserves unique status bar IDs across orientation switches', async () => {
    setViewport(390, 844);
    render(<App />);
    expect(screen.queryByRole('heading', { name: /rotate your phone/i })).not.toBeInTheDocument();
    expect(document.getElementById('portrait-guard')).toBeNull();
    expect(screen.getByRole('main', { name: /play arena/i })).toBeInTheDocument();
    expect(document.getElementById('editorial-bottom-nav')).toBeNull();
    expect(document.getElementById('play-arena__board-bar')).toBeInTheDocument();
    expect(document.querySelectorAll('#play-arena__material-bar')).toHaveLength(1);

    setViewport(320, 568);
    await waitFor(() => {
      expect(document.getElementById('play-arena__board-bar')).toBeInTheDocument();
    });
    expect(document.getElementById('editorial-bottom-nav')).toBeNull();
    expect(document.querySelectorAll('#play-arena__material-bar')).toHaveLength(1);

    setViewport(844, 390);
    await waitFor(() => {
      expect(document.getElementById('play-arena')).toHaveAttribute('data-play-layout', 'desktop');
    });
    expect(document.getElementById('editorial-bottom-nav')).toBeNull();
    expect(document.getElementById('play-arena__board-bar')).toBeInTheDocument();
    expect(document.querySelectorAll('#play-arena__material-bar')).toHaveLength(1);
  });

  it('opens Streak and Account Menu popovers and dismisses via Escape and click-outside', async () => {
    window.history.replaceState(null, '', '/hub');
    const user = userEvent.setup();
    render(<App />);

    const streakButton = screen.getByRole('button', { name: /daily streak/i });
    await user.click(streakButton);
    expect(screen.getByRole('dialog', { name: /streak/i })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /streak/i })).not.toBeInTheDocument();

    await user.click(streakButton);
    expect(screen.getByRole('dialog', { name: /streak/i })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /streak/i })).not.toBeInTheDocument();
    });
  });

  it('opens Account Menu, navigates to Admin Feedback, switches language inline, and dismisses toast banner', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const accountDialog = screen.getByRole('dialog', { name: /account menu/i });
    expect(accountDialog).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /admin feedback dashboard/i }));
    expect(window.location.pathname).toBe('/admin/feedback');
    expect(window.location.search).toBe('?filter=all');
    expect(screen.getByRole('main', { name: /admin feedback dashboard/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(
      within(screen.getByRole('dialog', { name: /account menu/i })).getByRole('button', {
        name: /^play$/i,
      }),
    );
    expect(window.location.pathname).toBe('/play');

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(screen.getByRole('button', { name: 'UK' }));
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent(/українську/i);

    await user.click(screen.getByRole('button', { name: /закрити сповіщення/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Restore English so subsequent tests using the default adapter start clean.
    await user.click(screen.getByRole('button', { name: /меню акаунта/i }));
    await user.click(screen.getByRole('button', { name: 'EN' }));
  });

  it('redirects / to /hub, renders HubView, and navigates to Roadmap and Play (#137)', async () => {
    window.history.replaceState(null, '', '/');
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/hub');
    });
    expect(document.getElementById('hub-view')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'DASHBOARD' })).toBeInTheDocument();

    // Open & close 5D Radar modal
    await user.click(screen.getByRole('button', { name: /VIEW 5D RADAR/i }));
    expect(document.getElementById('hub-radar-modal')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(document.getElementById('hub-radar-modal')).toBeNull();

    // Navigate via Epic shield card to Phase 1 Roadmap
    await waitFor(() => {
      expect(document.querySelector('[data-phase-id="phase_1"]')).toBeInTheDocument();
    });
    await user.click(document.querySelector('[data-phase-id="phase_1"]') as HTMLButtonElement);
    expect(window.location.pathname).toBe('/roadmap');
    expect(window.location.search).toBe('?phase=phase_1');

    // Return to /hub via Account Menu and tap AI SPARRING -> Play
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    await user.click(
      within(document.getElementById('account-menu-popover')!).getByRole('button', { name: /hub/i }),
    );
    expect(window.location.pathname).toBe('/hub');
    expect(screen.queryByTestId('hub-epics-skeleton')).toBeNull();
    expect(document.querySelector('[data-phase-id="phase_1"]')).toBeInTheDocument();
    await user.click(document.getElementById('hub-view__sparring-cta')!);
    expect(window.location.pathname).toBe('/play');
    expect(window.location.search).toBe('?mode=sparring&level=1');
  });
});
