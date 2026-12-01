import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  GraduationCap,
  Cpu,
  Trophy,
  Users,
  BookOpen,
  Microscope,
  Wrench,
  ShieldPlus,
  HeartHandshake,
  Briefcase,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { GovServeLiquidWave } from './MotionPrimitives';

export type ProgramVisualScene =
  | 'honors_shs'
  | 'stem_tech'
  | 'athletic_arts'
  | 'youth_leaders'
  | 'tertiary_merit'
  | 'economic_aid'
  | 'filipino_lit'
  | 'postgrad_thesis'
  | 'vocational_review'
  | 'emergency_relief'
  | 'pwd_access'
  | 'work_study';

export interface ProgramVisualMeta {
  scene: ProgramVisualScene;
  backdropSrc: string;
  gradientClass: string;
  accentHex: string;
  motionTag: string;
}

export function inferProgramVisual(input: {
  title?: string;
  description?: string;
  category?: string;
  level?: string;
  provider?: string;
  fallbackBanner?: string;
}): ProgramVisualMeta {
  const hay = [
    input.title || '',
    input.description || '',
    input.category || '',
    input.level || '',
    input.provider || '',
  ]
    .join(' ')
    .toLowerCase();

  if (hay.includes('work-study') || hay.includes('assistant') || hay.includes('hourly') || hay.includes('hrs/wk')) {
    return {
      scene: 'work_study',
      backdropSrc: '/media/program-vocational-review.jpg',
      gradientClass: 'from-[#081A3E]/90 via-[#123370]/75 to-[#1D4ED8]/65',
      accentHex: '#60A5FA',
      motionTag: 'Campus Work-Study',
    };
  }

  if (hay.includes('pwd') || hay.includes('disabilit') || hay.includes('inclusive') || hay.includes('accessibility')) {
    return {
      scene: 'pwd_access',
      backdropSrc: '/media/program-aid.jpg',
      gradientClass: 'from-[#0A1F44]/90 via-[#1E40AF]/72 to-[#0EA5E9]/65',
      accentHex: '#38BDF8',
      motionTag: 'Inclusive Support',
    };
  }

  if (hay.includes('emergency') || hay.includes('calamity') || hay.includes('relief') || hay.includes('displacement')) {
    return {
      scene: 'emergency_relief',
      backdropSrc: '/media/program-aid.jpg',
      gradientClass: 'from-[#091B3A]/90 via-[#1E3A8A]/78 to-[#2563EB]/65',
      accentHex: '#93C5FD',
      motionTag: 'Rapid Relief Aid',
    };
  }

  if (hay.includes('filipino') || hay.includes('panitikan') || hay.includes('literature') || hay.includes('quezon')) {
    return {
      scene: 'filipino_lit',
      backdropSrc: '/media/program-leadership-lit.jpg',
      gradientClass: 'from-[#0B1C40]/92 via-[#1E3A8A]/78 to-[#92400E]/55',
      accentHex: '#FBBF24',
      motionTag: 'Heritage & Panitikan',
    };
  }

  if (hay.includes('postgrad') || hay.includes('thesis') || hay.includes('master') || hay.includes('doctorate') || hay.includes('civil servant')) {
    return {
      scene: 'postgrad_thesis',
      backdropSrc: '/media/program-tertiary.jpg',
      gradientClass: 'from-[#081633]/92 via-[#172554]/80 to-[#1D4ED8]/65',
      accentHex: '#60A5FA',
      motionTag: 'Research & Thesis',
    };
  }

  if (hay.includes('vocational') || hay.includes('tesda') || hay.includes('tech-voc') || hay.includes('board/bar') || hay.includes('review')) {
    return {
      scene: 'vocational_review',
      backdropSrc: '/media/program-vocational-review.jpg',
      gradientClass: 'from-[#0A1935]/90 via-[#1E3A8A]/76 to-[#0284C7]/65',
      accentHex: '#38BDF8',
      motionTag: 'Skills & Board Review',
    };
  }

  if (hay.includes('athletic') || hay.includes('athlete') || hay.includes('creative') || hay.includes('performers') || hay.includes('arts')) {
    return {
      scene: 'athletic_arts',
      backdropSrc: '/media/hero-campus.jpg',
      gradientClass: 'from-[#091836]/90 via-[#1D4ED8]/75 to-[#D97706]/55',
      accentHex: '#FBBF24',
      motionTag: 'Sports & Creative Arts',
    };
  }

  if (hay.includes('leader') || hay.includes('youth') || hay.includes('ssg') || hay.includes('sk')) {
    return {
      scene: 'youth_leaders',
      backdropSrc: '/media/program-leadership-lit.jpg',
      gradientClass: 'from-[#091836]/90 via-[#1E40AF]/78 to-[#2563EB]/65',
      accentHex: '#93C5FD',
      motionTag: 'Youth Civic Leadership',
    };
  }

  if (
    hay.includes('stem') ||
    hay.includes('specialized') ||
    hay.includes('data science') ||
    hay.includes('computer science') ||
    hay.includes('science') ||
    hay.includes('engineering') ||
    hay.includes('dost')
  ) {
    return {
      scene: 'stem_tech',
      backdropSrc: '/media/program-vocational-review.jpg',
      gradientClass: 'from-[#071633]/92 via-[#1E3A8A]/78 to-[#0EA5E9]/68',
      accentHex: '#38BDF8',
      motionTag: 'STEM & Innovation',
    };
  }

  if (
    hay.includes('economic') ||
    hay.includes('need-based') ||
    hay.includes('low-income') ||
    hay.includes('kasambahay') ||
    hay.includes('solo parent') ||
    hay.includes('solo-parent') ||
    hay.includes('dunong')
  ) {
    return {
      scene: 'economic_aid',
      backdropSrc: '/media/program-aid.jpg',
      gradientClass: 'from-[#091A3A]/90 via-[#1E40AF]/74 to-[#3B82F6]/60',
      accentHex: '#93C5FD',
      motionTag: 'Need-Based Equity Aid',
    };
  }

  if (hay.includes('shs') || hay.includes('senior high') || hay.includes('junior high') || hay.includes('grades 11')) {
    return {
      scene: 'honors_shs',
      backdropSrc: '/media/program-shs.jpg',
      gradientClass: 'from-[#081736]/88 via-[#1D4ED8]/68 to-[#0F172A]/60',
      accentHex: '#FCD34D',
      motionTag: 'SHS Academic Honors',
    };
  }

  return {
    scene: 'tertiary_merit',
    backdropSrc: input.fallbackBanner || '/media/program-tertiary.jpg',
    gradientClass: 'from-[#081736]/90 via-[#1E3A8A]/72 to-[#2563EB]/60',
    accentHex: '#60A5FA',
    motionTag: 'Tertiary Excellence',
  };
}

const SceneForegroundGlyph: React.FC<{
  scene: ProgramVisualScene;
  reduced: boolean;
}> = ({ scene, reduced }) => {
  const floatAnim = reduced
    ? undefined
    : {
        y: [0, -6, 0],
        rotate: [0, 1.5, -1.5, 0],
      };

  const floatTrans = {
    duration: 4.4,
    repeat: Infinity,
    ease: 'easeInOut' as const,
  };

  switch (scene) {
    case 'stem_tech':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <svg viewBox="0 0 120 88" className="absolute inset-0 w-full h-full opacity-90">
            <g className={reduced ? '' : 'program-orbit-spin'} style={{ transformOrigin: '60px 44px' }}>
              <ellipse cx="60" cy="44" rx="44" ry="16" stroke="#7DD3FC" strokeWidth="1.4" strokeDasharray="6 4" fill="none" opacity="0.7" />
            </g>
            <g className={reduced ? '' : 'program-orbit-spin-rev'} style={{ transformOrigin: '60px 44px' }}>
              <ellipse cx="60" cy="44" rx="18" ry="38" stroke="#93C5FD" strokeWidth="1.3" fill="none" opacity="0.6" />
              <circle cx="60" cy="6" r="3.2" fill="#FBBF24" />
            </g>
          </svg>
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="h-11 w-11 rounded-2xl bg-sky-400/20 border border-sky-200/45 backdrop-blur-md flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.45)]"
          >
            <Cpu className="h-5 w-5 text-sky-100" />
          </motion.div>
        </div>
      );

    case 'athletic_arts':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <motion.div
            animate={reduced ? undefined : { scale: [1, 1.18, 1], opacity: [0.35, 0.7, 0.35] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute h-16 w-16 rounded-full bg-amber-400/25 blur-md"
          />
          <svg viewBox="0 0 120 88" className="absolute inset-0 w-full h-full">
            <motion.path
              d="M12 64 Q 40 24 68 48 T 112 22"
              stroke="#FBBF24"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              strokeDasharray="16 8"
              animate={reduced ? undefined : { strokeDashoffset: [0, -48] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'linear' }}
            />
          </svg>
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-amber-400/22 border border-amber-200/50 backdrop-blur-md flex items-center justify-center shadow-[0_0_22px_rgba(251,191,36,0.4)]"
          >
            <Trophy className="h-5 w-5 text-amber-100" />
          </motion.div>
        </div>
      );

    case 'youth_leaders':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          {[0, 1].map((idx) => (
            <motion.span
              key={idx}
              animate={reduced ? undefined : { scale: [0.7, 1.45], opacity: [0.65, 0] }}
              transition={{ duration: 2.6, repeat: Infinity, delay: idx * 1.3, ease: 'easeOut' }}
              className="absolute h-14 w-14 rounded-full border border-sky-200/60"
            />
          ))}
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-blue-400/25 border border-blue-200/45 backdrop-blur-md flex items-center justify-center"
          >
            <Users className="h-5 w-5 text-white" />
          </motion.div>
        </div>
      );

    case 'filipino_lit':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <svg viewBox="0 0 120 88" className="absolute inset-0 w-full h-full">
            <motion.path
              d="M22 66 C 42 54, 78 58, 98 34"
              stroke="#FCD34D"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
              strokeDasharray="120"
              animate={reduced ? undefined : { strokeDashoffset: [120, 0, -120] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            />
          </svg>
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-amber-300/20 border border-amber-200/45 backdrop-blur-md flex items-center justify-center"
          >
            <BookOpen className="h-5 w-5 text-amber-100" />
          </motion.div>
        </div>
      );

    case 'postgrad_thesis':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <svg viewBox="0 0 120 88" className="absolute inset-0 w-full h-full opacity-80">
            {[28, 44, 60].map((x, idx) => (
              <motion.rect
                key={x}
                x={x}
                y={46}
                width="8"
                height="22"
                rx="3"
                fill="#93C5FD"
                animate={reduced ? undefined : { scaleY: [0.55, 1, 0.6], opacity: [0.45, 0.95, 0.45] }}
                transition={{ duration: 2.2, repeat: Infinity, delay: idx * 0.35 }}
                style={{ transformOrigin: `${x + 4}px 68px` }}
              />
            ))}
          </svg>
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative -translate-y-2 h-11 w-11 rounded-2xl bg-blue-400/25 border border-sky-200/45 backdrop-blur-md flex items-center justify-center"
          >
            <Microscope className="h-5 w-5 text-sky-100" />
          </motion.div>
        </div>
      );

    case 'vocational_review':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <svg viewBox="0 0 120 88" className="absolute inset-0 w-full h-full opacity-70">
            <circle
              cx="60"
              cy="44"
              r="30"
              stroke="#7DD3FC"
              strokeWidth="1.6"
              strokeDasharray="8 6"
              fill="none"
              className={reduced ? '' : 'program-orbit-spin'}
              style={{ transformOrigin: '60px 44px' }}
            />
          </svg>
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-sky-400/22 border border-sky-200/45 backdrop-blur-md flex items-center justify-center"
          >
            <Wrench className="h-5 w-5 text-sky-100" />
          </motion.div>
        </div>
      );

    case 'emergency_relief':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          {[0, 1].map((idx) => (
            <motion.span
              key={idx}
              animate={reduced ? undefined : { scale: [0.75, 1.55], opacity: [0.7, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: idx * 1.1, ease: 'easeOut' }}
              className="absolute h-14 w-14 rounded-2xl border border-blue-200/65"
            />
          ))}
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-blue-400/28 border border-blue-200/50 backdrop-blur-md flex items-center justify-center"
          >
            <ShieldPlus className="h-5 w-5 text-white" />
          </motion.div>
        </div>
      );

    case 'economic_aid':
    case 'pwd_access':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <motion.div
            animate={reduced ? undefined : { scale: [1, 1.16, 1], opacity: [0.4, 0.75, 0.4] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute h-16 w-16 rounded-full bg-sky-400/30 blur-md"
          />
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-blue-400/25 border border-sky-200/45 backdrop-blur-md flex items-center justify-center"
          >
            <HeartHandshake className="h-5 w-5 text-sky-50" />
          </motion.div>
        </div>
      );

    case 'work_study':
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          <svg viewBox="0 0 120 88" className="absolute inset-0 w-full h-full opacity-75">
            <motion.circle
              cx="60"
              cy="44"
              r="28"
              stroke="#93C5FD"
              strokeWidth="1.5"
              strokeDasharray="14 8"
              fill="none"
              animate={reduced ? undefined : { rotate: 360 }}
              transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '60px 44px' }}
            />
          </svg>
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-blue-400/25 border border-sky-200/45 backdrop-blur-md flex items-center justify-center"
          >
            <Briefcase className="h-5 w-5 text-white" />
          </motion.div>
        </div>
      );

    case 'honors_shs':
    case 'tertiary_merit':
    default:
      return (
        <div className="relative h-20 w-28 flex items-center justify-center">
          {[
            { top: '12%', left: '16%', delay: 0 },
            { top: '20%', right: '14%', delay: 0.7 },
            { bottom: '18%', left: '24%', delay: 1.4 },
          ].map((pos, idx) => (
            <motion.span
              key={idx}
              style={{ position: 'absolute', ...pos }}
              animate={reduced ? undefined : { scale: [0.6, 1.2, 0.6], opacity: [0.35, 1, 0.35] }}
              transition={{ duration: 2.4, repeat: Infinity, delay: pos.delay }}
              className="text-amber-300"
            >
              <Sparkles className="h-3 w-3" />
            </motion.span>
          ))}
          <motion.div
            animate={floatAnim}
            transition={floatTrans}
            className="relative h-11 w-11 rounded-2xl bg-white/16 border border-white/35 backdrop-blur-md flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(29,78,216,0.65)]"
          >
            <GraduationCap className="h-5 w-5 text-amber-200" />
          </motion.div>
        </div>
      );
  }
};

/**
 * Living, description-driven GIF-like animated program banner.
 * Pairs slow Ken Burns photo drift + scene-specific looping vector motion + liquid light sweep.
 */
export const ProgramMotionBanner: React.FC<{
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

  const visual = useMemo(
    () =>
      inferProgramVisual({
        title,
        description,
        category,
        level,
        provider,
        fallbackBanner,
      }),
    [title, description, category, level, provider, fallbackBanner]
  );

  return (
    <div className={`relative w-full overflow-hidden ${heightClass}`}>
      {/* Slow Ken Burns living backdrop photo */}
      <img
        src={visual.backdropSrc}
        alt={title}
        loading="lazy"
        className={`w-full h-full object-cover ${prefersReduced ? '' : 'program-ken-burns'}`}
      />

      {/* Coherent GovServe sapphire gradient scrim for legibility */}
      <div className={`absolute inset-0 bg-gradient-to-tr ${visual.gradientClass}`} />

      {/* Subtle sweeping specular liquid glint (GIF-like living shimmer) */}
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="program-light-sweep pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/14 to-transparent skew-x-[-20deg]"
        />
      )}

      {/* Animated scene glyph centered-right reflecting exact program description */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-2 flex items-center opacity-95"
      >
        <SceneForegroundGlyph scene={visual.scene} reduced={prefersReduced} />
      </div>

      {/* Subtle animated bottom liquid wave crest */}
      <GovServeLiquidWave className="absolute inset-x-0 bottom-0 h-8 opacity-45" />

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
