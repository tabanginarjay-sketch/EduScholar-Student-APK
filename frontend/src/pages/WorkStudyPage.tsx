import React, { useState, useEffect } from 'react';
import {
  Briefcase,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  Plus,
  MapPin,
} from 'lucide-react';
import {
  getWorkStudyJobs,
  getWorkStudyLogs,
  submitWorkStudyLog,
  updateWorkStudyLogStatus,
} from '../api/workStudy';
import type { WorkStudyJob, WorkStudyLog } from '../api/workStudy';
import { useAuth } from '../context/AuthContext';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { formatCurrency, formatDate } from '../utils/cn';
import { PageHeader } from '../components/student/ui/PageHeader';
import { EmptyState, LoadingState } from '../components/student/ui/StateFeedback';

export const WorkStudyPage: React.FC = () => {
  const { user } = useAuth();
  const isSupervisor =
    user?.role === 'supervisor' || user?.role === 'admin' || user?.role === 'system_admin';

  const [activeTab, setActiveTab] = useState<'jobs' | 'logs'>('jobs');
  const [jobs, setJobs] = useState<WorkStudyJob[]>([]);
  const [logs, setLogs] = useState<WorkStudyLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');

  const [selectedJob, setSelectedJob] = useState<WorkStudyJob | null>(null);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    job_id: '',
    work_date: new Date().toISOString().split('T')[0],
    clock_in: '08:00',
    clock_out: '12:00',
    hours_logged: 4,
    tasks_completed: '',
  });
  const [submittingLog, setSubmittingLog] = useState(false);
  const [logSuccessMessage, setLogSuccessMessage] = useState('');

  const [selectedLog, setSelectedLog] = useState<WorkStudyLog | null>(null);
  const [supervisorRemarks, setSupervisorRemarks] = useState('');
  const [updatingLog, setUpdatingLog] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [jobsData, logsData] = await Promise.all([
        getWorkStudyJobs(),
        getWorkStudyLogs(),
      ]);
      setJobs(Array.isArray(jobsData) ? jobsData : []);
      setLogs(Array.isArray(logsData) ? logsData : []);
    } catch (err) {
      console.error('Failed to load work-study data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const handleTimeChange = (field: 'clock_in' | 'clock_out', value: string) => {
    const updated = { ...logForm, [field]: value };
    if (updated.clock_in && updated.clock_out) {
      const [h1, m1] = updated.clock_in.split(':').map(Number);
      const [h2, m2] = updated.clock_out.split(':').map(Number);
      const diff = (h2 * 60 + m2 - (h1 * 60 + m1)) / 60;
      if (diff > 0) updated.hours_logged = Number(diff.toFixed(2));
    }
    setLogForm(updated);
  };

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logForm.job_id || !logForm.tasks_completed) return;
    setSubmittingLog(true);
    setLogSuccessMessage('');
    try {
      await submitWorkStudyLog({
        job_id: logForm.job_id,
        work_date: logForm.work_date,
        clock_in: logForm.clock_in,
        clock_out: logForm.clock_out,
        hours_logged: logForm.hours_logged,
        tasks_completed: logForm.tasks_completed,
      });
      setLogSuccessMessage('Work-study time log submitted for supervisor verification.');
      setIsLogModalOpen(false);
      setLogForm({
        job_id: '',
        work_date: new Date().toISOString().split('T')[0],
        clock_in: '08:00',
        clock_out: '12:00',
        hours_logged: 4,
        tasks_completed: '',
      });
      loadData();
    } catch (err) {
      console.error('Failed to submit log:', err);
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleStatusUpdate = async (status: 'Approved' | 'Rejected') => {
    if (!selectedLog) return;
    setUpdatingLog(true);
    try {
      await updateWorkStudyLogStatus(selectedLog.id, status, supervisorRemarks);
      setSelectedLog(null);
      setSupervisorRemarks('');
      loadData();
    } catch (err) {
      console.error('Failed to update log status:', err);
    } finally {
      setUpdatingLog(false);
    }
  };

  const departments = ['All', ...Array.from(new Set(jobs.map((j) => j.department)))];
  const filteredJobs = jobs.filter((j) => {
    const matchesDept = selectedDept === 'All' || j.department === selectedDept;
    const matchesSearch =
      j.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      j.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      j.department.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesDept && matchesSearch;
  });

  const totalApprovedHours = logs
    .filter((l) => l.status === 'Approved')
    .reduce((sum, l) => sum + Number(l.hours_logged || 0), 0);
  const totalApprovedPayroll = logs
    .filter((l) => l.status === 'Approved')
    .reduce((sum, l) => sum + Number(l.hours_logged || 0) * Number(l.hourly_rate || 120), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Campus Aid Work-Study"
        title="Work-Study & Time Logs"
        description="Browse on-campus student positions and submit your daily hours for supervisor approval and stipend payout."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsLogModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Log Work Hours
          </Button>
        }
      />

      {/* Concise Student Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Card className="p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Open Positions
          </p>
          <p className="mt-1 font-heading text-xl font-extrabold text-slate-900 dark:text-white">
            {jobs.length}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Approved Hours
          </p>
          <p className="mt-1 font-heading text-xl font-extrabold text-blue-600 dark:text-blue-400">
            {totalApprovedHours.toFixed(1)} hrs
          </p>
        </Card>
        <Card className="p-4 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Earned Stipend
          </p>
          <p className="mt-1 font-heading text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(totalApprovedPayroll)}
          </p>
        </Card>
      </div>

      {logSuccessMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 text-xs sm:text-sm font-medium">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{logSuccessMessage}</span>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="grid grid-cols-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('jobs')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'jobs'
              ? 'bg-primary text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Briefcase className="w-4 h-4 shrink-0" />
          <span>Campus Jobs ({jobs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-primary text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="w-4 h-4 shrink-0" />
          <span>Time Logs ({logs.length})</span>
        </button>
      </div>

      {/* TAB 1: AVAILABLE JOBS */}
      {activeTab === 'jobs' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search position title or department..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-11 pl-10 pr-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>
            <select
              aria-label="Filter by department"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="h-11 px-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            >
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <LoadingState label="Loading work-study positions..." rows={3} />
          ) : filteredJobs.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="h-6 w-6 text-blue-600" />}
              title="No Work-Study Positions Found"
              description="No open campus positions match your search filter right now."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredJobs.map((job) => (
                <Card key={job.id} hoverEffect className="flex flex-col justify-between">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <Badge variant="primary" size="sm">
                          {job.department}
                        </Badge>
                        <CardTitle className="text-base leading-snug">{job.title}</CardTitle>
                      </div>
                      <span className="shrink-0 font-heading text-sm font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70">
                        ₱{Number(job.hourly_rate).toFixed(0)}/hr
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {job.location}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Max {job.max_hours_per_week} hrs/wk
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 pt-1">
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {job.description}
                    </p>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex items-center justify-between text-slate-500 dark:text-slate-400">
                      <span className="truncate pr-2">
                        Supervisor:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {job.supervisor_name}
                        </strong>
                      </span>
                      <span className="shrink-0 font-semibold text-blue-600 dark:text-blue-400">
                        {job.slots_filled}/{job.slots_available} filled
                      </span>
                    </div>
                  </CardContent>

                  <CardFooter className="pt-2 gap-2 justify-between">
                    <Button variant="outline" size="sm" onClick={() => setSelectedJob(job)}>
                      Details
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setLogForm({ ...logForm, job_id: String(job.id) });
                        setIsLogModalOpen(true);
                      }}
                    >
                      Log Hours
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TIME LOGS (Responsive Mobile Cards + Desktop Table) */}
      {activeTab === 'logs' && (
        <div className="space-y-3">
          {loading ? (
            <LoadingState label="Loading work-study logs..." rows={3} />
          ) : logs.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6 text-blue-600" />}
              title="No Time Logs Recorded Yet"
              description="Submit your daily work hours so your department supervisor can verify and authorize your stipend."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsLogModalOpen(true)}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Submit Time Log
                </Button>
              }
            />
          ) : (
            <>
              {/* Mobile Card Stack (< md) */}
              <div className="space-y-3 md:hidden">
                {logs.map((log) => {
                  const pay = Number(log.hours_logged || 0) * Number(log.hourly_rate || 120);
                  return (
                    <Card key={log.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                            {log.log_code || `#${log.id}`}
                          </span>
                          <p className="font-heading text-sm font-bold text-slate-900 dark:text-white truncate">
                            {log.job_title || 'Work-Study Position'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {formatDate(log.work_date)} · {log.clock_in} – {log.clock_out}
                          </p>
                        </div>
                        <Badge
                          variant={
                            log.status === 'Approved'
                              ? 'success'
                              : log.status === 'Rejected'
                                ? 'destructive'
                                : 'warning'
                          }
                          size="sm"
                        >
                          {log.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {log.hours_logged} hrs
                        </span>
                        <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(pay)}
                        </span>
                      </div>
                      {isSupervisor && log.status === 'Pending Approval' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => setSelectedLog(log)}
                        >
                          Verify & Approve
                        </Button>
                      )}
                    </Card>
                  );
                })}
              </div>

              {/* Desktop Table (md+) */}
              <Card className="hidden md:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300 border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Ref</th>
                        <th className="py-3 px-4">Position</th>
                        <th className="py-3 px-4">Date & Time</th>
                        <th className="py-3 px-4">Hours</th>
                        <th className="py-3 px-4">Est. Stipend</th>
                        <th className="py-3 px-4">Status</th>
                        {isSupervisor && <th className="py-3 px-4 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {logs.map((log) => {
                        const pay = Number(log.hours_logged || 0) * Number(log.hourly_rate || 120);
                        return (
                          <tr
                            key={log.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-blue-400">
                              {log.log_code || `#${log.id}`}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {log.job_title || 'Work-Study Position'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {log.job_department || ''}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {formatDate(log.work_date)}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {log.clock_in} – {log.clock_out}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                              {log.hours_logged} hrs
                            </td>
                            <td className="py-3 px-4 font-bold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(pay)}
                            </td>
                            <td className="py-3 px-4">
                              <Badge
                                variant={
                                  log.status === 'Approved'
                                    ? 'success'
                                    : log.status === 'Rejected'
                                      ? 'destructive'
                                      : 'warning'
                                }
                                size="sm"
                              >
                                {log.status === 'Approved' ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : log.status === 'Rejected' ? (
                                  <XCircle className="w-3 h-3" />
                                ) : (
                                  <AlertCircle className="w-3 h-3" />
                                )}
                                {log.status}
                              </Badge>
                            </td>
                            {isSupervisor && (
                              <td className="py-3 px-4 text-right">
                                {log.status === 'Pending Approval' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setSelectedLog(log)}
                                  >
                                    Verify
                                  </Button>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Reviewed</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {/* MODAL 1: SUBMIT TIME LOG */}
      {isLogModalOpen && (
        <Modal
          isOpen={isLogModalOpen}
          onClose={() => setIsLogModalOpen(false)}
          title="Log Work-Study Hours"
          description="Submit your daily shift for supervisor review."
        >
          <form onSubmit={handleLogSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Work Position *
              </label>
              <select
                required
                value={logForm.job_id}
                onChange={(e) => setLogForm({ ...logForm, job_id: e.target.value })}
                className="w-full h-11 px-3 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              >
                <option value="">Choose a work-study position</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({j.department}) — ₱{j.hourly_rate}/hr
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={logForm.work_date}
                  onChange={(e) => setLogForm({ ...logForm, work_date: e.target.value })}
                  className="w-full h-11 px-3 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Clock In
                </label>
                <input
                  type="time"
                  required
                  value={logForm.clock_in}
                  onChange={(e) => handleTimeChange('clock_in', e.target.value)}
                  className="w-full h-11 px-3 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Clock Out
                </label>
                <input
                  type="time"
                  required
                  value={logForm.clock_out}
                  onChange={(e) => handleTimeChange('clock_out', e.target.value)}
                  className="w-full h-11 px-3 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200/80 dark:border-blue-800/70 text-xs flex justify-between items-center text-blue-900 dark:text-blue-200 font-medium">
              <span>
                Net Hours: <strong>{logForm.hours_logged} hrs</strong>
              </span>
              <span>
                Est. Payout: <strong>₱{(logForm.hours_logged * 120).toFixed(2)}</strong>
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tasks Completed *
              </label>
              <textarea
                required
                rows={3}
                placeholder="Briefly describe the tasks you completed during this shift..."
                value={logForm.tasks_completed}
                onChange={(e) => setLogForm({ ...logForm, tasks_completed: e.target.value })}
                className="w-full p-3 border border-slate-200 dark:border-slate-700 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button variant="outline" size="sm" onClick={() => setIsLogModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" isLoading={submittingLog}>
                Submit Log
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 2: JOB DETAILS */}
      {selectedJob && (
        <Modal
          isOpen={Boolean(selectedJob)}
          onClose={() => setSelectedJob(null)}
          title={selectedJob.title}
          description={`${selectedJob.department} · ${selectedJob.location}`}
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => setSelectedJob(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const jobToLog = selectedJob;
                  setSelectedJob(null);
                  setLogForm({ ...logForm, job_id: String(jobToLog.id) });
                  setIsLogModalOpen(true);
                }}
              >
                Log Work Hours
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {selectedJob.supervisor_name}
                </p>
                <p className="text-xs text-slate-500">{selectedJob.supervisor_email}</p>
              </div>
              <div className="text-right">
                <p className="font-heading text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                  ₱{selectedJob.hourly_rate}/hr
                </p>
                <p className="text-xs text-slate-500">Max {selectedJob.max_hours_per_week} hrs/wk</p>
              </div>
            </div>
            <p className="leading-relaxed">{selectedJob.description}</p>
          </div>
        </Modal>
      )}

      {/* MODAL 3: SUPERVISOR APPROVAL (Preserved intact) */}
      {selectedLog && (
        <Modal
          isOpen={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          title="Supervisor Time Log Verification"
          footer={
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={updatingLog}
                onClick={() => handleStatusUpdate('Rejected')}
              >
                Reject
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={updatingLog}
                onClick={() => handleStatusUpdate('Approved')}
              >
                Approve Hours
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <p className="font-bold text-slate-900 dark:text-white text-sm">
                {selectedLog.student_name || 'Student'}
              </p>
              <p className="text-slate-500">
                {selectedLog.job_title} — {selectedLog.job_department}
              </p>
              <p className="mt-1.5 text-blue-600 dark:text-blue-400 font-semibold">
                {formatDate(selectedLog.work_date)} ({selectedLog.clock_in} –{' '}
                {selectedLog.clock_out}) · {selectedLog.hours_logged} hrs
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Tasks Completed
              </p>
              <p className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
                {selectedLog.tasks_completed}
              </p>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Supervisor Remarks
              </label>
              <textarea
                rows={2}
                value={supervisorRemarks}
                onChange={(e) => setSupervisorRemarks(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default WorkStudyPage;
