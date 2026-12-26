import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#17324F] flex flex-col">
      <SetuNavbar activePage="privacy" />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="bg-white rounded-2xl border border-[#E1E8F0] shadow-xs p-5 sm:p-8 space-y-6 leading-relaxed">
          <div>
            <h1 className="text-3xl font-extrabold text-[#17324F] tracking-tight">Privacy Policy</h1>
            <p className="text-sm font-bold text-[#526277] mt-1">
              SETU Emergency Coordination Platform (Demo Build)
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-[#17324F]">1. Demo Purpose Only</h2>
            <p className="text-sm text-[#526277]">
              This website is a hosted demonstration build. Do not submit real personal emergencies, medical records, or sensitive identity documents. In a real emergency, always call <strong>112</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-[#17324F]">2. What Information We Collect</h2>
            <ul className="list-disc list-inside text-sm text-[#526277] space-y-1">
              <li>Emergency reports: location, description, category, and optional contact details.</li>
              <li>Volunteer and NGO sign-ups: name, organization details, email, phone, location, and skills.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-[#17324F]">3. How Information Is Used</h2>
            <p className="text-sm text-[#526277]">
              Data submitted in this demo is used solely to test emergency triage, matching, and coordination workflows.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-[#17324F]">4. Google Forms Fallback</h2>
            <p className="text-sm text-[#526277]">
              If you choose the optional Google Forms fallback links, submissions are also governed by Google&apos;s Privacy Policy.
            </p>
          </section>

          <div className="pt-2">
            <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#16877F] hover:underline">
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </main>

      <footer className="bg-[#17324F] border-t border-slate-800 py-6 text-xs text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SetuLogo variant="dark" iconSize={24} showTagline={false} />
            <span>SETU Disaster Response System • Built with Bharat 4.0</span>
          </div>
          <Link to="/" className="font-semibold text-teal-300 hover:underline hover:text-white">Public Homepage</Link>
        </div>
      </footer>
    </div>
  );
}
