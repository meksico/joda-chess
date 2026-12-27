import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { AuthForbiddenError, type ApiPort } from '../ports/apiPort';
import type { AuthIdentity, AuthPort, AuthState } from '../ports/authPort';

function setLandscapeViewport() {
  act(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 844,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: 390,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

function createFakeFirebaseAuthPort(initial: Partial<AuthState> = {}): AuthPort & {
  signInSpy: ReturnType<typeof vi.fn>;
  signOutSpy: ReturnType<typeof vi.fn>;
} {
  let state: AuthState = {
    provider: 'firebase',
    status: 'unauthenticated',
    identity: null,
    configReady: true,
    ...initial,
  };
  const listeners = new Set<(next: AuthState) => void>();
  const emit = () => {
    for (const listener of listeners) {
      listener(state);
    }
  };

  const signInSpy = vi.fn(async (): Promise<AuthIdentity> => {
    const identity: AuthIdentity = {
      uid: 'fb-user-99',
      email: 'kateryna@gmail.com',
      displayName: 'Kateryna Chess',
      idToken: 'firebase-id-jwt-99',
    };
    state = {
      provider: 'firebase',
      status: 'authenticated',
      identity,
      configReady: true,
    };
    emit();
    return identity;
  });

  const signOutSpy = vi.fn(async () => {
    state = {
      provider: 'firebase',
      status: 'unauthenticated',
      identity: null,
      configReady: state.configReady,
    };
    emit();
  });

  return {
    get provider() {
      return state.provider;
    },
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    initialize: async () => state,
    getAccessToken: async () => state.identity?.idToken ?? null,
    signInWithGoogle: signInSpy,
    signOut: signOutSpy,
    signInSpy,
    signOutSpy,
  };
}

function createStubApi(overrides: Partial<ApiPort> = {}): ApiPort {
  return {
    getMe: vi.fn(async () => ({
      uid: 'fb-user-99',
      email: 'kateryna@gmail.com',
      displayName: 'Kateryna Chess',
      isAdmin: false,
    })),
    patchMe: vi.fn(),
    getGamificationSummary: vi.fn(),
    saveGame: vi.fn(),
    getGame: vi.fn(),
    getAdminFeedback: vi.fn(),
    requestCoachComment: vi.fn(),
    submitFeedbackReaction: vi.fn(),
    submitFeedbackPulse: vi.fn(),
    getCurriculumPhases: vi.fn(),
    getCurriculumModule: vi.fn(),
    getMistakeVault: vi.fn(),
    submitCurriculumSession: vi.fn(),
    ...overrides,
  };
}

describe('Upfront Google Sign-In Gate (REQ-INFRA-002)', () => {
  beforeEach(() => {
    setLandscapeViewport();
    window.history.replaceState(null, '', '/play?mode=rapid_training&tc=15%2B10&level=4');
  });

  it('redirects unauthenticated Firebase users to /signin and resumes deep link after Google Sign-In', async () => {
    const user = userEvent.setup();
    const auth = createFakeFirebaseAuthPort();
    const api = createStubApi();

    render(<App auth={auth} api={api} />);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/signin');
    });
    expect(screen.getByTestId('signin-provider-badge')).toHaveTextContent(
      /google auth · cloud firestore/i,
    );
    expect(screen.queryByRole('main', { name: /play arena/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(screen.getByRole('main', { name: /play arena/i })).toBeInTheDocument();
    });
    expect(auth.signInSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/play');
    expect(window.location.search).toBe('?mode=rapid_training&tc=15%2B10&level=4');
    expect(screen.getByRole('status')).toHaveTextContent(/kateryna@gmail\.com/i);
  });

  it('shows accessible allowlist error and signs out when backend returns 403 Forbidden', async () => {
    const user = userEvent.setup();
    const auth = createFakeFirebaseAuthPort();
    const api = createStubApi({
      getMe: vi.fn(async () => {
        throw new AuthForbiddenError('Not listed in ALLOWED_EMAILS');
      }),
    });

    render(<App auth={auth} api={api} />);

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    const alert = await screen.findByTestId('signin-error-alert');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent(/ALLOWED_EMAILS/i);
    expect(auth.signOutSpy).toHaveBeenCalled();
    expect(window.location.pathname).toBe('/signin');
  });

  it('disables Sign-In button and shows bilingual config alert when Firebase web config is missing', async () => {
    const user = userEvent.setup();
    const auth = createFakeFirebaseAuthPort({ configReady: false });
    const api = createStubApi();

    render(<App auth={auth} api={api} />);

    const signInBtn = await screen.findByRole('button', { name: /continue with google/i });
    expect(signInBtn).toBeDisabled();
    const alert = screen.getByTestId('signin-error-alert');
    expect(alert).toHaveTextContent(/FIREBASE_WEB_API_KEY/i);

    await user.click(screen.getByRole('button', { name: /switch language/i }));
    expect(screen.getByTestId('signin-error-alert')).toHaveTextContent(
      /Відсутня конфігурація Firebase Web App/i,
    );
  });

  it('surfaces Firebase initError alert, keeps Sign-In clickable, and avoids premature /api/me calls (Refs #26)', async () => {
    const auth = createFakeFirebaseAuthPort({
      status: 'unauthenticated',
      initError: 'Component auth has not been registered yet',
    });
    const api = createStubApi();

    render(<App auth={auth} api={api} />);

    const alert = await screen.findByTestId('signin-error-alert');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent(/Component auth has not been registered yet/i);
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeEnabled();
    expect(api.getMe).not.toHaveBeenCalled();
  });

  it('renders SignInView inside EditorialPageShell with 0px chrome and editorial landmarks (#158)', async () => {
    const auth = createFakeFirebaseAuthPort();
    const api = createStubApi();

    const { container } = render(<App auth={auth} api={api} />);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/signin');
    });
    const root = container.querySelector('#signin-view');
    expect(root).toHaveClass('arena-shell', 'editorial-shell', 'editorial-page-shell');
    expect(root?.querySelector('.editorial-column')).not.toBeNull();
    expect(root?.querySelector('.editorial-signin-topbar')).not.toBeNull();
    expect(root?.querySelector('.editorial-brand-mark')).not.toBeNull();
    expect(root?.querySelector('.editorial-signin-version')).toHaveTextContent(/^v\d+\.\d+\.\d+$/);
    expect(root?.querySelector('.editorial-signin-card')).not.toBeNull();
    expect(root?.querySelector('.editorial-signin-king-silhouette')).not.toBeNull();
    expect(root?.querySelector('#editorial-bottom-nav')).toBeNull();
    expect(screen.getByTestId('signin-provider-badge')).toBeInTheDocument();
    expect(root?.innerHTML).not.toMatch(/\brounded(?:-[a-z0-9[\]]+)?\b/);
  });
});
