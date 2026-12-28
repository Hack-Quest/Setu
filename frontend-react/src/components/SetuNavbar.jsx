import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from './SetuLogo';

const workspaces = {
  admin: [
    ['/dashboard', 'Coordinator'],
    ['/admin', 'Verify people'],
  ],
  volunteer: [
    ['/volunteer-dashboard', 'My tasks'],
    ['/volunteer-profile', 'Profile'],
  ],
  ngo: [['/ngo-dashboard', 'My NGO']],
};
export default function SetuNavbar() {
  const session = ApiService.getAuthSession();
  const links = workspaces[session?.role] || [];
  const [open, setOpen] = useState(false);
  const bar = useRef(null);
  const toggle = useRef(null);
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  useEffect(() => {
    setOpen(false);
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  useEffect(() => {
    if (!open) return;
    bar.current.querySelector('nav a')?.focus({ preventScroll: true });
    function away(e) {
      if (!bar.current?.contains(e.target)) setOpen(false);
    }
    function esc(e) {
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.current.focus();
      }
    }
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('focusin', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const items = [
    ['/', 'Home'],
    ['/map', 'Reports map'],
    ['/#how-it-works', 'How it works'],
    ['/#impact', 'Impact'],
    ...links,
  ];
  return (
    <header className="site-head" ref={bar}>
      <div className="frame">
        <Link
          to="/"
          aria-label="SETU home"
          onClick={() => {
            setOpen(false);
            window.scrollTo(0, 0);
          }}
        >
          <SetuLogo />
        </Link>
        <nav aria-label="Main navigation" className={open ? 'expanded' : ''} id="site-links">
          {items.map(([url, title]) => (
            <Link
              key={url}
              to={url}
              aria-current={pathname + hash === url ? 'page' : undefined}
              onClick={() => {
                setOpen(false);
                if (url === '/') window.scrollTo(0, 0);
              }}
            >
              {title}
            </Link>
          ))}
          <Link to="/#participate" className="compact-link" onClick={() => setOpen(false)}>
            Get involved
          </Link>
          {!session && (
            <Link to="/signup" className="compact-link">
              Join SETU
            </Link>
          )}
        </nav>
        <div className="account-links">
          {session?.token ? (
            <button
              onClick={() => {
                ApiService.logout();
                setOpen(false);
                navigate('/login', { replace: true });
              }}
            >
              Sign out
            </button>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/signup" className="ink-button">
                Join SETU <ArrowUpRight size={18} />
              </Link>
            </>
          )}
          <button
            ref={toggle}
            aria-controls="site-links"
            aria-expanded={open}
            aria-label="Navigation menu"
            className="menu-key"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
