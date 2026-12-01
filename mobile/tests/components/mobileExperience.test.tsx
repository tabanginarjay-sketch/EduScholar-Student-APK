import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import {
  MobileLoading,
  MobileError,
  MobileEmpty,
  MobileButton,
} from '../../src/components/MobilePrimitives';
import { OfflineBanner, PullToRefresh } from '../../src/components/MotionPrimitives';
import { MobileShell } from '../../src/components/MobileShell';
import { AskGovServeAssistant } from '../../src/components/LiquidGlassPrimitives';
import { ThemeProvider } from '../../src/context/ThemeContext';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 9001,
    name: 'Synthetic Scholar',
    email: 'synthetic.scholar@qcu.edu.ph',
    role: 'student',
  },
  token: 'test-token',
  isLoading: false,
  isAuthenticated: true,
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../../src/context/RealtimeContext', () => ({
  useRealtime: () => ({ unreadCount: 3, isConnected: true }),
}));

describe('Mobile Components: Navigation, Pull-to-Refresh, Loading, Error & Offline Experience', () => {
  const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
  });

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine);
    }
  });

  it('renders MobileShell bottom tabs and navigates cleanly between student tabs', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/home']}>
          <Routes>
            <Route element={<MobileShell />}>
              <Route path="/home" element={<div data-testid="screen">Home Dashboard View</div>} />
              <Route path="/applications" element={<div data-testid="screen">Applications View</div>} />
              <Route path="/vault" element={<div data-testid="screen">Document Vault View</div>} />
              <Route path="/scholar-id" element={<div data-testid="screen">Scholar ID View</div>} />
              <Route path="/more" element={<div data-testid="screen">More Hub View</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByTestId('screen')).toHaveTextContent('Home Dashboard View');

    await user.click(screen.getByRole('button', { name: /Applications/i }));
    expect(screen.getByTestId('screen')).toHaveTextContent('Applications View');

    await user.click(screen.getByRole('button', { name: /Documents/i }));
    expect(screen.getByTestId('screen')).toHaveTextContent('Document Vault View');

    await user.click(screen.getByRole('button', { name: /Scholar ID/i }));
    expect(screen.getByTestId('screen')).toHaveTextContent('Scholar ID View');

    await user.click(screen.getByRole('button', { name: /More/i }));
    expect(screen.getByTestId('screen')).toHaveTextContent('More Hub View');
  });

  it('triggers PullToRefresh callback when pulled past threshold at top, and ignores when scrolled down', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Feed Content</div>
      </PullToRefresh>
    );

    const wrapper = container.firstElementChild as HTMLElement;

    // 1. Scrolled down (scrollY = 120) -> gesture must NOT trigger refresh
    Object.defineProperty(window, 'scrollY', { value: 120, writable: true, configurable: true });
    fireEvent.touchStart(wrapper, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 320 }] });
    fireEvent.touchEnd(wrapper);
    expect(onRefresh).not.toHaveBeenCalled();

    // 2. At top (scrollY = 0) and dragged past threshold (200px * 0.45 = 90 >= 68)
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    fireEvent.touchStart(wrapper, { touches: [{ clientY: 50 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 250 }] });
    expect(screen.getByText(/Release to refresh/i)).toBeInTheDocument();

    fireEvent.touchEnd(wrapper);
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  it('renders skeleton loading states, disabled loading buttons, error retry, and empty state', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();

    const { container } = render(
      <div>
        <MobileLoading label="Loading scholarships..." cards={2} />
        <MobileButton loading>Submitting</MobileButton>
        <MobileError message="Unable to load applications right now." onRetry={onRetry} />
        <MobileEmpty
          icon={<span>📄</span>}
          title="No documents yet"
          description="Upload your COR and grades to begin."
        />
      </div>
    );

    expect(screen.getByText('Loading scholarships...')).toBeInTheDocument();
    expect(container.querySelectorAll('.skeleton-shimmer').length).toBeGreaterThanOrEqual(6);

    const submitBtn = screen.getByRole('button', { name: /Submitting/i });
    expect(submitBtn).toBeDisabled();

    expect(screen.getByText('Unable to load applications right now.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    expect(screen.getByText('No documents yet')).toBeInTheDocument();
  });

  it('toggles OfflineBanner visibility across offline and online reconnect events', async () => {
    render(<OfflineBanner />);

    // Hidden while online
    expect(screen.queryByText(/Offline mode/i)).not.toBeInTheDocument();

    // Transition to offline
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(await screen.findByText(/Offline mode — showing cached info until reconnected/i)).toBeInTheDocument();

    // Transition back to online
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => {
      expect(screen.queryByText(/Offline mode/i)).not.toBeInTheDocument();
    });
  });

  it('opens AskGovServeAssistant morphing panel with honest planned-backend notice and closes cleanly', async () => {
    const user = userEvent.setup();
    render(
      <MotionConfig reducedMotion="always">
        <MemoryRouter initialEntries={['/home']}>
          <AskGovServeAssistant />
        </MemoryRouter>
      </MotionConfig>
    );

    const trigger = screen.getByRole('button', { name: /Open Ask GovServe Assistant/i });
    await user.click(trigger);

    expect(await screen.findByRole('dialog', { name: /Ask GovServe Assistant/i })).toBeInTheDocument();
    expect(screen.getByText(/AI Backend Pending Connection/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Message QCYDO Support Desk/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Close Ask GovServe/i }));
    expect(
      await screen.findByRole('button', { name: /Open Ask GovServe Assistant/i })
    ).toBeInTheDocument();
  });
});
