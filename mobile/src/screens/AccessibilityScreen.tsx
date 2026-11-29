import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Type,
  Contrast,
  Sparkles,
  Hand,
  Sun,
  Moon,
  RotateCcw,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme, type FontScale } from '../context/ThemeContext';
import { tapHaptic } from '../utils/serverConfig';
import { SubScreenHeader, MobileCard, MobileButton, StatusPill } from '../components/MobilePrimitives';

const FONT_OPTIONS: Array<{ id: FontScale; label: string; sample: string }> = [
  { id: 'sm', label: 'Compact', sample: 'Aa' },
  { id: 'md', label: 'Default', sample: 'Aa' },
  { id: 'lg', label: 'Large', sample: 'Aa' },
  { id: 'xl', label: 'XL', sample: 'Aa' },
];

export const AccessibilityScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    theme,
    setTheme,
    fontScale,
    setFontScale,
    highContrast,
    setHighContrast,
    reducedMotion,
    setReducedMotion,
    largeTouchTargets,
    setLargeTouchTargets,
    resetAccessibility,
  } = useTheme();

  const toggleRow = (
    label: string,
    description: string,
    icon: React.ReactNode,
    checked: boolean,
    onChange: (next: boolean) => void
  ) => (
    <div className="flex items-center justify-between gap-3 py-3 border-t border-border/70 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3 min-w-0">
        <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 mt-0.5">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-foreground leading-snug">{label}</p>
          <p className="text-[11px] text-muted leading-relaxed mt-0.5">{description}</p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        data-compact-touch="true"
        onClick={() => {
          tapHaptic();
          onChange(!checked);
        }}
        className={`relative h-7 w-12 rounded-full transition-colors shrink-0 cursor-pointer ${
          checked ? 'bg-primary' : 'bg-surface-2 border border-border'
        }`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Accessibility"
        subtitle="Readability, contrast & comfort"
        variant="navy"
        onBack={() => navigate(-1)}
      />

      <div className="px-4 py-4 space-y-4">
        {/* Live Readability Preview */}
        <MobileCard className="p-4 space-y-2.5 border-primary/25">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-primary">
              <Eye className="h-3.5 w-3.5" /> Live Preview
            </span>
            <StatusPill
              label={highContrast ? 'High Contrast' : theme === 'dark' ? 'Dark Mode' : 'Standard'}
              tone="info"
            />
          </div>
          <h2 className="font-heading font-extrabold text-base text-foreground leading-snug">
            Quezon City Youth Development Office
          </h2>
          <p className="text-xs text-muted leading-relaxed">
            Your application status, upcoming deadlines, and Digital Scholar ID automatically adapt to these readability settings across every screen.
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> Changes save automatically on this device
          </div>
        </MobileCard>

        {/* Text Size Selector */}
        <MobileCard className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-primary" />
            <h2 className="font-heading font-extrabold text-sm text-foreground">Text Size</h2>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {FONT_OPTIONS.map((opt) => {
              const active = fontScale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    tapHaptic();
                    setFontScale(opt.id);
                  }}
                  className={`min-h-[54px] rounded-2xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-background border-border text-foreground'
                  }`}
                >
                  <span
                    className={`font-heading font-extrabold leading-none ${
                      opt.id === 'sm'
                        ? 'text-xs'
                        : opt.id === 'md'
                        ? 'text-sm'
                        : opt.id === 'lg'
                        ? 'text-base'
                        : 'text-lg'
                    }`}
                  >
                    {opt.sample}
                  </span>
                  <span className={`text-[10px] font-bold ${active ? 'text-blue-100' : 'text-muted'}`}>
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </MobileCard>

        {/* Color Theme */}
        <MobileCard className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="h-4 w-4 text-primary" />
            ) : (
              <Sun className="h-4 w-4 text-primary" />
            )}
            <h2 className="font-heading font-extrabold text-sm text-foreground">Display Theme</h2>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                setTheme('light');
              }}
              className={`min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                theme === 'light'
                  ? 'bg-blue-50 border-primary text-primary'
                  : 'bg-background border-border text-muted'
              }`}
            >
              <Sun className="h-4 w-4" /> Light Mode
            </button>
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                setTheme('dark');
              }}
              className={`min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                theme === 'dark'
                  ? 'bg-blue-950/60 border-primary text-blue-300'
                  : 'bg-background border-border text-muted'
              }`}
            >
              <Moon className="h-4 w-4" /> Dark Mode
            </button>
          </div>
        </MobileCard>

        {/* Visual & Motor Comfort Toggles */}
        <MobileCard className="p-4">
          {toggleRow(
            'High Contrast Mode',
            'Sharpens text, borders, and focus outlines for bright sunlight or low-vision readability.',
            <Contrast className="h-4 w-4" />,
            highContrast,
            setHighContrast
          )}
          {toggleRow(
            'Reduce Motion',
            'Minimizes screen transitions and animations across tabs and cards.',
            <Sparkles className="h-4 w-4" />,
            reducedMotion,
            setReducedMotion
          )}
          {toggleRow(
            'Larger Touch Targets',
            'Expands buttons and action controls for easier one-handed tapping.',
            <Hand className="h-4 w-4" />,
            largeTouchTargets,
            setLargeTouchTargets
          )}
        </MobileCard>

        <MobileButton
          variant="outline"
          size="md"
          className="w-full"
          onClick={() => {
            tapHaptic();
            resetAccessibility();
            toast.success('Accessibility settings reset to defaults.');
          }}
        >
          <RotateCcw className="h-4 w-4" /> Reset to Default Comfort Settings
        </MobileButton>
      </div>
    </div>
  );
};
