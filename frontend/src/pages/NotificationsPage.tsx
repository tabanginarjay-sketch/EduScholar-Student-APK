import React, { useState, useEffect } from 'react';
import {
  Bell,
  CheckCheck,
  Trash2,
  Sliders,
  Search,
  CheckCircle2,
  DollarSign,
  Clock,
  Info,
  Moon,
  Mail,
  MessageSquare,
  ChevronRight,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  getSystemNotifications,
  saveSystemNotifications,
  mergeNotifications,
} from '../utils/systemNotifications';
import {
  markAllNotificationsRead,
  markNotificationRead,
  getMyNotifications,
} from '../api/notifications';
import type { AppNotification } from '../types';
import { Card, CardHeader, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/student/ui/PageHeader';
import { EmptyState } from '../components/student/ui/StateFeedback';
import { NotificationDetailModal } from '../components/notifications/NotificationDetailModal';
import { formatDate } from '../utils/cn';

const CATEGORY_TABS = [
  { id: 'all', label: 'All Updates' },
  { id: 'applications', label: 'Scholarship Status' },
  { id: 'disbursements', label: 'Disbursements' },
  { id: 'documents', label: 'Document Vault' },
  { id: 'reminders', label: 'Deadlines & Reminders' },
] as const;

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    getSystemNotifications(user)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');

  // Modals
  const [selectedNotif, setSelectedNotif] = useState<AppNotification | null>(null);
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Preference Settings
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(true);
  const [inAppAlerts, setInAppAlerts] = useState(true);
  const [quietHours, setQuietHours] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const refresh = async () => {
      const localScoped = getSystemNotifications(user);
      try {
        const res = await getMyNotifications();
        if (isMounted && res.data?.notifications && Array.isArray(res.data.notifications)) {
          const merged = mergeNotifications(localScoped, res.data.notifications);
          setNotifications(merged);
          return;
        }
      } catch {
        // Fallback to local scoped notifications
      }
      if (isMounted) {
        setNotifications(localScoped);
      }
    };

    refresh();
    window.addEventListener('qc_new_notification', refresh);
    return () => {
      isMounted = false;
      window.removeEventListener('qc_new_notification', refresh);
    };
  }, [user]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(updated);
    saveSystemNotifications(updated);
    try {
      await markAllNotificationsRead();
    } catch {
      // local updated
    }
    toast.success('All notifications marked as read.');
  };

  const handleToggleRead = async (id: string) => {
    const updated = notifications.map((n) => (n.id === id ? { ...n, read: !n.read } : n));
    setNotifications(updated);
    saveSystemNotifications(updated);
    try {
      await markNotificationRead(id);
    } catch {
      // local state updated
    }
  };

  const handleSelectNotification = async (item: AppNotification) => {
    if (!item.read) {
      await handleToggleRead(item.id);
    }
    setSelectedNotif(item);
  };

  const confirmDelete = (id: string) => {
    const updated = notifications.filter((n) => n.id !== id);
    setNotifications(updated);
    saveSystemNotifications(updated);
    setDeleteTargetId(null);
    toast.success('Notification removed.');
  };

  const filteredNotifs = notifications.filter((n) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      n.title.toLowerCase().includes(q) ||
      n.message.toLowerCase().includes(q);
    const typeStr = ((n as any).type || (n as any).category || '').toString().toLowerCase();
    const titleStr = n.title.toLowerCase();

    const matchesCategory =
      activeCategory === 'all' ||
      (activeCategory === 'applications' &&
        (typeStr.includes('application') || titleStr.includes('scholarship'))) ||
      (activeCategory === 'disbursements' &&
        (typeStr.includes('disburse') ||
          titleStr.includes('disburs') ||
          titleStr.includes('gcash'))) ||
      (activeCategory === 'documents' &&
        (titleStr.includes('vault') ||
          titleStr.includes('document') ||
          titleStr.includes('verified'))) ||
      (activeCategory === 'reminders' &&
        (typeStr.includes('deadline') || titleStr.includes('reminder')));

    const matchesRead =
      readFilter === 'all' ||
      (readFilter === 'unread' && !n.read) ||
      (readFilter === 'read' && n.read);

    return matchesSearch && matchesCategory && matchesRead;
  });

  const getNotificationIcon = (type?: string, title?: string) => {
    const t = (type || title || '').toLowerCase();
    if (t.includes('disburse') || t.includes('payment') || t.includes('gcash')) {
      return <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    }
    if (t.includes('vault') || t.includes('document') || t.includes('verified')) {
      return <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
    }
    if (t.includes('deadline') || t.includes('reminder')) {
      return <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    }
    if (t.includes('approve') || t.includes('scholarship')) {
      return <CheckCircle2 className="h-4 w-4 text-primary" />;
    }
    return <Info className="h-4 w-4 text-muted-foreground" />;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <PageHeader
        eyebrow="Activity & Alerts"
        title="Notifications"
        description="Real-time updates on your scholarship applications, disbursements, document verifications, and upcoming deadlines."
        badge={
          unreadCount > 0 ? (
            <Badge variant="primary" size="md">
              {unreadCount} Unread
            </Badge>
          ) : (
            <Badge variant="success" size="md">
              All Caught Up
            </Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPreferencesModal(true)}
              leftIcon={<Sliders className="h-4 w-4" />}
              className="flex-1 sm:flex-none"
            >
              Preferences
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
              leftIcon={<CheckCheck className="h-4 w-4" />}
              className="flex-1 sm:flex-none"
            >
              Mark All Read
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader className="border-b border-border/70 pb-4 space-y-3.5">
          {/* Scrollable Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors min-h-[36px] cursor-pointer ${
                    active
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search & Read Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search notifications..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 pl-9 pr-8 text-xs bg-slate-50 dark:bg-slate-800/80 border border-border text-foreground rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter by read status"
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value as any)}
              className="h-10 px-3 text-xs bg-slate-50 dark:bg-slate-800/80 border border-border text-foreground rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary sm:w-44"
            >
              <option value="all">All Statuses</option>
              <option value="unread">Unread Only</option>
              <option value="read">Read Only</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5">
          {filteredNotifs.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="No notifications found"
              description="Try switching categories or clearing your search filter."
              action={
                (activeCategory !== 'all' || readFilter !== 'all' || searchQuery) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setActiveCategory('all');
                      setReadFilter('all');
                      setSearchQuery('');
                    }}
                  >
                    Reset Filters
                  </Button>
                )
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredNotifs.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleSelectNotification(item)}
                  className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 cursor-pointer group ${
                    !item.read
                      ? 'bg-blue-50/50 dark:bg-blue-950/25 border-blue-200 dark:border-blue-900/70 hover:border-blue-400'
                      : 'bg-card border-border hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="h-10 w-10 rounded-xl bg-white dark:bg-slate-800 border border-border flex items-center justify-center shrink-0 mt-0.5">
                      {getNotificationIcon(item.type, item.title)}
                    </div>

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-blue-100/80 dark:bg-blue-950/80 px-2 py-0.5 rounded-md">
                          {(item as any).sender || 'QCYDO System'}
                        </span>
                        {!item.read && (
                          <span className="h-2 w-2 rounded-full bg-primary shrink-0" aria-label="Unread" />
                        )}
                      </div>

                      <h4 className="font-heading font-bold text-sm text-foreground group-hover:text-primary transition-colors leading-snug">
                        {item.title}
                      </h4>

                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 whitespace-pre-line">
                        {item.message}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-[11px] text-muted-foreground">
                        <span>
                          {formatDate(item.date || item.created_at || new Date().toISOString())}
                        </span>
                        <span>•</span>
                        <span className="text-primary font-semibold inline-flex items-center gap-0.5">
                          View details <ChevronRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleRead(item.id);
                      }}
                      title={item.read ? 'Mark as Unread' : 'Mark as Read'}
                      aria-label={item.read ? 'Mark as Unread' : 'Mark as Read'}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-primary hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <CheckCheck
                        className={`h-4 w-4 ${
                          item.read ? 'text-slate-300 dark:text-slate-600' : 'text-primary'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTargetId(item.id);
                      }}
                      title="Delete Notification"
                      aria-label="Delete Notification"
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Preferences Modal */}
      {showPreferencesModal && (
        <Modal
          isOpen={showPreferencesModal}
          onClose={() => setShowPreferencesModal(false)}
          title="Notification Preferences"
          description="Choose which channels you want to receive scholarship alerts through."
          footer={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setShowPreferencesModal(false);
                toast.success('Notification preferences saved.');
              }}
            >
              Save Preferences
            </Button>
          }
        >
          <div className="space-y-3 text-xs">
            {[
              {
                icon: <Mail className="h-5 w-5 text-primary" />,
                title: 'Email Notifications',
                desc: 'Application stage updates and disbursement summaries',
                checked: emailAlerts,
                onChange: setEmailAlerts,
              },
              {
                icon: <MessageSquare className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />,
                title: 'SMS / Mobile Alerts',
                desc: 'Urgent payout schedules and action-required alerts',
                checked: smsAlerts,
                onChange: setSmsAlerts,
              },
              {
                icon: <Bell className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />,
                title: 'In-App Alerts',
                desc: 'Live badge updates inside the student portal',
                checked: inAppAlerts,
                onChange: setInAppAlerts,
              },
              {
                icon: <Moon className="h-5 w-5 text-slate-600 dark:text-slate-300" />,
                title: 'Quiet Hours (10:00 PM – 6:00 AM)',
                desc: 'Mute non-urgent alerts overnight',
                checked: quietHours,
                onChange: setQuietHours,
              },
            ].map((pref) => (
              <label
                key={pref.title}
                className="flex items-center justify-between gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-border cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="shrink-0">{pref.icon}</div>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{pref.title}</p>
                    <p className="text-[11px] text-muted-foreground">{pref.desc}</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={pref.checked}
                  onChange={(e) => pref.onChange(e.target.checked)}
                  className="h-4 w-4 rounded text-primary focus:ring-primary cursor-pointer shrink-0"
                />
              </label>
            ))}
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <Modal
          isOpen={!!deleteTargetId}
          onClose={() => setDeleteTargetId(null)}
          title="Remove Notification"
          description="Are you sure you want to remove this notification from your inbox?"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setDeleteTargetId(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => confirmDelete(deleteTargetId)}
              >
                Delete
              </Button>
            </>
          }
        >
          <p className="text-xs text-muted-foreground">
            This item will be permanently removed from your Notification Center.
          </p>
        </Modal>
      )}

      {/* Notification Detail & Routing Modal */}
      <NotificationDetailModal
        notification={selectedNotif}
        isOpen={Boolean(selectedNotif)}
        onClose={() => setSelectedNotif(null)}
        userRole={user?.role}
      />
    </div>
  );
};
