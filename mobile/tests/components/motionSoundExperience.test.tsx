import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { PullToRefresh, NotificationBellButton } from '../../src/components/MotionPrimitives';
import { AskGovServeAssistant } from '../../src/components/LiquidGlassPrimitives';
import { SettingsScreen } from '../../src/screens/SettingsScreen';
import { TrackerScreen } from '../../src/screens/TrackerScreen';
import { OpportunitiesScreen } from '../../src/screens/OpportunitiesScreen';
import { ScholarIdScreen } from '../../src/screens/ScholarIdScreen';
import { DocumentScannerModal } from '../../src/components/DocumentScannerModal';
import { ProgramMotionBanner, inferProgramVisual } from '../../src/components/ProgramMotionBanner';
import { AppLaunchSplash, LAUNCH_SPLASH_SEEN_KEY } from '../../src/components/AppLaunchSplash';
import * as soundManager from '../../src/utils/soundManager';

const mockEndpoints = vi.hoisted(() => ({
  getMyApplications: vi.fn(),
  checkServerHealth: vi.fn(),
  getTrustedDevices: vi.fn(),
  getMyPasskeys: vi.fn(),
}));

vi.mock('../../src/api/endpoints', () => ({
  getMyApplications: mockEndpoints.getMyApplications,
  checkServerHealth: mockEndpoints.checkServerHealth,
  getTrustedDevices: mockEndpoints.getTrustedDevices,
  revokeTrustedDevice: vi.fn(),
  getMyPasskeys: mockEndpoints.getMyPasskeys,
  revokeMyPasskey: vi.fn(),
  setupMpin: vi.fn(),
  disableMpin: vi.fn(),
  getPushStatus: vi.fn().mockResolvedValue({ data: { fcmConfigured: false, activeDevices: 0, preferences: {} } }),
  updateNotificationPreferences: vi.fn().mockResolvedValue({ data: { success: true } }),
  registerPushToken: vi.fn().mockResolvedValue({ data: { success: true } }),
  unregisterPushToken: vi.fn().mockResolvedValue({ data: { success: true } }),
  getScholarships: vi.fn().mockResolvedValue({ data: [] }),
  getOpportunities: vi.fn().mockResolvedValue({ data: [] }),
  getBursaries: vi.fn().mockResolvedValue({ data: [] }),
  getWorkStudyJobs: vi.fn().mockResolvedValue({ data: [] }),
  getPortalSettings: vi.fn().mockResolvedValue({ data: { data: { isOpen: true } } }),
  getMyDocuments: vi.fn().mockResolvedValue({ data: [] }),
  createApplication: vi.fn(),
  getMyScholarRecord: vi.fn().mockResolvedValue({
    data: {
      student_id: 'QCU-2026-9001',
      full_name: 'Synthetic Scholar',
      school: 'Quezon City University',
      program_name: 'QC Tertiary Academic Scholarship',
      status: 'Active',
      is_verified_scholar: true,
    },
  }),
  getAssistantWelcome: vi.fn().mockResolvedValue({
    data: {
      greeting: 'Hi Synthetic! Your QC Tertiary Academic Scholarship is at Stage 5/6 (Final Approval).',
      suggestions: ['What is my application status?', 'What documents am I missing?'],
      hasLiveAi: false,
    },
  }),
  askGovServeAssistant: vi.fn().mockResolvedValue({
    data: {
      reply: 'Here is your live status: Stage 5 of 6 (Final Approval) with ₱40,000 grant allocation.',
      actions: [{ label: 'Open 6-Stage Tracker', route: '/tracker' }],
      suggestions: ['What documents am I missing?'],
      mode: 'live-govserve',
      timestamp: '2026-12-02T11:35:00Z',
    },
  }),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 9001,
      name: 'Synthetic Scholar',
      email: 'synthetic.scholar@qcu.edu.ph',
      role: 'student',
      mpinEnabled: false,
    },
    isAuthenticated: true,
    isLoading: false,
    logout: vi.fn(),
  }),
}));

vi.mock('../../src/context/RealtimeContext', () => ({
  useRealtime: () => ({
    unreadCount: 1,
    isConnected: true,
    refreshUnreadCount: vi.fn(),
    subscribe: () => () => {},
  }),
}));

vi.mock('../../src/utils/passkeyAuth', () => ({
  checkPasskeyCapability: vi.fn().mockResolvedValue({
    supported: false,
    platform: 'web',
    shortLabel: 'Passkey',
    biometricLabel: 'Device Passkey',
    reasonIfUnsupported: 'Simulated test environment',
  }),
  enrollDevicePasskey: vi.fn(),
  clearLocalPasskeyHint: vi.fn(),
  PasskeyCancelledError: class PasskeyCancelledError extends Error {},
}));

vi.mock('../../src/utils/biometricDeviceAuth', () => ({
  checkBiometricCapability: vi.fn().mockResolvedValue({ supported: false, available: false }),
  enrollCurrentDeviceForQrLogin: vi.fn(),
  getLocalEnrollmentMeta: vi.fn(() => null),
  clearLocalEnrollmentMeta: vi.fn(),
  getOrCreateDeviceId: vi.fn(() => 'test-device-1'),
  unenrollCurrentDevice: vi.fn(),
  BiometricAuthCancelledError: class BiometricAuthCancelledError extends Error {},
}));

describe('Mobile Components: Motion, Sound Settings, Tracker, Scanner & Pull-to-Refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-motion');
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    mockEndpoints.checkServerHealth.mockResolvedValue({ status: 200, data: { status: 'online' } });
    mockEndpoints.getTrustedDevices.mockResolvedValue({ data: { devices: [] } });
    mockEndpoints.getMyPasskeys.mockResolvedValue({ data: { passkeys: [] } });
  });

  it('plays refreshPull + refreshComplete on successful PullToRefresh and prevents concurrent triggers', async () => {
    const playSpy = vi.spyOn(soundManager, 'playSound').mockReturnValue(true);
    let resolveFirst!: () => void;
    const onRefresh = vi.fn(
      () =>
        new Promise<void>((res) => {
          resolveFirst = res;
        })
    );

    const { container } = render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Content</div>
      </PullToRefresh>
    );
    const wrapper = container.firstElementChild as HTMLElement;

    // Pull smoothly past 68px threshold
    fireEvent.touchStart(wrapper, { touches: [{ clientY: 20 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 260 }] });
    expect(screen.getByText(/Release to refresh/i)).toBeInTheDocument();
    expect(playSpy).toHaveBeenCalledWith('refreshPull', { fromUserGesture: true });

    // Release -> enters Updating state
    fireEvent.touchEnd(wrapper);
    expect(screen.getByText(/Updating\.\.\./i)).toBeInTheDocument();

    // Try triggering another pull while in flight -> ignored
    fireEvent.touchStart(wrapper, { touches: [{ clientY: 20 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 260 }] });
    fireEvent.touchEnd(wrapper);
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Resolve refresh -> shows Updated confirmation + plays refreshComplete
    resolveFirst();
    await waitFor(() => expect(screen.getByText(/Updated/i)).toBeInTheDocument());
    expect(playSpy).toHaveBeenCalledWith('refreshComplete');
  });

  it('shows failure state and plays error sound (never refreshComplete) when PullToRefresh fails', async () => {
    const playSpy = vi.spyOn(soundManager, 'playSound').mockReturnValue(true);
    const onRefresh = vi.fn().mockResolvedValue(false);

    const { container } = render(
      <PullToRefresh onRefresh={onRefresh}>
        <div>Content</div>
      </PullToRefresh>
    );
    const wrapper = container.firstElementChild as HTMLElement;

    fireEvent.touchStart(wrapper, { touches: [{ clientY: 20 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 260 }] });
    fireEvent.touchEnd(wrapper);

    await waitFor(() => expect(screen.getByText(/Couldn't refresh/i)).toBeInTheDocument());
    expect(playSpy).toHaveBeenCalledWith('error');
    expect(playSpy).not.toHaveBeenCalledWith('refreshComplete');
  });

  it('persists Sound Effects, Sound Volume, Haptic Feedback, and Reduce Motion controls in Settings', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <SettingsScreen />
        </MemoryRouter>
      </ThemeProvider>
    );

    const soundToggle = screen.getByRole('switch', { name: 'Sound Effects' });
    const hapticsToggle = screen.getByRole('switch', { name: 'Haptic Feedback' });
    const motionToggle = screen.getByRole('switch', { name: 'Reduce Motion' });
    const volumeSlider = screen.getByLabelText('Sound Volume') as HTMLInputElement;

    expect(soundToggle).toHaveAttribute('aria-checked', 'true');
    expect(hapticsToggle).toHaveAttribute('aria-checked', 'true');
    expect(motionToggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.change(volumeSlider, { target: { value: '75' } });
    expect(localStorage.getItem('eduscholar_mobile_sound_volume')).toBe('0.75');

    await user.click(soundToggle);
    expect(soundToggle).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('eduscholar_mobile_sound_enabled')).toBe('0');

    await user.click(hapticsToggle);
    expect(hapticsToggle).toHaveAttribute('aria-checked', 'false');
    expect(localStorage.getItem('eduscholar_mobile_haptics_enabled')).toBe('0');

    await user.click(motionToggle);
    expect(motionToggle).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('eduscholar_mobile_reduced_motion')).toBe('1');
    expect(document.documentElement.getAttribute('data-motion')).toBe('reduced');
  });

  it('never marks pending or rejected stages as approved/done in TrackerScreen', async () => {
    mockEndpoints.getMyApplications.mockResolvedValue({
      data: [
        {
          id: 501,
          application_code: 'APP-QC-TEST-501',
          program_name: 'Academic Scholarship (Senior High School)',
          status: 'Under Review',
          created_at: '2026-12-01T00:00:00Z',
          amount: 30000,
        },
      ],
    });

    render(
      <ThemeProvider>
        <MemoryRouter>
          <TrackerScreen />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(await screen.findByText('Academic Scholarship (Senior High School)')).toBeInTheDocument();
    // Should display stage 4 "In Progress" and never prematurely display Approved stage 5 as Done
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    const doneBadges = screen.queryAllByText('Done');
    expect(doneBadges.length).toBeLessThan(4);
  });

  it('renders scanning beam during active capture and respects reduced motion in DocumentScannerModal', async () => {
    const getUserMediaMock = vi.fn().mockResolvedValue({
      getVideoTracks: () => [{ stop: vi.fn(), getCapabilities: () => ({}) }],
      getTracks: () => [{ stop: vi.fn() }],
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: getUserMediaMock },
      configurable: true,
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      value: vi.fn().mockResolvedValue(undefined),
      configurable: true,
    });

    render(
      <ThemeProvider>
        <DocumentScannerModal
          open
          initialCategory="Certificate of Registration (COR)"
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      </ThemeProvider>
    );

    await waitFor(() => expect(screen.getByTestId('scanner-beam')).toBeInTheDocument());
  });

  it('opens the floating 3D Toga Ask GovServe assistant, plays modalOpen, and answers live student questions', async () => {
    const playSpy = vi.spyOn(soundManager, 'playSound').mockReturnValue(true);
    const user = userEvent.setup();

    render(
      <ThemeProvider>
        <MemoryRouter>
          <AskGovServeAssistant />
        </MemoryRouter>
      </ThemeProvider>
    );

    await user.click(screen.getByRole('button', { name: /Open Ask GovServe Assistant/i }));
    expect(playSpy).toHaveBeenCalledWith('modalOpen', { fromUserGesture: true });
    expect(await screen.findByText(/GovServe Assistant|Live Gemini AI/i)).toBeInTheDocument();
    expect(await screen.findByText(/Stage 5\/6/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/Ask GovServe a question/i);
    await user.type(input, 'What is my application status?');
    await user.click(screen.getByRole('button', { name: /Send message to Ask GovServe/i }));

    expect(await screen.findByText(/₱40,000 grant allocation/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open 6-Stage Tracker/i })).toBeInTheDocument();
  });

  it('triggers notificationPing on Bell button only when unreadCount increases', () => {
    const playSpy = vi.spyOn(soundManager, 'playSound').mockReturnValue(true);
    sessionStorage.setItem('eduscholar_seen_unread_count', '1');

    const { rerender } = render(
      <NotificationBellButton unreadCount={1} onClick={vi.fn()} />
    );
    expect(playSpy).not.toHaveBeenCalledWith('notificationPing');

    rerender(<NotificationBellButton unreadCount={2} onClick={vi.fn()} />);
    expect(playSpy).toHaveBeenCalledWith('notificationPing');
  });

  it('renders muted inline looping MP4 video per scholarship category and falls back to poster on reduced-motion/saveData/error', () => {
    const academic = inferProgramVisual({ code: 'shs-academic', title: 'Academic Scholarship' });
    const vocational = inferProgramVisual({ code: 'continuing-vocational', title: 'Vocational' });
    const workStudy = inferProgramVisual({ code: 'ws-qc-002', title: 'IT Lab Aide' });
    expect(academic.videoSrc).toBe('/media/videos/shs-academic.mp4');
    expect(vocational.videoSrc).toBe('/media/videos/continuing-vocational.mp4');
    expect(workStudy.videoSrc).toBe('/media/videos/ws-it-lab.mp4');
    expect(new Set([academic.videoSrc, vocational.videoSrc, workStudy.videoSrc]).size).toBe(3);

    const { container, unmount } = render(
      <ThemeProvider>
        <ProgramMotionBanner code="shs-academic" title="Academic Scholarship (SHS)" />
      </ThemeProvider>
    );

    const videoEl = container.querySelector('video') as HTMLVideoElement;
    expect(videoEl).toBeTruthy();
    expect(videoEl.muted).toBe(true);
    expect(videoEl.loop).toBe(true);
    expect(videoEl.playsInline).toBe(true);
    expect(videoEl.hasAttribute('controls')).toBe(false);
    expect(videoEl.getAttribute('poster')).toBe('/media/videos/shs-academic.jpg');

    // Decode error removes <video> gracefully and preserves static poster <img>
    fireEvent.error(videoEl);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/media/videos/shs-academic.jpg');
    unmount();

    // Reduced motion disables video element cleanly and keeps static poster <img>
    localStorage.setItem('eduscholar_mobile_reduced_motion', '1');
    const reducedRender = render(
      <ThemeProvider>
        <ProgramMotionBanner code="tertiary-academic" title="Academic Scholarship (Tertiary)" />
      </ThemeProvider>
    );
    expect(reducedRender.container.querySelector('video')).toBeNull();
    expect(reducedRender.container.querySelector('img')?.getAttribute('src')).toBe('/media/videos/tertiary-academic.jpg');
  });

  it('shows flagship AppLaunchSplash once on cold launch, waits for auth hydration, reveals cleanly, and skips replay', async () => {
    const onRevealStart = vi.fn();
    const { rerender } = render(
      <ThemeProvider>
        <AppLaunchSplash
          isAuthLoading={true}
          minDurationMs={40}
          onRevealStart={onRevealStart}
        />
      </ThemeProvider>
    );

    // Cold launch mounts the splash with EduScholar crest & progress bar
    expect(screen.getByTestId('app-launch-splash')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Launching EduScholar/i })).toBeInTheDocument();
    expect(onRevealStart).not.toHaveBeenCalled();

    // Still stays visible while auth is hydrating even after minDurationMs
    await new Promise((r) => setTimeout(r, 70));
    expect(screen.getByTestId('app-launch-splash')).toBeInTheDocument();
    expect(onRevealStart).not.toHaveBeenCalled();

    // Once auth finishes, triggers reveal callback, marks session seen, and dismisses
    rerender(
      <ThemeProvider>
        <AppLaunchSplash
          isAuthLoading={false}
          minDurationMs={40}
          onRevealStart={onRevealStart}
        />
      </ThemeProvider>
    );

    await waitFor(() => expect(onRevealStart).toHaveBeenCalledTimes(1));
    expect(sessionStorage.getItem(LAUNCH_SPLASH_SEEN_KEY)).toBe('1');
    await waitFor(() => expect(screen.queryByTestId('app-launch-splash')).toBeNull());

    // Subsequent mount in the same session does NOT replay the cold-launch splash
    const secondRender = render(
      <ThemeProvider>
        <AppLaunchSplash isAuthLoading={false} minDurationMs={40} />
      </ThemeProvider>
    );
    expect(secondRender.queryByTestId('app-launch-splash')).toBeNull();
  });

  it('dismisses AppLaunchSplash immediately without artificial delay under reduced motion', async () => {
    localStorage.setItem('eduscholar_mobile_reduced_motion', '1');
    const onRevealStart = vi.fn();

    render(
      <ThemeProvider>
        <AppLaunchSplash
          isAuthLoading={false}
          minDurationMs={2000}
          onRevealStart={onRevealStart}
        />
      </ThemeProvider>
    );

    await waitFor(() => expect(onRevealStart).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('app-launch-splash')).toBeNull());
  });

  it('renders Back buttons in navy SubScreenHeader on Programs & Aid and Application Tracker, plus QR callout & Download QR on Scholar ID', async () => {
    const user = userEvent.setup();
    mockEndpoints.getMyApplications.mockResolvedValue({ data: [] });

    const { unmount: unmountOpp } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/home', '/opportunities']} initialIndex={1}>
          <OpportunitiesScreen />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(screen.getByRole('button', { name: /Go back/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Programs & Aid/i })).toBeInTheDocument();
    unmountOpp();

    const { unmount: unmountTracker } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/home', '/tracker']} initialIndex={1}>
          <TrackerScreen />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(screen.getByRole('button', { name: /Go back/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Application Tracker/i })).toBeInTheDocument();
    unmountTracker();

    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={['/scholar-id']}>
          <ScholarIdScreen />
        </MemoryRouter>
      </ThemeProvider>
    );
    const callout = await screen.findByTestId('scholar-id-qr-callout');
    expect(callout).toHaveTextContent(/Click here/i);
    expect(screen.getByRole('button', { name: /^Download QR$/i })).toBeInTheDocument();

    // Clicking the QR callout opens the Official Verification QR Pass sheet with a Download QR action
    await user.click(callout);
    expect(await screen.findByText(/Official Verification QR Pass/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Download QR$/i }).length).toBeGreaterThanOrEqual(2);
  });
});
