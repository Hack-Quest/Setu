import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Users,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  Truck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowLeft,
  RefreshCw,
  Info,
  Package,
  Award,
  Lock,
  ExternalLink
} from 'lucide-react';
import ApiService from '../services/api';
import SetuNavbar from '../components/SetuNavbar';
import SetuLogo from '../components/SetuLogo';
import {
  VOLUNTEER_SKILL_CATALOG,
  volunteerHasSkill,
  getCustomVolunteerSkills,
} from '../constants/formOptions';

export default function VolunteerProfilePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlId = searchParams.get('id');
  const isMock = ApiService.isMockMode();

  const [volunteers, setVolunteers] = useState([]);
  const [selectedVolunteerId, setSelectedVolunteerId] = useState(() =>
    isMock ? (urlId || 'V001') : (localStorage.getItem('auth_id') || '')
  );
  const [volunteer, setVolunteer] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTogglingDuty, setIsTogglingDuty] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (isMock && urlId && urlId !== selectedVolunteerId) {
      setSelectedVolunteerId(urlId);
    }
  }, [urlId, isMock, selectedVolunteerId]);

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
    loadProfileData();
  }, [selectedVolunteerId, isMock, navigate]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  const loadProfileData = async () => {
    if (!selectedVolunteerId) return;
    setIsLoading(true);
    try {
      const volsRes = await ApiService.getVolunteers();
      if (volsRes.ok && Array.isArray(volsRes.data)) {
        setVolunteers(volsRes.data);
      }

      const volRes = await ApiService.getVolunteer(selectedVolunteerId);
      if (volRes.ok && volRes.data) {
        setVolunteer(volRes.data);
      } else {
        showToast(volRes.error || `Could not load volunteer profile ${selectedVolunteerId}`, 'error');
      }

      const tasksRes = await ApiService.getVolunteerAssignments(selectedVolunteerId);
      if (tasksRes.ok && Array.isArray(tasksRes.data)) {
        setAssignments(tasksRes.data);
      } else {
        setAssignments([]);
      }
    } catch {
      showToast('Network error loading responder profile', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectActor = (newId) => {
    setSelectedVolunteerId(newId);
    setSearchParams({ id: newId });
  };

  const handleToggleDuty = async () => {
    if (!volunteer || isTogglingDuty) return;
    setIsTogglingDuty(true);
    const newStatus = !volunteer.available;
    try {
      const res = await ApiService.updateVolunteerAvailability(selectedVolunteerId, newStatus);
      if (res.ok) {
        setVolunteer({ ...volunteer, available: newStatus });
        showToast(
          newStatus
            ? 'Duty status updated: Available for emergency dispatch missions'
            : 'Duty status updated: Off-duty / Standby mode',
          'info'
        );
      } else {
        showToast(res.error || 'Could not update availability on backend', 'error');
      }
    } catch {
      showToast('Network error updating availability', 'error');
    } finally {
      setIsTogglingDuty(false);
    }
  };

  const completenessItems = [
    { key: 'name', present: Boolean(volunteer?.name) },
    { key: 'skills', present: Boolean(volunteer?.skills && volunteer.skills.length > 0) },
    { key: 'location', present: Boolean(volunteer?.location || ((volunteer?.lat ?? volunteer?.latitude) != null && (volunteer?.lng ?? volunteer?.longitude) != null)) },
    { key: 'verified', present: Boolean(volunteer?.ngo_verified || volunteer?.verified) },
  ];
  const completedCount = completenessItems.filter((i) => i.present).length;
  const completionPercent = Math.round((completedCount / completenessItems.length) * 100);

  const activeTasks = assignments.filter((a) => a.status !== 'resolved');
  const completedTasks = assignments.filter((a) => a.status === 'resolved');
  const volLat = volunteer?.lat ?? volunteer?.latitude;
  const volLng = volunteer?.lng ?? volunteer?.longitude;

  const customSkills = getCustomVolunteerSkills(volunteer?.skills);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#17324F] antialiased flex flex-col font-sans">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-xl shadow-xl flex items-center gap-3 border text-sm font-semibold transition-all ${
            toast.type === 'error'
              ? 'bg-red-50 text-red-900 border-red-200'
              : toast.type === 'info'
              ? 'bg-blue-50 text-blue-900 border-blue-200'
              : 'bg-teal-50 text-teal-900 border-teal-200'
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

      <SetuNavbar activePage="volunteer-profile" />

      {/* Compact Dark Toolbar */}
      <div className="bg-[#17324F] text-white border-b border-slate-800 min-h-[44px] py-1.5 px-4 sm:px-6 flex items-center shadow-sm">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-2 flex-wrap">
          <Link
            to="/volunteer-dashboard"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-teal-300 hover:text-white transition whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Volunteer Hub</span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            {isMock && volunteers.length > 0 && (
              <select
                aria-label="Select volunteer"
                value={selectedVolunteerId}
                onChange={(e) => handleSelectActor(e.target.value)}
                className="bg-slate-800 text-white border border-slate-600 rounded-md px-2 py-0.5 text-xs font-semibold h-7"
              >
                {volunteers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.id})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={loadProfileData}
              disabled={isLoading}
              className="h-7 px-2.5 bg-slate-800 hover:bg-slate-700 text-teal-300 rounded-md border border-slate-600 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 w-full space-y-5">
        {/* Profile Overview Card */}
        <section className="bg-[#EEF3F8] rounded-2xl border border-[#D5E0EB] shadow-sm p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-teal-700 text-white flex items-center justify-center text-2xl sm:text-3xl font-black shadow-md shrink-0">
                {volunteer?.name ? volunteer.name.charAt(0).toUpperCase() : 'V'}
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#17324F] tracking-tight break-words">
                    {volunteer?.name || 'Field Responder'}
                  </h1>
                  {(volunteer?.ngo_verified || volunteer?.verified) ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-teal-50 text-[#087653] border border-teal-200">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Tier 1 Verified</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300">
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>Awaiting Verification</span>
                    </span>
                  )}
                  <span className="font-mono text-xs bg-white text-[#17324F] px-2.5 py-1 rounded-lg border border-[#D5E0EB] font-bold">
                    {selectedVolunteerId}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#526277]">
                  {volunteer?.role_title || 'Emergency Field Responder'}
                  {volunteer?.location ? ` • Base: ${volunteer.location}` : ''}
                </p>
                <div className="pt-1 flex items-center gap-3 max-w-sm">
                  <div className="flex-1 bg-white rounded-full h-2 overflow-hidden border border-[#D5E0EB]">
                    <div
                      className="bg-[#16877F] h-full rounded-full transition-all duration-500"
                      style={{ width: `${completionPercent}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-[#17324F] whitespace-nowrap">
                    {completionPercent}% Complete
                  </span>
                </div>
              </div>
            </div>

            {isMock && (
              <button
                type="button"
                onClick={handleToggleDuty}
                disabled={isTogglingDuty}
                className={`px-5 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2.5 border transition shadow-sm ${
                  volunteer?.available
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white hover:bg-slate-50 text-[#17324F] border-[#D5E0EB]'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${volunteer?.available ? 'bg-white animate-pulse' : 'bg-slate-400'}`} />
                <span>{isTogglingDuty ? 'Updating...' : volunteer?.available ? 'On-Duty • Available' : 'Off-Duty • Set Available'}</span>
              </button>
            )}
          </div>
        </section>

        {/* Details Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-[#EEF3F8] rounded-2xl border border-[#D5E0EB] shadow-sm overflow-hidden">
            <div className="p-5 border-b border-[#D5E0EB] flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#17324F] flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-700" />
                <span>Responder Details</span>
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white text-[#526277] border border-[#D5E0EB]">
                Backend Record
              </span>
            </div>
            <div className="p-5 space-y-4 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB]">
                  <span className="text-xs font-medium text-[#526277] block">Full Name</span>
                  <strong className="text-sm font-bold text-[#17324F] mt-0.5 block">{volunteer?.name || '—'}</strong>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB]">
                  <span className="text-xs font-medium text-[#526277] block">Contact Phone</span>
                  {volunteer?.phone ? (
                    <a href={`tel:${volunteer.phone}`} className="text-sm font-bold text-teal-700 hover:underline flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{volunteer.phone}</span>
                    </a>
                  ) : (
                    <strong className="text-sm font-medium text-[#526277] mt-0.5 block">Not shown publicly</strong>
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB] sm:col-span-2">
                  <span className="text-xs font-medium text-[#526277] block">Official Email</span>
                  {(volunteer?.email || localStorage.getItem('auth_email')) ? (
                    <span className="text-sm font-bold text-[#17324F] flex items-center gap-1.5 mt-0.5 break-all">
                      <Mail className="w-3.5 h-3.5 shrink-0 text-teal-700" />
                      <span>{volunteer?.email || localStorage.getItem('auth_email')}</span>
                    </span>
                  ) : (
                    <strong className="text-sm font-medium text-[#526277] mt-0.5 block">Not provided</strong>
                  )}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB]">
                <span className="text-xs font-medium text-[#526277] block">Base Location</span>
                <div className="flex items-start gap-2 mt-1">
                  <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-sm font-bold text-[#17324F]">{volunteer?.location || 'Not provided'}</strong>
                    {volLat != null && volLng != null && (
                      <span className="text-xs text-[#526277] block font-mono mt-0.5">
                        GPS: {Number(volLat).toFixed(4)}, {Number(volLng).toFixed(4)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-[#EEF3F8] rounded-2xl border border-[#D5E0EB] shadow-sm overflow-hidden">
            <div className="p-5 border-b border-[#D5E0EB] flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#17324F] flex items-center gap-2">
                <Truck className="w-5 h-5 text-teal-700" />
                <span>Status &amp; Verification</span>
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white text-[#526277] border border-[#D5E0EB]">
                Read-Only
              </span>
            </div>
            <div className="p-5 space-y-4 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB]">
                  <span className="text-xs font-medium text-[#526277] block">Availability</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`w-2 h-2 rounded-full ${volunteer?.available ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    <strong className="text-sm font-bold text-[#17324F]">
                      {volunteer?.available ? 'Available on Call' : 'Standby'}
                    </strong>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB]">
                  <span className="text-xs font-medium text-[#526277] block">NGO Affiliation</span>
                  <strong className="text-sm font-bold text-[#17324F] mt-0.5 block font-mono break-all">
                    {volunteer?.ngo_id || 'Independent'}
                  </strong>
                </div>
              </div>
              {volunteer?.vehicle && (
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#D5E0EB]">
                  <span className="text-xs font-medium text-[#526277] block">Registered Vehicle</span>
                  <strong className="text-sm font-bold text-[#17324F] mt-0.5 block">{volunteer.vehicle}</strong>
                </div>
              )}
              {!(volunteer?.ngo_verified || volunteer?.verified) && (
                <div role="status" className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Awaiting verification:</strong> Your responder account is pending verification by an NGO coordinator or administrator.
                  </span>
                </div>
              )}
              <div className="p-3 rounded-xl bg-slate-50 border border-[#D5E0EB] flex items-start gap-2.5 text-xs text-[#526277]">
                <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  To maintain trust in disaster coordination, identity and verification fields are managed by your NGO coordinator and administrators.
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Skills */}
        <section className="bg-[#EEF3F8] rounded-2xl border border-[#D5E0EB] shadow-sm overflow-hidden">
          <div className="p-5 border-b border-[#D5E0EB] flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-lg font-bold text-[#17324F] flex items-center gap-2">
                <Award className="w-5 h-5 text-teal-700" />
                <span>Skills &amp; Disaster Response Capabilities</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#526277] mt-0.5">
                Capabilities matched by the SETU dispatch engine.
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white text-[#17324F] border border-[#D5E0EB]">
              {volunteer?.skills?.length || 0} Registered
            </span>
          </div>
          <div className="p-5 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {VOLUNTEER_SKILL_CATALOG.map((sk) => {
                const isPossessed = volunteerHasSkill(volunteer?.skills, sk);
                return (
                  <div
                    key={sk.id}
                    className={`p-4 rounded-xl border transition min-w-0 ${
                      isPossessed
                        ? 'bg-[#E8F7F3] border-[#8DD9CA] text-[#17324F]'
                        : 'bg-slate-50/70 border-slate-200 text-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-sm text-[#17324F] break-words">{sk.id}</span>
                      {isPossessed ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-teal-100 text-[#087653] shrink-0 whitespace-nowrap">
                          <CheckCircle2 className="w-3 h-3" />
                          Registered
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded font-semibold shrink-0 whitespace-nowrap">
                          Not listed
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-1.5 leading-relaxed text-[#526277]">{sk.description}</p>
                  </div>
                );
              })}

              {customSkills.map((skill) => (
                <div
                  key={skill}
                  className="p-4 rounded-xl border transition min-w-0 bg-[#E8F7F3] border-[#8DD9CA] text-[#17324F]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-[#17324F] break-words">{skill}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-teal-100 text-[#087653] shrink-0 whitespace-nowrap">
                      <CheckCircle2 className="w-3 h-3" />
                      Custom Skill
                    </span>
                  </div>
                  <p className="text-xs mt-1.5 leading-relaxed text-[#526277]">
                    Additional skill provided during volunteer registration.
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Mission History */}
        <section className="bg-[#EEF3F8] rounded-2xl border border-[#D5E0EB] shadow-sm overflow-hidden">
          <div className="p-5 border-b border-[#D5E0EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#17324F] flex items-center gap-2">
                <Package className="w-5 h-5 text-teal-700" />
                <span>Assignment &amp; Activity History</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#526277] mt-0.5">
                Emergency relief dispatches routed to this responder.
              </p>
            </div>
            <Link
              to="/volunteer-dashboard"
              className="text-xs font-bold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 self-start sm:self-center whitespace-nowrap"
            >
              <span>Open Active Tasks</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="p-5 bg-white space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#EAF2FF] border border-[#AFCBFF] text-center">
                <span className="text-xs font-bold text-blue-900 block uppercase tracking-wider">In Progress</span>
                <strong className="text-3xl font-extrabold text-[#2563EB] mt-1 block">{activeTasks.length}</strong>
                <span className="text-xs text-blue-800 mt-0.5 block">Assigned missions</span>
              </div>
              <div className="p-4 rounded-xl bg-[#EAF8F0] border border-[#A7DFC2] text-center">
                <span className="text-xs font-bold text-emerald-900 block uppercase tracking-wider">Fulfilled</span>
                <strong className="text-3xl font-extrabold text-[#07805A] mt-1 block">{completedTasks.length}</strong>
                <span className="text-xs text-emerald-800 mt-0.5 block">Resolved deliveries</span>
              </div>
            </div>

            {assignments.length === 0 ? (
              <div className="p-8 text-center text-[#526277] bg-[#F7F9FC] rounded-xl border border-[#D5E0EB]">
                <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="font-semibold text-sm">No assignments on record yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#D5E0EB] border border-[#D5E0EB] rounded-xl overflow-hidden bg-white">
                {assignments.slice(0, 5).map((assignment) => {
                  const isDelivered = assignment.status === 'resolved';
                  return (
                    <div key={assignment.assignment_id || assignment.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold bg-[#17324F] text-white px-2 py-0.5 rounded">
                            {assignment.assignment_id || assignment.id}
                          </span>
                          <span className="text-xs font-semibold text-[#17324F]">
                            {assignment.supplies || assignment.summary_en || assignment.description || assignment.need?.item || 'Emergency assignment'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[#526277]">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{assignment.destination || assignment.location_text || assignment.need?.location_text || 'Relief Location'}</span>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {isDelivered ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Fulfilled</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Assigned</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="bg-[#17324F] border-t border-slate-800 py-6 text-xs text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SetuLogo variant="dark" iconSize={24} showTagline={false} />
            <span>SETU Volunteer Responder Profile • Built with Bharat 4.0</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold text-teal-300">
            <Link to="/volunteer-dashboard" className="hover:underline hover:text-white">Volunteer Hub</Link>
            <Link to="/ngo-dashboard" className="hover:underline hover:text-white">NGO Depot</Link>
            <Link to="/dashboard" className="hover:underline hover:text-white">Coordinator Panel</Link>
            <Link to="/privacy" className="hover:underline hover:text-white">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
