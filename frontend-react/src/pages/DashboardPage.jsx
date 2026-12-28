import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ExternalLink, MapPin, RefreshCw, Users } from 'lucide-react';
import ApiService from '../services/api';
import SetuNavbar from '../components/SetuNavbar';

// Queue stages and decision history
const STAGES = [
  { key: 'review', label: 'Needs your review', help: 'Approve or reject these first.',
    statuses: ['secondary_review', 'under_review'], accent: 'text-amber-700' },
  { key: 'open', label: 'Waiting for a volunteer', help: 'No suitable volunteer is free yet.',
    statuses: ['open'], accent: 'text-red-700' },
  { key: 'assigned', label: 'Assigned', help: 'Check acknowledgement and travel progress.',
    statuses: ['assigned', 'accepted'], accent: 'text-cobalt' },
  { key: 'resolved', label: 'Done', help: 'Closed by the volunteer.',
    statuses: ['resolved'], accent: 'text-slate-600' },
  {key:'history', label:'Decision history', help:'Rejected and linked reports', statuses:['linked','rejected'], accent:'text-slate-600'},
];

function followUp(r) {
  const age = (Date.now() - Date.parse(r.timestamp)) / 60000;
  if (['secondary_review','open','under_review'].includes(r.status) && age >= (['critical','very high'].includes(r.severity) ? 5 : 30))
    return 'Overdue — review or arrange help manually';
  if (r.tasks?.some(v => v.status === 'assigned' && !v.acknowledged_at &&
    (Date.now() - Date.parse(v.assigned_at) >= 600000 || ['failed','no channel'].includes(v.alert_state))))
    return 'Follow up — confirm contact or return the assignment';
}

const SEVERITY = {
  critical: { rank: 0, bar: 'border-l-red-700', tag: 'bg-red-100 text-red-900' },
  'very high': { rank: 1, bar: 'border-l-red-500', tag: 'bg-red-100 text-red-900' },
  high: { rank: 2, bar: 'border-l-orange-500', tag: 'bg-orange-100 text-orange-900' },
  medium: { rank: 3, bar: 'border-l-amber-400', tag: 'bg-amber-100 text-amber-900' },
  low: { rank: 4, bar: 'border-l-slate-300', tag: 'bg-slate-100 text-slate-700' },
};
const severityOf = (r) => SEVERITY[String(r.severity).toLowerCase()] || SEVERITY.low;

function timeAgo(value) {
  const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (!value || Number.isNaN(minutes)) return '';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} d ago`;
}

export default function DashboardPage() {
  const [reports, setReports] = useState([]);
  const [stage, setStage] = useState(null);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = async () => {
    setIsLoading(true);
    const res = await ApiService.getAllReports();
    if (res.ok) {
      setReports(res.data?.reports || []);
    } else {
      setNotice({ error: true, text: res.error || 'Could not load reports.' });
    }
    setIsLoading(false);
  };

  // Keep the list current without anyone pressing anything
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  const act = async (id, request, success) => {
    setBusy(id);
    setNotice(null);
    const res = await request();
    if (res.ok) {
      setNotice({ text: success(res.data) });
      await load();
    } else {
      setNotice({ error: true, text: res.error || 'That did not work. Please try again.' });
    }
    setBusy(null);
  };

  const inStage = (s) => reports.filter((r) => s.statuses.includes(r.status));
  // Until one is picked, show the most pressing stage that has something in it
  const current = STAGES.find((s) => s.key === stage)
    || STAGES.find((s) => inStage(s).length)
    || STAGES[0];
  const words = search.trim().toLowerCase();
  const shown = (words ? reports : inStage(current))
    .filter((r) => `${r.id} ${r.description} ${r.location_text} ${r.category}`.toLowerCase().includes(words))
    .sort((a, b) => severityOf(a).rank - severityOf(b).rank
      || Number(!!followUp(b)) - Number(!!followUp(a)) || String(a.timestamp).localeCompare(String(b.timestamp)));

  const button = 'px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60';

  return (
    <div className="inner dashboard min-h-screen bg-paper text-carbon">
      <SetuNavbar activePage="dashboard" />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">Report queue</h1>
            <p className="text-sm text-muted">Coordinator workspace · Updates every 30 seconds</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={load} disabled={isLoading}
              className={`${button} bg-white border border-slate-300 inline-flex items-center gap-2`}>
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link to="/admin" className={`${button} bg-white border border-slate-300 inline-flex items-center gap-2`}>
              <Users className="w-4 h-4" />
              Verify people
            </Link>
            <button type="button" disabled={busy === 'match'}
              className={`${button} bg-cobalt hover:bg-teal-800 text-white`}
              onClick={() => act('match', () => ApiService.runMatch(),
                (data) => `Assigned volunteers to ${data?.total_matches_made ?? 0} of ${data?.total_needs_processed ?? 0} waiting reports.`)}>
              Find volunteers
            </button>
          </div>
        </div>

        {reports.some(followUp) && <button className="text-red-800 font-bold" onClick={()=>{
          const r=reports.filter(followUp).sort((a,b)=>severityOf(a).rank-severityOf(b).rank)[0];
          setSearch(r.id);
        }}>{reports.filter(followUp).length} overdue or unreachable · View most urgent</button>}
        <div className="stages grid grid-cols-2 lg:grid-cols-5 gap-3">
          {STAGES.map((s) => (
            <button key={s.key} type="button" aria-pressed={!words && current.key === s.key}
              onClick={() => { setStage(s.key); setSearch(''); }}
              className={`text-left bg-white rounded-xl p-4 border-2 transition ${
                !words && current.key === s.key ? 'border-cobalt shadow-sm' : 'border-line hover:border-slate-400'
              }`}>
              <span className={`block text-3xl font-extrabold ${s.accent}`}>{inStage(s).length}</span>
              <span className="block text-sm font-bold">{s.label}</span>
            </button>
          ))}
        </div>

        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search all stages by ID, place or keyword" aria-label="Search all reports"
          className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm" />

        {notice && (
          <p role="status" className={`p-3 rounded-lg border text-sm font-semibold ${
            notice.error ? 'bg-red-50 border-red-300 text-red-900' : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}>
            {notice.text}
          </p>
        )}

        <div>
          <h2 className="text-lg font-bold">{words ? 'Search results' : current.label}</h2>
          {!words && <p className="text-sm text-muted">{current.help} Most urgent first.</p>}
        </div>

        <ul className="queue space-y-3">
          {shown.map((r) => {
            const stageOfReport = STAGES.find((s) => s.statuses.includes(r.status));
            const map = r.lat != null && r.lng != null
              ? `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=16/${r.lat}/${r.lng}` : null;
            return (
              <li key={r.id} className={`bg-white rounded-xl border border-line border-l-4 ${severityOf(r).bar} p-4 sm:p-5 space-y-3`}>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className={`px-2 py-0.5 rounded uppercase ${severityOf(r).tag}`}>{r.severity || 'unknown'}</span>
                  <span className="capitalize text-muted">{r.category}</span><span className="font-mono text-muted">{r.id}</span>{r.possible_duplicate&&<span className="text-amber-800">Possible duplicate</span>}
                  {words && <span className="text-muted">· {stageOfReport?.label}</span>}
                  <span className="ml-auto font-medium text-slate-500">{timeAgo(r.timestamp)}</span>
                </div>

                <p className="text-base font-semibold break-words">{r.description || 'No description'}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-cobalt shrink-0" />
                    {r.location_text || 'Location not given'}
                  </span>
                  {map && (
                    <a href={map} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-cobalt hover:underline">
                      Map <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {followUp(r) && <p className="font-bold text-red-800">{followUp(r)}</p>}
                {r.rejection_reason && <p>Decision · {r.rejection_reason}</p>}
                {r.incident_id && <p>Linked to {r.incident_id}</p>}
                {['review','open'].includes(stageOfReport?.key) && <button className="underline" onClick={()=>{
                  const primary=window.prompt('Same incident? Enter the primary open or assigned report ID. This stops separate dispatch.')?.trim();
                  if(primary) act(r.id,()=>ApiService.request(`/need/${r.id}/link/${encodeURIComponent(primary)}`,{method:'POST'}),()=> 'Reports linked.');
                }}>Link to existing incident</button>}
                {r.tasks?.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-sm text-cobalt font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {r.tasks.map(v => <span key={v.id}>{v.volunteer_name} · {v.progress} · Alert {v.alert_state || 'unknown'} {v.resolution_notes}
                      {v.status === 'assigned' && <button className="ml-2 underline" onClick={()=>{
                        const reason=window.prompt('Release volunteer, take them off duty and rematch? Enter reason.')?.trim();
                        if(reason) act(r.id,()=>ApiService.taskAction(v.id,'return',reason),()=> 'Assignment returned.');
                      }}>Return task</button>}</span>)}
                  </div>
                )}

                {stageOfReport?.key === 'review' && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <p className="text-sm text-amber-800">
                      {r.trust_score != null && <strong>Trust {r.trust_score}/100. </strong>}
                      {Array.isArray(r.reasons) && r.reasons.join(', ')}
                    </p>
                    <div className="flex gap-2 shrink-0">
                      <button type="button" disabled={busy === r.id}
                        className={`${button} bg-cobalt hover:bg-teal-800 text-white`}
                        onClick={() => act(r.id, () => ApiService.approveNeed(r.id),
                          (data) => (data?.matched ? 'Approved. A volunteer has been assigned.' : 'Approved. It is waiting for a free volunteer.'))}>
                        Approve
                      </button>
                      <button type="button" disabled={busy === r.id}
                        className={`${button} bg-white border border-red-300 text-red-700 hover:bg-red-50`}
                        onClick={() => {
                          const reason=window.prompt('Enter the rejection reason for the admin record')?.trim();
                          if(reason) act(r.id, () => ApiService.rejectNeed(r.id,reason), () => 'Report rejected.');
                        }}>
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {!shown.length && (
          <p className="py-10 text-center text-sm text-muted">
            {isLoading ? 'Loading...' : words ? 'No reports match your search.' : 'Nothing here right now.'}
          </p>
        )}
      </main>
    </div>
  );
}
