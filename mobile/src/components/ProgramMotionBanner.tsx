import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';

export type ProgramVisualScene =
  | 'honors_shs'
  | 'specialized_shs'
  | 'athletic_arts'
  | 'youth_leaders'
  | 'tertiary_merit'
  | 'tertiary_academic'
  | 'economic_aid'
  | 'filipino_lit'
  | 'postgrad_thesis'
  | 'vocational_review'
  | 'ext_tech'
  | 'ext_dost'
  | 'ext_ched'
  | 'emergency_relief'
  | 'pwd_access'
  | 'solo_parent'
  | 'ws_library'
  | 'ws_it_lab'
  | 'ws_registrar'
  | 'ws_facilitator';

export interface ProgramVisualMeta {
  scene: ProgramVisualScene;
  videoSrc: string;
  posterSrc: string;
  backdropSrc: string;
  gradientClass: string;
  motionTag: string;
}

function makeMeta(
  scene: ProgramVisualScene,
  slug: string,
  motionTag: string,
  gradientClass = 'from-[#071430]/85 via-[#0B1E45]/22 to-[#071430]/55'
): ProgramVisualMeta {
  const posterSrc = `/media/videos/${slug}.jpg`;
  return {
    scene,
    videoSrc: `/media/videos/${slug}.mp4`,
    posterSrc,
    backdropSrc: posterSrc,
    gradientClass,
    motionTag,
  };
}

const CODE_TO_VISUAL: Record<string, ProgramVisualMeta> = {
  'shs-academic': makeMeta('honors_shs', 'shs-academic', 'SHS Academic Honors'),
  'shs-specialized': makeMeta('specialized_shs', 'shs-specialized', 'Specialized Science High'),
  'shs-athletic': makeMeta('athletic_arts', 'shs-athletic', 'Athletic & Creative Arts'),
  'shs-youth-leaders': makeMeta('youth_leaders', 'shs-youth-leaders', 'Youth Civic Leadership'),
  'tertiary-excel': makeMeta('tertiary_merit', 'tertiary-excel', 'Tertiary Excellence'),
  'tertiary-academic': makeMeta('tertiary_academic', 'tertiary-academic', 'Tertiary Academic'),
  'tertiary-economic': makeMeta('economic_aid', 'tertiary-economic', 'Need-Based Equity Aid'),
  'tertiary-filipino': makeMeta('filipino_lit', 'tertiary-filipino', 'Heritage & Panitikan'),
  'postgrad-thesis': makeMeta('postgrad_thesis', 'postgrad-thesis', 'Postgrad & Research'),
  'continuing-vocational': makeMeta(
    'vocational_review',
    'continuing-vocational',
    'Vocational & Technical Training'
  ),
  'ws-qc-001': makeMeta('ws_library', 'ws-library', 'QCU Library Aide'),
  'ws-qc-002': makeMeta('ws_it_lab', 'ws-it-lab', 'IT Computer Lab Aide'),
  'ws-qc-003': makeMeta('ws_registrar', 'ws-registrar', 'Registrar Records Assistant'),
  'ws-qc-004': makeMeta('ws_facilitator', 'ws-facilitator', 'Youth Program Facilitator'),
};

export function inferProgramVisual(input: {
  code?: string;
  title?: string;
  description?: string;
  category?: string;
  level?: string;
  provider?: string;
  fallbackBanner?: string;
}): ProgramVisualMeta {
  const normalizedCode = (input.code || '').trim().toLowerCase();
  if (normalizedCode && CODE_TO_VISUAL[normalizedCode]) {
    return CODE_TO_VISUAL[normalizedCode];
  }

  const title = (input.title || '').toLowerCase();
  const hay = [
    input.title || '',
    input.description || '',
    input.category || '',
    input.level || '',
    input.provider || '',
  ]
    .join(' ')
    .toLowerCase();

  // Work-study distinct tracks
  if (title.includes('library') || hay.includes('book shelving') || hay.includes('circulation')) {
    return CODE_TO_VISUAL['ws-qc-001'];
  }
  if (title.includes('computer lab') || hay.includes('troubleshoot campus printers')) {
    return CODE_TO_VISUAL['ws-qc-002'];
  }
  if (title.includes('registrar') || hay.includes('transcripts') || hay.includes('enrollment files')) {
    return CODE_TO_VISUAL['ws-qc-003'];
  }
  if (
    title.includes('facilitator') ||
    hay.includes('youth workshops') ||
    hay.includes('seminar logistics')
  ) {
    return CODE_TO_VISUAL['ws-qc-004'];
  }

  // External opportunities distinct tracks
  if (
    hay.includes('tech giants') ||
    hay.includes('artificial intelligence') ||
    hay.includes('data science')
  ) {
    return makeMeta('ext_tech', 'ext-qc-tech', 'CS & AI STEM Grant');
  }
  if (
    hay.includes('dost') ||
    hay.includes('junior level science') ||
    hay.includes('physics') ||
    hay.includes('robotics')
  ) {
    return makeMeta('ext_dost', 'ext-dost-science', 'DOST Science & Engineering');
  }
  if (hay.includes('ched') || hay.includes('tulong dunong')) {
    return makeMeta('ext_ched', 'ext-ched-dunong', 'CHED Tertiary Subsidy');
  }

  // Bursaries distinct tracks
  if (
    title.includes('emergency') ||
    hay.includes('calamities') ||
    hay.includes('fire') ||
    hay.includes('medical/economic')
  ) {
    return makeMeta('emergency_relief', 'bursary-emergency', 'Emergency Calamity Relief');
  }
  if (
    title.includes('pwd') ||
    title.includes('inclusive access') ||
    hay.includes('assistive device') ||
    hay.includes('sped')
  ) {
    return makeMeta('pwd_access', 'bursary-pwd', 'PWD & Inclusive Access');
  }
  if (title.includes('solo-parent') || title.includes('solo parent')) {
    return makeMeta('solo_parent', 'bursary-solo-parent', 'Solo-Parent Dependent Aid');
  }

  // QCYDO scholarships title/description fallbacks
  if (hay.includes('specialized')) return CODE_TO_VISUAL['shs-specialized'];
  if (hay.includes('athletic') || hay.includes('performer')) return CODE_TO_VISUAL['shs-athletic'];
  if (hay.includes('youth leader') || hay.includes('sangguniang kabataan')) {
    return CODE_TO_VISUAL['shs-youth-leaders'];
  }
  if (hay.includes('filipino') || hay.includes('panitikan') || hay.includes('quezonian')) {
    return CODE_TO_VISUAL['tertiary-filipino'];
  }
  if (
    hay.includes('postgrad') ||
    hay.includes('doctorate') ||
    hay.includes('master') ||
    hay.includes('thesis')
  ) {
    return CODE_TO_VISUAL['postgrad-thesis'];
  }
  if (
    hay.includes('continuing') ||
    hay.includes('vocational') ||
    hay.includes('tesda') ||
    hay.includes('board/bar')
  ) {
    return CODE_TO_VISUAL['continuing-vocational'];
  }
  if (hay.includes('economic') || hay.includes('need-based') || hay.includes('kasambahay')) {
    return CODE_TO_VISUAL['tertiary-economic'];
  }
  if (hay.includes('excellence') || hay.includes('freshmen')) return CODE_TO_VISUAL['tertiary-excel'];
  if (hay.includes('senior high') || hay.includes('grades 11')) return CODE_TO_VISUAL['shs-academic'];
  return CODE_TO_VISUAL['tertiary-academic'];
}

function isDataSaverActive(): boolean {
  try {
    const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
    return Boolean(conn?.saveData);
  } catch {
    return false;
  }
}

/**
 * Viewport-aware, seamless looping H.264 MP4 video banner for Programs & Aid cards.
 *
 * Performance & Accessibility:
 * - Lazy loads video source only when near viewport (`rootMargin: 240px`).
 * - Plays only while card is visible in viewport; pauses immediately when scrolled away or tab hidden.
 * - Falls back cleanly to a sharp static JPEG poster under Reduced Motion, Data Saver (`saveData`),
 *   or if video decoding fails.
 */
// Keep at most 2 concurrent H.264 decoders active on mobile WebViews so scrolling stays locked at 60fps
const activeBannerVideos = new Set<HTMLVideoElement>();
const MAX_CONCURRENT_VIDEOS = 1;

function acquireBannerPlayback(v: HTMLVideoElement): void {
  if (activeBannerVideos.has(v)) return;
  for (const existing of Array.from(activeBannerVideos)) {
    if (activeBannerVideos.size < MAX_CONCURRENT_VIDEOS) break;
    try {
      existing.pause();
    } catch {}
    activeBannerVideos.delete(existing);
  }
  activeBannerVideos.add(v);
}

function releaseBannerPlayback(v: HTMLVideoElement): void {
  activeBannerVideos.delete(v);
}

export const ProgramMotionBanner: React.FC<{
  code?: string;
  title: string;
  description?: string;
  category?: string;
  level?: string;
  provider?: string;
  fallbackBanner?: string;
  heightClass?: string;
  topLeftSlot?: React.ReactNode;
  topRightSlot?: React.ReactNode;
  bottomLeftSlot?: React.ReactNode;
  bottomRightSlot?: React.ReactNode;
}> = ({
  code,
  title,
  description,
  category,
  level,
  provider,
  fallbackBanner,
  heightClass = 'h-36',
  topLeftSlot,
  topRightSlot,
  bottomLeftSlot,
  bottomRightSlot,
}) => {
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const saveData = isDataSaverActive();
  const useStaticPoster = prefersReduced || saveData;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [nearViewport, setNearViewport] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [inViewport, setInViewport] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [videoFailed, setVideoFailed] = useState(false);

  const visual = useMemo(
    () =>
      inferProgramVisual({
        code,
        title,
        description,
        category,
        level,
        provider,
        fallbackBanner,
      }),
    [code, title, description, category, level, provider, fallbackBanner]
  );

  // Reset error state if clip changes
  useEffect(() => {
    setVideoFailed(false);
  }, [visual.videoSrc]);

  // Preload/mount observer (`240px` margin) + active playback observer
  useEffect(() => {
    if (useStaticPoster || videoFailed) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      setInViewport(true);
      return;
    }

    const nearObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNearViewport(true);
        }
      },
      { rootMargin: '240px 0px', threshold: 0.01 }
    );

    const playObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.35);
        setInViewport(visible);
      },
      { threshold: [0, 0.35, 0.6] }
    );

    nearObserver.observe(el);
    playObserver.observe(el);

    return () => {
      nearObserver.disconnect();
      playObserver.disconnect();
    };
  }, [useStaticPoster, videoFailed]);

  // Synchronize muted play / pause strictly with viewport visibility, tab visibility & scroll-idle debounce
  useEffect(() => {
    const v = videoRef.current;
    if (!v || useStaticPoster || videoFailed || !nearViewport) return;

    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const pauseNow = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      releaseBannerPlayback(v);
      try {
        v.pause();
      } catch {
        // ignore pause errors
      }
    };

    const isInsideHiddenTab = () =>
      Boolean(containerRef.current?.closest('[data-tab-hidden="true"]'));

    const syncPlayback = () => {
      if (!v) return;
      v.muted = true;
      v.defaultMuted = true;
      if (inViewport && document.visibilityState !== 'hidden' && !isInsideHiddenTab()) {
        // Short 220ms scroll-idle debounce avoids starting/stopping H.264 decoders mid-fling
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          idleTimer = null;
          if (!v || document.visibilityState === 'hidden' || isInsideHiddenTab()) return;
          acquireBannerPlayback(v);
          const p = v.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              releaseBannerPlayback(v);
              // Browser blocked autoplay; static poster attribute remains crisp and visible
            });
          }
        }, 220);
      } else {
        pauseNow();
      }
    };

    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
      pauseNow();
    };
  }, [inViewport, nearViewport, useStaticPoster, videoFailed, visual.videoSrc]);

  const showVideo = !useStaticPoster && !videoFailed;

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-[#071430] ${heightClass}`}
    >
      {/* Crisp static poster base (visible immediately during load and fallback) */}
      <img
        src={visual.posterSrc}
        alt={title}
        width={400}
        height={144}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover block"
      />

      {/* Real looping muted MP4 video layered seamlessly over poster when eligible */}
      {showVideo && (
        <video
          ref={videoRef}
          src={nearViewport ? visual.videoSrc : undefined}
          poster={visual.posterSrc}
          muted
          autoPlay={inViewport}
          loop
          playsInline
          controls={false}
          preload={inViewport ? 'auto' : 'none'}
          disablePictureInPicture
          disableRemotePlayback
          aria-hidden="true"
          data-program-scene={visual.scene}
          data-playing={inViewport ? 'true' : 'false'}
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      )}

      {/* Subtle GovServe sapphire gradient scrim preserving text contrast across video frames */}
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${visual.gradientClass}`} />

      {/* Overlay Metadata Slots */}
      {(topLeftSlot || topRightSlot) && (
        <div className="absolute top-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2">
          <div className="min-w-0">{topLeftSlot}</div>
          <div className="shrink-0">{topRightSlot}</div>
        </div>
      )}

      {(bottomLeftSlot || bottomRightSlot) && (
        <div className="absolute bottom-2.5 left-3 right-3 z-10 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0 flex-1">{bottomLeftSlot}</div>
          <div className="shrink-0">{bottomRightSlot}</div>
        </div>
      )}
    </div>
  );
};
