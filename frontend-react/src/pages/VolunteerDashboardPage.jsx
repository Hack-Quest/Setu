import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  User,
  CheckCircle2,
  AlertTriangle,
  Clock,
  MapPin,
  Navigation,
  Phone,
  Building2,
  RefreshCw,
  Check,
  ShieldCheck,
  Info,
  X,
  ExternalLink,
  AlertOctagon
} from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';

export default function VolunteerDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const justRegistered = Boolean(location.state?.justRegistered);
  // --------------------------------------------------------------------------
  // State
  // --------------------------------------------------------------------------
  const [selectedVolunteerId, setSelectedVolunteerId] = useState(() => localStorage.getItem('auth_id') || '');
  const [volunteer, setVolunteer] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [systemMode] = useState(ApiService.isMockMode() ? 'mock' : 'live');
  const isMock = systemMode === 'mock';

  // Telegram Connect State
  const [telegramLink, setTelegramLink] = useState(null);
  const [isConnectingTelegram, setIsConnectingTelegram] = useState(false);
  const [hasTelegramBot, setHasTelegramBot] = useState(false);

  useEffect(() => {
    ApiService.getTelegramStatus().then((res) => setHasTelegramBot(Boolean(res.data?.enabled)));
  }, []);

  // Filter Tabs: 'ALL' | 'IN_PROGRESS' | 'COMPLETED'
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Completion Modal State
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [activeTaskToResolve, setActiveTaskToResolve] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isResolving, setIsResolving] = useState(false);

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------
  useEffect(() => {
    const token = localStorage.getItem('auth_token') || '';
    const authId = localStorage.getItem('auth_id') || '';
    const role = localStorage.getItem('auth_role') || '';
    if (!isMock && (!token || !authId || role !== 'volunteer')) {
      navigate('/login', { replace: true });
      return;
    }
    if (!isMock && selectedVolunteerId !== authId) {
      setSelectedVolunteerId(authId);
      return;
    }
    loadVolunteerData();
    if (!isMock) {
      const timer = setInterval(() => {
        if (!document.hidden) loadVolunteerData(true);
      }, 30000);
      return () => clearInterval(timer);
    }
  }, [selectedVolunteerId, systemMode, isMock, navigate]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };

  const loadVolunteerData = async (silent = false) => {
    if (silent !== true) setIsLoading(true);
    try {
      // 1. Fetch volunteers list for role switcher
      const volsRes = await ApiService.getVolunteers();
      let activeId = selectedVolunteerId || localStorage.getItem('auth_id') || '';
      if (volsRes.ok && Array.isArray(volsRes.data)) {
        if (isMock && !activeId && volsRes.data[0]?.id) {
          activeId = volsRes.data[0].id;
          setSelectedVolunteerId(activeId);
        }
      }

      if (!activeId) {
        if (!isMock) navigate('/login', { replace: true });
        return;
      }

      // 2. Fetch selected volunteer profile
      const volRes = isMock ? await ApiService.getVolunteer(activeId) : {
        ...volsRes, data: Array.isArray(volsRes.data) && volsRes.data.find(v => v.id === activeId),
      };
      if (volRes.ok && volRes.data) {
        setVolunteer(volRes.data);
      } else {
        showToast(volRes.error || `Could not load volunteer ${activeId}`, 'error');
      }

      // 3. Fetch assignments specific to this volunteer
      const tasksRes = await ApiService.getVolunteerAssignments(activeId);
      if (tasksRes.ok && Array.isArray(tasksRes.data)) {
        setTasks(tasksRes.data);
      } else {
        showToast(tasksRes.error || 'Failed to load assigned tasks', 'error');
      }
    } catch {
      showToast('Network error loading volunteer assignments', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // --------------------------------------------------------------------------
  // Availability Toggle
  // --------------------------------------------------------------------------
  const handleToggleAvailability = async () => {
    if (!volunteer) return;
    const newStatus = !volunteer.available;
    try {
      const res = await ApiService.updateVolunteerAvailability(selectedVolunteerId, newStatus);
      if (res.ok) {
        setVolunteer({ ...volunteer, available: newStatus });
        await loadVolunteerData();
        showToast(
          newStatus
            ? 'You are marked available'
            : 'You are marked unavailable',
          'info'
        );
      } else {
        showToast(res.error || 'Could not update availability', 'error');
      }
    } catch {
      showToast('Error saving availability status', 'error');
    }
  };

  // --------------------------------------------------------------------------
  // Mode Controls
  // --------------------------------------------------------------------------
  const handleConnectTelegram = async () => {
    setIsConnectingTelegram(true);
    try {
      const res = await ApiService.connectTelegram();
      if (res.ok && res.data?.url) {
        setTelegramLink(res.data.url);
        showToast('Telegram link ready. Open it within 10 minutes to finish connecting.', 'success');
      } else {
        showToast(res.error || 'Could not create Telegram link.', 'error');
      }
    } finally {
      setIsConnectingTelegram(false);
    }
  };

  // --------------------------------------------------------------------------
  // Field Actions
  // --------------------------------------------------------------------------
  const changeTask = async (task, action) => {
    const notes = action === 'return'
      ? window.prompt('Return this task and go off duty? Give the coordinator a reason.')?.trim()
      : '';
    if (action === 'return' && !notes) return;
    setActionLoadingId(task.id);
    try {
      const res = await ApiService.taskAction(task.assignment_id, action, notes);
      if (!res.ok) return showToast(res.error || 'Could not update task', 'error');
      await loadVolunteerData();
      showToast(action === 'return' ? 'Task returned. You are off duty.' : 'Task acknowledged.', 'success');
    } finally { setActionLoadingId(null); }
  };

  const handleStartTask = async (taskId) => {
    setActionLoadingId(taskId);
    try {
      const res = await ApiService.updateAssignmentProgress(taskId, 'En route with relief supplies');
      if (res.ok) {
        showToast('Mission marked In Progress (En Route). Travel safely!', 'success');
        await loadVolunteerData();
      } else {
        showToast(res.error || 'Could not update progress.', 'error');
      }
    } catch {
      showToast('Network error updating task progress.', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const openResolveModal = (task) => {
    setActiveTaskToResolve(task);
    setResolutionNotes('');
    setIsResolveModalOpen(true);
  };

  const handleConfirmResolve = async (e) => {
    e.preventDefault();
    if (!activeTaskToResolve) return;

    setIsResolving(true);
    try {
      const res = await ApiService.resolveAssignment(
        activeTaskToResolve.assignment_id || activeTaskToResolve.id,
        resolutionNotes.trim()
      );
      if (res.ok) {
        showToast(res.data?.need_resolved === false ? 'Your task is done. Other tasks remain open.' : 'Marked as done. Thank you.', 'success');
        setIsResolveModalOpen(false);
        setActiveTaskToResolve(null);
        await loadVolunteerData();
      } else {
        showToast(res.error || 'Could not mark mission resolved.', 'error');
      }
    } catch {
      showToast('Network error. Please try again.', 'error');
    } finally {
      setIsResolving(false);
    }
  };

  // --------------------------------------------------------------------------
  // Filtered Tasks
  // --------------------------------------------------------------------------
  const filteredTasks = tasks.filter((task) => {
    if (statusFilter === 'IN_PROGRESS') {
      return task.status === 'assigned' || task.status === 'accepted' || task.status === 'in_progress';
    }
    if (statusFilter === 'COMPLETED') return task.status === 'resolved';
    return true;
  });

  const activeCount = tasks.filter(
    (t) => t.status === 'assigned' || t.status === 'accepted' || t.status === 'in_progress'
  ).length;
  const completedCount = tasks.filter((t) => t.status === 'resolved').length;

  return (
    <div className="inner volunteerdashboard min-h-screen bg-paper text-carbon font-sans selection:bg-teal-100 selection:text-teal-900 flex flex-col">
      {/* Toast Feedback Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-xl shadow-xl flex items-center gap-3 border text-sm font-semibold transition-all duration-300 animate-slide-up ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-900 border-red-300'
              : toast.type === 'info'
              ? 'bg-blue-50 text-blue-900 border-blue-300'
              : 'bg-teal-50 text-teal-900 border-teal-300'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          ) : toast.type === 'info' ? (
            <Info className="w-5 h-5 text-blue-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 1. UNIFIED DARK-NAVY NAVBAR                                          */}
      {/* ==================================================================== */}
      <SetuNavbar activePage="volunteer" />

      {/* ==================================================================== */}
      {/* 3. VOLUNTEER IDENTITY & AVAILABILITY STATUS BAR                      */}
      {/* ==================================================================== */}
      <section className="bg-white border-b border-line py-4 sm:py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Profile Info */}
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-carbon tracking-tight break-words">
                  {volunteer?.name || 'Volunteer'}
                </h1>
                {tasks.some((t) => !t.resolved_at && t.status !== 'resolved') && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300">Busy</span>
                )}
                {(volunteer?.verified || volunteer?.ngo_verified) ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-cobalt border border-teal-200">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verified</span>
                  </span>
                ) : (volunteer || justRegistered) ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300">
                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                    <span>Awaiting Verification</span>
                  </span>
                ) : null}
                <Link
                  to="/volunteer-profile"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 transition"
                >
                  <User className="w-3 h-3" />
                  <span>My Profile</span>
                </Link>
              </div>
              <p className="text-sm text-muted font-medium break-words">
                {volunteer?.role_title || 'Volunteer'} • Skills: {volunteer?.skills?.length ? volunteer.skills.map((s) => String(s).replace(/_/g, ' ')).join(', ') : 'None listed'}
              </p>
            </div>

            {/* Assignment alerts and availability */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
              {!isMock && hasTelegramBot && (
                <button
                  type="button"
                  disabled={isConnectingTelegram}
                  onClick={handleConnectTelegram}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl font-bold text-sm bg-carbon hover:bg-carbon disabled:opacity-60 text-white transition"
                >
                  {isConnectingTelegram ? 'Connecting...' : 'Connect Telegram'}
                </button>
              )}
              <button
                  type="button"
                  onClick={handleToggleAvailability}
                  className={`min-h-[44px] px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2.5 border transition shadow-xs ${
                    volunteer?.available
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                  }`}
                  title="Toggle availability status"
                >
                  <span
                    className={`w-3 h-3 rounded-full ${
                      volunteer?.available ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {volunteer?.available ? 'On duty · Go off duty' : 'Off duty · Go on duty'}
                  </span>
                </button>

              <button
                type="button"
                onClick={loadVolunteerData}
                disabled={isLoading}
                className="min-h-[44px] w-11 flex items-center justify-center bg-white hover:bg-slate-50 text-slate-700 rounded-xl border border-slate-300 shadow-xs transition"
                title="Refresh tasks"
                aria-label="Refresh tasks"
              >
                <RefreshCw className={`w-4 h-4 text-cobalt ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Awaiting Verification Notice */}
          {((volunteer && !volunteer.verified && !volunteer.ngo_verified) || (justRegistered && !volunteer?.verified && !volunteer?.ngo_verified)) && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm flex items-start gap-2.5"
            >
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold text-amber-900">Account Awaiting Verification</div>
                <p className="leading-snug">
                  An admin needs to verify your account. You will get tasks after that.
                </p>
              </div>
            </div>
          )}

          {/* Quick Metrics Bar */}
          {telegramLink && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex flex-wrap items-center justify-between gap-2">
              <span>Open this one-time link in Telegram to receive assignment alerts:</span>
              <a
                href={telegramLink}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-cobalt hover:bg-teal-800 text-white font-bold inline-flex items-center gap-1"
              >
                <span>Open Telegram</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
          <div className="task-counts grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="bg-paper p-2.5 rounded-xl text-center border border-slate-200/70">
              <span className="text-xs text-slate-500 block font-semibold">In Progress</span>
              <strong className="text-lg font-black text-blue-600">{activeCount}</strong>
            </div>
            <div className="bg-paper p-2.5 rounded-xl text-center border border-slate-200/70">
              <span className="text-xs text-slate-500 block font-semibold">Completed</span>
              <strong className="text-lg font-black text-emerald-600">{completedCount}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* ==================================================================== */}
      {/* 4. MAIN TASK FEED & FILTER TABS                                      */}
      {/* ==================================================================== */}
      <main className="flex-1 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 w-full min-w-0 space-y-5">
        {/* Status Filter Tabs (Large Touch Friendly for Mobile) */}
        <div className="task-tabs flex flex-wrap items-center gap-2 pb-1">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition border ${
              statusFilter === 'ALL'
                ? 'bg-carbon text-white border-carbon'
                : 'bg-white text-muted border-slate-200 hover:border-slate-300'
            }`}
          >
            All Tasks ({tasks.length})
          </button>
          <button
            onClick={() => setStatusFilter('IN_PROGRESS')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition border flex items-center gap-1.5 ${
              statusFilter === 'IN_PROGRESS'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-blue-800 border-blue-200 hover:bg-blue-50'
            }`}
          >
            <span>In Progress</span>
            <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-900 text-xs">
              {activeCount}
            </span>
          </button>
          <button
            onClick={() => setStatusFilter('COMPLETED')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition border flex items-center gap-1.5 ${
              statusFilter === 'COMPLETED'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
            }`}
          >
            <span>Completed</span>
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs">
              {completedCount}
            </span>
          </button>
        </div>

        {/* Task Cards Feed */}
        {filteredTasks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-line p-10 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-teal-600 mx-auto" />
            <h3 className="text-lg font-bold text-carbon">No Active Tasks in this Category</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              You are all caught up! When a task near you is assigned, it will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredTasks.map((task) => {
              const isAssigned = task.status === 'assigned';
              const isAccepted = task.status === 'accepted';
              const isInProgress = task.status === 'in_progress';
              const isResolved = task.status === 'resolved';

              // Navigation Link to Google Maps turn-by-turn directions (no fake fallback)
              const taskLat = task.lat ?? task.latitude;
              const taskLng = task.lng ?? task.longitude;
              const taskLoc = task.destination || task.location_text || task.need?.location_text || '';
              const mapsUrl = taskLat != null && taskLng != null
                ? `https://www.google.com/maps/dir/?api=1&destination=${taskLat},${taskLng}`
                : (taskLoc ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(taskLoc)}` : null);

              return (
                <div
                  key={task.assignment_id || task.id}
                  className={`bg-white rounded-2xl border shadow-xs transition overflow-hidden ${
                    isAssigned
                      ? 'border-amber-300 ring-1 ring-amber-100'
                      : isInProgress
                      ? 'border-blue-300 ring-1 ring-blue-100'
                      : isResolved
                      ? 'border-slate-200 opacity-90'
                      : 'border-line'
                  }`}
                >
                  {/* Task Card Header Banner */}
                  <div
                    className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
                      isAssigned
                        ? 'bg-amber-50/80 text-amber-900 border-amber-200'
                        : isInProgress
                        ? 'bg-blue-50/80 text-blue-900 border-blue-200'
                        : isResolved
                        ? 'bg-emerald-50/80 text-emerald-900 border-emerald-200'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span>Task</span>
                    </div>

                    <div>
                      {isAssigned && (
                        <span className="inline-flex items-center gap-1 text-amber-800 uppercase tracking-wider text-xs">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Assigned</span>
                        </span>
                      )}
                      {isAccepted && (
                        <span className="inline-flex items-center gap-1 text-teal-800 uppercase tracking-wider text-xs">
                          <Check className="w-3.5 h-3.5" />
                          <span>Acknowledged</span>
                        </span>
                      )}
                      {isInProgress && (
                        <span className="inline-flex items-center gap-1 text-blue-800 uppercase tracking-wider text-xs">
                          <Navigation className="w-3.5 h-3.5 animate-pulse" />
                          <span>En Route / Delivering</span>
                        </span>
                      )}
                      {isResolved && (
                        <span className="inline-flex items-center gap-1 text-emerald-800 uppercase tracking-wider text-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Task Card Body */}
                  <div className="p-5 sm:p-6 space-y-4">
                    {/* Supplies & Title */}
                    <div className="space-y-1">
                      <div className="text-xs uppercase tracking-wider font-bold text-slate-500">
                        Task
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-carbon leading-snug">
                        {task.supplies || task.summary_en || task.description || (task.quantity != null ? `${task.quantity} ${task.unit || 'units'} of emergency relief` : 'Emergency assignment')}
                      </h2>
                    </div>

                    {/* Destination & Map Navigation CTA */}
                    <div className="bg-paper rounded-xl p-4 border border-slate-200/80 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-1">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Where
                          </span>
                          <div className="flex items-center gap-2 text-sm font-bold text-carbon">
                            <MapPin className="w-4 h-4 text-red-600 shrink-0" />
                            <span>{task.destination || task.location_text || task.need?.location_text || 'Relief Location'}</span>
                          </div>
                        </div>

                        {/* Direct Turn-by-Turn GPS Button */}
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] px-3.5 py-2 bg-white hover:bg-slate-50 text-carbon font-bold text-xs rounded-xl border border-slate-300 shadow-xs flex items-center gap-2 transition"
                          >
                            <Navigation className="w-3.5 h-3.5 text-cobalt" />
                            <span>Open Google Maps</span>
                            <ExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        )}
                      </div>

                      {/* Sponsoring NGO Contact Details */}
                      {task.ngo && (
                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-xs text-slate-600 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>NGO: <strong>{task.ngo.name}</strong></span>
                          </div>
                          {task.ngo.phone && (
                            <a
                              href={`tel:${task.ngo.phone}`}
                              className="font-bold text-cobalt hover:underline flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{task.ngo.phone}</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Instructions & Practical Safety Guidance */}
                    {task.instructions && (
                      <div className="text-xs text-slate-700 bg-teal-50/60 border border-teal-100 rounded-xl p-3 space-y-1">
                        <strong className="text-teal-900 block font-bold">
                          Field Instructions &amp; Safety Note:
                        </strong>
                        <p className="leading-relaxed font-medium">
                          {task.instructions}
                        </p>
                      </div>
                    )}

                    {/* Resolution Details if Completed */}
                    {isResolved && task.resolved_at && (
                      <div className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1">
                        <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Done on {new Date(task.resolved_at).toLocaleString()}</span>
                        </div>
                        {task.resolution_notes && (
                          <p className="italic text-slate-600">"{task.resolution_notes}"</p>
                        )}
                      </div>
                    )}

                    {/* Action Buttons (Large Touch-Friendly for Mobile Responders) */}
                    <div className="pt-2 flex flex-wrap flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      {!isMock && !isResolved && <button type="button" className="px-3 text-red-800" disabled={!!actionLoadingId} onClick={() => changeTask(task, 'return')}>Return task</button>}
                      {!isMock && isAssigned && <button type="button" className="px-4 bg-cobalt text-white rounded-lg" disabled={!!actionLoadingId} onClick={() => changeTask(task, 'accept')}>Acknowledge</button>}
                      {(isAccepted || (isMock && isAssigned)) && (
                        <button
                          type="button"
                          onClick={() => handleStartTask(isMock ? task.id : task.assignment_id)}
                          disabled={actionLoadingId === task.id}
                          className="flex-1 min-h-[48px] px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base rounded-xl shadow-xs transition flex items-center justify-center gap-2"
                        >
                          <Navigation className="w-5 h-5 shrink-0" />
                          <span>
                            {actionLoadingId === task.id ? 'Updating...' : 'Start task · En route'}
                          </span>
                        </button>
                      )}

                      {(isInProgress || (!isMock && isAccepted)) && (
                        <button
                          type="button"
                          onClick={() => openResolveModal(task)}
                          className="flex-1 min-h-[48px] px-5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm sm:text-base rounded-xl shadow-xs transition flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-5 h-5 shrink-0" />
                          <span>Mark as done</span>
                        </button>
                      )}

                      {/* Emergency Assistance Hotline Link */}
                      <a
                        href="tel:112"
                        className="min-h-[48px] px-4 py-3 bg-white hover:bg-red-50 text-red-700 font-bold text-xs rounded-xl border border-red-200 transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                        title="Emergency SOS Contact"
                      >
                        <AlertOctagon className="w-4 h-4 text-red-600 shrink-0" />
                        <span>Call 112</span>
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ==================================================================== */}
      {/* 5. DELIVERY RESOLUTION MODAL                                         */}
      {/* ==================================================================== */}
      {isResolveModalOpen && activeTaskToResolve && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resolve-modal-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-line overflow-hidden animate-scale-up my-auto max-h-[90vh] overflow-y-auto">
            <div className="p-5 bg-emerald-800 text-white flex items-center justify-between">
              <div>
                <h3 id="resolve-modal-title" className="text-lg font-bold">
                  Mark this task as done
                </h3>
                <p className="text-xs text-emerald-100">
                  {activeTaskToResolve.supplies || activeTaskToResolve.summary_en || activeTaskToResolve.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsResolveModalOpen(false)}
                className="text-emerald-100 hover:text-white p-1 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmResolve} className="p-6 space-y-4">
              <div>
                <label htmlFor="task-notes" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  What did you do?
                </label>
                <textarea
                  id="task-notes" rows={3} maxLength={2000}
                  required
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="e.g. Gave first aid, family is safe now."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-700 text-sm text-carbon"
                />
              </div>

              <p className="text-xs text-muted">The report closes when every active task is done.</p>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsResolveModalOpen(false)}
                  className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResolving}
                  className="px-5 py-2.5 text-sm font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-xs transition flex items-center gap-2"
                >
                  {isResolving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Mark as done</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 6. MOBILE-OPTIMIZED FOOTER                                           */}
      {/* ==================================================================== */}
      <footer className="bg-white border-t border-line py-5 text-xs text-slate-500 mt-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SetuLogo variant="light" iconSize={24} showTagline={false} />
            <span>SETU</span>
          </div>
          <div className="flex items-center gap-4 font-semibold text-cobalt">
            <Link to="/" className="hover:underline">Home</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
