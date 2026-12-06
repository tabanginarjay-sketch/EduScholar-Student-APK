import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Info,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  ChevronRight,
  FileText,
  GraduationCap,
  MessageSquare,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../api/endpoints';
import { useRealtime } from '../context/RealtimeContext';
import type { AppNotification } from '../types';
import { formatShortDate } from '../utils/sixStage';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { tapHaptic, hapticSelection, hapticSuccess, hapticError } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { resolveNotificationRoute } from '../utils/pushNotifications';
import {
  SubScreenHeader,
  MobileCard,
  MobileButton,
  MobileLoading,
  MobileEmpty,
  MobileError,
  BottomSheet,
  StatusPill,
} from '../components/MobilePrimitives';
import { PullToRefresh, StaggerList, StaggerItem } from '../components/MotionPrimitives';

type NotificationCategoryFilter =
  | 'all'
  | 'unread'
  | 'applications'
  | 'documents'
  | 'scholarships'
  | 'announcements'
  | 'support';

function classifyNotificationCategory(n: AppNotification): Exclude<NotificationCategoryFilter, 'all' | 'unread'> {
  const hay = `${n.category || ''} ${n.type || ''} ${n.title || ''}`.toLowerCase();
  if (/(document|vault|resubmit|cor|cog|grade|upload)/.test(hay)) return 'documents';
  if (/(support|ticket|message|chat|reply|help\s*desk)/.test(hay)) return 'support';
  if (/(announce|advisory|memo|bulletin)/.test(hay)) return 'announcements';
  if (/(opportunit|bursary|work.?study|renewal|deadline|new\s+scholarship)/.test(hay)) {
    return 'scholarships';
  }
  return 'applications';
}

function formatNotificationTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return formatShortDate(iso);
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins >= 0 && mins < 1) return 'Just now';
  if (mins >= 1 && mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs >= 1 && hrs < 24) return `${hrs}h ago`;
  const timeStr = dt.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  return `${formatShortDate(iso)} • ${timeStr}`;
}

function routeActionLabel(route: string): string {
  if (route.startsWith('/vault')) return 'Open Document Vault';
  if (route.startsWith('/tracker')) return 'Open 6-Stage Tracker';
  if (route.startsWith('/applications')) return 'View My Applications';
  if (route.startsWith('/opportunities')) return 'Explore Scholarships';
  if (route.startsWith('/renewal')) return 'Open Scholarship Renewal';
  if (route.startsWith('/announcements')) return 'View Announcements';
  if (route.startsWith('/messages')) return 'Open Messages & Support';
  if (route.startsWith('/scholar-id')) return 'Open Scholar ID';
  return 'Go to Dashboard';
}

export const NotificationsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { refreshUnreadCount, subscribe } = useRealtime();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [filter, setFilter] = useState<NotificationCategoryFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [selected, setSelected] = useState<AppNotification | null>(null);

  const loadNotifications = useCallback(async (): Promise<boolean> => {
    setError(null);
    try {
      const res = await getMyNotifications();
      const raw = res.data?.notifications || [];
      const normalized: AppNotification[] = raw.map((n: any) => ({
        id: String(n.id),
        title: n.title || 'EduScholar Update',
        message: n.message || '',
        type: n.type || 'info',
        category: n.category || undefined,
        read: Boolean(n.read ?? n.is_read),
        created_at: n.created_at || new Date().toISOString(),
        sender: n.sender,
        link: n.link,
      }));
      setItems(normalized);
      return true;
    } catch (err: any) {
      setError(toFriendlyErrorMessage(err, "We're temporarily unable to load your notifications."));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    return subscribe('notifications', () => {
      void loadNotifications();
    });
  }, [subscribe, loadNotifications]);

  const unreadCount = useMemo(() => items.filter((n) => !n.read).length, [items]);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    if (filter === 'unread') return items.filter((n) => !n.read);
    return items.filter((n) => classifyNotificationCategory(n) === filter);
  }, [items, filter]);

  const handleOpenItem = async (item: AppNotification) => {
    setSelected(item);
    if (!item.read) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      try {
        await markNotificationRead(item.id);
        await refreshUnreadCount();
      } catch {
        // revert silently on next reload
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      await refreshUnreadCount();
      hapticSuccess();
      playSound('submitSuccess', { fromUserGesture: true });
      toast.success('All notifications marked as read.');
    } catch {
      hapticError();
      playSound('error', { fromUserGesture: true });
      toast.error('Failed to mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const getCategoryVisual = (item: AppNotification) => {
    const t = String(item.type || '').toLowerCase();
    const cat = classifyNotificationCategory(item);

    if (t.includes('warn') || t.includes('alert') || t.includes('reject') || t.includes('error')) {
      return {
        icon: <AlertTriangle className="h-4.5 w-4.5" />,
        cls: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
        label: cat === 'documents' ? 'Document Action' : 'Important Alert',
        tone: 'warning' as const,
      };
    }
    if (t.includes('success') || t.includes('approv')) {
      return {
        icon: <CheckCircle2 className="h-4.5 w-4.5" />,
        cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
        label: cat === 'documents' ? 'Document Verified' : 'Approved',
        tone: 'success' as const,
      };
    }
    if (cat === 'announcements') {
      return {
        icon: <Megaphone className="h-4.5 w-4.5" />,
        cls: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
        label: 'Announcement',
        tone: 'info' as const,
      };
    }
    if (cat === 'documents') {
      return {
        icon: <FileText className="h-4.5 w-4.5" />,
        cls: 'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300',
        label: 'Document Vault',
        tone: 'info' as const,
      };
    }
    if (cat === 'scholarships') {
      return {
        icon: <GraduationCap className="h-4.5 w-4.5" />,
        cls: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
        label: 'Scholarships',
        tone: 'info' as const,
      };
    }
    if (cat === 'support') {
      return {
        icon: <MessageSquare className="h-4.5 w-4.5" />,
        cls: 'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300',
        label: 'Support Desk',
        tone: 'info' as const,
      };
    }
    return {
      icon: <Info className="h-4.5 w-4.5" />,
      cls: 'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300',
      label: 'Application Update',
      tone: 'info' as const,
    };
  };

  const selectedRoute = selected
    ? resolveNotificationRoute(selected.link, selected.category, selected.title)
    : null;
  const selectedVisual = selected ? getCategoryVisual(selected) : null;

  return (
    <PullToRefresh onRefresh={loadNotifications}>
      <div className="flex flex-col flex-1">
        <SubScreenHeader
          title="Notifications"
          subtitle={unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
          variant="navy"
          onBack={() => navigate(-1)}
          rightSlot={
            unreadCount > 0 ? (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAllRead}
                className="h-9 px-3 rounded-xl bg-white/16 border border-white/24 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 transition-transform"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Read all
              </button>
            ) : undefined
          }
        />

        <div className="px-4 py-4 space-y-4">
          {/* Category & Read-State Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {([
              { id: 'all', label: `All (${items.length})` },
              { id: 'unread', label: `Unread (${unreadCount})` },
              { id: 'applications', label: 'Applications' },
              { id: 'documents', label: 'Documents' },
              { id: 'scholarships', label: 'Scholarships' },
              { id: 'announcements', label: 'Announcements' },
              { id: 'support', label: 'Support' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-compact-touch="true"
                onClick={() => {
                  hapticSelection();
                  setFilter(tab.id);
                }}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  filter === tab.id
                    ? 'glass-pill-blue text-white'
                    : 'glass-tile text-muted hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <MobileLoading label="Loading notifications..." />
          ) : error ? (
            <MobileError message={error} onRetry={loadNotifications} />
          ) : filtered.length === 0 ? (
            <MobileEmpty
              icon={<Bell className="h-6 w-6" />}
              title={
                filter === 'unread'
                  ? 'No unread alerts'
                  : filter === 'all'
                  ? 'No notifications yet'
                  : `No ${filter} notifications`
              }
              description="Application updates, document verification results, announcements, and support replies will appear here."
              action={
                filter !== 'all' ? (
                  <MobileButton variant="outline" size="sm" onClick={() => setFilter('all')}>
                    View All ({items.length})
                  </MobileButton>
                ) : undefined
              }
            />
          ) : (
            <StaggerList className="space-y-2.5">
              {filtered.map((item) => {
                const style = getCategoryVisual(item);
                return (
                  <StaggerItem key={item.id}>
                    <MobileCard
                      onClick={() => void handleOpenItem(item)}
                      className={`p-3.5 flex items-start gap-3 transition-colors duration-200 ${
                        !item.read ? 'border-primary/40 bg-blue-50/40 dark:bg-blue-950/25' : ''
                      }`}
                    >
                      <div
                        className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${style.cls}`}
                      >
                        {style.icon}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs truncate ${
                              !item.read ? 'font-extrabold text-foreground' : 'font-bold text-foreground/90'
                            }`}
                          >
                            {item.title}
                          </p>
                          {!item.read && (
                            <span
                              aria-label="Unread"
                              className="inline-flex rounded-full h-2 w-2 shrink-0 bg-primary ring-2 ring-blue-400/35"
                            />
                          )}
                        </div>
                        <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                          {item.message}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[10px] font-bold text-[#1D4ED8] dark:text-sky-300">
                            {style.label}
                          </span>
                          <p className="text-[10px] text-muted font-medium truncate">
                            {formatNotificationTimestamp(item.created_at)}
                            {item.sender ? ` • ${item.sender}` : ''}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted shrink-0 self-center" />
                    </MobileCard>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          )}
        </div>

        {/* Notification Detail Sheet with Direct Deep-Link Navigation */}
        <BottomSheet
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={selected?.title || 'Notification'}
          subtitle={selected ? formatNotificationTimestamp(selected.created_at) : undefined}
        >
          {selected && selectedVisual && (
            <div className="space-y-4">
              <div className="flex items-center flex-wrap gap-2">
                <StatusPill label={selectedVisual.label} tone={selectedVisual.tone} dot />
                {selected.sender && (
                  <span className="text-xs text-muted font-medium">From {selected.sender}</span>
                )}
              </div>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                {selected.message}
              </p>
              {selectedRoute && selectedRoute !== '/notifications' && (
                <MobileButton
                  variant="primary"
                  size="md"
                  className="w-full"
                  onClick={() => {
                    tapHaptic();
                    const dest = selectedRoute;
                    setSelected(null);
                    navigate(dest);
                  }}
                >
                  <span>{routeActionLabel(selectedRoute)}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </MobileButton>
              )}
            </div>
          )}
        </BottomSheet>
      </div>
    </PullToRefresh>
  );
};
