import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  Users,
  ShieldAlert,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  LogIn
} from 'lucide-react';
import SetuLogo from './SetuLogo';
import ApiService from '../services/api';

/**
 * SetuNavbar
 * Unified dark-navy header (#17324F) shared across all pages.
 * - Mobile/tablet (< 1024px): compact brand + auth button + hamburger drawer
 *   (no crowding/overflow at 390px–1023px, not sticky on phones so scrolling
 *   is never trapped on short screens).
 * - Desktop (>= 1024px): clean single-row nav + role portal buttons, with the
 *   tagline revealed at xl (>= 1280px) so 1024px never clips.
 */
export default function SetuNavbar({ activePage: _activePage = '' }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const isLanding = currentPath === '/';
  const session = ApiService.getAuthSession();

  const getSectionHref = (anchor) => (isLanding ? `#${anchor}` : `/#${anchor}`);

  const isNgoActive =
    currentPath === '/ngo-dashboard' ||
    currentPath.startsWith('/ngo-dashboard/');

  const isVolunteerDashboard =
    currentPath === '/volunteer-dashboard' ||
    currentPath.startsWith('/volunteer-dashboard/');

  const isVolunteerProfile =
    currentPath === '/volunteer-profile' ||
    currentPath.startsWith('/volunteer-profile/');

  const isVolunteerActive = isVolunteerDashboard || isVolunteerProfile;

  const isCoordinatorActive =
    currentPath === '/dashboard' ||
    currentPath.startsWith('/dashboard/');

  const isMapActive = currentPath === '/map';
  const isAdminActive = currentPath === '/admin';

  const handleSignOut = () => {
    ApiService.logout();
    setMobileMenuOpen(false);
    navigate('/login', { replace: true });
  };

  const getButtonClass = (isActive) =>
    `h-9 px-2 xl:px-3 rounded-lg text-xs xl:text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 border focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#17324F] ${
      isActive
        ? 'bg-[#16877F] text-white border-teal-400 font-bold shadow-sm hover:bg-[#147a73]'
        : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 hover:text-white border-white/10 hover:border-white/20'
    }`;

  const getMobileButtonClass = (isActive) =>
    `w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold rounded-lg flex items-center justify-center gap-2 border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
      isActive
        ? 'bg-[#16877F] text-white border-teal-400 font-bold shadow-sm hover:bg-[#147a73]'
        : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 hover:text-white border-white/10 hover:border-white/20'
    }`;

  return (
    <header className="bg-[#17324F] text-white border-b border-slate-700/80 relative md:sticky md:top-0 z-50 shadow-md w-full">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-6 xl:px-8 h-14 sm:h-[68px] flex items-center justify-between gap-2 lg:gap-3 min-w-0">
        {/* Brand Lockup */}
        <div className="shrink-0 flex items-center min-w-0">
          <Link
            to="/"
            className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg p-0.5"
            aria-label="SETU Home"
          >
            <SetuLogo
              variant="dark"
              iconSize={32}
              showTagline={true}
              taglineClassName="hidden sm:block lg:hidden xl:block"
            />
          </Link>
        </div>

        {/* Desktop Center Navigation Links (>= 1024px) */}
        <nav
          className="hidden lg:flex items-center justify-center gap-2.5 xl:gap-5 text-[13px] xl:text-sm font-semibold text-slate-200 min-w-0"
          aria-label="Primary Navigation"
        >
          <a
            href={getSectionHref('about')}
            className="hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded px-1 py-1 transition-colors whitespace-nowrap"
          >
            About
          </a>
          <a
            href={getSectionHref('how-it-works')}
            className="hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded px-1 py-1 transition-colors whitespace-nowrap"
          >
            How It Works
          </a>
          <a
            href={getSectionHref('participate')}
            className="hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded px-1 py-1 transition-colors whitespace-nowrap"
          >
            Participate
          </a>
          <a
            href={getSectionHref('impact')}
            className="hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded px-1 py-1 transition-colors whitespace-nowrap"
          >
            Impact
          </a>
          <Link
            to="/map"
            className={`hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded px-1 py-1 transition-colors whitespace-nowrap ${
              isMapActive ? 'text-teal-300 font-bold' : ''
            }`}
          >
            Map
          </Link>
          <a
            href={getSectionHref('contact')}
            className="hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded px-1 py-1 transition-colors whitespace-nowrap"
          >
            Contact
          </a>
        </nav>

        {/* Desktop Operational Action Buttons (>= 1024px) */}
        <div className="hidden lg:flex items-center gap-1.5 xl:gap-2 shrink-0">
          <Link
            to="/ngo-dashboard"
            className={getButtonClass(isNgoActive)}
            aria-current={isNgoActive ? 'page' : undefined}
            title="NGO Depot Dashboard"
          >
            <Building2 className={`w-3.5 h-3.5 shrink-0 ${isNgoActive ? 'text-white' : 'text-slate-300'}`} />
            <span>NGO Depot</span>
          </Link>

          <Link
            to="/volunteer-dashboard"
            className={getButtonClass(isVolunteerActive)}
            aria-current={isVolunteerActive ? 'page' : undefined}
            title={isVolunteerProfile ? 'Volunteer Hub (Profile View)' : 'Volunteer Hub'}
          >
            <Users className={`w-3.5 h-3.5 shrink-0 ${isVolunteerActive ? 'text-white' : 'text-slate-300'}`} />
            <span>Volunteer</span>
          </Link>

          <Link
            to="/dashboard"
            className={getButtonClass(isCoordinatorActive)}
            aria-current={isCoordinatorActive ? 'page' : undefined}
            title="Coordinator Dashboard"
          >
            <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${isCoordinatorActive ? 'text-white' : 'text-slate-300'}`} />
            <span>Coordinator</span>
          </Link>

          {session?.role === 'admin' && (
            <Link
              to="/admin"
              className={getButtonClass(isAdminActive)}
              aria-current={isAdminActive ? 'page' : undefined}
              title="Admin Verification Console"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Admin</span>
            </Link>
          )}

          {session?.token ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="h-9 px-2.5 rounded-lg text-xs xl:text-sm font-semibold border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sign Out</span>
            </button>
          ) : (
            <Link
              to="/login"
              className="h-9 px-2.5 rounded-lg text-xs xl:text-sm font-semibold border border-teal-400/50 bg-[#16877F]/20 hover:bg-[#16877F]/40 text-teal-100 hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign In</span>
            </Link>
          )}
        </div>

        {/* Mobile & Tablet Controls (< 1024px): Auth action + Hamburger */}
        <div className="flex lg:hidden items-center gap-2 shrink-0">
          {session?.token ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="h-9 px-2.5 rounded-lg text-xs font-semibold border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sign Out</span>
            </button>
          ) : (
            <Link
              to="/login"
              className="h-9 px-2.5 rounded-lg text-xs font-semibold border border-teal-400/50 bg-[#16877F]/25 hover:bg-[#16877F]/45 text-teal-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Sign In</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-600 text-slate-200 hover:text-white hover:bg-white/[0.08] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 shrink-0"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#17324F] border-t border-slate-700/80 border-b px-4 sm:px-6 py-4 space-y-3 shadow-xl max-h-[calc(100vh-4rem)] overflow-y-auto">
          <nav className="grid grid-cols-2 sm:grid-cols-3 gap-1 text-sm font-semibold text-slate-200">
            <a href={getSectionHref('about')} onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors">
              About
            </a>
            <a href={getSectionHref('how-it-works')} onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors">
              How It Works
            </a>
            <a href={getSectionHref('participate')} onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors">
              Participate
            </a>
            <a href={getSectionHref('impact')} onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors">
              Impact
            </a>
            <Link to="/map" onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors">
              Map
            </Link>
            <a href={getSectionHref('contact')} onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-white/[0.08] hover:text-white transition-colors">
              Contact
            </a>
          </nav>

          <div className="pt-2.5 border-t border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Link to="/ngo-dashboard" onClick={() => setMobileMenuOpen(false)} className={getMobileButtonClass(isNgoActive)}>
              <Building2 className={`w-4 h-4 shrink-0 ${isNgoActive ? 'text-white' : 'text-slate-300'}`} />
              <span>NGO Depot</span>
            </Link>
            <Link to="/volunteer-dashboard" onClick={() => setMobileMenuOpen(false)} className={getMobileButtonClass(isVolunteerActive)}>
              <Users className={`w-4 h-4 shrink-0 ${isVolunteerActive ? 'text-white' : 'text-slate-300'}`} />
              <span>Volunteer Hub</span>
            </Link>
            <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className={getMobileButtonClass(isCoordinatorActive)}>
              <ShieldAlert className={`w-4 h-4 shrink-0 ${isCoordinatorActive ? 'text-white' : 'text-slate-300'}`} />
              <span>Coordinator Dashboard</span>
            </Link>
            {session?.role === 'admin' && (
              <Link to="/admin" onClick={() => setMobileMenuOpen(false)} className={getMobileButtonClass(isAdminActive)}>
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Admin Verification</span>
              </Link>
            )}
            <Link to="/signup" onClick={() => setMobileMenuOpen(false)} className={getMobileButtonClass(currentPath === '/signup')}>
              <span>Sign Up</span>
            </Link>
            {session?.token ? (
              <button type="button" onClick={handleSignOut} className={getMobileButtonClass(false)}>
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link to="/login" onClick={() => setMobileMenuOpen(false)} className={getMobileButtonClass(currentPath === '/login')}>
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign In (Email Code)</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
