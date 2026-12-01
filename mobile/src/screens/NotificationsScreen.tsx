import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  CheckCheck,
  Info,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  ChevronRight,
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
import { hapticSuccess, hapticError } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import {
  SubScreenHeader,
  MobileCard,
  MobileLoading,
  MobileEmpty,
  MobileError,
  BottomSheet,
  StatusPill,
} from '../components/MobilePrimitives';
import { StaggerList, StaggerItem, EASE_SMOOTH } from '../components/MotionPrimitives';

export const NotificationsScreen: React.FC = () => {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { refreshUnreadCount, subscribe } = useRealtime();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [selected, setSelected] = useState<AppNotification | null>(null);

  const loadNotifications = useCallback(async () => {
    setError(null);
    try {
      const res = await getMyNotifications();
      const raw = res.data?.notifications || [];
      const normalized: AppNotification[] = raw.map((n: any) => ({
        id: String(n.id),
        title: n.title || 'EduScholar Update',
        message: n.message || '',
        type: n.type || 'info',
        read: Boolean(n.read ?? n.is_read),
        created_at: n.created_at || new Date().toISOString(),
        sender: n.sender,
        link: n.link,
      }));
      setItems(normalized);
    } catch (err: any) {
      setError(toFriendlyErrorMessage(err, "We're temporarily unable to load your notifications."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    return subscribe('notifications', () => {
      loadNotifications();
    });
  }, [subscribe, loadNotifications]);

  const unreadCount = items.filter((n) => !n.read).length;
  const filtered = filter === 'unread' ? items.filter((n) => !n.read) : items;

  const handleOpenItem = async (item: AppNotification) => {
    setSelected(item);
    if (!item.read) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      try {
        await markNotificationRead(item.id);
        await refreshUnreadCount();
      } catch {
        // revert silently on reload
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

  const getTypeIcon = (type: string) => {
    const t = type.toLowerCase();
    if (t.includes('success') || t.includes('approv')) {
      return {
        icon: <CheckCircle2 className="h-4.5 w-4.5" />,
        cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
      };
    }
    if (t.includes('warn') || t.includes('alert') || t.includes('reject') || t.includes('revision')) {
      return {
        icon: <AlertTriangle className="h-4.5 w-4.5" />,
        cls: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
      };
    }
    if (t.includes('announce')) {
      return {
        icon: <Megaphone className="h-4.5 w-4.5" />,
        cls: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300',
      };
    }
    return {
      icon: <Info className="h-4.5 w-4.5" />,
      cls: 'bg-blue-50 text-primary dark:bg-blue-950/60 dark:text-blue-300',
    };
  };

  return (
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
              className="h-9 px-3 rounded-xl bg-white/15 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Read all
            </button>
          ) : undefined
        }
      />

      <div className="px-4 py-4 space-y-4">
        {/* Filter Chips */}
        <div className="flex items-center gap-2">
          {([
            { id: 'all', label: `All (${items.length})` },
            { id: 'unread', label: `Unread (${unreadCount})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-4 rounded-full text-xs font-bold transition-colors cursor-pointer ${filter === tab.id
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
            title={filter === 'unread' ? 'No unread alerts' : 'No notifications yet'}
            description="Application updates, document verification results, and disbursement notices will appear here."
          />
        ) : (
          <StaggerList className="space-y-2.5" staggerDelay={0.035}>
            {filtered.map((item) => {
              const style = getTypeIcon(item.type);
              return (
                <StaggerItem key={item.id}>
                  <MobileCard
                    onClick={() => handleOpenItem(item)}
                    className={`p-3.5 flex items-start gap-3 transition-colors duration-200 ${
                      !item.read ? 'border-primary/40 bg-blue-50/35 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${style.cls}`}
                    >
                      {style.icon}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-foreground truncate">{item.title}</p>
                        {!item.read && (
                          <span className="relative flex h-2 w-2 shrink-0" aria-label="Unread">
                            {!prefersReduced && (
                              <motion.span
                                animate={{ scale: [1, 1.8, 1], opacity: [0.65, 0, 0.65] }}
                                transition={{ duration: 2.2, repeat: Infinity, ease: EASE_SMOOTH }}
                                className="absolute inset-0 rounded-full bg-primary"
                              />
                            )}
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                        {item.message}
                      </p>
                      <p className="text-[10px] text-muted font-medium">
                        {formatShortDate(item.created_at)}
                        {item.sender ? ` • ${item.sender}` : ''}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted shrink-0 self-center" />
                  </MobileCard>
                </StaggerItem>
              );
            })}
          </StaggerList>
        )}
      </div>

      {/* Notification Detail Sheet */}
      <BottomSheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Notification'}
        subtitle={selected ? formatShortDate(selected.created_at) : undefined}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StatusPill label={selected.type || 'Update'} tone="info" />
              {selected.sender && (
                <span className="text-xs text-muted font-medium">From {selected.sender}</span>
              )}
            </div>
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
              {selected.message}
            </p>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
