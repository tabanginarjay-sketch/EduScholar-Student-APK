import React, { useMemo, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Search,
  X,
  ChevronDown,
  Check,
  GraduationCap,
  MapPin,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import {
  QC_SCHOOLS,
  QC_SCHOOL_CATEGORIES,
  QC_DISTRICTS_CATALOG,
  ALL_QC_BARANGAYS,
  findOfficialQcSchool,
  findOfficialQcBarangay,
  type QcSchoolCategory,
  type QcSchoolOption,
  type QcBarangayEntry,
} from '../data/qcDirectory';
import { tapHaptic } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';

const PickerSheetPortal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (open) {
      playSound('modalOpen');
    }
  }, [open]);

  const portalTarget =
    typeof document !== 'undefined'
      ? document.getElementById('mobile-viewport-root') || document.body
      : null;

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-qc-picker-open="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0 : 0.18 }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-950/65 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            initial={prefersReduced ? false : { y: '100%' }}
            animate={{ y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] h-[84dvh] max-h-[680px] rounded-t-[28px] bg-surface border-t border-border/80 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Grab Handle */}
            <div className="pt-2.5 pb-1 flex justify-center shrink-0">
              <span className="h-1 w-10 rounded-full bg-border" />
            </div>

            {/* Header */}
            <div className="px-4 pb-3 pt-1 flex items-start justify-between gap-3 border-b border-border/70 shrink-0">
              <div className="min-w-0">
                <h3 className="font-heading font-extrabold text-[15px] text-foreground leading-tight">
                  {title}
                </h3>
                <p className="text-[11px] text-muted mt-0.5 leading-snug">{subtitle}</p>
              </div>
              <button
                type="button"
                aria-label={`Close ${title}`}
                data-compact-touch="true"
                onClick={onClose}
                className="h-9 w-9 rounded-xl bg-surface-2 text-muted hover:text-foreground inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
};

/* ──────────────────────────────────────────────────────────────────────────
 * 1. SEARCHABLE QUEZON CITY SCHOOL / UNIVERSITY PICKER
 * ────────────────────────────────────────────────────────────────────────── */
export interface QcSchoolPickerFieldProps {
  value: string;
  onChange: (schoolName: string, option?: QcSchoolOption) => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
  testId?: string;
}

export const QcSchoolPickerField: React.FC<QcSchoolPickerFieldProps> = ({
  value,
  onChange,
  label = 'School / University (Quezon City)',
  required = false,
  compact = false,
  testId = 'qc-school-picker',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | QcSchoolCategory>('All');

  const matched = useMemo(() => findOfficialQcSchool(value), [value]);
  const hasInvalidLegacy = Boolean(value.trim() && !matched);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return QC_SCHOOLS.filter((school) => {
      if (category !== 'All' && school.category !== category) return false;
      if (!q) return true;
      const hay = [
        school.name,
        school.shortName,
        school.category,
        school.district,
        school.barangay,
        ...(school.aliases || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, category]);

  return (
    <div>
      {label && (
        <label className="text-xs font-bold text-muted block mb-1">
          {label}
          {required ? ' *' : ''}
        </label>
      )}
      <button
        type="button"
        data-testid={testId}
        onClick={() => {
          tapHaptic();
          setQuery('');
          setCategory('All');
          setOpen(true);
        }}
        className={`w-full ${
          compact ? 'min-h-[44px] px-3' : 'min-h-[46px] px-3.5'
        } py-2 rounded-xl bg-background border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
          hasInvalidLegacy
            ? 'border-amber-400/90 bg-amber-50/40 dark:bg-amber-950/20'
            : 'border-border hover:border-primary/60 focus:outline-none focus:border-primary'
        }`}
      >
        <div className="min-w-0 flex-1">
          {value.trim() ? (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground leading-snug truncate">
                {matched ? matched.name : value}
              </p>
              {matched && (
                <p className="text-[10.5px] text-muted flex items-center gap-1.5 truncate">
                  <span className="font-bold text-primary">{matched.category}</span>
                  <span>•</span>
                  <span>
                    {matched.district}, Brgy. {matched.barangay}
                  </span>
                </p>
              )}
            </div>
          ) : (
            <span className="text-sm text-muted">Select Quezon City school or university</span>
          )}
        </div>
        <ChevronDown className="h-4 w-4 text-muted shrink-0" />
      </button>

      {hasInvalidLegacy && (
        <p className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-1.5 leading-snug">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>
            &ldquo;{value}&rdquo; is not in the official Quezon City schools directory. Tap above to
            pick your verified QC school.
          </span>
        </p>
      )}

      <PickerSheetPortal
        open={open}
        onClose={() => setOpen(false)}
        title="Select Quezon City School"
        subtitle={`${QC_SCHOOLS.length} universities, colleges, senior high schools & TVET centers in QC`}
      >
        {/* Search & Category Chips */}
        <div className="px-4 pt-3 pb-2.5 space-y-2.5 border-b border-border/60 shrink-0 bg-surface">
          <div className="relative">
            <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search QCU, UP, Ateneo, BCP, FEU, Quesci, STI..."
              aria-label="Search Quezon City schools"
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-background border border-border text-xs font-medium text-foreground placeholder:text-muted focus:outline-none focus:border-primary"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear school search"
                data-compact-touch="true"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-surface-2 text-muted inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {QC_SCHOOL_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  data-compact-touch="true"
                  onClick={() => {
                    tapHaptic();
                    setCategory(cat);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-white shadow-sm'
                      : 'bg-surface-2 text-muted hover:text-foreground'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* School List */}
        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5 pb-[calc(var(--app-safe-bottom)+18px)]">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1.5">
              <GraduationCap className="h-8 w-8 text-muted mx-auto opacity-60" />
              <p className="text-xs font-bold text-foreground">No Quezon City school matched</p>
              <p className="text-[11px] text-muted">
                Try searching by acronym (QCU, UP, ADMU, BCP, TIP, FEU, STI) or switch to &ldquo;All&rdquo;.
              </p>
            </div>
          ) : (
            filtered.map((school) => {
              const isSelected = matched?.name === school.name;
              return (
                <button
                  key={school.name}
                  type="button"
                  onClick={() => {
                    tapHaptic();
                    onChange(school.name, school);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer active:scale-[0.99] ${
                    isSelected
                      ? 'bg-primary/10 border-primary/50 shadow-xs'
                      : 'bg-background/80 border-border/70 hover:border-primary/40'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-extrabold text-foreground leading-snug">
                      {school.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-[10px] font-bold text-primary">
                        {school.category}
                      </span>
                      {school.accredited && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-500/12 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="h-3 w-3" /> QCYDO Partner
                        </span>
                      )}
                      <span className="text-[10px] text-muted font-medium">
                        {school.district} · Brgy. {school.barangay}
                      </span>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="h-6 w-6 rounded-full bg-primary text-white inline-flex items-center justify-center shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </PickerSheetPortal>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 2. SEARCHABLE OFFICIAL 142 QUEZON CITY BARANGAYS PICKER
 * ────────────────────────────────────────────────────────────────────────── */
export interface QcBarangayPickerFieldProps {
  value: string;
  districtFilter?: string;
  onSelect: (entry: QcBarangayEntry) => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
  testId?: string;
}

export const QcBarangayPickerField: React.FC<QcBarangayPickerFieldProps> = ({
  value,
  districtFilter = '',
  onSelect,
  label = 'Barangay (Quezon City)',
  required = false,
  compact = false,
  testId = 'qc-barangay-picker',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeDistrict, setActiveDistrict] = useState<string>('All');

  const matched = useMemo(() => findOfficialQcBarangay(value), [value]);
  const hasInvalidLegacy = Boolean(value.trim() && !matched);

  const openPicker = () => {
    tapHaptic();
    setQuery('');
    // If user already picked a district and has no matched barangay yet, start on that district (or All if searching)
    setActiveDistrict(
      districtFilter && QC_DISTRICTS_CATALOG.some((d) => d.district === districtFilter)
        ? districtFilter
        : 'All'
    );
    setOpen(true);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_QC_BARANGAYS.filter((item) => {
      // When user actively types a search query, search across all 142 QC barangays so they never miss a result
      if (!q && activeDistrict !== 'All' && item.district !== activeDistrict) return false;
      if (!q) return true;
      const hay = [item.barangay, item.district, item.zipCode, ...item.hints]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, activeDistrict]);

  return (
    <div>
      {label && (
        <label className="text-xs font-bold text-muted block mb-1">
          {label}
          {required ? ' *' : ''}
        </label>
      )}
      <button
        type="button"
        data-testid={testId}
        onClick={openPicker}
        className={`w-full ${
          compact ? 'min-h-[44px] px-3' : 'min-h-[44px] px-3'
        } py-1.5 rounded-xl bg-background border text-left flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
          hasInvalidLegacy
            ? 'border-amber-400/90 bg-amber-50/40 dark:bg-amber-950/20'
            : 'border-border hover:border-primary/60 focus:outline-none focus:border-primary'
        }`}
      >
        <div className="min-w-0 flex-1">
          {value.trim() ? (
            <p className="text-xs font-bold text-foreground truncate">
              {matched ? matched.barangay : value}
            </p>
          ) : (
            <span className="text-xs text-muted truncate block">Select QC Barangay</span>
          )}
          {matched && (
            <p className="text-[10px] text-muted truncate">
              {matched.district} · ZIP {matched.zipCode}
            </p>
          )}
        </div>
        <ChevronDown className="h-4 w-4 text-muted shrink-0" />
      </button>

      {hasInvalidLegacy && (
        <p className="mt-1 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-1 leading-snug">
          <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
          <span>&ldquo;{value}&rdquo; is not a Quezon City barangay. Select from QC&apos;s 142 barangays.</span>
        </p>
      )}

      <PickerSheetPortal
        open={open}
        onClose={() => setOpen(false)}
        title="Select Quezon City Barangay"
        subtitle="142 official Quezon City barangays · District auto-updates on selection"
      >
        {/* Search & District Filter Chips */}
        <div className="px-4 pt-3 pb-2.5 space-y-2.5 border-b border-border/60 shrink-0 bg-surface">
          <div className="relative">
            <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search barangay or area (Commonwealth, Cubao, Novaliches...)"
              aria-label="Search Quezon City barangays"
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-background border border-border text-xs font-medium text-foreground placeholder:text-muted focus:outline-none focus:border-primary"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear barangay search"
                data-compact-touch="true"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-surface-2 text-muted inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {['All', ...QC_DISTRICTS_CATALOG.map((d) => d.district)].map((dist) => {
              const active = !query.trim() && activeDistrict === dist;
              return (
                <button
                  key={dist}
                  type="button"
                  data-compact-touch="true"
                  onClick={() => {
                    tapHaptic();
                    setQuery('');
                    setActiveDistrict(dist);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-white shadow-sm'
                      : 'bg-surface-2 text-muted hover:text-foreground'
                  }`}
                >
                  {dist === 'All' ? 'All (142)' : dist}
                </button>
              );
            })}
          </div>
        </div>

        {/* Barangay List */}
        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5 pb-[calc(var(--app-safe-bottom)+18px)]">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1.5">
              <MapPin className="h-8 w-8 text-muted mx-auto opacity-60" />
              <p className="text-xs font-bold text-foreground">No Quezon City barangay matched</p>
              <p className="text-[11px] text-muted">
                Only official Quezon City barangays (Districts 1–6) are eligible for QCYDO programs.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = matched?.barangay === item.barangay;
              return (
                <button
                  key={`${item.district}-${item.barangay}`}
                  type="button"
                  onClick={() => {
                    tapHaptic();
                    onSelect(item);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer active:scale-[0.99] ${
                    isSelected
                      ? 'bg-primary/10 border-primary/50 shadow-xs'
                      : 'bg-background/80 border-border/70 hover:border-primary/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-foreground leading-snug">
                      Brgy. {item.barangay}
                    </p>
                    <p className="text-[10.5px] text-muted mt-0.5 truncate">
                      {item.district} · Quezon City {item.zipCode}
                      {item.hints.length > 0 ? ` · ${item.hints.slice(0, 2).join(', ')}` : ''}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="h-6 w-6 rounded-full bg-primary text-white inline-flex items-center justify-center shrink-0">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </PickerSheetPortal>
    </div>
  );
};
