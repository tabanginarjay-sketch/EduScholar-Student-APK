import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  Clock,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Megaphone,
  Filter,
} from 'lucide-react';
import { getCalendarEvents } from '../api/endpoints';
import type { CalendarEventItem } from '../types';
import { formatShortDate, daysUntil } from '../utils/sixStage';
import { tapHaptic } from '../utils/serverConfig';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import {
  SubScreenHeader,
  MobileCard,
  StatusPill,
  MobileLoading,
  MobileEmpty,
  MobileError,
  BottomSheet,
} from '../components/MobilePrimitives';
import { PullToRefresh } from '../components/MotionPrimitives';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CATEGORY_FILTERS = ['All', 'Deadline', 'Announcement', 'Academic', 'Compliance'] as const;

function toYmd(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export const ScheduleScreen: React.FC = () => {
  const navigate = useNavigate();
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('All');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);

  const now = new Date();
  const todayStr = toYmd(now.getFullYear(), now.getMonth(), now.getDate());
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const evRes = await getCalendarEvents();
      const list = evRes.data?.data || [];
      setEvents(
        Array.isArray(list) ? [...list].sort((a, b) => a.date.localeCompare(b.date)) : []
      );
    } catch (err: any) {
      setError(
        toFriendlyErrorMessage(err, "We're temporarily unable to load your scholarship schedule.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const key = String(ev.date || '').slice(0, 10);
      if (!key) continue;
      const arr = map.get(key) || [];
      arr.push(ev);
      map.set(key, arr);
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; ymd: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, ymd: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, ymd: toYmd(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const visibleEvents = useMemo(() => {
    return events.filter((ev) => {
      if (selectedDate && String(ev.date).slice(0, 10) !== selectedDate) return false;
      if (
        category !== 'All' &&
        String(ev.category || '').toLowerCase() !== category.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [events, selectedDate, category]);

  const urgentCount = useMemo(
    () =>
      events.filter((e) => {
        const cd = daysUntil(e.date);
        return Boolean(cd && cd.days >= 0 && cd.days <= 14);
      }).length,
    [events]
  );

  const shiftMonth = (delta: number) => {
    tapHaptic();
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(null);
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <PullToRefresh onRefresh={load}>
      <div className="flex flex-col flex-1">
        <SubScreenHeader
          title="Smart Deadline Calendar"
          subtitle="Official QCYDO cutoffs, events & milestones"
          variant="navy"
          onBack={() => navigate(-1)}
          rightSlot={
            <button
              type="button"
              aria-label="Refresh calendar"
              onClick={() => void load()}
              className="h-10 w-10 rounded-xl bg-white/10 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          }
        />

        <div className="px-4 py-4 space-y-4">
          {/* Urgent 14-Day Alert Summary */}
          {urgentCount > 0 && (
            <MobileCard className="p-3.5 bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-950/45 dark:to-orange-950/25 border-amber-300/80 dark:border-amber-800/60 flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-amber-950 dark:text-amber-100">
                  {urgentCount} upcoming item{urgentCount > 1 ? 's' : ''} within 14 days
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  Tap any highlighted date below to inspect exact cutoffs.
                </p>
              </div>
            </MobileCard>
          )}

          {/* Interactive Monthly Calendar Grid */}
          <MobileCard className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous month"
                data-compact-touch="true"
                onClick={() => shiftMonth(-1)}
                className="h-9 w-9 rounded-xl bg-surface-2 text-foreground inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="text-center">
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  {monthLabel}
                </h2>
                {selectedDate && (
                  <button
                    type="button"
                    data-compact-touch="true"
                    onClick={() => setSelectedDate(null)}
                    className="text-[10.5px] font-bold text-primary cursor-pointer"
                  >
                    Showing {formatShortDate(selectedDate)} • Clear filter
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label="Next month"
                data-compact-touch="true"
                onClick={() => shiftMonth(1)}
                className="h-9 w-9 rounded-xl bg-surface-2 text-foreground inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((w) => (
                <span key={w} className="text-[10px] font-extrabold text-muted py-1">
                  {w}
                </span>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.ymd) {
                  return <span key={`empty-${idx}`} className="h-9" />;
                }
                const dayEvents = eventsByDate.get(cell.ymd) || [];
                const isToday = cell.ymd === todayStr;
                const isSelected = cell.ymd === selectedDate;
                const hasDeadline = dayEvents.some(
                  (e) => String(e.category).toLowerCase() === 'deadline'
                );
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    data-compact-touch="true"
                    onClick={() => {
                      tapHaptic();
                      setSelectedDate((prev) => (prev === cell.ymd ? null : cell.ymd));
                    }}
                    className={`h-9 rounded-xl flex flex-col items-center justify-center text-xs font-bold relative transition-all cursor-pointer tabular-nums ${isSelected
                      ? 'bg-primary text-white shadow-xs'
                      : isToday
                        ? 'bg-blue-50 dark:bg-blue-950/70 text-primary ring-1 ring-primary/50'
                        : dayEvents.length > 0
                          ? 'bg-surface-2/80 text-foreground'
                          : 'text-foreground/80 hover:bg-surface-2/50'
                      }`}
                  >
                    <span>{cell.day}</span>
                    {dayEvents.length > 0 && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full mt-0.5 ${isSelected
                          ? 'bg-amber-300'
                          : hasDeadline
                            ? 'bg-rose-500'
                            : 'bg-primary'
                          }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[10.5px] text-muted">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Deadline
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-primary" /> Event / Notice
                </span>
              </div>
              <button
                type="button"
                data-compact-touch="true"
                onClick={() => navigate('/announcements')}
                className="font-bold text-primary inline-flex items-center gap-1 cursor-pointer"
              >
                <Megaphone className="h-3 w-3" /> Bulletins
              </button>
            </div>
          </MobileCard>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <Filter className="h-3.5 w-3.5 text-muted shrink-0 mr-0.5" />
            {CATEGORY_FILTERS.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  data-compact-touch="true"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${active
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface border-border text-muted'
                    }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Filtered Agenda List */}
          {loading ? (
            <MobileLoading label="Loading QCYDO calendar..." cards={3} />
          ) : error ? (
            <MobileError message={error} onRetry={load} />
          ) : visibleEvents.length === 0 ? (
            <MobileEmpty
              icon={<CalendarIcon className="h-7 w-7" />}
              title={selectedDate ? 'No Events on Selected Date' : 'No Scheduled Dates Yet'}
              description={
                selectedDate
                  ? 'Clear the date filter above to see all upcoming QCYDO deadlines and events.'
                  : 'Official submission deadlines, qualifying exams, and scholarship milestones appear here.'
              }
            />
          ) : (
            <div className="space-y-2.5">
              {visibleEvents.map((ev) => {
                const cd = daysUntil(ev.date);
                const isDeadline = String(ev.category).toLowerCase() === 'deadline';
                return (
                  <MobileCard
                    key={ev.id}
                    onClick={() => setSelectedEvent(ev)}
                    className="p-4 flex items-start gap-3.5"
                  >
                    <div
                      className={`h-12 w-12 rounded-2xl flex flex-col items-center justify-center shrink-0 leading-none ${isDeadline
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300'
                        : 'bg-blue-50 dark:bg-blue-950/60 text-primary'
                        }`}
                    >
                      <span className="text-[10px] font-extrabold uppercase">
                        {new Date(ev.date).toLocaleDateString('en-US', { month: 'short' })}
                      </span>
                      <span className="font-heading font-extrabold text-base mt-0.5 tabular-nums">
                        {new Date(ev.date).getDate()}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-heading font-extrabold text-sm text-foreground leading-snug">
                          {ev.title}
                        </h3>
                        {cd && (
                          <StatusPill
                            label={cd.label}
                            tone={cd.urgent ? 'danger' : cd.days < 0 ? 'neutral' : 'info'}
                          />
                        )}
                      </div>
                      <p className="text-xs text-muted inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {formatShortDate(ev.date)}
                          {ev.time ? ` • ${ev.time}` : ''} • {ev.category}
                        </span>
                      </p>
                      {ev.description && (
                        <p className="text-xs text-muted line-clamp-2 leading-relaxed pt-0.5">
                          {ev.description}
                        </p>
                      )}
                    </div>
                  </MobileCard>
                );
              })}
            </div>
          )}
        </div>

        <BottomSheet
          open={Boolean(selectedEvent)}
          onClose={() => setSelectedEvent(null)}
          title={selectedEvent?.title || 'Calendar Milestone'}
          subtitle={
            selectedEvent
              ? `${formatShortDate(selectedEvent.date)}${selectedEvent.time ? ` • ${selectedEvent.time}` : ''} • ${selectedEvent.category}`
              : undefined
          }
        >
          <div className="space-y-3">
            {selectedEvent?.targetAudience && (
              <div className="px-3 py-2 rounded-xl bg-surface-2 text-xs text-foreground">
                <span className="text-muted">Audience: </span>
                <strong>{selectedEvent.targetAudience}</strong>
              </div>
            )}
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
              {selectedEvent?.description || 'Official Quezon City Youth Development Office milestone.'}
            </p>
          </div>
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
