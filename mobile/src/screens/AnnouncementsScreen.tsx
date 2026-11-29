import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Megaphone, Search, RefreshCw, AlertTriangle, Info, Clock } from 'lucide-react';
import { getAnnouncements } from '../api/endpoints';
import type { AnnouncementItem } from '../types';
import { formatShortDate } from '../utils/sixStage';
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
import { PullToRefresh, StaggerList, StaggerItem } from '../components/MotionPrimitives';

type PriorityFilter = 'all' | 'urgent' | 'high' | 'normal';

export const AnnouncementsScreen: React.FC = () => {
  const navigate = useNavigate();
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<PriorityFilter>('all');
  const [selected, setSelected] = useState<AnnouncementItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAnnouncements();
      const list = res.data?.data || [];
      setAnnouncements(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setError(
        toFriendlyErrorMessage(err, "We're temporarily unable to load official announcements.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return announcements.filter((a) => {
      const p = String(a.priority || 'normal').toLowerCase();
      if (priority !== 'all' && p !== priority) return false;
      if (q) {
        const hay = `${a.title} ${a.message} ${a.sent_by || ''} ${a.target_group || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [announcements, priority, query]);

  const priorityTone = (p?: string): 'danger' | 'warning' | 'info' => {
    const v = String(p || '').toLowerCase();
    if (v === 'urgent' || v === 'critical') return 'danger';
    if (v === 'high') return 'warning';
    return 'info';
  };

  return (
    <PullToRefresh onRefresh={load}>
      <div className="flex flex-col flex-1">
        <SubScreenHeader
          title="Official Announcements"
          subtitle="Verified QCYDO & GovServe advisories"
          variant="navy"
          onBack={() => navigate(-1)}
          rightSlot={
            <button
              type="button"
              aria-label="Refresh announcements"
              onClick={() => void load()}
              className="h-10 w-10 rounded-xl bg-white/10 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          }
        />

        <div className="px-4 py-4 space-y-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bulletins, deadlines, or advisories..."
              className="w-full h-11 pl-10 pr-4 rounded-2xl bg-surface border border-border text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-primary"
            />
          </div>

          {/* Priority Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {([
              { id: 'all', label: `All (${announcements.length})` },
              { id: 'urgent', label: 'Urgent' },
              { id: 'high', label: 'High Priority' },
              { id: 'normal', label: 'General' },
            ] as const).map((chip) => {
              const active = priority === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  data-compact-touch="true"
                  onClick={() => setPriority(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface border-border text-muted'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {loading ? (
            <MobileLoading label="Loading official bulletins..." cards={3} />
          ) : error ? (
            <MobileError message={error} onRetry={load} />
          ) : filtered.length === 0 ? (
            <MobileEmpty
              icon={<Megaphone className="h-7 w-7" />}
              title="No Matching Announcements"
              description={
                query || priority !== 'all'
                  ? 'Try clearing your search or selecting All bulletins.'
                  : 'Official Quezon City Youth Development Office announcements will appear here.'
              }
            />
          ) : (
            <StaggerList className="space-y-3">
              {filtered.map((ann) => {
                const tone = priorityTone(ann.priority);
                return (
                  <StaggerItem key={ann.id}>
                    <MobileCard onClick={() => setSelected(ann)} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 ${
                              tone === 'danger'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                : tone === 'warning'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-blue-500/12 text-primary'
                            }`}
                          >
                            {tone === 'danger' ? (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            ) : (
                              <Info className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-primary truncate">
                            {ann.sent_by || 'QCYDO Official'}
                          </span>
                        </div>
                        <StatusPill
                          label={(ann.priority || 'Notice').toUpperCase()}
                          tone={tone}
                        />
                      </div>

                      <h2 className="font-heading font-extrabold text-sm text-foreground leading-snug">
                        {ann.title}
                      </h2>
                      <p className="text-xs text-muted line-clamp-3 leading-relaxed">
                        {ann.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60 text-[10.5px] text-muted">
                        <span className="truncate">
                          Audience: <strong className="text-foreground">{ann.target_group || 'All Scholars'}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Clock className="h-3 w-3" /> {formatShortDate(ann.created_at)}
                        </span>
                      </div>
                    </MobileCard>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          )}
        </div>

        <BottomSheet
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={selected?.title || 'Official Advisory'}
          subtitle={
            selected
              ? `${selected.sent_by || 'QCYDO'} • ${formatShortDate(selected.created_at)}`
              : undefined
          }
        >
          <div className="space-y-3">
            {selected?.target_group && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary text-[11px] font-bold">
                Target: {selected.target_group}
              </div>
            )}
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
              {selected?.message}
            </p>
          </div>
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
