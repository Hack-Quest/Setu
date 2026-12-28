import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import ApiService from '../services/api';
import SetuNavbar from '../components/SetuNavbar';

const TABS = [
  { key: 'volunteers', label: 'Volunteers' },
  { key: 'ngos', label: 'NGOs' },
];

export default function AdminPage() {
  const navigate = useNavigate();
  const [search,setSearch]=useState('');
  const [tab, setTab] = useState('volunteers');
  const [volunteers, setVolunteers] = useState([]);
  const [ngos, setNgos] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (ApiService.getAuthSession()?.role !== 'admin') {
      navigate('/login', { replace: true });
      return;
    }
    load();
  }, [navigate]);

  const load = async () => {
    setIsLoading(true);
    const [v, n, s] = await Promise.all([
      ApiService.getVolunteersForReview(),
      ApiService.getNGOs(),
      ApiService.getAllSupplies(),
    ]);
    if (v.ok) setVolunteers(Array.isArray(v.data) ? v.data : []);
    if (n.ok) setNgos(Array.isArray(n.data) ? n.data : []);
    if (s.ok) setSupplies(Array.isArray(s.data) ? s.data : []);
    const failed = [v, n].find((res) => !res.ok);
    if (failed) setNotice({ error: true, text: failed.error || 'Could not load everything.' });
    setIsLoading(false);
  };

  // Run one admin action, say what happened, then reload
  const act = async (id, request, success) => {
    setBusyId(id);
    setNotice(null);
    const res = await request();
    if (res.ok) {
      setNotice({ text: typeof success === 'function' ? success(res.data) : success });
      await load();
    } else {
      setNotice({ error: true, text: res.error || 'That did not work. Please try again.' });
    }
    setBusyId(null);
  };

  const primary = 'px-4 py-2 rounded-lg bg-cobalt hover:bg-teal-800 text-white text-sm font-bold disabled:opacity-60';
  const secondary = 'px-4 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-sm font-bold disabled:opacity-60';

  const row = (key, title, lines, actions) => (
    <li key={key} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <p className="font-bold break-words">{title}</p>
        {lines.filter(Boolean).map((line, i) => (
          <p key={i} className="text-sm text-muted break-words">{line}</p>
        ))}
      </div>
      <div className="flex gap-2 shrink-0">{actions}</div>
    </li>
  );

  const verifyButton = (item, verified, save, name) => (
    <button
      type="button"
      disabled={busyId === item.id}
      className={verified ? secondary : primary}
      onClick={() => act(item.id, () => save(item.id, !verified),
        verified ? `${name} is no longer verified.` : `${name} is now verified.`)}
    >
      {verified ? 'Remove verification' : 'Verify'}
    </button>
  );

  const matches = (...values)=>values.join(' ').toLowerCase().includes(search.trim().toLowerCase())
 const rows = {
    volunteers: volunteers.filter(v=>matches(v.id,v.name,v.email,v.location))
      .sort((a, b) => Number(a.ngo_verified) - Number(b.ngo_verified))
      .map((v) => row(
        v.id,
        v.name || v.id,
        [[v.phone, v.email].filter(Boolean).join(' · '), v.location, (v.skills || []).join(', '), v.ngo_name ? `Gave the NGO code of ${v.ngo_name}` : ''],
        verifyButton(v, v.ngo_verified, ApiService.verifyVolunteer.bind(ApiService), v.name || 'This volunteer'),
      )),
    ngos: ngos.filter(n=>matches(n.id,n.ngo_name,n.location)).sort((a,b)=>Number(a.verified)-Number(b.verified)).map((n) => row(
      n.id,
      n.ngo_name || n.id,
      [n.location, n.verified ? 'Verified' : 'Not verified',
        supplies.filter((s) => s.ngo_id === n.id).map((s) => `${s.item}: ${s.quantity}`).join(', ')],
      verifyButton(n, n.verified, ApiService.verifyNGO.bind(ApiService), n.ngo_name || 'This NGO'),
    )),
  };

  const waiting = {
    volunteers: volunteers.filter((v) => !v.ngo_verified).length,
    ngos: ngos.filter((n) => !n.verified).length,
  };
  const empty = { volunteers: 'No volunteers have signed up.', ngos: 'No NGOs have signed up.' };

  return (
    <div className="inner admin min-h-screen bg-paper text-carbon">
      <SetuNavbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Verification desk</h1>
          <div className="flex gap-2">
            <button type="button" className={`${secondary} inline-flex items-center gap-2`} onClick={load} disabled={isLoading}>
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {notice && (
          <p role="status" className={`p-3 rounded-lg border text-sm font-semibold ${
            notice.error ? 'bg-red-50 border-red-300 text-red-900' : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}>
            {notice.text}
          </p>
        )}

        <div className="flex gap-2 flex-wrap">
          {TABS.map((t) => (
            <button key={t.key} type="button" aria-pressed={tab===t.key} onClick={() => {setSearch("");setTab(t.key)}}
              className={tab === t.key ? primary : secondary}>
              {t.label} ({waiting[t.key]})
            </button>
          ))}
        </div>

        <input className="w-full border border-line rounded-lg px-4" type="search" aria-label="Search people" placeholder="Search by name, ID or location" value={search} onChange={e=>setSearch(e.target.value)}/>
        <div className="bg-white rounded-xl border border-line">
          {rows[tab].length ? (
            <ul className="divide-y divide-slate-100">{rows[tab]}</ul>
          ) : (
            <p className="p-8 text-center text-sm text-muted">{isLoading ? 'Loading...' : search?'No matches. Try a different name or location.':empty[tab]}</p>
          )}
        </div>
      </main>
    </div>
  );
}
