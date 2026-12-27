import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, Building2 } from 'lucide-react';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';
import { VolunteerSignupForm, NgoSignupForm } from '../components/SetuForms';

export default function SignupPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('volunteer'); // 'volunteer' | 'ngo'

  const handleVolunteerSuccess = (res) => {
    if (res?.data?.token) {
      navigate('/volunteer-dashboard', { state: { justRegistered: true } });
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#17324F] flex flex-col">
      <SetuNavbar activePage="signup" />

      <main className="flex-1 flex items-start sm:items-center justify-center px-3 sm:px-4 py-6 sm:py-10">
        <div className="w-full max-w-xl bg-white rounded-2xl border border-[#E1E8F0] shadow-sm p-4 sm:p-7 space-y-5 min-w-0">
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-extrabold tracking-tight">Join SETU</h1>
            <p className="text-sm text-[#526277]">
              Register as a volunteer responder or bring your NGO on board.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-[#F7F9FC] p-1 rounded-xl border border-[#E1E8F0]">
            <button
              type="button"
              onClick={() => setTab('volunteer')}
              className={`py-2.5 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                tab === 'volunteer' ? 'bg-[#16877F] text-white' : 'text-[#526277] hover:text-[#17324F]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Volunteer</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('ngo')}
              className={`py-2.5 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition ${
                tab === 'ngo' ? 'bg-[#17324F] text-white' : 'text-[#526277] hover:text-[#17324F]'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>NGO</span>
            </button>
          </div>

          {tab === 'volunteer' ? (
            <VolunteerSignupForm onSuccess={handleVolunteerSuccess} />
          ) : (
            <NgoSignupForm />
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
