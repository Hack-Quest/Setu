import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  HeartHandshake,
  ShieldCheck,
  Users,
  Building2,
  FileText,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  X,
  Info,
  Send,
  Award,
  Sparkles,
  Loader2,
  ClipboardList,
  Route,
  Utensils,
  Truck
} from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';

const GOOGLE_FORMS = {
  need: "https://docs.google.com/forms/d/e/1FAIpQLSfpOTtIUbv4g216ME419DG_BqF_PCS1chJ0es47HRbkznNA1g/viewform",
  volunteer: "https://docs.google.com/forms/d/e/1FAIpQLSclY6jrgE1n3PmEiBQuTwO8o5Ew9QuOrN3_zyTnDLEUbpladw/viewform",
  ngo: "https://docs.google.com/forms/d/e/1FAIpQLSeGRTbtKLqkpfPfiOwpugNvznyA8wNA6Hpkey8RxSYy9PKclA/viewform",
};

export default function LandingPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ total_volunteers: 0, total_needs: 0, total_ngos: 0 });
  const [statsMode, setStatsMode] = useState('loading');
  const [heroImgError, setHeroImgError] = useState(false);
  const [impactImgError, setImpactImgError] = useState(false);

  // In-app Emergency Intake Modal (Food Assistance & Emergency Transport + GPS)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportResult, setReportResult] = useState(null);
  const [reportError, setReportError] = useState(null);
  const [isLocating, setIsLocating] = useState(false);
  const [activeCategory, setActiveCategory] = useState('food'); // 'food' | 'transport'
  const [reportLat, setReportLat] = useState(null);
  const [reportLng, setReportLng] = useState(null);

  const [foodForm, setFoodForm] = useState({
    reporter_name: '',
    reporter_phone: '',
    food_type: 'Cooked Meals',
    required_quantity: '150',
    unit: 'meals',
    people_count: '',
    urgency: 'high',
    location_text: '',
    notes: '',
    description: '',
  });

  const [transportForm, setTransportForm] = useState({
    reporter_name: '',
    reporter_phone: '',
    transport_purpose: 'Evacuation of stranded persons',
    pickup_location: '',
    dropoff_location: '',
    transport_type: 'people',
    people_count: '',
    cargo_description: '',
    cargo_quantity: '',
    vehicle_needed: '4x4 / Off-road Jeep',
    route_condition: '4WD accessible only',
    urgency: 'critical',
    special_requirements: '',
    description: '',
  });

  // In-app Volunteer Sign-Up Modal (real POST /auth/register)
  const [isVolunteerModalOpen, setIsVolunteerModalOpen] = useState(false);
  const [isSubmittingVolunteer, setIsSubmittingVolunteer] = useState(false);
  const [volunteerError, setVolunteerError] = useState(null);
  const [volForm, setVolForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    location: '',
    skills: '',
  });

  // In-app NGO Sign-Up Modal (real POST /ngo/register)
  const [isNgoModalOpen, setIsNgoModalOpen] = useState(false);
  const [isSubmittingNgo, setIsSubmittingNgo] = useState(false);
  const [ngoError, setNgoError] = useState(null);
  const [ngoSuccess, setNgoSuccess] = useState(null);
  const [ngoForm, setNgoForm] = useState({
    ngo_name: '',
    owner_name: '',
    email: '',
    location: '',
    reg_number: '',
    description: '',
  });

  useEffect(() => {
    async function loadStats() {
      try {
        const res = await ApiService.getCommunityStats();
        if (res.ok && res.data) {
          setStats(res.data);
          setStatsMode(res.mode);
        } else {
          setStatsMode('unavailable');
        }
      } catch {
        setStatsMode('unavailable');
      }
    }
    loadStats();
  }, []);

  const resetReportModal = () => {
    setReportResult(null);
    setReportError(null);
    setActiveCategory('food');
    setReportLat(null);
    setReportLng(null);
    setFoodForm({
      reporter_name: '',
      reporter_phone: '',
      food_type: 'Cooked Meals',
      required_quantity: '150',
      unit: 'meals',
      people_count: '',
      urgency: 'high',
      location_text: '',
      notes: '',
      description: '',
    });
    setTransportForm({
      reporter_name: '',
      reporter_phone: '',
      transport_purpose: 'Evacuation of stranded persons',
      pickup_location: '',
      dropoff_location: '',
      transport_type: 'people',
      people_count: '',
      cargo_description: '',
      cargo_quantity: '',
      vehicle_needed: '4x4 / Off-road Jeep',
      route_condition: '4WD accessible only',
      urgency: 'critical',
      special_requirements: '',
      description: '',
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setReportError('Location sharing is not supported in this browser.');
      return;
    }
    setReportError(null);
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setReportLat(Number(pos.coords.latitude.toFixed(6)));
        setReportLng(Number(pos.coords.longitude.toFixed(6)));
        setIsLocating(false);
      },
      () => {
        setReportError('Could not access your location. Please type it in instead.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleEmergencyReportSubmit = async (e) => {
    e.preventDefault();
    setReportError(null);
    const hasCoords = reportLat != null && reportLng != null;

    if (activeCategory === 'food') {
      if (!foodForm.reporter_name.trim()) return setReportError('Please enter your name.');
      if (!foodForm.reporter_phone.trim()) return setReportError('Please enter a 10-digit phone number.');
      if (!foodForm.location_text.trim() && !hasCoords) {
        return setReportError('Please enter the delivery location or use your current location.');
      }
      if (foodForm.description.trim().length < 10) {
        return setReportError('Please describe the emergency in at least 10 characters.');
      }
    } else {
      if (!transportForm.reporter_name.trim()) return setReportError('Please enter your name.');
      if (!transportForm.reporter_phone.trim()) return setReportError('Please enter a 10-digit phone number.');
      if (!transportForm.pickup_location.trim() && !hasCoords) {
        return setReportError('Please enter the pickup location or use your current location.');
      }
      if (!transportForm.dropoff_location.trim() && !hasCoords) {
        return setReportError('Please specify the drop-off destination.');
      }
      if (transportForm.description.trim().length < 10) {
        return setReportError('Please describe the transport need in at least 10 characters.');
      }
    }

    setIsSubmittingReport(true);
    try {
      let payload;
      if (activeCategory === 'food') {
        const descParts = [`[Food Assistance - ${foodForm.food_type}] ${foodForm.description.trim()}`];
        if (foodForm.people_count.trim()) descParts.push(`Beneficiaries: ~${foodForm.people_count.trim()}`);
        if (foodForm.notes.trim()) descParts.push(`Notes: ${foodForm.notes.trim()}`);
        payload = {
          reporter_name: foodForm.reporter_name.trim(),
          reporter_phone: foodForm.reporter_phone.trim(),
          location_text: foodForm.location_text.trim(),
          lat: reportLat,
          lng: reportLng,
          description: descParts.join(' | '),
          disaster_type: 'Food Emergency',
          help_needed: 'food',
          resource_type: 'food',
          required_quantity: parseInt(foodForm.required_quantity, 10) || 50,
          unit: foodForm.unit || 'meals',
          urgency: foodForm.urgency,
        };
      } else {
        const routeLabel = [transportForm.pickup_location.trim(), transportForm.dropoff_location.trim()]
          .filter(Boolean)
          .join(' to ');
        const descParts = [
          `[Emergency Transport - ${transportForm.transport_purpose}]`,
          routeLabel ? `Route: ${routeLabel}` : null,
          transportForm.transport_type === 'people'
            ? (transportForm.people_count.trim() ? `Passengers: ${transportForm.people_count.trim()}` : null)
            : (transportForm.cargo_description.trim() ? `Cargo: ${transportForm.cargo_description.trim()} (${transportForm.cargo_quantity.trim() || '1'})` : null),
          `Vehicle: ${transportForm.vehicle_needed}`,
          `Route Condition: ${transportForm.route_condition}`,
          transportForm.special_requirements.trim() ? `Special Reqs: ${transportForm.special_requirements.trim()}` : null,
          `Notes: ${transportForm.description.trim()}`,
        ].filter(Boolean);
        payload = {
          reporter_name: transportForm.reporter_name.trim(),
          reporter_phone: transportForm.reporter_phone.trim(),
          location_text: routeLabel,
          lat: reportLat,
          lng: reportLng,
          description: descParts.join(' | '),
          disaster_type: 'Transport Evacuation',
          help_needed: 'transport',
          resource_type: 'transport',
          required_quantity: parseInt(transportForm.transport_type === 'people' ? transportForm.people_count : transportForm.cargo_quantity, 10) || 1,
          unit: transportForm.transport_type === 'people' ? 'passengers' : 'units',
          urgency: transportForm.urgency,
        };
      }

      const res = await ApiService.submitEmergencyReport(payload);
      if (res.ok && res.data) {
        setReportResult(res.data);
      } else {
        setReportError(res.error || 'Failed to submit emergency report to SETU dispatch.');
      }
    } catch (err) {
      setReportError(`Network error: ${err.message || 'Could not connect to SETU intake server.'}`);
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const resetVolunteerModal = () => {
    setVolunteerError(null);
    setVolForm({ name: '', email: '', password: '', phone: '', location: '', skills: '' });
  };

  const handleVolunteerSubmit = async (e) => {
    e.preventDefault();
    setVolunteerError(null);
    const skills = volForm.skills.split(',').map((s) => s.trim()).filter(Boolean);
    if (skills.length === 0) {
      setVolunteerError('Please enter at least one skill (comma-separated).');
      return;
    }
    setIsSubmittingVolunteer(true);
    try {
      const res = await ApiService.registerVolunteer({
        email: volForm.email.trim().toLowerCase(),
        password: volForm.password,
        name: volForm.name.trim(),
        phone: volForm.phone.trim(),
        location: volForm.location.trim(),
        skills,
      });
      if (res.ok && res.data?.token) {
        setIsVolunteerModalOpen(false);
        navigate('/volunteer-dashboard');
      } else {
        setVolunteerError(res.error || 'Could not complete volunteer sign-up.');
      }
    } finally {
      setIsSubmittingVolunteer(false);
    }
  };

  const resetNgoModal = () => {
    setNgoError(null);
    setNgoSuccess(null);
    setNgoForm({ ngo_name: '', owner_name: '', email: '', location: '', reg_number: '', description: '' });
  };

  const handleNgoSubmit = async (e) => {
    e.preventDefault();
    setNgoError(null);
    setNgoSuccess(null);
    setIsSubmittingNgo(true);
    try {
      const res = await ApiService.registerNGO({
        ngo_name: ngoForm.ngo_name.trim(),
        owner_name: ngoForm.owner_name.trim(),
        email: ngoForm.email.trim().toLowerCase(),
        location: ngoForm.location.trim(),
        reg_number: ngoForm.reg_number.trim(),
        description: ngoForm.description.trim(),
      });
      if (res.ok) {
        setNgoSuccess('NGO registered. An admin must verify your organization before you can review reports or run matching.');
        setNgoForm({ ngo_name: '', owner_name: '', email: '', location: '', reg_number: '', description: '' });
      } else {
        setNgoError(res.error || 'Could not complete NGO sign-up.');
      }
    } finally {
      setIsSubmittingNgo(false);
    }
  };

  const activeName = activeCategory === 'food' ? foodForm.reporter_name : transportForm.reporter_name;
  const activePhone = activeCategory === 'food' ? foodForm.reporter_phone : transportForm.reporter_phone;

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#17324F] font-sans selection:bg-teal-100 selection:text-teal-900 flex flex-col">
      {/* 1. UNIFIED DARK-NAVY NAVBAR */}
      <SetuNavbar activePage="landing" />

      {/* 2. HERO SECTION */}
      <section id="hero" className="bg-white border-b border-[#E1E8F0] relative overflow-hidden scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 xl:px-12 pt-6 sm:pt-7 pb-10 sm:pb-12 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-4 sm:space-y-5">
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-[#17324F] tracking-tight leading-[1.15]">
                When Help Is Needed, Every Connection Matters.
              </h1>
              <p className="text-base sm:text-xl text-[#526277] leading-relaxed max-w-2xl font-normal">
                SETU brings emergency needs, relief organizations, and volunteers together through structured reporting, AI-assisted assessment, and coordinated disaster response.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => { resetReportModal(); setIsReportModalOpen(true); }}
                  className="min-h-[48px] px-5 sm:px-6 py-3 bg-red-700 hover:bg-red-800 text-white font-bold text-sm sm:text-base rounded-xl shadow-sm hover:shadow-md transition flex items-center justify-center gap-2 focus:ring-4 focus:ring-red-200 cursor-pointer"
                >
                  <Send className="w-5 h-5 shrink-0" />
                  <span>Report an Emergency (In-App)</span>
                </button>

                <a
                  href={GOOGLE_FORMS.need}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-4 py-3 bg-red-50 hover:bg-red-100 text-red-800 font-semibold text-sm rounded-xl border border-red-200 transition flex items-center justify-center gap-2"
                >
                  <span>Google Form</span>
                  <ExternalLink className="w-4 h-4 opacity-75 shrink-0" />
                </a>

                <button
                  type="button"
                  onClick={() => { resetVolunteerModal(); setIsVolunteerModalOpen(true); }}
                  className="min-h-[48px] px-5 sm:px-6 py-3 bg-[#16877F] hover:bg-teal-800 text-white font-bold text-sm sm:text-base rounded-xl shadow-sm hover:shadow-md transition flex items-center justify-center gap-2 focus:ring-4 focus:ring-teal-200 cursor-pointer"
                >
                  <Users className="w-5 h-5 shrink-0" />
                  <span>Become a Volunteer</span>
                </button>

                <button
                  type="button"
                  onClick={() => { resetNgoModal(); setIsNgoModalOpen(true); }}
                  className="min-h-[48px] px-5 sm:px-6 py-3 bg-white hover:bg-slate-50 text-[#17324F] font-bold text-sm sm:text-base rounded-xl border-2 border-slate-300 hover:border-slate-400 shadow-sm transition flex items-center justify-center gap-2 focus:ring-4 focus:ring-slate-200 cursor-pointer"
                >
                  <Building2 className="w-5 h-5 text-slate-700 shrink-0" />
                  <span>Register Your NGO</span>
                </button>
              </div>

              <div className="bg-[#F7F9FC] border border-[#E1E8F0] p-3.5 sm:p-4 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold uppercase tracking-wider text-[#16877F] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Role-Specific Operational Portals</span>
                  </span>
                  <span className="text-slate-500 font-medium hidden sm:inline">Backend-Assigned Workflows</span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <Link
                    to="/ngo-dashboard"
                    className="flex-1 min-h-[44px] px-4 py-2 bg-[#17324F] hover:bg-[#0E2338] text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                  >
                    <Building2 className="w-4 h-4 text-teal-400 shrink-0" />
                    <span>NGO Dashboard</span>
                  </Link>
                  <Link
                    to="/volunteer-dashboard"
                    className="flex-1 min-h-[44px] px-4 py-2 bg-[#16877F] hover:bg-teal-800 text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Volunteer Dashboard</span>
                  </Link>
                </div>
                <div className="text-xs text-[#526277] flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                  <span>Coordinator triage and emergency intake:</span>
                  <Link to="/dashboard" className="text-[#16877F] hover:text-teal-900 underline font-bold flex items-center gap-1">
                    <span>Coordinator Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 lg:-translate-y-4">
              <div className="rounded-2xl overflow-hidden border border-[#E1E8F0] shadow-lg bg-slate-100 relative group">
                {!heroImgError ? (
                  <img
                    src="https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?q=80&w=1200&auto=format&fit=crop"
                    alt="Volunteers and humanitarian workers distributing food and relief supplies to local families"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-64 sm:h-96 object-cover object-center transition duration-500"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-64 sm:h-96 bg-slate-800 text-white flex flex-col items-center justify-center p-6 text-center">
                    <HeartHandshake className="w-16 h-16 text-teal-400 mb-3" />
                    <p className="text-lg font-bold">Community Relief in Action</p>
                    <p className="text-sm text-slate-300 max-w-xs mt-1">
                      Connecting on-ground volunteers with emergency needs across Bharat.
                    </p>
                  </div>
                )}
                <div className="p-3 bg-slate-900/90 text-white text-xs sm:text-sm font-medium border-t border-slate-800">
                  <p className="leading-snug">
                    <strong>Relief In Action:</strong> Community responders delivering essential supplies and meals during regional emergency response.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. ABOUT SETU — Edge-to-Edge Blurred Warehouse Background */}
      <section id="about" className="relative w-full py-8 sm:py-10 border-b border-[#E1E8F0] scroll-mt-20 overflow-hidden">
        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0" aria-hidden="true">
          <img
            src="/images/setu-relief-warehouse.png"
            alt=""
            className="w-full h-full object-cover scale-[1.04] filter blur-[7px]"
            style={{ objectPosition: 'center 0%' }}
            loading="eager"
          />
          <div className="absolute inset-0 bg-white/40" />
        </div>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto mb-6 sm:mb-7 py-4 px-5 sm:px-8 rounded-2xl bg-white/80 backdrop-blur-sm shadow-sm">
            <div className="mb-3">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#16877F] bg-white border border-teal-200/90 px-3.5 py-1 rounded-full inline-block shadow-sm">
                Understanding the Problem
              </span>
            </div>
            <h2 className="text-xl sm:text-3xl lg:text-[34px] font-extrabold text-[#17324F] tracking-tight leading-snug sm:leading-tight">
              Why Transparent Emergency Coordination Matters
            </h2>
            <p className="text-sm sm:text-base text-[#526277] leading-relaxed max-w-2xl mx-auto font-medium mt-2.5">
              During emergencies, needs, relief supplies, and willing volunteers can exist at the same time—but fragmented information makes it difficult to connect them efficiently.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E1E8F0] shadow-sm flex flex-col items-center text-center h-full">
              <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#16877F] mb-3 shrink-0">
                <ClipboardList className="w-6 h-6" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#17324F]">Frictionless Intake</h3>
              <p className="text-sm sm:text-[15px] text-[#526277] leading-relaxed mt-2">
                Make emergency needs easier to report through simple, accessible channels.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E1E8F0] shadow-sm flex flex-col items-center text-center h-full">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-[#D97706] mb-3 shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#17324F]">Transparent Verification</h3>
              <p className="text-sm sm:text-[15px] text-[#526277] leading-relaxed mt-2">
                Check reports for consistency and possible duplicates, with uncertain cases flagged for review.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-[#E1E8F0] shadow-sm flex flex-col items-center text-center h-full md:col-span-2 lg:col-span-1 md:max-w-md md:mx-auto lg:max-w-none w-full">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 mb-3 shrink-0">
                <Route className="w-6 h-6" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-[#17324F]">Coordinated Dispatch</h3>
              <p className="text-sm sm:text-[15px] text-[#526277] leading-relaxed mt-2">
                Connect assessed needs with available NGO resources and suitable volunteers.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. HOW SETU WORKS */}
      <section id="how-it-works" className="py-10 sm:py-12 lg:py-14 bg-white border-b border-[#E1E8F0] scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 xl:px-12 space-y-6 sm:space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#16877F] bg-teal-50 px-3 py-1 rounded-full border border-teal-200 inline-block">
              Operational Workflow
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#17324F] tracking-tight">
              How SETU Works
            </h2>
            <p className="text-base sm:text-lg text-[#526277] leading-relaxed">
              From an incoming distress report to verified relief delivery on the ground in four clear steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {[
              { n: '1', bg: 'bg-[#17324F]', title: 'Report an Emergency Need', desc: 'A citizen, family, or camp coordinator submits what supplies or assistance are needed via Google Forms or our web intake form.' },
              { n: '2', bg: 'bg-[#16877F]', title: 'Assess & Verify Information', desc: 'SETU structures the report with need type, volume, and urgency. It evaluates contact validity, checks for nearby duplicates, and calculates confidence.' },
              { n: '3', bg: 'bg-blue-700', title: 'Match Help with Suitable Capacity', desc: 'Coordinators match verified needs with available NGO relief inventories and dispatch nearby volunteers with matching skills.' },
              { n: '4', bg: 'bg-[#047857]', title: 'Track Response to Resolution', desc: 'Responders receive assignments, confirm delivery on location, and mark tasks as resolved, keeping the entire team accountable.' },
            ].map((s) => (
              <div key={s.n} className="bg-[#F7F9FC] rounded-2xl border border-[#E1E8F0] p-5 space-y-2.5">
                <div className={`w-10 h-10 rounded-full ${s.bg} text-white font-black text-lg flex items-center justify-center`}>{s.n}</div>
                <h3 className="text-lg font-bold text-[#17324F]">{s.title}</h3>
                <p className="text-sm text-[#526277] leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>

          <div className="bg-slate-50 rounded-xl p-3.5 border border-[#E1E8F0] text-xs sm:text-sm text-[#526277] flex items-start gap-3">
            <Info className="w-5 h-5 text-[#526277] shrink-0 mt-0.5" />
            <p>
              <strong>Important Public Service Note:</strong> AI-assisted classification organizes incoming information for human decision-makers. Emergency verification is an advisory score, and relief distribution is executed by human volunteers and registered NGOs based on available ground capacity.
            </p>
          </div>
        </div>
      </section>

      {/* 5. SETU IN NUMBERS — Blurred Warehouse Background */}
      <section id="numbers" className="relative w-full py-8 sm:py-10 overflow-hidden border-b border-[#E1E8F0] scroll-mt-20">
        <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0" aria-hidden="true">
          <img
            src="/images/setu-relief-warehouse.png"
            alt=""
            className="w-full h-full object-cover scale-[1.04] filter blur-[7px]"
            style={{ objectPosition: 'center 0%' }}
            loading="eager"
          />
          <div className="absolute inset-0 bg-white/40" />
        </div>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto mb-6 sm:mb-7 py-4 sm:py-5 px-5 sm:px-8 rounded-3xl bg-white/[0.84] backdrop-blur-md border border-white/60 shadow-sm">
            <div className="mb-3">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#16877F] bg-white border border-teal-200/90 px-3.5 py-1 rounded-full inline-block shadow-sm">
                Verified Metrics
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-[#17324F] tracking-tight">
              SETU in Numbers
            </h2>
            <p className="text-sm sm:text-base text-[#526277] leading-relaxed max-w-2xl mx-auto font-medium mt-2">
              Key participation metrics recorded across the SETU coordination backbone.
            </p>
            <div className="mt-3.5 flex justify-center">
              {statsMode === 'live' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Live Database Telemetry</span>
                </span>
              ) : statsMode === 'mock' ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white/90 text-[#526277] border border-[#E1E8F0] shadow-sm">
                  <Info className="w-3.5 h-3.5 text-[#16877F]" />
                  <span>Sample Demo Data (Offline Mode)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white/90 text-[#526277] border border-[#E1E8F0]">
                  <span>Telemetry Currently Unavailable</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
            {[
              { value: stats.total_volunteers, icon: Users, title: 'Registered Volunteers', desc: 'Trained citizens registered to assist with food distribution, first aid, and field logistics.' },
              { value: stats.total_needs, icon: FileText, title: 'Reported Needs', desc: 'Emergency supply and assistance requests processed through our intake and verification engine.' },
              { value: stats.total_ngos, icon: Building2, title: 'Registered NGOs', desc: 'Partner humanitarian organizations providing relief inventories and community shelter networks.' },
            ].map((m) => (
              <div key={m.title} className="bg-white rounded-2xl border border-[#E1E8F0] p-5 sm:p-6 shadow-sm flex flex-col justify-between h-full space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-4xl sm:text-5xl font-black text-[#17324F] tracking-tight">
                    {statsMode === 'unavailable' ? '—' : m.value}
                  </span>
                  <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#16877F] shrink-0">
                    <m.icon className="w-6 h-6" />
                  </div>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#17324F]">{m.title}</h3>
                  <p className="text-sm text-[#526277] leading-relaxed mt-1">{m.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. PARTICIPATE */}
      <section id="participate" className="py-10 sm:py-12 lg:py-14 bg-[#F7F9FC] border-b border-[#E1E8F0] scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 xl:px-12 space-y-6 sm:space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#16877F] bg-teal-50 px-3 py-1 rounded-full border border-teal-200 inline-block">
              Get Involved
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#17324F] tracking-tight">
              How You Can Participate
            </h2>
            <p className="text-base sm:text-lg text-[#526277] leading-relaxed">
              Choose your path to submit an emergency report, offer volunteer assistance, or onboard your humanitarian organization.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            <div className="bg-white rounded-2xl border border-red-200 hover:border-red-300 p-5 sm:p-6 shadow-sm space-y-4 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center border border-red-200">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold text-[#17324F]">Someone Needs Help?</h3>
                <p className="text-base text-[#526277] leading-relaxed">
                  Tell us what support is needed, where it is needed, and how urgently help is required.
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => { resetReportModal(); setIsReportModalOpen(true); }}
                  className="w-full min-h-[48px] px-5 py-3 bg-red-700 hover:bg-red-800 text-white font-bold text-sm sm:text-base rounded-xl transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>Submit Distress Call (In-App)</span>
                </button>
                <a
                  href={GOOGLE_FORMS.need}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#17324F] font-semibold text-xs sm:text-sm rounded-xl border border-slate-200 transition flex items-center justify-center gap-1.5"
                >
                  <span>Use Google Form</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-teal-200 hover:border-teal-300 p-5 sm:p-6 shadow-sm space-y-4 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#16877F] flex items-center justify-center border border-teal-200">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold text-[#17324F]">Be the Help Someone Needs</h3>
                <p className="text-base text-[#526277] leading-relaxed">
                  Register your skills and availability to help coordinate relief efforts in your district.
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => { resetVolunteerModal(); setIsVolunteerModalOpen(true); }}
                  className="w-full min-h-[48px] px-5 py-3 bg-[#16877F] hover:bg-teal-800 text-white font-bold text-sm sm:text-base rounded-xl transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Register as a Volunteer</span>
                </button>
                <a
                  href={GOOGLE_FORMS.volunteer}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#17324F] font-semibold text-xs sm:text-sm rounded-xl border border-slate-200 transition flex items-center justify-center gap-1.5"
                >
                  <span>Use Google Form</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E1E8F0] hover:border-slate-300 p-5 sm:p-6 shadow-sm space-y-4 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-[#17324F] flex items-center justify-center border border-[#E1E8F0]">
                  <Building2 className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold text-[#17324F]">Bring Your Organization</h3>
                <p className="text-base text-[#526277] leading-relaxed">
                  Register your organization and share the relief resources and capacity you can provide.
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => { resetNgoModal(); setIsNgoModalOpen(true); }}
                  className="w-full min-h-[48px] px-5 py-3 bg-[#17324F] hover:bg-[#0E2338] text-white font-bold text-sm sm:text-base rounded-xl transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-teal-400 shrink-0" />
                  <span>Register Your NGO</span>
                </button>
                <a
                  href={GOOGLE_FORMS.ngo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-[#17324F] font-semibold text-xs sm:text-sm rounded-xl border border-slate-200 transition flex items-center justify-center gap-1.5"
                >
                  <span>Use Google Form</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. COMMUNITY IMPACT */}
      <section id="impact" className="py-10 sm:py-12 lg:py-14 bg-white border-b border-[#E1E8F0] scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 xl:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
            <div className="lg:col-span-5 order-2 lg:order-1">
              <div className="rounded-2xl overflow-hidden border border-[#E1E8F0] shadow-lg bg-slate-100">
                {!impactImgError ? (
                  <img
                    src="https://images.unsplash.com/photo-1593113598332-cd288d649433?q=80&w=1200&auto=format&fit=crop"
                    alt="Volunteers organizing emergency relief packages with non-perishable goods and drinking water"
                    onError={() => setImpactImgError(true)}
                    className="w-full h-64 sm:h-96 object-cover object-center"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-64 sm:h-96 bg-slate-800 text-white flex flex-col items-center justify-center p-6 text-center">
                    <Building2 className="w-16 h-16 text-teal-400 mb-3" />
                    <p className="text-lg font-bold">Relief Logistics Packaging</p>
                    <p className="text-sm text-slate-300 max-w-xs mt-1">
                      Coordinating warehouses and volunteers to deliver vital supplies.
                    </p>
                  </div>
                )}
                <div className="p-3 bg-slate-900/90 text-white text-xs sm:text-sm font-medium border-t border-slate-800">
                  <p className="leading-snug">
                    <strong>Coordinated Logistics:</strong> Humanitarian organizations packaging verified rations for targeted neighborhood distribution.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4 sm:space-y-5 order-1 lg:order-2">
              <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#16877F] bg-teal-50 px-3 py-1 rounded-full border border-teal-200 inline-block">
                Social Impact
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#17324F] tracking-tight">
                Better Coordination. More Meaningful Help.
              </h2>
              <p className="text-base sm:text-lg text-[#526277] leading-relaxed">
                When disaster strikes, goodwill is abundant—but coordination is scarce. SETU ensures that volunteer energy and NGO supplies are deployed where they make the most meaningful difference, eliminating waste and keeping responders focused.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E1E8F0] space-y-1">
                  <CheckCircle2 className="w-5 h-5 text-[#047857]" />
                  <h4 className="font-bold text-[#17324F] text-base">Easier Reporting</h4>
                  <p className="text-xs text-[#526277]">Accessible forms remove technical hurdles for all citizens.</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E1E8F0] space-y-1">
                  <CheckCircle2 className="w-5 h-5 text-[#16877F]" />
                  <h4 className="font-bold text-[#17324F] text-base">Clearer Coordination</h4>
                  <p className="text-xs text-[#526277]">Eliminates double-dispatch and confusion across agencies.</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-[#E1E8F0] space-y-1">
                  <CheckCircle2 className="w-5 h-5 text-blue-700" />
                  <h4 className="font-bold text-[#17324F] text-base">Transparent Tracking</h4>
                  <p className="text-xs text-[#526277]">Verifiable status from initial distress call to resolution.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. COORDINATOR CTA BANNER */}
      <section className="bg-[#17324F] text-white py-8 sm:py-10 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 xl:px-12 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-1 text-center sm:text-left">
            <h3 className="text-xl sm:text-2xl font-bold text-white">Ready to coordinate active operations?</h3>
            <p className="text-slate-300 text-sm sm:text-base">
              Access the live emergency feed, review active needs, and track resolved cases.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="min-h-[48px] px-6 py-2.5 bg-[#16877F] hover:bg-teal-700 text-white font-bold text-sm sm:text-base rounded-xl shadow-lg transition flex items-center gap-2 shrink-0"
          >
            <span>Open Coordinator Dashboard</span>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </Link>
        </div>
      </section>

      {/* 9. UNIFIED FOOTER */}
      <footer id="contact" className="bg-[#17324F] text-slate-300 py-8 sm:py-10 text-sm border-t-4 border-[#16877F] scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 xl:px-12 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 sm:gap-8">
            <div className="space-y-3 md:col-span-2">
              <Link to="/" className="inline-block focus:outline-none focus:ring-2 focus:ring-[#16877F] rounded-lg">
                <SetuLogo variant="dark" iconSize={42} />
              </Link>
              <p className="text-sm text-slate-300 leading-relaxed max-w-md mt-1.5">
                An open-architecture disaster response platform connecting distress reports with verified relief organizations and responders across Bharat.
              </p>
              <div className="pt-0.5 flex items-center gap-2 text-xs text-teal-300 font-semibold">
                <Award className="w-4 h-4 shrink-0" />
                <span>Engineered for Built with Bharat 4.0</span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-white uppercase text-xs tracking-wider">Platform</h4>
              <ul className="space-y-1.5 text-sm">
                <li><a href="#about" className="hover:text-white transition">About</a></li>
                <li><a href="#how-it-works" className="hover:text-white transition">How It Works</a></li>
                <li><a href="#participate" className="hover:text-white transition">Participate</a></li>
                <li><Link to="/map" className="hover:text-white transition">Reports Map</Link></li>
                <li><Link to="/signup" className="hover:text-white transition">Sign Up</Link></li>
                <li><Link to="/privacy" className="hover:text-white transition">Privacy Policy</Link></li>
                <li><Link to="/ngo-dashboard" className="text-teal-300 hover:text-white font-bold">NGO Dashboard</Link></li>
                <li><Link to="/volunteer-dashboard" className="text-teal-300 hover:text-white font-bold">Volunteer Dashboard</Link></li>
                <li><Link to="/dashboard" className="text-slate-300 hover:text-white font-semibold">Coordinator Dashboard</Link></li>
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-white uppercase text-xs tracking-wider">Google Forms Fallback</h4>
              <ul className="space-y-1.5 text-sm">
                <li>
                  <a href={GOOGLE_FORMS.need} target="_blank" rel="noopener noreferrer" className="hover:text-white transition inline-flex items-center gap-1 text-red-300">
                    <span>Need Intake Form</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </li>
                <li>
                  <a href={GOOGLE_FORMS.volunteer} target="_blank" rel="noopener noreferrer" className="hover:text-white transition inline-flex items-center gap-1 text-teal-300">
                    <span>Volunteer Registration</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </li>
                <li>
                  <a href={GOOGLE_FORMS.ngo} target="_blank" rel="noopener noreferrer" className="hover:text-white transition inline-flex items-center gap-1">
                    <span>NGO Registration</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-700/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400 text-center sm:text-left">
            <p>© 2026 SETU Response Platform — Built with Bharat 4.0.</p>
            <Link to="/privacy" className="text-teal-300 hover:underline font-semibold">Privacy Policy</Link>
          </div>
        </div>
      </footer>

      {/* ==================================================================== */}
      {/* MODAL 1: EMERGENCY RELIEF REQUEST (Food vs Transport + GPS + Form)   */}
      {/* ==================================================================== */}
      {isReportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-modal-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden">
            <div className="bg-[#17324F] px-5 sm:px-6 py-4 sm:py-5 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${activeCategory === 'food' ? 'bg-emerald-600' : 'bg-blue-600'}`}>
                  {activeCategory === 'food' ? <Utensils className="w-5 h-5" /> : <Truck className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <h3 id="emergency-modal-title" className="text-lg sm:text-xl font-bold leading-tight">Emergency Relief Request</h3>
                  <p className="text-xs text-slate-300">Direct intake into SETU AI triage &amp; dispatch</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setIsReportModalOpen(false); resetReportModal(); }}
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto bg-white text-[#17324F]">
              {reportResult ? (
                <div className="space-y-5">
                  <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold text-lg">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                      <span>Distress Report Recorded Successfully</span>
                    </div>
                    <p className="text-sm text-emerald-900">Your report has been saved to the coordination database.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="p-3.5 bg-slate-50 border border-[#CBD5E1] rounded-xl">
                      <span className="text-[#526277] text-xs font-semibold block">Reference ID</span>
                      <span className="font-mono font-bold text-[#17324F] break-all">
                        {reportResult.reference || reportResult.id || reportResult.need_id || 'Recorded'}
                      </span>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-[#CBD5E1] rounded-xl">
                      <span className="text-[#526277] text-xs font-semibold block">Status</span>
                      <span className="font-bold text-teal-800 uppercase">
                        {reportResult.status || reportResult.dispatch_action || 'Received'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Link to="/dashboard" className="flex-1 min-h-[44px] px-5 py-2.5 bg-[#16877F] hover:bg-teal-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2">
                      <span>View in Coordinator Feed</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <button type="button" onClick={resetReportModal} className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#17324F] font-bold text-sm rounded-xl">
                      Submit Another Report
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleEmergencyReportSubmit} className="space-y-4">
                  {reportError && (
                    <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                        <span>{reportError}</span>
                      </div>
                      <a
                        href={GOOGLE_FORMS.need}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-bold text-red-900 underline hover:text-red-700"
                      >
                        <span>Submit your report via the Google Form instead</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}

                  {/* Category Selector: Food vs Transport */}
                  <div>
                    <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-2">
                      Select Emergency Category <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => { setActiveCategory('food'); setReportError(null); }}
                        className={`p-3 rounded-2xl border-2 flex items-center gap-3 transition text-left ${
                          activeCategory === 'food'
                            ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                            : 'border-[#CBD5E1] bg-white hover:border-slate-400'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCategory === 'food' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-[#526277]'}`}>
                          <Utensils className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-sm sm:text-base text-[#17324F]">Food Assistance</div>
                          <div className="text-xs text-[#526277]">Meals, rations &amp; clean water</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setActiveCategory('transport'); setReportError(null); }}
                        className={`p-3 rounded-2xl border-2 flex items-center gap-3 transition text-left ${
                          activeCategory === 'transport'
                            ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20'
                            : 'border-[#CBD5E1] bg-white hover:border-slate-400'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeCategory === 'transport' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-[#526277]'}`}>
                          <Truck className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-sm sm:text-base text-[#17324F]">Emergency Transport</div>
                          <div className="text-xs text-[#526277]">Evacuation &amp; relief transit</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Common Reporter Info (Required by POST /report) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                        Reporter Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={activeName}
                        onChange={(e) => activeCategory === 'food'
                          ? setFoodForm({ ...foodForm, reporter_name: e.target.value })
                          : setTransportForm({ ...transportForm, reporter_name: e.target.value })}
                        placeholder="Your full name"
                        className="w-full px-3.5 py-2.5 bg-white text-[#17324F] placeholder-[#64748B] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:ring-2 focus:ring-[#16877F]/30 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                        Phone Number <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={activePhone}
                        onChange={(e) => activeCategory === 'food'
                          ? setFoodForm({ ...foodForm, reporter_phone: e.target.value })
                          : setTransportForm({ ...transportForm, reporter_phone: e.target.value })}
                        placeholder="10-digit phone number"
                        className="w-full px-3.5 py-2.5 bg-white text-[#17324F] placeholder-[#64748B] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:ring-2 focus:ring-[#16877F]/30 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Use my location button (shared for both categories) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-xs">
                    <span className="text-[#526277] font-medium">
                      {reportLat != null && reportLng != null
                        ? `GPS attached: ${reportLat}, ${reportLng}`
                        : 'Optional: share GPS coordinates instead of typing an address.'}
                    </span>
                    <div className="flex items-center gap-3">
                      {reportLat != null && reportLng != null && (
                        <button
                          type="button"
                          onClick={() => { setReportLat(null); setReportLng(null); }}
                          className="text-slate-500 hover:text-slate-800 underline font-semibold"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isLocating}
                        onClick={handleUseMyLocation}
                        className="font-bold text-[#16877F] hover:underline disabled:opacity-60 whitespace-nowrap"
                      >
                        {isLocating ? 'Locating...' : 'Use my location'}
                      </button>
                    </div>
                  </div>

                  {activeCategory === 'food' ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Food Type</label>
                          <select
                            value={foodForm.food_type}
                            onChange={(e) => setFoodForm({ ...foodForm, food_type: e.target.value })}
                            className="w-full px-3 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          >
                            <option value="Cooked Meals">Cooked Meals</option>
                            <option value="Dry Ration Kits">Dry Ration Kits</option>
                            <option value="Baby Food / Infant Nutrition">Baby Food / Infant Formula</option>
                            <option value="Clean Drinking Water Cans">Clean Drinking Water Cans</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Quantity Needed</label>
                          <input
                            type="number"
                            min="1"
                            value={foodForm.required_quantity}
                            onChange={(e) => setFoodForm({ ...foodForm, required_quantity: e.target.value })}
                            className="w-full px-3.5 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Unit</label>
                          <select
                            value={foodForm.unit}
                            onChange={(e) => setFoodForm({ ...foodForm, unit: e.target.value })}
                            className="w-full px-3 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          >
                            <option value="meals">meals</option>
                            <option value="ration kits">ration kits</option>
                            <option value="packs">packs</option>
                            <option value="liters">liters</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                          Delivery / Camp Location {reportLat == null && <span className="text-red-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={reportLat == null}
                          value={foodForm.location_text}
                          onChange={(e) => setFoodForm({ ...foodForm, location_text: e.target.value })}
                          placeholder="Area, landmark, and city"
                          className="w-full px-3.5 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Urgency Level</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { id: 'critical', label: 'Critical', bg: 'hover:bg-red-50 text-red-700 border-red-300', active: 'bg-red-700 text-white border-red-700' },
                            { id: 'high', label: 'High', bg: 'hover:bg-amber-50 text-amber-700 border-amber-300', active: 'bg-amber-600 text-white border-amber-600' },
                            { id: 'medium', label: 'Medium', bg: 'hover:bg-teal-50 text-teal-700 border-teal-300', active: 'bg-teal-600 text-white border-teal-600' },
                            { id: 'low', label: 'Low', bg: 'hover:bg-slate-100 text-[#526277] border-slate-300', active: 'bg-slate-700 text-white border-slate-700' },
                          ].map((lvl) => (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => setFoodForm({ ...foodForm, urgency: lvl.id })}
                              className={`py-2 px-2 text-center rounded-xl text-xs font-bold border transition ${foodForm.urgency === lvl.id ? lvl.active : lvl.bg}`}
                            >
                              {lvl.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                          Situation &amp; Access Details <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          rows={3}
                          required
                          minLength={10}
                          value={foodForm.description}
                          onChange={(e) => setFoodForm({ ...foodForm, description: e.target.value })}
                          placeholder="Describe the food emergency and access details (min 10 characters)."
                          className="w-full px-3.5 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none resize-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Transport Purpose</label>
                        <select
                          value={transportForm.transport_purpose}
                          onChange={(e) => setTransportForm({ ...transportForm, transport_purpose: e.target.value })}
                          className="w-full px-3 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                        >
                          <option value="Evacuation of stranded persons">Evacuation of stranded persons</option>
                          <option value="Moving medical patients">Moving medical patients</option>
                          <option value="Transporting relief cargo">Transporting relief cargo / rations</option>
                          <option value="Personnel / Volunteer transit">Personnel / Responder transit</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                            Pickup Location {reportLat == null && <span className="text-red-500">*</span>}
                          </label>
                          <input
                            type="text"
                            required={reportLat == null}
                            value={transportForm.pickup_location}
                            onChange={(e) => setTransportForm({ ...transportForm, pickup_location: e.target.value })}
                            placeholder="Area, landmark, and city"
                            className="w-full px-3.5 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                            Drop-off Destination {reportLat == null && <span className="text-red-500">*</span>}
                          </label>
                          <input
                            type="text"
                            required={reportLat == null}
                            value={transportForm.dropoff_location}
                            onChange={(e) => setTransportForm({ ...transportForm, dropoff_location: e.target.value })}
                            placeholder="Relief hub or hospital"
                            className="w-full px-3.5 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Vehicle Needed</label>
                          <select
                            value={transportForm.vehicle_needed}
                            onChange={(e) => setTransportForm({ ...transportForm, vehicle_needed: e.target.value })}
                            className="w-full px-3 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          >
                            <option value="4x4 / Off-road Jeep">4x4 / Off-road Jeep</option>
                            <option value="Ambulance / Patient Van">Ambulance / Patient Van</option>
                            <option value="Light Commercial Van">Light Commercial Van</option>
                            <option value="Heavy Truck">Heavy Truck</option>
                            <option value="Rescue Boat">Rescue Boat</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Route Accessibility</label>
                          <select
                            value={transportForm.route_condition}
                            onChange={(e) => setTransportForm({ ...transportForm, route_condition: e.target.value })}
                            className="w-full px-3 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none"
                          >
                            <option value="4WD accessible only">4WD accessible only</option>
                            <option value="Road flooded / mudslide risk">Road flooded / mudslide risk</option>
                            <option value="Bridge damaged / alternate route">Bridge damaged / alternate route</option>
                            <option value="Normal paved road access">Normal paved road access</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">Urgency Level</label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { id: 'critical', label: 'Critical', bg: 'hover:bg-red-50 text-red-700 border-red-300', active: 'bg-red-700 text-white border-red-700' },
                            { id: 'high', label: 'High', bg: 'hover:bg-amber-50 text-amber-700 border-amber-300', active: 'bg-amber-600 text-white border-amber-600' },
                            { id: 'medium', label: 'Medium', bg: 'hover:bg-teal-50 text-teal-700 border-teal-300', active: 'bg-teal-600 text-white border-teal-600' },
                            { id: 'low', label: 'Low', bg: 'hover:bg-slate-100 text-[#526277] border-slate-300', active: 'bg-slate-700 text-white border-slate-700' },
                          ].map((lvl) => (
                            <button
                              key={lvl.id}
                              type="button"
                              onClick={() => setTransportForm({ ...transportForm, urgency: lvl.id })}
                              className={`py-2 px-2 text-center rounded-xl text-xs font-bold border transition ${transportForm.urgency === lvl.id ? lvl.active : lvl.bg}`}
                            >
                              {lvl.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#17324F] uppercase tracking-wider mb-1">
                          Route Notes &amp; Details <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          rows={3}
                          required
                          minLength={10}
                          value={transportForm.description}
                          onChange={(e) => setTransportForm({ ...transportForm, description: e.target.value })}
                          placeholder="Describe terrain, passengers/cargo, and landmark details (min 10 characters)."
                          className="w-full px-3.5 py-2.5 bg-white text-[#17324F] border border-[#CBD5E1] rounded-xl text-sm focus:border-[#16877F] focus:outline-none resize-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 border-t border-[#CBD5E1]">
                    <button
                      type="button"
                      onClick={() => setIsReportModalOpen(false)}
                      className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] text-[#526277] hover:bg-slate-50 font-semibold text-sm transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingReport}
                      className="px-6 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:bg-red-400 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2"
                    >
                      {isSubmittingReport ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Submitting...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Submit Emergency Report</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: VOLUNTEER SIGN-UP (Real POST /auth/register)                */}
      {/* ==================================================================== */}
      {isVolunteerModalOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="volunteer-modal-title" className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="bg-[#17324F] px-5 sm:px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#16877F] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="volunteer-modal-title" className="text-lg font-bold leading-tight">Volunteer Sign-Up</h3>
                  <p className="text-xs text-slate-300">Join the SETU responder network</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsVolunteerModalOpen(false)} className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10" aria-label="Close modal">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleVolunteerSubmit} className="p-5 sm:p-6 space-y-3.5 max-h-[80vh] overflow-y-auto">
              {volunteerError && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{volunteerError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Full Name *</label>
                <input required type="text" value={volForm.name} onChange={(e) => setVolForm({ ...volForm, name: e.target.value })} placeholder="Your full name" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Email *</label>
                  <input required type="email" value={volForm.email} onChange={(e) => setVolForm({ ...volForm, email: e.target.value })} placeholder="you@example.org" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Phone *</label>
                  <input required type="tel" value={volForm.phone} onChange={(e) => setVolForm({ ...volForm, phone: e.target.value })} placeholder="10-digit phone number" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Password *</label>
                <input required type="password" minLength={6} value={volForm.password} onChange={(e) => setVolForm({ ...volForm, password: e.target.value })} placeholder="Choose a password" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Location *</label>
                <input required type="text" value={volForm.location} onChange={(e) => setVolForm({ ...volForm, location: e.target.value })} placeholder="City or area" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Skills (comma-separated) *</label>
                <input required type="text" value={volForm.skills} onChange={(e) => setVolForm({ ...volForm, skills: e.target.value })} placeholder="e.g. first aid, logistics, food" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
              </div>
              <button type="submit" disabled={isSubmittingVolunteer} className="w-full min-h-[46px] px-5 py-2.5 bg-[#16877F] hover:bg-teal-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2">
                {isSubmittingVolunteer && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmittingVolunteer ? 'Registering...' : 'Register as Volunteer'}</span>
              </button>
              <a href={GOOGLE_FORMS.volunteer} target="_blank" rel="noopener noreferrer" className="w-full py-1.5 text-xs font-semibold text-[#526277] hover:text-[#17324F] inline-flex items-center justify-center gap-1">
                <span>Or use the Google Form instead</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: NGO SIGN-UP (Real POST /ngo/register)                       */}
      {/* ==================================================================== */}
      {isNgoModalOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="ngo-modal-title" className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="bg-[#17324F] px-5 sm:px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 text-teal-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="ngo-modal-title" className="text-lg font-bold leading-tight">Register Your NGO</h3>
                  <p className="text-xs text-slate-300">Admin verification required before matching</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsNgoModalOpen(false)} className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10" aria-label="Close modal">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleNgoSubmit} className="p-5 sm:p-6 space-y-3.5 max-h-[80vh] overflow-y-auto">
              {ngoError && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{ngoError}</span>
                </div>
              )}
              {ngoSuccess && (
                <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{ngoSuccess}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Organization Name *</label>
                <input required type="text" value={ngoForm.ngo_name} onChange={(e) => setNgoForm({ ...ngoForm, ngo_name: e.target.value })} placeholder="NGO name" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Contact Person *</label>
                  <input required type="text" value={ngoForm.owner_name} onChange={(e) => setNgoForm({ ...ngoForm, owner_name: e.target.value })} placeholder="Coordinator name" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Email *</label>
                  <input required type="email" value={ngoForm.email} onChange={(e) => setNgoForm({ ...ngoForm, email: e.target.value })} placeholder="contact@ngo.org" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Location *</label>
                  <input required type="text" value={ngoForm.location} onChange={(e) => setNgoForm({ ...ngoForm, location: e.target.value })} placeholder="City or district" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Registration Number *</label>
                  <input required type="text" value={ngoForm.reg_number} onChange={(e) => setNgoForm({ ...ngoForm, reg_number: e.target.value })} placeholder="Official registration ID" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Description</label>
                <textarea rows={3} value={ngoForm.description} onChange={(e) => setNgoForm({ ...ngoForm, description: e.target.value })} placeholder="Briefly describe your relief work" className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm" />
              </div>
              <button type="submit" disabled={isSubmittingNgo} className="w-full min-h-[46px] px-5 py-2.5 bg-[#17324F] hover:bg-[#0E2338] disabled:opacity-60 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2">
                {isSubmittingNgo && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmittingNgo ? 'Registering...' : 'Register NGO'}</span>
              </button>
              <a href={GOOGLE_FORMS.ngo} target="_blank" rel="noopener noreferrer" className="w-full py-1.5 text-xs font-semibold text-[#526277] hover:text-[#17324F] inline-flex items-center justify-center gap-1">
                <span>Or use the Google Form instead</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
