import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  HelpCircle,
  Search,
  Plus,
  ChevronDown,
  ChevronUp,
  Ticket,
  MessageSquare,
  PhoneCall,
  ArrowLeft,
  ArrowRight,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/student/ui/PageHeader';
import { EmptyState } from '../components/student/ui/StateFeedback';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/cn';
import { createTicket, getTickets } from '../api/tickets';
import { AdminLiveChatDashboard } from '../components/admin/AdminLiveChatDashboard';

interface FAQItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  roleScope?: string;
}

interface SupportTicket {
  id: string;
  title: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  date: string;
  description: string;
}

const ALL_ROLE_FAQS: FAQItem[] = [
  // Student FAQs
  {
    id: 'faq-std-1',
    category: 'scholarships',
    roleScope: 'student',
    question: 'How do I check if I meet the eligibility criteria for merit scholarships?',
    answer:
      'Each scholarship listing displays its eligibility track and required credentials. Click "View Details" on any scholarship card to review GWA, residency, and document requirements before applying.',
  },
  {
    id: 'faq-std-2',
    category: 'documents',
    roleScope: 'student',
    question: 'What file formats and size limits apply to Document Vault uploads?',
    answer:
      'The Document Vault accepts PDF, PNG, and JPG files up to 10 MB per file. Ensure scans are clear and legible so QCYDO evaluators can verify them without returning your application.',
  },
  {
    id: 'faq-std-3',
    category: 'disbursement',
    roleScope: 'student',
    question: 'When are scholarship funds disbursed to my account?',
    answer:
      'Approved scholarship grants follow the official six-stage QCYDO workflow and are disbursed per the academic calendar via your registered payout channel (Landbank ATM / authorized payout).',
  },

  // School Coordinator FAQs
  {
    id: 'faq-coor-1',
    category: 'registrar_csv',
    roleScope: 'school_coordinator',
    question: 'How do I upload and parse a batch enrollment CSV in the Batch Verification Hub?',
    answer:
      'Navigate to Batch Verification, download the official .csv template, paste your university registrar matriculation roster, and drag-and-drop the file into the upload zone. The system automatically cross-audits unit loads and semestral GWA.',
  },
  {
    id: 'faq-coor-2',
    category: 'academic_retention',
    roleScope: 'school_coordinator',
    question: 'What retention threshold does the system enforce for Tertiary Merit Scholarships?',
    answer:
      'Tertiary Merit scholars must maintain a minimum cumulative GWA of 2.50 with at least 15 enrolled academic units. Scholars with GWA > 2.50 are automatically flagged as GWA Deficient for counseling.',
  },
  {
    id: 'faq-coor-3',
    category: 'coordinator_tools',
    roleScope: 'school_coordinator',
    question: 'How do I inspect original COR and TOR documentary attachments before endorsing?',
    answer:
      'Click "Inspect COR & TOR" on any student record. The Document Viewer allows side-by-side comparison of system data against the university registrar official stamp and watermark.',
  },
  {
    id: 'faq-coor-4',
    category: 'coordinator_tools',
    roleScope: 'school_coordinator',
    question: 'How does endorsing a scholar update the QCYDO Admin review queue?',
    answer:
      'Clicking "Endorse to Admin" flags the record as School Endorsed and pushes it directly into the QCYDO Scholarship Admin approval queue with full audit history.',
  },

  // Treasury FAQs
  {
    id: 'faq-tre-1',
    category: 'reconciliation',
    roleScope: 'treasury',
    question: 'How does the automated Treasury Reconciliation matching engine work?',
    answer:
      'The reconciliation module cross-references QCYDO approved grant amounts against bank payout transaction files using reference hashing. Any discrepancy or bank fee is flagged for manual review.',
  },
  {
    id: 'faq-tre-2',
    category: 'banking_channels',
    roleScope: 'treasury',
    question: 'What is the procedure for failed GCash e-wallet disbursements?',
    answer:
      'Failed or bounced e-wallet disbursements are categorized as "Uncredited". The Treasury officer can click "Re-queue Payout" or switch the beneficiary channel to Landbank Over-the-Counter.',
  },
  {
    id: 'faq-tre-3',
    category: 'audit_compliance',
    roleScope: 'treasury',
    question: 'How do I generate liquidation certificates for Commission on Audit (COA) compliance?',
    answer:
      'Under Treasury Reports, select the term budget pool (e.g. QCSP Fund 2026) and click "Export COA Liquidation Voucher" to produce an audited PDF ledger with disbursement checksums.',
  },
];

export const SupportPage: React.FC = () => {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    const fetchDbTickets = async () => {
      try {
        const res = await getTickets();
        if (res.data?.data && res.data.data.length > 0) {
          const mapped: SupportTicket[] = res.data.data.map((t) => ({
            id: t.ticket_code,
            title: t.subject,
            category: t.category,
            priority: (t.priority as any) || 'Medium',
            status: (t.status as any) || 'Open',
            date: t.created_at
              ? t.created_at.split('T')[0]
              : new Date().toISOString().split('T')[0],
            description: t.description,
          }));
          setTickets(mapped);
        }
      } catch (err) {
        console.warn('Failed to load tickets from API:', err);
      }
    };
    fetchDbTickets();
  }, [user]);

  const [faqCategory, setFaqCategory] = useState<string>('all');
  const [faqSearch, setFaqSearch] = useState('');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>(null);

  // Ticket Modal Form
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketCategory, setTicketCategory] = useState(
    user?.role === 'school_coordinator'
      ? 'Registrar CSV Upload'
      : user?.role === 'treasury'
      ? 'Bank Reconciliation'
      : 'Scholarship Application Status'
  );
  const [ticketPriority, setTicketPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [ticketDesc, setTicketDesc] = useState('');
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const filteredFaqs = ALL_ROLE_FAQS.filter((faq) => {
    if (user?.role === 'school_coordinator' && faq.roleScope !== 'school_coordinator') return false;
    if (user?.role === 'treasury' && faq.roleScope !== 'treasury') return false;
    if (user?.role === 'student' && faq.roleScope !== 'student') return false;

    const matchesCategory = faqCategory === 'all' || faq.category === faqCategory;
    const q = faqSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      faq.question.toLowerCase().includes(q) ||
      faq.answer.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketTitle.trim() || !ticketDesc.trim()) {
      toast.error('Please fill in both the ticket subject and description.');
      return;
    }

    setIsSubmittingTicket(true);
    try {
      const res = await createTicket({
        subject: ticketTitle.trim(),
        category: ticketCategory,
        priority: ticketPriority as any,
        description: ticketDesc.trim(),
        applicant_name: user?.name,
        applicant_email: user?.email,
      });

      if (res.data?.data) {
        const created = res.data.data;
        const newTicket: SupportTicket = {
          id: created.ticket_code,
          title: created.subject,
          category: created.category,
          priority: created.priority as any,
          status: created.status as any,
          date: created.created_at.split('T')[0],
          description: created.description,
        };
        setTickets((prev) => [newTicket, ...prev]);
        setShowTicketModal(false);
        setTicketTitle('');
        setTicketDesc('');
        toast.success(
          `Support Ticket #${created.ticket_code} submitted! You can also follow up in Messages & Live Support.`
        );
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit support ticket.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const getBackNav = () => {
    switch (user?.role) {
      case 'student':
        return { label: 'Dashboard', path: '/dashboard' };
      case 'school_coordinator':
        return { label: 'Coordinator Portal', path: '/school/portal' };
      case 'admin':
      case 'system_admin':
        return { label: 'Admin Dashboard', path: '/admin/dashboard' };
      case 'supervisor':
        return { label: 'Supervisor Portal', path: '/supervisor/evaluations' };
      case 'treasury':
        return { label: 'Treasury Portal', path: '/treasury/budget' };
      default:
        return { label: 'E-SCHOLAR Hub', path: '/e-scholar' };
    }
  };
  const backNav = getBackNav();

  const isOfficer = user?.role !== 'student';
  const [activeSupportTab, setActiveSupportTab] = useState<'live_chat_queue' | 'tickets_faq'>(
    isOfficer ? 'live_chat_queue' : 'tickets_faq'
  );

  const activeTicketCount = tickets.filter(
    (t) => t.status !== 'Resolved' && t.status !== 'Closed'
  ).length;

  const faqTabs =
    user?.role === 'school_coordinator'
      ? [
          { id: 'all', label: 'All Topics' },
          { id: 'registrar_csv', label: 'Registrar CSV' },
          { id: 'academic_retention', label: 'Retention & GWA' },
          { id: 'coordinator_tools', label: 'Endorsement Tools' },
        ]
      : user?.role === 'treasury'
      ? [
          { id: 'all', label: 'All Topics' },
          { id: 'reconciliation', label: 'Reconciliation' },
          { id: 'banking_channels', label: 'Bank & GCash' },
          { id: 'audit_compliance', label: 'COA Audit' },
        ]
      : [
          { id: 'all', label: 'All Topics' },
          { id: 'scholarships', label: 'Scholarships' },
          { id: 'documents', label: 'Documents' },
          { id: 'disbursement', label: 'Disbursement' },
        ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="space-y-3">
        <Link
          to={backNav.path}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to {backNav.label}
        </Link>

        <PageHeader
          eyebrow={isOfficer ? 'Administrative Support Console' : 'QCYDO Help Desk'}
          title={isOfficer ? 'Help Desk & System Support' : 'Help Desk & Support'}
          description={
            isOfficer
              ? 'Manage live chat queues, resolve student inquiry tickets, and review operational guidance.'
              : 'Find answers to common scholarship questions, message the live helpdesk, or submit an official support ticket.'
          }
          actions={
            !isOfficer ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => setShowTicketModal(true)}
                leftIcon={<Plus className="h-4 w-4" />}
                className="w-full sm:w-auto"
              >
                New Support Ticket
              </Button>
            ) : undefined
          }
        />
      </div>

      {/* Staff Tab Switcher (Preserved for Admin / Officers) */}
      {isOfficer && (
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-200/60 dark:bg-slate-800/80 rounded-2xl w-fit text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveSupportTab('live_chat_queue')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeSupportTab === 'live_chat_queue'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-foreground'
            }`}
          >
            Live Chat Support Queue
          </button>
          <button
            type="button"
            onClick={() => setActiveSupportTab('tickets_faq')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeSupportTab === 'tickets_faq'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-foreground'
            }`}
          >
            Ticket Inbox &amp; Knowledge Base
          </button>
        </div>
      )}

      {isOfficer && activeSupportTab === 'live_chat_queue' ? (
        <AdminLiveChatDashboard />
      ) : (
        <>
          {/* Quick Support Channels */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link to="/messages" className="block">
              <Card hoverEffect className="h-full p-5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-muted-foreground">Real-Time Chat</p>
                  <p className="font-heading font-bold text-base text-foreground">
                    Live Support Desk
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary pt-1">
                    Open Messages <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="h-11 w-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center shrink-0 border border-blue-200/70 dark:border-blue-900">
                  <MessageSquare className="h-5 w-5" />
                </div>
              </Card>
            </Link>

            <Card className="p-5 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">QCYDO Office Hours</p>
                <p className="font-heading font-bold text-base text-foreground">
                  Mon – Fri, 8AM – 5PM
                </p>
                <p className="text-xs text-muted-foreground">Philippine Standard Time (PHT)</p>
              </div>
              <div className="h-11 w-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200/70 dark:border-emerald-900">
                <PhoneCall className="h-5 w-5" />
              </div>
            </Card>

            <Card className="p-5 flex items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Active Tickets</p>
                <p className="font-heading font-bold text-base text-foreground">
                  {activeTicketCount} Open / In Progress
                </p>
                <p className="text-xs text-muted-foreground">
                  {tickets.length} total ticket{tickets.length === 1 ? '' : 's'} submitted
                </p>
              </div>
              <div className="h-11 w-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-200/70 dark:border-indigo-900">
                <Ticket className="h-5 w-5" />
              </div>
            </Card>
          </div>

          {/* Knowledge Base FAQs */}
          <Card>
            <CardHeader className="border-b border-border/70 pb-4 space-y-3.5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Frequently Asked Questions</CardTitle>
                  <CardDescription>
                    Official guidance on eligibility, document uploads, and grant disbursements.
                  </CardDescription>
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search FAQs..."
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    className="w-full h-10 pl-9 pr-8 text-xs bg-slate-50 dark:bg-slate-800/80 border border-border text-foreground rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                  />
                  {faqSearch && (
                    <button
                      type="button"
                      aria-label="Clear FAQ search"
                      onClick={() => setFaqSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {faqTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFaqCategory(tab.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors min-h-[36px] cursor-pointer ${
                      faqCategory === tab.id
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5 space-y-2.5">
              {filteredFaqs.length === 0 ? (
                <EmptyState
                  icon={<HelpCircle className="h-6 w-6" />}
                  title="No matching FAQ articles"
                  description="Try a different keyword or submit a support ticket so an officer can assist you."
                />
              ) : (
                filteredFaqs.map((faq) => {
                  const isExpanded = expandedFaqId === faq.id;
                  return (
                    <div
                      key={faq.id}
                      className="border border-border rounded-2xl overflow-hidden bg-card"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                        aria-expanded={isExpanded}
                        className="w-full p-4 min-h-[48px] text-left flex items-center justify-between gap-3 font-semibold text-xs sm:text-sm text-foreground bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <HelpCircle className="h-4 w-4 text-primary shrink-0" />
                          <span>{faq.question}</span>
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="p-4 text-xs sm:text-sm text-muted-foreground border-t border-border/70 leading-relaxed">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Support Ticket History */}
          <Card>
            <CardHeader className="border-b border-border/70 pb-4">
              <CardTitle className="text-base">
                {isOfficer ? 'Support Tickets Inbox' : 'My Support Tickets'}
              </CardTitle>
              <CardDescription>
                {isOfficer
                  ? 'Review incoming student inquiry tickets.'
                  : 'Track status updates on inquiries submitted to QCYDO.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {tickets.length === 0 ? (
                <EmptyState
                  icon={<Ticket className="h-6 w-6" />}
                  title={isOfficer ? 'No tickets in queue yet' : 'No support tickets submitted'}
                  description={
                    isOfficer
                      ? 'Student inquiry tickets will appear here once submitted.'
                      : 'Need help with your application, documents, or disbursement? Submit a ticket and our office will respond.'
                  }
                  action={
                    !isOfficer ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setShowTicketModal(true)}
                        leftIcon={<Plus className="h-4 w-4" />}
                      >
                        Raise Support Ticket
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  {/* Mobile Card List (< md) */}
                  <div className="md:hidden divide-y divide-border/70">
                    {tickets.map((t) => (
                      <div key={t.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-primary">{t.id}</span>
                          <Badge
                            variant={
                              t.status === 'Resolved'
                                ? 'success'
                                : t.status === 'In Progress'
                                ? 'warning'
                                : 'info'
                            }
                          >
                            {t.status}
                          </Badge>
                        </div>
                        <p className="text-sm font-semibold text-foreground">{t.title}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>{t.category}</span>
                          <span>•</span>
                          <span>{t.priority} Priority</span>
                          <span>•</span>
                          <span>{formatDate(t.date)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 dark:bg-slate-800/60 text-muted-foreground uppercase border-b border-border font-bold text-[11px] tracking-wider">
                        <tr>
                          <th className="py-3.5 px-5">Ticket ID</th>
                          <th className="py-3.5 px-4">Subject</th>
                          <th className="py-3.5 px-4">Category</th>
                          <th className="py-3.5 px-4">Priority</th>
                          <th className="py-3.5 px-4">Submitted</th>
                          <th className="py-3.5 px-5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/70">
                        {tickets.map((t) => (
                          <tr
                            key={t.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3.5 px-5 font-mono font-bold text-foreground">
                              {t.id}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-foreground">{t.title}</td>
                            <td className="py-3.5 px-4 text-muted-foreground">{t.category}</td>
                            <td className="py-3.5 px-4">
                              <Badge
                                variant={
                                  t.priority === 'High'
                                    ? 'destructive'
                                    : t.priority === 'Medium'
                                    ? 'warning'
                                    : 'secondary'
                                }
                              >
                                {t.priority}
                              </Badge>
                            </td>
                            <td className="py-3.5 px-4 text-muted-foreground whitespace-nowrap">
                              {formatDate(t.date)}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <Badge
                                variant={
                                  t.status === 'Resolved'
                                    ? 'success'
                                    : t.status === 'In Progress'
                                    ? 'warning'
                                    : 'info'
                                }
                              >
                                {t.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Raise Support Ticket Modal */}
      {showTicketModal && (
        <Modal
          isOpen={showTicketModal}
          onClose={() => !isSubmittingTicket && setShowTicketModal(false)}
          title="Raise a Support Ticket"
          description="Submit an official inquiry directly to the QCYDO Scholarship Help Desk."
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowTicketModal(false)}
                disabled={isSubmittingTicket}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleCreateTicket}
                isLoading={isSubmittingTicket}
                disabled={isSubmittingTicket || (user?.role === 'student' && tickets.length >= 3)}
              >
                Submit Ticket
              </Button>
            </>
          }
        >
          <form onSubmit={handleCreateTicket} className="space-y-4 text-xs">
            {user?.role === 'student' && tickets.length >= 3 && (
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Ticket Limit Reached (3 / 3 active)</p>
                <p className="text-[11px] leading-relaxed">
                  Students may have up to 3 support tickets in the queue. Please wait for an existing ticket to be resolved before submitting another.
                </p>
              </div>
            )}

            <div>
              <label className="block font-semibold text-foreground mb-1.5">
                Subject / Inquiry Title
              </label>
              <input
                type="text"
                placeholder="Brief summary of your concern..."
                value={ticketTitle}
                onChange={(e) => setTicketTitle(e.target.value)}
                required
                className="w-full h-11 px-3 bg-white dark:bg-slate-900 border border-border text-foreground rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-foreground mb-1.5">
                  Office / Category
                </label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value)}
                  className="w-full h-11 px-3 bg-white dark:bg-slate-900 border border-border text-foreground rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                >
                  <optgroup label="QCYDO Admin">
                    <option value="Scholarship Application Status">Application Status &amp; Guidelines</option>
                    <option value="Requirements & Documents">Requirements &amp; Documents</option>
                    <option value="Scholarship Renewal">Scholarship Renewal</option>
                  </optgroup>
                  <optgroup label="City Treasury">
                    <option value="Disbursement Status">Disbursement Status &amp; Schedule</option>
                    <option value="LandBank ATM Card">LandBank ATM / Cash Card</option>
                    <option value="Stipend & Payout Voucher">Stipend &amp; Payout Voucher</option>
                  </optgroup>
                  <optgroup label="Registrar / Coordinator">
                    <option value="COR & Enrollment Clearance">COR &amp; Enrollment Clearance</option>
                    <option value="TOR & Grade Endorsement">TOR &amp; Grade Endorsement</option>
                  </optgroup>
                  <optgroup label="Program Supervisor">
                    <option value="Evaluation Appeal">Evaluation Appeal / Review</option>
                    <option value="Work-Study Rating">Work-Study Rating</option>
                  </optgroup>
                  <optgroup label="System Admin">
                    <option value="Technical Issue">Technical / Password Issue</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1.5">Priority</label>
                <select
                  value={ticketPriority}
                  onChange={(e) => setTicketPriority(e.target.value as any)}
                  className="w-full h-11 px-3 bg-white dark:bg-slate-900 border border-border text-foreground rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                >
                  <option value="Low">Low Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="High">High Priority</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-foreground mb-1.5">
                Detailed Description
              </label>
              <textarea
                rows={4}
                value={ticketDesc}
                onChange={(e) => setTicketDesc(e.target.value)}
                placeholder="Include your application code or details so our office can help faster..."
                required
                className="w-full p-3 bg-white dark:bg-slate-900 border border-border text-foreground rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary resize-none"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
