import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  MessageSquare,
  LifeBuoy,
  HelpCircle,
  Send,
  Plus,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import {
  getConversations,
  getConversationMessages,
  sendChatMessage,
  getSupportTickets,
  createSupportTicket,
} from '../api/endpoints';
import type { ConversationThread, ChatMessageItem, SupportTicketItem } from '../types';
import { formatShortDate } from '../utils/sixStage';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { hapticSuccess, hapticError, hapticSelection } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import {
  SubScreenHeader,
  MobileCard,
  MobileButton,
  StatusPill,
  BottomSheet,
  MobileLoading,
  MobileEmpty,
} from '../components/MobilePrimitives';
import { ExpandableSection, EASE_SMOOTH, DURATION } from '../components/MotionPrimitives';

type SupportTab = 'chat' | 'tickets' | 'faqs';

const FAQ_ITEMS = [
  {
    q: 'How long is the document revision window if a file is rejected?',
    a: 'Applicants have a strict 5-day amendment window from the evaluator notice to upload corrected or clearer copies in My Applications or Document Vault.',
  },
  {
    q: 'How do I maintain my Quezon City scholarship each semester?',
    a: 'Keep your GWA within your scholarship track requirement, avoid failing/dropped marks, and submit your updated Certificate of Registration (COR) and Official Grades each term.',
  },
  {
    q: 'Where can I use my Digital Scholar ID QR Pass?',
    a: 'Present your Digital Scholar ID QR Pass during QCYDO verification, partner school registrar validation, and City Treasury grant payout schedules.',
  },
  {
    q: 'What are QCYDO Help Desk operating hours?',
    a: 'Live QCYDO Scholarship Evaluators are available Monday to Friday, 8:00 AM to 5:00 PM (Philippine Standard Time). Outside office hours, file a Support Ticket anytime.',
  },
];

function isHelpDeskOpenPHT(): boolean {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      weekday: 'short',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(now);
    const day = parts.find((p) => p.type === 'weekday')?.value || '';
    const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
    const isWeekday = !['Sat', 'Sun'].includes(day);
    return isWeekday && hour >= 8 && hour < 17;
  } catch {
    return false;
  }
}

export const MessagesSupportScreen: React.FC = () => {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { user } = useAuth();
  const { subscribe } = useRealtime();

  const [tab, setTab] = useState<SupportTab>('chat');
  const [deskOpen] = useState<boolean>(() => isHelpDeskOpenPHT());

  // Chat state
  const [conversations, setConversations] = useState<ConversationThread[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [chatLoading, setChatLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Tickets state
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('Application Inquiry');
  const [ticketPriority, setTicketPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [ticketDesc, setTicketDesc] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  // FAQ state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadConversations = useCallback(async () => {
    setChatLoading(true);
    try {
      const res = await getConversations();
      const list = res.data?.data || [];
      setConversations(list);
      if (list.length > 0 && !activeConvId) {
        setActiveConvId(list[0].conversation_id);
      }
    } catch {
      setConversations([]);
    } finally {
      setChatLoading(false);
    }
  }, [activeConvId]);

  const loadMessages = useCallback(async (convId: string) => {
    if (!convId) return;
    try {
      const res = await getConversationMessages(convId);
      setMessages(res.data?.data || []);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch {
      setMessages([]);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    try {
      const res = await getSupportTickets();
      setTickets(res.data?.data || []);
    } catch {
      setTickets([]);
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
    loadTickets();
  }, [loadConversations, loadTickets]);

  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId);
    }
  }, [activeConvId, loadMessages]);

  useEffect(() => {
    return subscribe('chat_messages', () => {
      if (activeConvId) loadMessages(activeConvId);
    });
  }, [subscribe, activeConvId, loadMessages]);

  const activeThread = conversations.find((c) => c.conversation_id === activeConvId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;

    const convId = activeConvId || `student-${user?.id}-desk`;
    setSending(true);
    try {
      const res = await sendChatMessage({
        conversation_id: convId,
        message: text,
        recipient_id: activeThread?.participant_id,
      });
      if (res.data?.data) {
        setMessages((prev) => [...prev, res.data.data]);
      } else {
        await loadMessages(convId);
      }
      setDraft('');
      hapticSuccess();
      playSound('submitSuccess');
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' }), 60);
    } catch (err: any) {
      hapticError();
      playSound('error');
      toast.error(toFriendlyErrorMessage(err, 'Could not send your message right now.'));
    } finally {
      setSending(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDesc.trim()) {
      hapticError();
      playSound('error', { fromUserGesture: true });
      toast.error('Please enter both a subject and description.');
      return;
    }
    setCreatingTicket(true);
    try {
      await createSupportTicket({
        subject: ticketSubject.trim(),
        category: ticketCategory,
        priority: ticketPriority,
        description: ticketDesc.trim(),
        applicant_name: user?.name,
        applicant_email: user?.email,
      });
      hapticSuccess();
      playSound('submitSuccess');
      toast.success('Support ticket submitted to QCYDO!');
      setShowNewTicket(false);
      setTicketSubject('');
      setTicketDesc('');
      await loadTickets();
    } catch (err: any) {
      hapticError();
      playSound('error');
      toast.error(toFriendlyErrorMessage(err, 'Could not submit your support ticket right now.'));
    } finally {
      setCreatingTicket(false);
    }
  };

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Messages & Support"
        subtitle="QCYDO Scholarship Help Desk"
        variant="navy"
        onBack={() => navigate(-1)}
        rightSlot={
          <StatusPill
            label={deskOpen ? 'Desk Open' : 'After Hours'}
            tone={deskOpen ? 'success' : 'neutral'}
            dot
          />
        }
      />

      <div className="px-4 pt-3 pb-4 space-y-4 flex-1 flex flex-col">
        {/* Segmented Control */}
        <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl glass-surface">
          {([
            { id: 'chat', label: 'Live Chat', icon: MessageSquare },
            { id: 'tickets', label: 'Tickets', icon: LifeBuoy },
            { id: 'faqs', label: 'FAQs', icon: HelpCircle },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[38px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${active
                  ? 'glass-pill-blue text-white'
                  : 'text-muted hover:text-foreground'
                  }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* LIVE CHAT TAB */}
        {tab === 'chat' && (
          <div className="flex-1 flex flex-col space-y-3">
            <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-900/60 flex items-center gap-2.5 text-xs">
              <Clock className="h-4 w-4 text-primary shrink-0" />
              <p className="text-muted leading-snug">
                <span className="font-bold text-foreground">QCYDO Desk Hours:</span> Mon–Fri,
                8:00 AM – 5:00 PM PHT.
              </p>
            </div>

            {conversations.length > 1 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {conversations.map((c) => (
                  <button
                    key={c.conversation_id}
                    type="button"
                    onClick={() => setActiveConvId(c.conversation_id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer ${activeConvId === c.conversation_id
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface border-border text-foreground'
                      }`}
                  >
                    {c.participant_name}
                  </button>
                ))}
              </div>
            )}

            <MobileCard className="flex-1 min-h-[300px] max-h-[54dvh] p-3.5 flex flex-col overflow-y-auto space-y-2.5">
              {chatLoading ? (
                <MobileLoading label="Loading conversation..." />
              ) : messages.length === 0 ? (
                <MobileEmpty
                  icon={<MessageSquare className="h-6 w-6" />}
                  title="Start a Conversation"
                  description="Send a message below to connect with your QCYDO Scholarship Evaluator."
                />
              ) : (
                messages.map((msg) => {
                  const isMine =
                    String(msg.sender_id) === String(user?.id) ||
                    msg.sender_role === 'student';
                  return (
                    <motion.div
                      key={msg.id}
                      initial={
                        prefersReduced
                          ? false
                          : { opacity: 0, x: isMine ? 14 : -14, scale: 0.97 }
                      }
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { duration: DURATION.small, ease: EASE_SMOOTH }
                      }
                      className={`flex flex-col max-w-[85%] ${isMine ? 'self-end items-end' : 'self-start items-start'
                        }`}
                    >
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${isMine
                          ? 'bg-primary text-white rounded-br-sm'
                          : 'bg-background border border-border text-foreground rounded-bl-sm'
                          }`}
                      >
                        {!isMine && (
                          <p className="text-[10px] font-bold text-primary mb-0.5">
                            {msg.sender_name || 'QCYDO Staff'}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap">{msg.message}</p>
                      </div>
                      <span className="text-[10px] text-muted mt-1 px-1">
                        {formatShortDate(msg.created_at)}
                      </span>
                    </motion.div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </MobileCard>

            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type your message to QCYDO..."
                className="flex-1 min-h-[46px] px-4 rounded-2xl glass-surface text-sm text-foreground focus:outline-none focus:border-primary"
              />
              <MobileButton
                type="submit"
                size="md"
                loading={sending}
                disabled={!draft.trim()}
                aria-label="Send message"
                className="px-4 shrink-0"
              >
                <Send className="h-4 w-4" />
              </MobileButton>
            </form>
          </div>
        )}

        {/* SUPPORT TICKETS TAB */}
        {tab === 'tickets' && (
          <div className="space-y-3">
            <MobileButton className="w-full" onClick={() => setShowNewTicket(true)}>
              <Plus className="h-4 w-4" /> File New Support Ticket
            </MobileButton>

            {ticketsLoading ? (
              <MobileLoading label="Loading your support tickets..." />
            ) : tickets.length === 0 ? (
              <MobileEmpty
                icon={<LifeBuoy className="h-6 w-6" />}
                title="No Support Tickets Yet"
                description="Need help with missing records, document revisions, or disbursement inquiries? File a ticket anytime."
              />
            ) : (
              <div className="space-y-2.5">
                {tickets.map((tk) => (
                  <MobileCard key={tk.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-mono text-muted">{tk.ticket_code}</p>
                        <h3 className="font-heading font-bold text-sm text-foreground">
                          {tk.subject}
                        </h3>
                      </div>
                      <StatusPill
                        label={tk.status}
                        tone={
                          tk.status === 'Resolved' || tk.status === 'Closed'
                            ? 'success'
                            : tk.status === 'In Progress'
                              ? 'info'
                              : 'warning'
                        }
                      />
                    </div>
                    <p className="text-xs text-muted leading-relaxed line-clamp-3">
                      {tk.description}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-muted pt-1 border-t border-border/60">
                      <span>{tk.category}</span>
                      <span>{formatShortDate(tk.created_at)}</span>
                    </div>
                  </MobileCard>
                ))}
              </div>
            )}
          </div>
        )}

        {/* FAQS TAB */}
        {tab === 'faqs' && (
          <div className="space-y-2.5">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <MobileCard key={faq.q} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      playSound('buttonPress', { fromUserGesture: true });
                      setOpenFaq(isOpen ? null : idx);
                    }}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span className="font-heading font-bold text-xs text-foreground leading-snug">
                      {faq.q}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted shrink-0" />
                    )}
                  </button>
                  <ExpandableSection open={isOpen}>
                    <div className="px-4 pb-4 text-xs text-muted leading-relaxed border-t border-border/50 pt-3">
                      {faq.a}
                    </div>
                  </ExpandableSection>
                </MobileCard>
              );
            })}
          </div>
        )}
      </div>

      {/* New Ticket BottomSheet */}
      <BottomSheet
        open={showNewTicket}
        onClose={() => setShowNewTicket(false)}
        title="File Support Ticket"
        subtitle="Routed directly to the QCYDO Scholarship Support Queue"
      >
        <form onSubmit={handleCreateTicket} className="space-y-3.5">
          <div>
            <label className="text-xs font-bold text-foreground block mb-1">Subject</label>
            <input
              type="text"
              required
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="e.g., Clarification on rejected COR document"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-foreground block mb-1">Category</label>
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-background border border-border text-xs font-medium text-foreground focus:outline-none focus:border-primary"
              >
                <option>Application Inquiry</option>
                <option>Document Verification</option>
                <option>Grant Disbursement</option>
                <option>Digital Scholar ID</option>
                <option>Technical Issue</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-foreground block mb-1">Priority</label>
              <select
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                className="w-full min-h-[44px] px-3 rounded-xl bg-background border border-border text-xs font-medium text-foreground focus:outline-none focus:border-primary"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-foreground block mb-1">Details</label>
            <textarea
              required
              rows={4}
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              placeholder="Describe your concern and include your application code if applicable..."
              className="w-full p-3.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <MobileButton type="submit" className="w-full" loading={creatingTicket}>
            Submit Support Ticket
          </MobileButton>
        </form>
      </BottomSheet>
    </div>
  );
};
