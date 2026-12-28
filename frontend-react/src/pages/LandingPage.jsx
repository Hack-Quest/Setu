import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Check,
  Map,
  Plus,
  Siren,
  Users,
  Building2,
  ClipboardList,
  X,
} from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';
import { EmergencyReportForm, VolunteerSignupForm, NgoSignupForm } from '../components/SetuForms';
import { GOOGLE_FORMS } from '../constants/formOptions';

const titles = { need: 'Report a need', volunteer: 'Become a volunteer', ngo: 'Register your NGO' };
function SignupDialog({ kind, close }) {
  const dialog = useRef(null);
  const [receipt, setReceipt] = useState(null);
  const navigate = useNavigate();
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    dialog.current.scrollTop = 0;
  }, [receipt]);
  return (
    <dialog className="paper-dialog" ref={dialog} aria-labelledby="dialog-title" onCancel={close}>
      <header>
        <h2 id="dialog-title">{titles[kind]}</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </header>
      <div className="dialog-body">
        {kind === 'need' &&
          (receipt ? (
            <div role="status" className="receipt">
              <Check />
              <h3>Report received</h3>
              <p className="font-semibold text-red-800">
                If anyone is in danger, call <a className="underline" href="tel:112">112</a> now. Do not wait for a reply.
              </p>
              <p>
                Reference{' '}
                <strong>{receipt.reference || receipt.id || receipt.need_id || 'Recorded'}</strong>
              </p>
              <p>
                Status{' '}
                <strong>
                  {String(receipt.status || receipt.dispatch_action || 'Received').replaceAll('_', ' ')}
                </strong>
              </p>
              <Link to="/map" className="ink-button">
                See the reports map <ArrowRight size={18} />
              </Link>
              <button onClick={() => setReceipt(null)}>Submit another report</button>
            </div>
          ) : (
            <EmergencyReportForm onSuccess={setReceipt} onCancel={close} />
          ))}
        {kind === 'volunteer' && (
          <VolunteerSignupForm
            onSuccess={(res) => {
              if (res?.data?.token)
                navigate('/volunteer-dashboard', { state: { justRegistered: true } });
            }}
          />
        )}
        {kind === 'ngo' && <NgoSignupForm />}
      </div>
    </dialog>
  );
}
function Network() {
  const [stats, setStats] = useState();
  useEffect(() => {
    ApiService.getCommunityStats()
      .then((res) => setStats(res.ok ? res.data : null))
      .catch(() => setStats(null));
  }, []);
  return (
    <section id="impact" className="network" aria-label="Community totals">
      <div className="frame" id="numbers">
        {[
          [Users, 'total_volunteers', 'Volunteers'],
          [Building2, 'total_ngos', 'Registered NGOs'],
          [ClipboardList, 'total_needs', 'Needs reported'],
        ].map(([Icon, key, label]) => (
          <div key={key}>
            <Icon aria-hidden="true" />
            <p>
              <b>{stats?.[key]?.toLocaleString('en-IN') ?? (stats === undefined ? '…' : '—')}</b>
              {label}
            </p>
          </div>
        ))}
        <Link to="/map">
          <Map />
          Explore reports map
          <ArrowUpRight size={19} />
        </Link>
      </div>
      {stats === null && (
        <p className="text-center pb-4 text-sm">Community totals are unavailable right now.</p>
      )}
    </section>
  );
}
const steps = [
  [
    'Tell us what’s needed',
    'Describe what happened and where. You can report a need for yourself or someone nearby.',
  ],
  [
    'Check the details',
    'SETU checks for similar reports in the area. A coordinator reviews reports that need a closer look.',
  ],
  [
    'Find someone nearby',
    'SETU looks for available volunteers with the right skills. Volunteers can confirm when the work is done.',
  ],
];
export default function LandingPage() {
  const [kind, setKind] = useState(null);
  return (
    <>
      <SetuNavbar />
      <main className="front">
        <section className="frame poster" id="about">
          <div className="poster-copy">
            <p className="caption">
              <span className="signal" /> Community relief network
            </p>
            <h1>
              Help starts
              <br />
              <span>
                next door
                <svg aria-hidden="true" viewBox="0 0 400 21" preserveAspectRatio="none">
                  <path d="M3 17 Q115 -4 396 9 Q258 8 142 19 Q164 14 212 10 Q87 12 3 21Z" />
                </svg>
              </span>
              <i>.</i>
            </h1>
            <p className="deck">
              Report a local need or lend a hand. SETU connects people with nearby volunteers and
              verified NGOs.
            </p>
            <div className="hero-actions">
              <button className="fire" onClick={() => setKind('need')}>
                <Siren size={22} />
                Report a need
              </button>
              <button className="outline-action" onClick={() => setKind('volunteer')}>
                Volunteer <ArrowUpRight size={20} />
              </button>
            </div>
            <button className="ngo-link" onClick={() => setKind('ngo')}>
              Represent an NGO? <strong>Register here</strong>
              <ArrowRight size={16} />
            </button>
          </div>
          <img
            className="poster-art"
            src="/images/field.webp"
            fetchPriority="high"
            alt="Two neighbours sharing a box of supplies"
            width="1024"
            height="1024"
          />
        </section>
        <Network />
        <section id="how-it-works" className="frame process">
          <div>
            <p className="caption">How it works</p>
            <h2>
              From a call for help
              <br />
              to a helping hand<i>.</i>
            </h2>
          </div>
          <div>
            {steps.map(([title, copy], i) => (
              <details key={title} name="steps" open={i === 0}>
                <summary>
                  <span>0{i + 1}</span>
                  {title}
                  <Plus />
                </summary>
                <p>{copy}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="participate" id="participate">
          <div className="frame">
            <h2>
              Get involved <ArrowDownRight />
            </h2>
            {Object.entries(titles).map(([key, title]) => (
              <div key={key}>
                <button onClick={() => setKind(key)}>
                  {title}
                  <ArrowUpRight />
                </button>
                <a href={GOOGLE_FORMS[key]} target="_blank" rel="noreferrer">
                  Open Google Form <ArrowUpRight size={15} />
                </a>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer id="contact" className="end">
        <div className="frame">
          <SetuLogo />
          <a href="#about">About</a>
          <Link to="/map">Reports map</Link>
          <Link to="/signup">Sign up</Link>
          <Link to="/privacy">Privacy policy</Link>
          <a href="tel:112">Emergency 112</a>
        </div>
      </footer>
      {kind && <SignupDialog kind={kind} close={() => setKind(null)} />}
    </>
  );
}
