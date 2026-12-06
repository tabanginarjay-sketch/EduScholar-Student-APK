import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X,
  ArrowUpRight,
  Send,
  RotateCcw,
  Sparkles,
  ChevronRight,
  MessageSquare,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  getAssistantWelcome,
  askGovServeAssistant,
  type AssistantActionLink,
} from '../api/endpoints';
import { tapHaptic, hapticSelection } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { EASE_SMOOTH, SPRING_GENTLE, DURATION } from './MotionPrimitives';
import { SPRING_ASSISTANT } from '../utils/motion';
import { TogaOrb3D, TogaHat3DIcon } from './TogaMascot3D';

/**
 * Translucent GovServe Blue Liquid Glass Card with subtle specular top edge,
 * blue ambient reflection, and interactive refraction sweep.
 */
export const LiquidGlassCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  variant?: 'surface' | 'hero' | 'urgent';
  onClick?: () => void;
  role?: string;
  ariaLabel?: string;
}> = ({
  children,
  className = '',
  variant = 'surface',
  onClick,
  role,
  ariaLabel,
}) => {
  const prefersReduced = useReducedMotion();
  const baseClass =
    variant === 'hero'
      ? 'glass-hero-card'
      : variant === 'urgent'
      ? 'bg-gradient-to-br from-amber-50/90 via-white/82 to-blue-50/70 dark:from-amber-950/40 dark:via-[#0E1E3C]/82 dark:to-[#0A1730]/86 border border-amber-300/80 dark:border-amber-700/60 shadow-[0_14px_32px_-12px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(255,255,255,0.65)]'
      : 'glass-surface';

  if (onClick) {
    return (
      <motion.div
        whileTap={prefersReduced ? undefined : { scale: 0.985 }}
        transition={SPRING_GENTLE}
        role={role || 'button'}
        aria-label={ariaLabel}
        tabIndex={0}
        onClick={() => {
          tapHaptic();
          playSound('buttonPress', { fromUserGesture: true });
          onClick();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            tapHaptic();
            playSound('buttonPress', { fromUserGesture: true });
            onClick();
          }
        }}
        className={`rounded-[24px] glass-sheen cursor-pointer transition-[border-color,box-shadow] duration-200 hover:border-blue-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${baseClass} ${className}`}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <div
      aria-label={ariaLabel}
      className={`rounded-[24px] ${baseClass} ${className}`}
    >
      {children}
    </div>
  );
};

/**
 * Compact Frosted Liquid Glass Status / Context Pill
 */
export const LiquidGlassPill: React.FC<{
  children: React.ReactNode;
  tone?: 'blue' | 'gold' | 'emerald' | 'neutral';
  className?: string;
}> = ({ children, tone = 'blue', className = '' }) => {
  const tones = {
    blue: 'bg-blue-500/12 dark:bg-blue-400/15 border-blue-400/35 text-[#1D4ED8] dark:text-blue-200',
    gold: 'bg-amber-400/16 dark:bg-amber-400/15 border-amber-400/40 text-amber-800 dark:text-amber-200',
    emerald: 'bg-emerald-500/14 dark:bg-emerald-400/15 border-emerald-400/35 text-emerald-800 dark:text-emerald-200',
    neutral: 'bg-white/60 dark:bg-white/10 border-blue-200/50 dark:border-blue-300/20 text-foreground',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10.5px] font-bold tracking-tight ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

/**
 * Interactive Quick-Service Liquid Glass Shortcut Tile
 */
export const LiquidServiceTile: React.FC<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  badge?: string | number;
  highlight?: boolean;
}> = ({ label, icon: Icon, onClick, badge, highlight = false }) => {
  const prefersReduced = useReducedMotion();

  return (
    <motion.button
      type="button"
      whileTap={prefersReduced ? undefined : { scale: 0.93 }}
      transition={SPRING_GENTLE}
      onClick={() => {
        tapHaptic();
        playSound('buttonPress', { fromUserGesture: true });
        onClick();
      }}
      className="group relative flex flex-col items-center gap-1.5 w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-2xl py-0.5"
    >
      <div className="relative w-full">
        <div
          className={`h-[56px] w-full rounded-[20px] glass-tile glass-sheen flex items-center justify-center transition-all duration-200 group-hover:border-blue-400/70 ${
            highlight
              ? 'ring-1 ring-[#1D4ED8]/35 dark:ring-blue-400/40'
              : ''
          }`}
        >
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
              highlight
                ? 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(29,78,216,0.5)]'
                : 'bg-blue-500/12 dark:bg-blue-400/18 text-[#1D4ED8] dark:text-sky-300 border border-blue-300/35 dark:border-blue-400/25'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </div>
        </div>

        {badge !== undefined && badge !== 0 && badge !== '' && (
          <span className="absolute -top-1.5 -right-1 z-10 min-w-[19px] h-[19px] px-1 rounded-full bg-[#1D4ED8] text-white text-[9.5px] font-extrabold flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-[#0A162E] tabular-nums pointer-events-none">
            {badge}
          </span>
        )}
      </div>

      <span className="text-[10.5px] font-bold text-foreground/95 leading-tight text-center tracking-tight line-clamp-1 px-0.5">
        {label}
      </span>
    </motion.button>
  );
};

const TOGA_POS_STORAGE_KEY = 'eduscholar_toga_orb_pos_v1';
const ORB_W = 62;
const ORB_H = 68;
const EDGE_MARGIN = 10;

interface SavedOrbPos {
  side: 'left' | 'right';
  yRatio: number;
}

function loadSavedOrbPos(): SavedOrbPos {
  try {
    const raw = localStorage.getItem(TOGA_POS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        (parsed?.side === 'left' || parsed?.side === 'right') &&
        typeof parsed?.yRatio === 'number' &&
        Number.isFinite(parsed.yRatio)
      ) {
        return {
          side: parsed.side,
          yRatio: Math.min(0.98, Math.max(0.06, parsed.yRatio)),
        };
      }
    }
  } catch {}
  return { side: 'right', yRatio: 0.96 };
}

function saveOrbPos(pos: SavedOrbPos): void {
  try {
    localStorage.setItem(TOGA_POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {}
}

interface ChatBubbleItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: AssistantActionLink[];
  suggestions?: string[];
  mode?: string;
}

/**
 * Safely renders lightweight **bold** emphasis and line breaks without innerHTML.
 */
function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, i) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return (
              <strong key={i} className="font-extrabold text-foreground">
                {tok.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={i}>{tok}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

function getContainerMetrics(portalEl: HTMLElement | null): {
  width: number;
  height: number;
  rectLeft: number;
  rectTop: number;
  scaleX: number;
  scaleY: number;
  safeTop: number;
  safeBottom: number;
} {
  if (typeof window === 'undefined') {
    return {
      width: 390,
      height: 844,
      rectLeft: 0,
      rectTop: 0,
      scaleX: 1,
      scaleY: 1,
      safeTop: 0,
      safeBottom: 0,
    };
  }
  const isViewportRoot = portalEl && portalEl.id === 'mobile-viewport-root' && portalEl.offsetHeight > 200;
  if (isViewportRoot && window.innerWidth >= 1024) {
    const rect = portalEl.getBoundingClientRect();
    const w = portalEl.offsetWidth || 390;
    const h = portalEl.offsetHeight || 844;
    return {
      width: w,
      height: h,
      rectLeft: rect.left,
      rectTop: rect.top,
      scaleX: rect.width / w || 1,
      scaleY: rect.height / h || 1,
      safeTop: 42,
      safeBottom: 18,
    };
  }
  return {
    width: window.innerWidth || 390,
    height: window.innerHeight || 844,
    rectLeft: 0,
    rectTop: 0,
    scaleX: 1,
    scaleY: 1,
    safeTop: 12,
    safeBottom: 12,
  };
}

/**
 * Floating 3D Animated Toga Hat "Ask GovServe" Live Student Assistant.
 *
 * - Floats across ALL authenticated mobile pages.
 * - Freely draggable anywhere on screen with live 3D velocity tilt & magnetic edge snap
 *   (remembers left/right edge and height across page changes & reloads).
 * - Connects live to `/api/assistant/welcome` & `/api/assistant/ask` backed by the
 *   student's real PostgreSQL scholarship records (and Gemini when configured).
 */
export const AskGovServeAssistant: React.FC<{
  navContracted?: boolean;
  isTabRoute?: boolean;
}> = ({ navContracted = false, isTabRoute = true }) => {
  const { user } = useAuth();
  const osReduced = useReducedMotion();
  const appReduced =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-motion') === 'reduced';
  const prefersReduced = Boolean(osReduced || appReduced);
  const navigate = useNavigate();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(() =>
    typeof document !== 'undefined' ? document.getElementById('mobile-viewport-root') : null
  );

  // Draggable 3D orb coordinates & edge-snap state
  const [savedPos, setSavedPos] = useState<SavedOrbPos>(() => loadSavedOrbPos());
  const [xy, setXy] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragTilt, setDragTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [showPeekLabel, setShowPeekLabel] = useState(true);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    lastClientX: number;
    lastClientY: number;
    moved: boolean;
  } | null>(null);
  const justDraggedUntilRef = useRef<number>(0);
  const lastOpenedAtRef = useRef<number>(0);

  // Live conversational chat state
  const firstName = (user?.name || 'Scholar').split(' ')[0];
  const [messages, setMessages] = useState<ChatBubbleItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [welcomeLoaded, setWelcomeLoaded] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    setPortalTarget(document.getElementById('mobile-viewport-root') || document.body);
  }, []);

  // Recompute clamped (x, y) from saved (side, yRatio) whenever viewport or tab bar state changes
  const computeSnappedCoords = useCallback(
    (pos: SavedOrbPos) => {
      const m = getContainerMetrics(portalTarget);
      const minY = m.safeTop + 56;
      const bottomClearance = isTabRoute ? (navContracted ? 82 : 98) : 24;
      const maxY = Math.max(minY + 20, m.height - m.safeBottom - bottomClearance - ORB_H);
      const x = pos.side === 'left' ? EDGE_MARGIN : Math.max(EDGE_MARGIN, m.width - ORB_W - EDGE_MARGIN);
      const y = Math.round(minY + pos.yRatio * (maxY - minY));
      return { x, y, minY, maxY, width: m.width };
    },
    [portalTarget, isTabRoute, navContracted]
  );

  const [hasLiveGeminiAi, setHasLiveGeminiAi] = useState(false);

  const getContextualSuggestions = useCallback((pathname: string): string[] => {
    const p = pathname.toLowerCase();
    if (p.startsWith('/vault')) {
      return [
        'What documents am I missing?',
        'Why was my document rejected?',
        'How do I scan a clear PDF?',
        'What is my application status?',
      ];
    }
    if (p.startsWith('/applications') || p.startsWith('/tracker')) {
      return [
        'What is my application status?',
        'When is my grant payout or renewal?',
        'What documents am I missing?',
        'How do I contact QCYDO?',
      ];
    }
    if (p.startsWith('/opportunities')) {
      return [
        'What scholarships can I apply for?',
        'What documents am I missing?',
        'How do I apply for bursaries?',
        'What is my application status?',
      ];
    }
    if (p.startsWith('/scholar-id')) {
      return [
        'How do I download my Scholar ID QR?',
        'Is my Scholar ID verified?',
        'What is my application status?',
        'How do I update my profile photo?',
      ];
    }
    if (p.startsWith('/renewal')) {
      return [
        'What do I need for scholarship renewal?',
        'What documents am I missing?',
        'What is my application status?',
      ];
    }
    return [
      'What is my application status?',
      'What documents am I missing?',
      'How do I download my Scholar ID QR?',
      'What scholarships can I apply for?',
    ];
  }, []);

  useEffect(() => {
    if (dragging) return;
    const syncPos = () => {
      const next = computeSnappedCoords(savedPos);
      setXy({ x: next.x, y: next.y });
    };
    syncPos();
    window.addEventListener('resize', syncPos);
    return () => window.removeEventListener('resize', syncPos);
  }, [savedPos, dragging, computeSnappedCoords]);

  // Brief friendly peek pill on first render so students recognize the floating 3D Toga Orb
  useEffect(() => {
    const timer = window.setTimeout(() => setShowPeekLabel(false), 3800);
    return () => window.clearTimeout(timer);
  }, []);

  // Load personalized live welcome greeting & screen-contextual suggestions on open
  useEffect(() => {
    if (!open || welcomeLoaded) return;
    setWelcomeLoaded(true);

    const routeSuggestions = getContextualSuggestions(location.pathname);
    const fallbackMsg: ChatBubbleItem = {
      id: 'welcome-init',
      role: 'assistant',
      content: `Hi **${firstName}**! I'm your **Ask GovServe** student assistant. Ask me about your scholarship status, missing vault documents, Scholar ID QR download, grant payouts, or renewal — in English or Taglish!`,
      suggestions: routeSuggestions,
    };
    setMessages([fallbackMsg]);

    getAssistantWelcome(location.pathname)
      .then((res) => {
        const d = res.data;
        const liveAi = Boolean(d?.hasLiveAi);
        setHasLiveGeminiAi(liveAi);
        if (d?.greeting) {
          setMessages([
            {
              id: 'welcome-live',
              role: 'assistant',
              content: d.greeting,
              suggestions:
                Array.isArray(d.suggestions) && d.suggestions.length > 0
                  ? d.suggestions
                  : routeSuggestions,
              mode: liveAi ? 'gemini-live' : 'live-govserve',
            },
          ]);
        }
      })
      .catch(() => {
        setHasLiveGeminiAi(false);
        // Keep clean fallback welcome when offline
      });
  }, [open, welcomeLoaded, firstName, location.pathname, getContextualSuggestions]);

  // Auto-scroll chat log when new messages arrive
  useEffect(() => {
    if (!open) return;
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, thinking, open]);

  const handleOpenDrawer = () => {
    const now = Date.now();
    if (now - lastOpenedAtRef.current < 220) return;
    lastOpenedAtRef.current = now;
    tapHaptic();
    playSound('modalOpen', { fromUserGesture: true });
    setShowPeekLabel(false);
    setOpen(true);
  };

  const handleNavigate = (to: string) => {
    tapHaptic();
    playSound('buttonPress', { fromUserGesture: true });
    setOpen(false);
    navigate(to);
  };

  const handleSendQuestion = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || thinking) return;

    tapHaptic();
    playSound('buttonPress', { fromUserGesture: true });
    setInputText('');

    const userMsg: ChatBubbleItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextHistory = [...messages, userMsg]
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setThinking(true);

    try {
      const res = await askGovServeAssistant({
        message: text,
        history: nextHistory,
        currentRoute: location.pathname,
      });
      const data = res.data;
      if (data?.mode === 'gemini-live') {
        setHasLiveGeminiAi(true);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data?.reply || 'I checked your GovServe portal — try one of the quick links below.',
          actions: Array.isArray(data?.actions) ? data.actions : [],
          suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
          mode: data?.mode || 'live-govserve',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            "I couldn't reach the GovServe server right now. Check your connection or jump directly to your student tools below.",
          actions: [
            { label: 'Application Tracker', route: '/tracker' },
            { label: 'Document Vault', route: '/vault' },
            { label: 'QCYDO Help Desk', route: '/messages' },
          ],
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const handleResetChat = () => {
    tapHaptic();
    setWelcomeLoaded(false);
    setMessages([]);
  };

  // Pointer drag handlers (works seamlessly with touch on phones + scaled mouse on desktop demo)
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const current = xy || computeSnappedCoords(savedPos);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: current.x,
      startY: current.y,
      currentX: current.x,
      currentY: current.y,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const m = getContainerMetrics(portalTarget);
    const totalDx = (e.clientX - drag.startClientX) / m.scaleX;
    const totalDy = (e.clientY - drag.startClientY) / m.scaleY;

    if (!drag.moved && Math.hypot(totalDx, totalDy) >= 8) {
      drag.moved = true;
      setDragging(true);
      setShowPeekLabel(false);
      hapticSelection();
    }

    if (!drag.moved) return;

    const minX = EDGE_MARGIN;
    const maxX = Math.max(minX, m.width - ORB_W - EDGE_MARGIN);
    const minY = m.safeTop + 44;
    const maxY = Math.max(minY, m.height - m.safeBottom - ORB_H - 12);

    const nextX = Math.min(maxX, Math.max(minX, drag.startX + totalDx));
    const nextY = Math.min(maxY, Math.max(minY, drag.startY + totalDy));
    drag.currentX = nextX;
    drag.currentY = nextY;

    // Dynamic 3D banking tilt proportional to pointer velocity
    const vx = (e.clientX - drag.lastClientX) / m.scaleX;
    const vy = (e.clientY - drag.lastClientY) / m.scaleY;
    drag.lastClientX = e.clientX;
    drag.lastClientY = e.clientY;

    setXy({ x: nextX, y: nextY });
    if (!prefersReduced) {
      setDragTilt({
        ry: Math.max(-24, Math.min(24, vx * 1.8)),
        rx: Math.max(-20, Math.min(20, -vy * 1.8)),
      });
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    setDragTilt({ rx: 0, ry: 0 });

    if (!drag.moved) {
      handleOpenDrawer();
      return;
    }

    justDraggedUntilRef.current = Date.now() + 260;
    setDragging(false);
    const m = getContainerMetrics(portalTarget);
    const centerX = drag.currentX + ORB_W / 2;
    const side: 'left' | 'right' = centerX < m.width / 2 ? 'left' : 'right';

    const minY = m.safeTop + 56;
    const bottomClearance = isTabRoute ? (navContracted ? 76 : 94) : 22;
    const maxY = Math.max(minY + 20, m.height - m.safeBottom - bottomClearance - ORB_H);
    const clampedY = Math.min(maxY, Math.max(minY, drag.currentY));
    const yRatio = Math.min(1, Math.max(0, (clampedY - minY) / Math.max(1, maxY - minY)));

    const nextSaved: SavedOrbPos = { side, yRatio };
    setSavedPos(nextSaved);
    saveOrbPos(nextSaved);
    const snapped = computeSnappedCoords(nextSaved);
    setXy({ x: snapped.x, y: snapped.y });
    tapHaptic();
  };

  const coords = xy || computeSnappedCoords(savedPos);
  const isLeftSide = savedPos.side === 'left';

  const floatingOrbNode = (
    <AnimatePresence>
      {!open && (
        <motion.div
          key="ask-govserve-floating-orb"
          data-testid="ask-govserve-orb-wrapper"
          initial={prefersReduced ? false : { opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
          transition={prefersReduced ? { duration: 0 } : SPRING_GENTLE}
          style={{
            left: `${coords.x}px`,
            top: `${coords.y}px`,
            transition: dragging
              ? 'none'
              : prefersReduced
              ? 'none'
              : 'left 360ms cubic-bezier(0.22, 1, 0.36, 1), top 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="fixed z-[90] pointer-events-none select-none"
        >
          <div className="relative flex items-center">
            {/* Optional Floating Peek Tooltip pointing inward from whichever edge the orb sits on */}
            <AnimatePresence>
              {showPeekLabel && !dragging && (
                <motion.span
                  initial={prefersReduced ? false : { opacity: 0, x: isLeftSide ? -8 : 8, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.24, ease: EASE_SMOOTH }}
                  className={`pointer-events-none absolute top-3.5 whitespace-nowrap px-2.5 py-1 rounded-full glass-pill-blue text-white font-heading font-extrabold text-[10.5px] tracking-tight shadow-lg ${
                    isLeftSide ? 'left-[66px]' : 'right-[66px]'
                  }`}
                >
                  Ask GovServe ✨
                </motion.span>
              )}
            </AnimatePresence>

            <button
              type="button"
              data-testid="ask-govserve-orb"
              aria-label="Open Ask GovServe Assistant"
              title="Tap to Ask GovServe • Drag anywhere"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishPointer}
              onPointerCancel={finishPointer}
              onClick={() => {
                if (Date.now() < justDraggedUntilRef.current) return;
                handleOpenDrawer();
              }}
              style={{ touchAction: 'none' }}
              className={`pointer-events-auto relative p-0 bg-transparent border-0 outline-none focus-visible:ring-2 focus-visible:ring-sky-300 rounded-full transition-transform duration-150 active:scale-95 ${
                dragging ? 'cursor-grabbing' : 'cursor-grab active:cursor-grabbing'
              }`}
            >
              {/* Gentle blue ambient light halo behind the floating button */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2.5 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.34)_0%,rgba(29,78,216,0.14)_52%,transparent_74%)]"
              />
              <TogaOrb3D
                animate={!prefersReduced}
                dragging={dragging}
                tiltX={dragTilt.rx}
                tiltY={dragTilt.ry}
              />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const activeSuggestions =
    !thinking && lastAssistantMsg?.suggestions?.length
      ? lastAssistantMsg.suggestions
      : [];

  const panelOrigin = `${isLeftSide ? 'left' : 'right'} ${
    savedPos.yRatio > 0.55 ? 'bottom' : savedPos.yRatio < 0.3 ? 'top' : 'center'
  }`;

  const chatSheetNode = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0 : DURATION.modalClose, ease: EASE_SMOOTH }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[125] flex items-end justify-center bg-[#06122A]/55 backdrop-blur-[4px] px-2.5 pb-[calc(14px+var(--app-safe-bottom))] pt-[calc(var(--app-safe-top)+12px)]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Ask GovServe Assistant"
            data-testid="ask-govserve-dialog"
            style={{ transformOrigin: panelOrigin }}
            initial={
              prefersReduced
                ? false
                : { opacity: 0, scale: 0.8, y: 24, x: isLeftSide ? -18 : 18 }
            }
            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    scale: 0.86,
                    y: 18,
                    x: isLeftSide ? -12 : 12,
                    transition: { duration: DURATION.modalClose, ease: EASE_SMOOTH },
                  }
            }
            transition={prefersReduced ? { duration: 0 } : SPRING_ASSISTANT}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[412px] max-h-[calc(100dvh-var(--app-safe-top)-var(--app-safe-bottom)-28px)] flex flex-col rounded-[28px] glass-hero-card ring-1 ring-sky-400/40 shadow-[0_18px_42px_-12px_rgba(29,78,216,0.42),0_0_24px_-8px_rgba(56,189,248,0.32)] overflow-hidden"
          >
            {/* Luminous Royal-to-Gold Hairline Accent + Soft Blue Header Light Bloom */}
            <div className="h-[3px] w-full bg-gradient-to-r from-[#1D4ED8] via-[#38BDF8] to-[#F59E0B] shrink-0" />

            {/* Assistant Header */}
            <div className="relative px-4 py-3 border-b border-blue-200/45 dark:border-blue-400/15 flex items-center justify-between gap-2 shrink-0 bg-[radial-gradient(ellipse_at_top_left,rgba(56,189,248,0.14)_0%,transparent_64%)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <TogaOrb3D size="sm" animate={false} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-heading font-extrabold text-[15px] text-foreground leading-none">
                      Ask GovServe
                    </h3>
                    <LiquidGlassPill
                      tone={hasLiveGeminiAi ? 'emerald' : 'blue'}
                      className="!py-0.5 !px-2 !text-[9.5px]"
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          hasLiveGeminiAi ? 'bg-emerald-500' : 'bg-[#2563EB] dark:bg-sky-300'
                        }`}
                      />
                      <span>{hasLiveGeminiAi ? 'Live Gemini AI' : 'GovServe Assistant'}</span>
                    </LiquidGlassPill>
                  </div>
                  <p className="text-[10.5px] text-muted mt-1 truncate">
                    Connected to your live QCYDO records • EN / Taglish
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {messages.length > 1 && (
                  <button
                    type="button"
                    aria-label="Reset conversation"
                    title="New conversation"
                    onClick={handleResetChat}
                    className="h-8 w-8 rounded-full bg-blue-500/10 dark:bg-white/10 border border-blue-300/30 text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close Ask GovServe"
                  onClick={() => setOpen(false)}
                  className="h-8 w-8 rounded-full bg-blue-500/10 dark:bg-white/10 border border-blue-300/30 text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Live Chat Stream */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto no-scrollbar px-3.5 py-3 space-y-3 min-h-[220px]"
            >
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col gap-1.5 ${
                    m.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-[20px] px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white rounded-br-md shadow-[0_8px_20px_-8px_rgba(29,78,216,0.6)] font-medium'
                        : 'glass-tile text-foreground/95 rounded-bl-md'
                    }`}
                  >
                    {m.role === 'assistant' ? (
                      <div className="flex items-start gap-2">
                        <span className="h-5 w-5 rounded-full bg-blue-600/12 dark:bg-blue-400/20 flex items-center justify-center shrink-0 mt-0.5">
                          <TogaHat3DIcon className="h-4 w-4" animate={false} />
                        </span>
                        <div className="min-w-0 flex-1">{renderFormattedText(m.content)}</div>
                      </div>
                    ) : (
                      m.content
                    )}
                  </div>

                  {/* Actionable Deep-Link Chips returned by Live Assistant */}
                  {m.role === 'assistant' && m.actions && m.actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-1 max-w-[92%]">
                      {m.actions.map((act) => (
                        <button
                          key={`${m.id}-${act.route}-${act.label}`}
                          type="button"
                          onClick={() => handleNavigate(act.route)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#1D4ED8]/10 hover:bg-[#1D4ED8]/18 dark:bg-sky-400/15 dark:hover:bg-sky-400/25 border border-blue-400/35 text-[11px] font-extrabold text-[#1D4ED8] dark:text-sky-200 cursor-pointer active:scale-95 transition-all"
                        >
                          <span>{act.label}</span>
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {/* Animated Thinking Indicator */}
              {thinking && (
                <div className="flex items-start gap-2">
                  <div className="glass-tile rounded-[20px] rounded-bl-md px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-muted font-semibold">
                    <Sparkles className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-sky-300 animate-spin" />
                    <span>Checking your GovServe records...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Follow-Up Prompt Chips */}
            {activeSuggestions.length > 0 && (
              <div className="px-3.5 pb-2 pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {activeSuggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSendQuestion(prompt)}
                    className="px-2.5 py-1.5 rounded-full glass-tile text-[11px] font-bold text-[#1D4ED8] dark:text-sky-200 whitespace-nowrap hover:border-blue-400/70 active:scale-95 transition-all cursor-pointer shrink-0"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Live Chat Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendQuestion(inputText);
              }}
              className="p-3 pt-1.5 border-t border-blue-200/40 dark:border-blue-400/15 flex items-center gap-2 shrink-0"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask about status, vault, QR, or renewal..."
                aria-label="Ask GovServe a question"
                disabled={thinking}
                className="flex-1 h-10 px-3.5 rounded-2xl border border-blue-200/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#081327]/85 text-[12.5px] text-foreground placeholder:text-muted/75 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              <motion.button
                whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                type="submit"
                disabled={!inputText.trim() || thinking}
                aria-label="Send message to Ask GovServe"
                className="h-10 w-10 rounded-2xl glass-pill-blue text-white inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="h-4 w-4" />
              </motion.button>
            </form>

            {/* Footer Staff Escalation Shortcut */}
            <div className="px-4 pb-2.5 flex items-center justify-between text-[10px] text-muted shrink-0">
              <span>Tip: Drag the 3D Toga anywhere on screen</span>
              <button
                type="button"
                onClick={() => handleNavigate('/messages')}
                className="font-bold text-[#1D4ED8] dark:text-sky-300 inline-flex items-center gap-0.5 cursor-pointer"
              >
                <MessageSquare className="h-3 w-3" />
                <span>Live Staff</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!portalTarget) return null;
  return (
    <>
      {createPortal(floatingOrbNode, portalTarget)}
      {createPortal(chatSheetNode, portalTarget)}
    </>
  );
};
