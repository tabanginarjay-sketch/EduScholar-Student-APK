import React, { useMemo } from 'react';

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
  gifSrc: string;
  backdropSrc: string;
  gradientClass: string;
  motionTag: string;
}

const CODE_TO_VISUAL: Record<string, ProgramVisualMeta> = {
  'shs-academic': {
    scene: 'honors_shs',
    gifSrc: '/media/programs/shs-academic.gif',
    backdropSrc: '/media/programs/shs-academic.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'SHS Academic Honors',
  },
  'shs-specialized': {
    scene: 'specialized_shs',
    gifSrc: '/media/programs/shs-specialized.gif',
    backdropSrc: '/media/programs/shs-specialized.gif',
    gradientClass: 'from-[#071633]/75 via-transparent to-[#081736]/45',
    motionTag: 'Specialized Science High',
  },
  'shs-athletic': {
    scene: 'athletic_arts',
    gifSrc: '/media/programs/shs-athletic.gif',
    backdropSrc: '/media/programs/shs-athletic.gif',
    gradientClass: 'from-[#081633]/75 via-transparent to-[#081736]/45',
    motionTag: 'Athletic & Creative Arts',
  },
  'shs-youth-leaders': {
    scene: 'youth_leaders',
    gifSrc: '/media/programs/shs-youth-leaders.gif',
    backdropSrc: '/media/programs/shs-youth-leaders.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'Youth Civic Leadership',
  },
  'tertiary-excel': {
    scene: 'tertiary_merit',
    gifSrc: '/media/programs/tertiary-excel.gif',
    backdropSrc: '/media/programs/tertiary-excel.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'Tertiary Excellence',
  },
  'tertiary-academic': {
    scene: 'tertiary_academic',
    gifSrc: '/media/programs/tertiary-academic.gif',
    backdropSrc: '/media/programs/tertiary-academic.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'Tertiary Academic',
  },
  'tertiary-economic': {
    scene: 'economic_aid',
    gifSrc: '/media/programs/tertiary-economic.gif',
    backdropSrc: '/media/programs/tertiary-economic.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'Need-Based Equity Aid',
  },
  'tertiary-filipino': {
    scene: 'filipino_lit',
    gifSrc: '/media/programs/tertiary-filipino.gif',
    backdropSrc: '/media/programs/tertiary-filipino.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'Heritage & Panitikan',
  },
  'postgrad-thesis': {
    scene: 'postgrad_thesis',
    gifSrc: '/media/programs/postgrad-thesis.gif',
    backdropSrc: '/media/programs/postgrad-thesis.gif',
    gradientClass: 'from-[#081633]/78 via-transparent to-[#081736]/45',
    motionTag: 'Postgrad & Thesis Defense',
  },
  'continuing-vocational': {
    scene: 'vocational_review',
    gifSrc: '/media/programs/continuing-vocational.gif',
    backdropSrc: '/media/programs/continuing-vocational.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'Vocational & Exam Review',
  },
  'ws-qc-001': {
    scene: 'ws_library',
    gifSrc: '/media/programs/ws-library.gif',
    backdropSrc: '/media/programs/ws-library.gif',
    gradientClass: 'from-[#081736]/75 via-transparent to-[#081736]/45',
    motionTag: 'QCU Library Aide',
  },
  'ws-qc-002': {
    scene: 'ws_it_lab',
    gifSrc: '/media/programs/ws-it-lab.gif',
    backdropSrc: '/media/programs/ws-it-lab.gif',
    gradientClass: 'from-[#081736]/65 via-transparent to-[#081736]/35',
    motionTag: 'IT Computer Lab Aide',
  },
  'ws-qc-003': {
    scene: 'ws_registrar',
    gifSrc: '/media/programs/ws-registrar.gif',
    backdropSrc: '/media/programs/ws-registrar.gif',
    gradientClass: 'from-[#081736]/65 via-transparent to-[#081736]/35',
    motionTag: 'Registrar Records Assistant',
  },
  'ws-qc-004': {
    scene: 'ws_facilitator',
    gifSrc: '/media/programs/ws-facilitator.gif',
    backdropSrc: '/media/programs/ws-facilitator.gif',
    gradientClass: 'from-[#081736]/65 via-transparent to-[#081736]/35',
    motionTag: 'Youth Program Facilitator',
  },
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
  if (title.includes('facilitator') || hay.includes('youth workshops') || hay.includes('seminar logistics')) {
    return CODE_TO_VISUAL['ws-qc-004'];
  }

  // External opportunities distinct tracks
  if (hay.includes('tech giants') || hay.includes('artificial intelligence') || hay.includes('data science')) {
    return {
      scene: 'ext_tech',
      gifSrc: '/media/programs/ext-qc-tech.gif',
      backdropSrc: '/media/programs/ext-qc-tech.gif',
      gradientClass: 'from-[#071633]/75 via-transparent to-[#081736]/45',
      motionTag: 'CS & AI STEM Grant',
    };
  }
  if (hay.includes('dost') || hay.includes('junior level science') || hay.includes('physics') || hay.includes('robotics')) {
    return {
      scene: 'ext_dost',
      gifSrc: '/media/programs/ext-dost-science.gif',
      backdropSrc: '/media/programs/ext-dost-science.gif',
      gradientClass: 'from-[#071633]/75 via-transparent to-[#081736]/45',
      motionTag: 'DOST Science & Engineering',
    };
  }
  if (hay.includes('ched') || hay.includes('tulong dunong')) {
    return {
      scene: 'ext_ched',
      gifSrc: '/media/programs/ext-ched-dunong.gif',
      backdropSrc: '/media/programs/ext-ched-dunong.gif',
      gradientClass: 'from-[#071633]/65 via-transparent to-[#081736]/35',
      motionTag: 'CHED Tertiary Subsidy',
    };
  }

  // Bursaries distinct tracks
  if (title.includes('emergency') || hay.includes('calamities') || hay.includes('fire') || hay.includes('medical/economic')) {
    return {
      scene: 'emergency_relief',
      gifSrc: '/media/programs/bursary-emergency.gif',
      backdropSrc: '/media/programs/bursary-emergency.gif',
      gradientClass: 'from-[#071633]/65 via-transparent to-[#081736]/35',
      motionTag: 'Emergency Calamity Relief',
    };
  }
  if (title.includes('pwd') || title.includes('inclusive access') || hay.includes('assistive device') || hay.includes('sped')) {
    return {
      scene: 'pwd_access',
      gifSrc: '/media/programs/bursary-pwd.gif',
      backdropSrc: '/media/programs/bursary-pwd.gif',
      gradientClass: 'from-[#071633]/65 via-transparent to-[#081736]/35',
      motionTag: 'PWD & Inclusive Access',
    };
  }
  if (title.includes('solo-parent') || title.includes('solo parent')) {
    return {
      scene: 'solo_parent',
      gifSrc: '/media/programs/bursary-solo-parent.gif',
      backdropSrc: '/media/programs/bursary-solo-parent.gif',
      gradientClass: 'from-[#071633]/65 via-transparent to-[#081736]/35',
      motionTag: 'Solo-Parent Dependent Aid',
    };
  }

  // QCYDO scholarships title/description fallbacks
  if (hay.includes('specialized')) return CODE_TO_VISUAL['shs-specialized'];
  if (hay.includes('athletic') || hay.includes('performer')) return CODE_TO_VISUAL['shs-athletic'];
  if (hay.includes('youth leader') || hay.includes('sangguniang kabataan')) return CODE_TO_VISUAL['shs-youth-leaders'];
  if (hay.includes('filipino') || hay.includes('panitikan') || hay.includes('quezonian')) return CODE_TO_VISUAL['tertiary-filipino'];
  if (hay.includes('postgrad') || hay.includes('doctorate') || hay.includes('master') || hay.includes('thesis')) {
    return CODE_TO_VISUAL['postgrad-thesis'];
  }
  if (hay.includes('continuing') || hay.includes('vocational') || hay.includes('tesda') || hay.includes('board/bar')) {
    return CODE_TO_VISUAL['continuing-vocational'];
  }
  if (hay.includes('economic') || hay.includes('need-based') || hay.includes('kasambahay')) {
    return CODE_TO_VISUAL['tertiary-economic'];
  }
  if (hay.includes('excellence') || hay.includes('freshmen')) return CODE_TO_VISUAL['tertiary-excel'];
  if (hay.includes('senior high') || hay.includes('grades 11')) return CODE_TO_VISUAL['shs-academic'];
  return CODE_TO_VISUAL['tertiary-academic'];
}

/**
 * Unique description-accurate animated GIF banner per program/aid/work-study card.
 * Uses true looping .gif visual scenes without floating Lucide icon badges.
 */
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

  return (
    <div className={`relative w-full overflow-hidden bg-[#081736] ${heightClass}`}>
      {/* True animated looping GIF specific to this program track */}
      <img
        src={visual.gifSrc}
        alt={title}
        loading="lazy"
        data-program-scene={visual.scene}
        className="w-full h-full object-cover block"
      />

      {/* Clean top/bottom edge scrims for badge & amount readability without hiding center motion */}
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
