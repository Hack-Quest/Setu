import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, Building2, ExternalLink, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';

const GOOGLE_FORMS = {
  volunteer: 'https://docs.google.com/forms/d/e/1FAIpQLSclY6jrgE1n3PmEiBQuTwO8o5Ew9QuOrN3_zyTnDLEUbpladw/viewform',
  ngo: 'https://docs.google.com/forms/d/e/1FAIpQLSeGRTbtKLqkpfPfiOwpugNvznyA8wNA6Hpkey8RxSYy9PKclA/viewform',
};

export default function SignupPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('volunteer'); // 'volunteer' | 'ngo'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [volForm, setVolForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    location: '',
    skills: '',
  });

  const [ngoForm, setNgoForm] = useState({
    ngo_name: '',
    owner_name: '',
    email: '',
    location: '',
    reg_number: '',
    description: '',
  });

  const handleVolunteerSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const skills = volForm.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skills.length === 0) {
      setError('Please enter at least one skill (comma-separated).');
      return;
    }
    setIsSubmitting(true);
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
        navigate('/volunteer-dashboard');
      } else {
        setError(res.error || 'Could not complete volunteer sign-up.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNgoSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);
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
        setSuccess('NGO registered. An admin must verify your organization before you can review reports or run matching.');
        setNgoForm({ ngo_name: '', owner_name: '', email: '', location: '', reg_number: '', description: '' });
      } else {
        setError(res.error || 'Could not complete NGO sign-up.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#17324F] flex flex-col">
      <SetuNavbar activePage="signup" />

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E1E8F0] shadow-sm p-5 sm:p-7 space-y-6">
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-extrabold tracking-tight">Join SETU</h1>
            <p className="text-sm text-[#526277]">
              Register as a volunteer responder or bring your NGO on board.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-[#F7F9FC] p-1 rounded-xl border border-[#E1E8F0]">
            <button
              type="button"
              onClick={() => { setTab('volunteer'); setError(null); setSuccess(null); }}
              className={`py-2.5 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                tab === 'volunteer' ? 'bg-[#16877F] text-white' : 'text-[#526277] hover:text-[#17324F]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Volunteer</span>
            </button>
            <button
              type="button"
              onClick={() => { setTab('ngo'); setError(null); setSuccess(null); }}
              className={`py-2.5 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                tab === 'ngo' ? 'bg-[#17324F] text-white' : 'text-[#526277] hover:text-[#17324F]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>NGO</span>
            </button>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{success}</span>
            </div>
          )}

          {tab === 'volunteer' ? (
            <form onSubmit={handleVolunteerSubmit} className="space-y-3.5">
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
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[46px] px-5 py-2.5 bg-[#16877F] hover:bg-teal-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmitting ? 'Registering...' : 'Register as Volunteer'}</span>
              </button>
              <a
                href={GOOGLE_FORMS.volunteer}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 text-xs font-semibold text-[#526277] hover:text-[#17324F] inline-flex items-center justify-center gap-1"
              >
                <span>Or use the Google Form instead</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </form>
          ) : (
            <form onSubmit={handleNgoSubmit} className="space-y-3.5">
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
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[46px] px-5 py-2.5 bg-[#17324F] hover:bg-[#0E2338] disabled:opacity-60 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isSubmitting ? 'Registering...' : 'Register NGO'}</span>
              </button>
              <a
                href={GOOGLE_FORMS.ngo}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 text-xs font-semibold text-[#526277] hover:text-[#17324F] inline-flex items-center justify-center gap-1"
              >
                <span>Or use the Google Form instead</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </form>
          )}
        </div>
      </main>

      <footer className="bg-[#17324F] border-t border-slate-800 py-6 text-xs text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SetuLogo variant="dark" iconSize={24} showTagline={false} />
            <span>SETU Disaster Response System • Built with Bharat 4.0</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold text-teal-300">
            <Link to="/login" className="hover:underline hover:text-white">Sign In</Link>
            <Link to="/privacy" className="hover:underline hover:text-white">Privacy Policy</Link>
            <Link to="/" className="hover:underline hover:text-white">Public Homepage</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
