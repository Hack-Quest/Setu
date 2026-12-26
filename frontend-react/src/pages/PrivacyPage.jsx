import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SetuLogo from '../components/SetuLogo';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#17324F] flex flex-col">
      <header className="bg-white border-b border-[#E1E8F0]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
          <Link to="/" aria-label="SETU Home" className="shrink-0 focus:outline-none focus:ring-2 focus:ring-[#16877F] rounded-lg">
            <SetuLogo variant="light" iconSize={36} />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#526277] hover:text-[#17324F] transition whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Home</span>
          </Link>
        </div>
      </header>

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
    </div>
  );
}
