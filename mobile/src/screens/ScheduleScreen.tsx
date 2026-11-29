import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Megaphone, Clock, RefreshCw } from 'lucide-react';
import { getCalendarEvents, getAnnouncements } from '../api/endpoints';
import type { CalendarEventItem, AnnouncementItem } from '../types';
import { formatShortDate, daysUntil } from '../utils/sixStage';
import {
  SubScreenHeader,
  MobileCard,
  StatusPill,
  MobileLoading,
  MobileEmpty,
  BottomSheet,
} from '../components/MobilePrimitives';

export const ScheduleScreen: React.FC = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'events' | 'announcements'>('events');
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAnn, setSelectedAnn] = useState<AnnouncementItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [evRes, annRes] = await Promise.allSettled([
        getCalendarEvents(),
        getAnnouncements(),
      ]);
      if (evRes.status === 'fulfilled') {
        const list = evRes.value.data?.data || [];
        setEvents(
          Array.isArray(list) ? [...list].sort((a, b) => a.date.localeCompare(b.date)) : []
        );
      }
      if (annRes.status === 'fulfilled') {
        const list = annRes.value.data?.data || [];
        setAnnouncements(Array.isArray(list) ? list : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Schedule & Notices"
        subtitle="Deadlines, exams & QCYDO bulletins"
        variant="navy"
        onBack={() => navigate(-1)}
        rightSlot={
          <button
            type="button"
            aria-label="Refresh schedule"
            onClick={load}
            className="h-10 w-10 rounded-xl bg-white/10 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        }
      />

      <div className="px-4 py-4 space-y-4">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-surface-2">
          {([
            { id: 'events', label: `Calendar (${events.length})`, icon: Calendar },
            { id: 'announcements', label: `Notices (${announcements.length})`, icon: Megaphone },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active ? 'bg-surface text-primary shadow-xs' : 'text-muted'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <MobileLoading label="Loading QCYDO calendar..." cards={3} />
        ) : tab === 'events' ? (
          events.length === 0 ? (
            <MobileEmpty
              icon={<Calendar className="h-7 w-7" />}
              title="No Scheduled Dates Yet"
              description="Submission deadlines, qualifying exam dates, and Treasury payout schedules will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {events.map((ev) => {
                const cd = daysUntil(ev.date);
                return (
                  <MobileCard key={ev.id} className="p-4 flex items-start gap-3.5">
                    <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex flex-col items-center justify-center shrink-0 leading-none">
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
                        <p className="text-xs text-muted leading-relaxed pt-1">{ev.description}</p>
                      )}
                    </div>
                  </MobileCard>
                );
              })}
            </div>
          )
        ) : announcements.length === 0 ? (
          <MobileEmpty
            icon={<Megaphone className="h-7 w-7" />}
            title="No QCYDO Bulletins Yet"
            description="Official Quezon City Youth Development Office advisories will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {announcements.map((ann) => (
              <MobileCard
                key={ann.id}
                onClick={() => setSelectedAnn(ann)}
                className="p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
                    {ann.sent_by || 'QCYDO Bulletin'}
                  </span>
                  <span className="text-[11px] text-muted">{formatShortDate(ann.created_at)}</span>
                </div>
                <h3 className="font-heading font-extrabold text-sm text-foreground leading-snug">
                  {ann.title}
                </h3>
                <p className="text-xs text-muted line-clamp-2 leading-relaxed">{ann.message}</p>
              </MobileCard>
            ))}
          </div>
        )}
      </div>

      <BottomSheet
        open={Boolean(selectedAnn)}
        onClose={() => setSelectedAnn(null)}
        title={selectedAnn?.title || 'Notice'}
        subtitle={
          selectedAnn
            ? `${selectedAnn.sent_by || 'QCYDO'} • ${formatShortDate(selectedAnn.created_at)}`
            : undefined
        }
      >
        <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
          {selectedAnn?.message}
        </p>
      </BottomSheet>
    </div>
  );
};
